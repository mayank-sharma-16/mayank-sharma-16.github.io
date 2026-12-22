(() => {
  const STORAGE_KEY = "manknotes_battleship_sessions_v1";
  const PREF_KEY = "manknotes_battleship_telemetry_open_v1";
  const SIZE = 10;
  const FLEET_SPECS = [
    { name: "Carrier", len: 5 },
    { name: "Battleship", len: 4 },
    { name: "Cruiser", len: 3 },
    { name: "Submarine", len: 3 },
    { name: "Destroyer", len: 2 },
  ];

  let activeCleanup: (() => void) | null = null;

  interface Ship {
    name: string;
    cells: [number, number][];
    hits: number;
  }

  interface SessionSummary {
    id: string;
    startedAt: number;
    savedAt: number;
    winner: "P" | "E" | null;
    shotsFired: number;
    hits: number;
    misses: number;
    accuracyPct: number;
    enemySunk: number;
    ownSunk: number;
    avgRtMs: number;
    medianRtMs: number;
    minRtMs: number;
    maxRtMs: number;
    durationSec: number;
  }

  interface BattleshipState {
    id: string;
    ownShips: Ship[];
    enemyShips: Ship[];
    // 0 = unknown, 1 = miss, 2 = hit, 3 = sunk
    enemyShots: number[][];
    ownShots: number[][];
    aiQueue: [number, number][];
    shotsFired: number;
    hits: number;
    misses: number;
    shotRtsMs: number[];
    lastShotPerfMs: number;
    winner: "P" | "E" | null;
    startTimeMs: number;
    endTimeMs: number | null;
    statusText: string;
  }

  function loadSessions(): SessionSummary[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveSessions(sessions: SessionSummary[]) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {}
  }

  function createGrid(): number[][] {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  }

  function placeFleetRandomly(): Ship[] {
    const occupied = new Set<string>();
    const ships: Ship[] = [];

    for (const spec of FLEET_SPECS) {
      let placed = false;
      let guard = 0;
      while (!placed && guard < 500) {
        guard += 1;
        const horiz = Math.random() < 0.5;
        const r = Math.floor(Math.random() * (horiz ? SIZE : SIZE - spec.len + 1));
        const c = Math.floor(Math.random() * (horiz ? SIZE - spec.len + 1 : SIZE));
        const cells: [number, number][] = [];
        let ok = true;
        for (let i = 0; i < spec.len; i++) {
          const nr = horiz ? r : r + i;
          const nc = horiz ? c + i : c;
          const key = `${nr},${nc}`;
          if (occupied.has(key)) {
            ok = false;
            break;
          }
          cells.push([nr, nc]);
        }
        if (ok) {
          cells.forEach(([nr, nc]) => occupied.add(`${nr},${nc}`));
          ships.push({ name: spec.name, cells, hits: 0 });
          placed = true;
        }
      }
    }
    return ships;
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(st: BattleshipState, nowTs: number): SessionSummary {
    const rts = st.shotRtsMs;
    const count = rts.length;
    const avgRtMs = count > 0 ? Math.round(rts.reduce((a, b) => a + b, 0) / count) : 0;
    const medianRtMs = Math.round(median(rts));
    const minRtMs = count > 0 ? Math.round(Math.min(...rts)) : 0;
    const maxRtMs = count > 0 ? Math.round(Math.max(...rts)) : 0;
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));
    const accuracyPct = st.shotsFired > 0 ? Number(((st.hits / st.shotsFired) * 100).toFixed(1)) : 0;
    const enemySunk = st.enemyShips.filter((s) => s.hits >= s.cells.length).length;
    const ownSunk = st.ownShips.filter((s) => s.hits >= s.cells.length).length;

    return {
      id: st.id,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      winner: st.winner,
      shotsFired: st.shotsFired,
      hits: st.hits,
      misses: st.misses,
      accuracyPct,
      enemySunk,
      ownSunk,
      avgRtMs,
      medianRtMs,
      minRtMs,
      maxRtMs,
      durationSec,
    };
  }

  function renderLineChart(
    container: HTMLElement | null,
    points: { label: string; y: number }[],
    colorVar: string
  ) {
    if (!container) return;
    if (!points || points.length === 0) {
      container.innerHTML = `<div class="bs-chart-empty">No match data yet</div>`;
      return;
    }
    const width = 280;
    const height = 140;
    const padL = 36;
    const padR = 10;
    const padT = 10;
    const padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const vals = points.map((p) => p.y);
    let minY = Math.min(...vals);
    let maxY = Math.max(...vals);
    if (minY === maxY) {
      minY = Math.max(0, minY - 1);
      maxY = maxY + 1;
    }
    const coords = points.map((p, idx) => {
      const x = points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
      const y = padT + plotH - ((p.y - minY) / (maxY - minY)) * plotH;
      return { x, y, label: p.label, val: p.y };
    });
    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const dots = coords
      .map(
        (c) =>
          `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3" fill="${colorVar}"><title>${c.label}: ${c.val}</title></circle>`
      )
      .join("");
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(maxY)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(minY)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">M1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">M${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initBattleship() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("bs-app");
    if (!root) return;

    const shotsEl = document.getElementById("bs-shots")!;
    const accEl = document.getElementById("bs-acc")!;
    const enemyLeftEl = document.getElementById("bs-enemy-left")!;
    const ownLeftEl = document.getElementById("bs-own-left")!;
    const statusEl = document.getElementById("bs-status")!;
    const enemyBoardEl = document.getElementById("bs-enemy-board")!;
    const ownBoardEl = document.getElementById("bs-own-board")!;
    const randomizeBtn = document.getElementById("bs-randomize-btn") as HTMLButtonElement;
    const newBtn = document.getElementById("bs-new-session")!;
    const toggleTelBtn = document.getElementById("bs-toggle-telemetry")!;
    const telemetryEl = document.getElementById("bs-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("bs-live-grid")!;
    const metaGridEl = document.getElementById("bs-meta-grid")!;
    const sessionsTbody = document.getElementById("bs-sessions-tbody")!;
    const exportBtn = document.getElementById("bs-export-json")!;
    const clearBtn = document.getElementById("bs-clear-history")!;
    const chartWinEl = document.getElementById("bs-chart-win");
    const chartAccEl = document.getElementById("bs-chart-acc");
    const chartPaceEl = document.getElementById("bs-chart-pace");

    let pastSessions = loadSessions();

    function createMatch(): BattleshipState {
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ownShips: placeFleetRandomly(),
        enemyShips: placeFleetRandomly(),
        enemyShots: createGrid(),
        ownShots: createGrid(),
        aiQueue: [],
        shotsFired: 0,
        hits: 0,
        misses: 0,
        shotRtsMs: [],
        lastShotPerfMs: performance.now(),
        winner: null,
        startTimeMs: Date.now(),
        endTimeMs: null,
        statusText: "Fire on Enemy Waters to begin. You can also randomize your fleet before your first shot.",
      };
    }

    let state = createMatch();

    function upsertSession(finalSave = false) {
      if (state.shotsFired === 0 && !state.winner && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function markSunkIfNeeded(ships: Ship[], shots: number[][]): Ship | null {
      for (const ship of ships) {
        if (ship.hits >= ship.cells.length) {
          const alreadyMarked = ship.cells.every(([r, c]) => shots[r][c] === 3);
          if (!alreadyMarked) {
            ship.cells.forEach(([r, c]) => {
              shots[r][c] = 3;
            });
            return ship;
          }
        }
      }
      return null;
    }

    function runAiShot() {
      if (state.winner) return;
      let target: [number, number] | null = null;

      while (state.aiQueue.length > 0 && !target) {
        const cand = state.aiQueue.shift()!;
        const [r, c] = cand;
        if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && state.ownShots[r][c] === 0) {
          target = cand;
        }
      }

      if (!target) {
        const candidates: [number, number][] = [];
        for (let r = 0; r < SIZE; r++) {
          for (let c = 0; c < SIZE; c++) {
            if (state.ownShots[r][c] === 0 && (r + c) % 2 === 0) {
              candidates.push([r, c]);
            }
          }
        }
        if (candidates.length === 0) {
          for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
              if (state.ownShots[r][c] === 0) candidates.push([r, c]);
            }
          }
        }
        if (candidates.length === 0) return;
        target = candidates[Math.floor(Math.random() * candidates.length)];
      }

      const [r, c] = target;
      const hitShip = state.ownShips.find((s) => s.cells.some(([sr, sc]) => sr === r && sc === c));
      if (hitShip) {
        hitShip.hits += 1;
        state.ownShots[r][c] = 2;
        const dirs: [number, number][] = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        dirs.forEach(([dr, dc]) => {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && state.ownShots[nr][nc] === 0) {
            state.aiQueue.push([nr, nc]);
          }
        });
        markSunkIfNeeded(state.ownShips, state.ownShots);
        if (state.ownShips.every((s) => s.hits >= s.cells.length)) {
          state.winner = "E";
          state.endTimeMs = Date.now();
          state.statusText = "Enemy sank your entire fleet. Match lost.";
        }
      } else {
        state.ownShots[r][c] = 1;
      }
    }

    function renderBoards() {
      const sum = computeSummary(state, Date.now());
      shotsEl.textContent = String(state.shotsFired);
      accEl.textContent = `${sum.accuracyPct}%`;
      enemyLeftEl.textContent = String(state.enemyShips.length - sum.enemySunk);
      ownLeftEl.textContent = String(state.ownShips.length - sum.ownSunk);
      statusEl.textContent = state.statusText;
      randomizeBtn.disabled = state.shotsFired > 0 || Boolean(state.winner);

      const enemyCells: string[] = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const v = state.enemyShots[r][c];
          let cls = "bs-cell";
          let glyph = "·";
          if (v === 0 && !state.winner) cls += " bs-cell-clickable";
          else if (v === 1) {
            cls += " bs-cell-miss";
            glyph = "○";
          } else if (v === 2) {
            cls += " bs-cell-hit";
            glyph = "✕";
          } else if (v === 3) {
            cls += " bs-cell-sunk";
            glyph = "✕";
          }
          enemyCells.push(`<div class="${cls}" role="gridcell" data-r="${r}" data-c="${c}">${glyph}</div>`);
        }
      }
      enemyBoardEl.innerHTML = enemyCells.join("");

      const ownShipSet = new Set<string>();
      state.ownShips.forEach((s) => s.cells.forEach(([sr, sc]) => ownShipSet.add(`${sr},${sc}`)));

      const ownCells: string[] = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const v = state.ownShots[r][c];
          const hasShip = ownShipSet.has(`${r},${c}`);
          let cls = "bs-cell";
          let glyph = "·";
          if (v === 3) {
            cls += " bs-cell-sunk";
            glyph = "✕";
          } else if (v === 2) {
            cls += " bs-cell-hit";
            glyph = "✕";
          } else if (v === 1) {
            cls += " bs-cell-miss";
            glyph = "○";
          } else if (hasShip) {
            cls += " bs-cell-ship";
            glyph = "■";
          }
          ownCells.push(`<div class="${cls}" role="gridcell">${glyph}</div>`);
        }
      }
      ownBoardEl.innerHTML = ownCells.join("");
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Shots Fired", live.shotsFired],
        ["Hits / Misses", `${live.hits} / ${live.misses}`],
        ["Accuracy", `${live.accuracyPct}%`],
        ["Enemy Sunk", `${live.enemySunk}/5`],
        ["Own Sunk", `${live.ownSunk}/5`],
        ["Avg Shot RT", `${live.avgRtMs} ms`],
        ["Median RT", `${live.medianRtMs} ms`],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="bs-kpi"><div class="bs-kpi-name">${k}</div><div class="bs-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const wins = pastSessions.filter((s) => s.winner === "P").length;
      const winRate = n > 0 ? ((wins / n) * 100).toFixed(1) : "0.0";
      const totalShots = pastSessions.reduce((a, s) => a + (s.shotsFired || 0), 0);
      const totalHits = pastSessions.reduce((a, s) => a + (s.hits || 0), 0);
      const metaAcc = totalShots > 0 ? ((totalHits / totalShots) * 100).toFixed(1) : "0.0";
      const metaItems: [string, string | number][] = [
        ["Stored Matches", n],
        ["Win Rate", `${winRate}%`],
        ["Total Shots", totalShots],
        ["Total Hits", totalHits],
        ["Meta Accuracy", `${metaAcc}%`],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="bs-kpi"><div class="bs-kpi-name">${k}</div><div class="bs-kpi-value">${v}</div></div>`)
        .join("");

      let winSum = 0;
      const winPts: { label: string; y: number }[] = [];
      const accPts: { label: string; y: number }[] = [];
      const pacePts: { label: string; y: number }[] = [];
      pastSessions.forEach((s, i) => {
        const lbl = `M${i + 1}`;
        if (s.winner === "P") winSum += 1;
        winPts.push({ label: lbl, y: Number(((winSum / (i + 1)) * 100).toFixed(1)) });
        accPts.push({ label: lbl, y: s.accuracyPct || 0 });
        pacePts.push({ label: lbl, y: s.avgRtMs || 0 });
      });

      renderLineChart(chartWinEl, winPts, "var(--secondary)");
      renderLineChart(chartAccEl, accPts, "var(--dark)");
      renderLineChart(chartPaceEl, pacePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="9">No saved matches yet. Fire on Enemy Waters to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            const res = s.winner === "P" ? "Win" : s.winner === "E" ? "Loss" : "Active";
            return `<tr><td>${num}</td><td>${res}</td><td>${s.shotsFired}</td><td>${s.hits}</td><td>${s.accuracyPct}%</td><td>${s.enemySunk}/${s.ownSunk}</td><td>${s.avgRtMs}</td><td>${s.medianRtMs}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
    }

    const onEnemyClick = (e: Event) => {
      if (state.winner) return;
      const cell = (e.target as HTMLElement | null)?.closest("[data-r][data-c]") as HTMLElement | null;
      if (!cell) return;
      const r = parseInt(cell.getAttribute("data-r") || "-1", 10);
      const c = parseInt(cell.getAttribute("data-c") || "-1", 10);
      if (r < 0 || c < 0 || state.enemyShots[r][c] !== 0) return;

      const nowPerf = performance.now();
      const rt = Math.max(10, nowPerf - state.lastShotPerfMs);
      state.shotRtsMs.push(rt);
      state.lastShotPerfMs = nowPerf;
      state.shotsFired += 1;

      const ship = state.enemyShips.find((s) => s.cells.some(([sr, sc]) => sr === r && sc === c));
      if (ship) {
        ship.hits += 1;
        state.hits += 1;
        state.enemyShots[r][c] = 2;
        const sunk = markSunkIfNeeded(state.enemyShips, state.enemyShots);
        if (state.enemyShips.every((s) => s.hits >= s.cells.length)) {
          state.winner = "P";
          state.endTimeMs = Date.now();
          state.statusText = `Victory! You sank the enemy fleet in ${state.shotsFired} shots.`;
        } else {
          state.statusText = sunk
            ? `Direct hit! You sank the enemy ${sunk.name}.`
            : `Direct hit at (${r + 1}, ${c + 1})!`;
        }
      } else {
        state.misses += 1;
        state.enemyShots[r][c] = 1;
        state.statusText = `Miss at (${r + 1}, ${c + 1}).`;
      }

      if (!state.winner) {
        runAiShot();
      }

      upsertSession(Boolean(state.winner));
      renderBoards();
      renderTelemetry();
    };

    function setTelemetryVisible(open: boolean) {
      telemetryEl.hidden = !open;
      telemetryEl.toggleAttribute("hidden", !open);
      toggleTelBtn.setAttribute("aria-expanded", String(open));
      toggleTelBtn.textContent = open ? "Hide Telemetry" : "Show Telemetry";
      try {
        localStorage.setItem(PREF_KEY, open ? "1" : "0");
      } catch {}
      if (open) renderTelemetry();
    }

    let initialOpen = false;
    try {
      initialOpen = localStorage.getItem(PREF_KEY) === "1";
    } catch {}
    setTelemetryVisible(initialOpen);
    renderBoards();

    const onRandomize = () => {
      if (state.shotsFired > 0 || state.winner) return;
      state.ownShips = placeFleetRandomly();
      state.statusText = "Own fleet randomized.";
      renderBoards();
    };
    const onNewClick = () => {
      upsertSession(false);
      state = createMatch();
      renderBoards();
      renderTelemetry();
    };
    const onToggleTel = () => setTelemetryVisible(Boolean(telemetryEl.hidden));
    const onExportJson = () => {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          activeMatch: computeSummary(state, Date.now()),
          matches: pastSessions,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `battleship-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderBoards();
      renderTelemetry();
    };

    enemyBoardEl.addEventListener("click", onEnemyClick);
    randomizeBtn.addEventListener("click", onRandomize);
    newBtn.addEventListener("click", onNewClick);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      upsertSession(false);
      enemyBoardEl.removeEventListener("click", onEnemyClick);
      randomizeBtn.removeEventListener("click", onRandomize);
      newBtn.removeEventListener("click", onNewClick);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initBattleship);
  if (document.readyState !== "loading") initBattleship();
})();