(() => {
  const STORAGE_KEY = "manknotes_akari_sessions_v1";
  const PREF_KEY = "manknotes_akari_telemetry_open_v1";
  let activeCleanup: (() => void) | null = null;

  // Legend: "." = white cell, "#" = black wall, "0"-"4" = numbered wall
  interface PuzzleDef {
    id: string;
    name: string;
    grid: string[];
  }

  const PUZZLES: PuzzleDef[] = [
    {
      id: "7x7-starter",
      name: "7x7 Starter Grid",
      grid: [
        "..#...0",
        ".#...#.",
        "...2...",
        "#..#..#",
        "...1...",
        ".#...#.",
        "1...#..",
      ],
    },
    {
      id: "7x7-cross",
      name: "7x7 Cross Corridor",
      grid: [
        "...#...",
        ".2...1.",
        "...#...",
        "#..2..#",
        "...#...",
        ".1...2.",
        "...#...",
      ],
    },
    {
      id: "9x9-classic",
      name: "9x9 Constraint Grid",
      grid: [
        "..#...#..",
        ".1.....2.",
        "#...#...#",
        "...2.1...",
        ".........",
        "...0.2...",
        "#...#...#",
        ".2.....1.",
        "..#...#..",
      ],
    },
  ];

  interface SessionSummary {
    id: string;
    puzzleId: string;
    puzzleName: string;
    startedAt: number;
    savedAt: number;
    solved: boolean;
    litCount: number;
    whiteCount: number;
    litPct: number;
    bulbCount: number;
    moves: number;
    placements: number;
    removals: number;
    conflicts: number;
    unmetClues: number;
    avgMoveMs: number;
    medianMoveMs: number;
    minMoveMs: number;
    maxMoveMs: number;
    durationSec: number;
  }

  interface AkariState {
    id: string;
    puzzle: PuzzleDef;
    bulbs: boolean[][];
    moves: number;
    placements: number;
    removals: number;
    moveDurationsMs: number[];
    startTimeMs: number;
    endTimeMs: number | null;
    lastDecisionPerfMs: number;
    solved: boolean;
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

  function isWall(ch: string): boolean {
    return ch === "#" || (ch >= "0" && ch <= "4");
  }

  function clueTarget(ch: string): number | null {
    if (ch >= "0" && ch <= "4") return parseInt(ch, 10);
    return null;
  }

  function createBulbsGrid(puzzle: PuzzleDef): boolean[][] {
    const rows = puzzle.grid.length;
    const cols = puzzle.grid[0].length;
    const out: boolean[][] = [];
    for (let r = 0; r < rows; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < cols; c++) row.push(false);
      out.push(row);
    }
    return out;
  }

  function analyzeBoard(puzzle: PuzzleDef, bulbs: boolean[][]) {
    const rows = puzzle.grid.length;
    const cols = puzzle.grid[0].length;
    const lit: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
    const conflictingBulb: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));

    let whiteCount = 0;
    let bulbCount = 0;
    const dirs: [number, number][] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = puzzle.grid[r][c];
        if (!isWall(ch)) {
          whiteCount += 1;
        }
        if (bulbs[r][c]) {
          bulbCount += 1;
          lit[r][c] = true;
          for (const [dr, dc] of dirs) {
            let nr = r + dr;
            let nc = c + dc;
            while (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
              const nch = puzzle.grid[nr][nc];
              if (isWall(nch)) break;
              lit[nr][nc] = true;
              if (bulbs[nr][nc]) {
                conflictingBulb[r][c] = true;
                conflictingBulb[nr][nc] = true;
              }
              nr += dr;
              nc += dc;
            }
          }
        }
      }
    }

    let litCount = 0;
    let conflictCells = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!isWall(puzzle.grid[r][c]) && lit[r][c]) litCount += 1;
        if (conflictingBulb[r][c]) conflictCells += 1;
      }
    }

    const clueStatus: Record<string, { target: number; adj: number; ok: boolean }> = {};
    let unmetClues = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const target = clueTarget(puzzle.grid[r][c]);
        if (target !== null) {
          let adj = 0;
          for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && bulbs[nr][nc]) {
              adj += 1;
            }
          }
          const ok = adj === target;
          if (!ok) unmetClues += 1;
          clueStatus[`${r},${c}`] = { target, adj, ok };
        }
      }
    }

    const solved =
      whiteCount > 0 &&
      litCount === whiteCount &&
      conflictCells === 0 &&
      unmetClues === 0 &&
      bulbCount > 0;

    return {
      rows,
      cols,
      lit,
      conflictingBulb,
      clueStatus,
      whiteCount,
      litCount,
      bulbCount,
      conflictCells,
      unmetClues,
      solved,
    };
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(state: AkariState, nowTs: number): SessionSummary {
    const info = analyzeBoard(state.puzzle, state.bulbs);
    const durations = state.moveDurationsMs;
    const moves = state.moves;
    const sumDur = durations.reduce((a, b) => a + b, 0);
    const avgMoveMs = moves > 0 ? sumDur / moves : 0;
    const medMoveMs = median(durations);
    const minMoveMs = durations.length ? Math.min(...durations) : 0;
    const maxMoveMs = durations.length ? Math.max(...durations) : 0;
    const endRef = state.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - state.startTimeMs) / 1000).toFixed(1));
    const litPct = info.whiteCount > 0 ? Number(((info.litCount / info.whiteCount) * 100).toFixed(1)) : 0;

    return {
      id: state.id,
      puzzleId: state.puzzle.id,
      puzzleName: state.puzzle.name,
      startedAt: state.startTimeMs,
      savedAt: nowTs,
      solved: info.solved,
      litCount: info.litCount,
      whiteCount: info.whiteCount,
      litPct,
      bulbCount: info.bulbCount,
      moves,
      placements: state.placements,
      removals: state.removals,
      conflicts: info.conflictCells,
      unmetClues: info.unmetClues,
      avgMoveMs: Math.round(avgMoveMs),
      medianMoveMs: Math.round(medMoveMs),
      minMoveMs: Math.round(minMoveMs),
      maxMoveMs: Math.round(maxMoveMs),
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
      container.innerHTML = `<div class="akari-chart-empty">No session data yet</div>`;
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
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(maxY)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(minY)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">S1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">S${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initAkari() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("akari-app");
    if (!root) return;

    const litEl = document.getElementById("akari-lit")!;
    const bulbsEl = document.getElementById("akari-bulbs")!;
    const movesEl = document.getElementById("akari-moves")!;
    const conflictsEl = document.getElementById("akari-conflicts")!;
    const selectEl = document.getElementById("akari-puzzle-select") as HTMLSelectElement;
    const newBtn = document.getElementById("akari-new-session")!;
    const toggleTelBtn = document.getElementById("akari-toggle-telemetry")!;
    const boardEl = document.getElementById("akari-board")!;
    const winBannerEl = document.getElementById("akari-win-banner") as HTMLElement;
    const telemetryEl = document.getElementById("akari-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("akari-live-grid")!;
    const metaGridEl = document.getElementById("akari-meta-grid")!;
    const sessionsTbody = document.getElementById("akari-sessions-tbody")!;
    const exportBtn = document.getElementById("akari-export-json")!;
    const clearBtn = document.getElementById("akari-clear-history")!;
    const chartLitEl = document.getElementById("akari-chart-lit");
    const chartMovesEl = document.getElementById("akari-chart-moves");
    const chartPaceEl = document.getElementById("akari-chart-pace");

    selectEl.innerHTML = PUZZLES.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");

    let pastSessions = loadSessions();

    function createSession(puzzle: PuzzleDef): AkariState {
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        puzzle,
        bulbs: createBulbsGrid(puzzle),
        moves: 0,
        placements: 0,
        removals: 0,
        moveDurationsMs: [],
        startTimeMs: Date.now(),
        endTimeMs: null,
        lastDecisionPerfMs: performance.now(),
        solved: false,
      };
    }

    let state = createSession(PUZZLES[0]);
    selectEl.value = state.puzzle.id;

    function upsertSession(finalSave = false) {
      if (state.moves === 0 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function renderBoard() {
      const info = analyzeBoard(state.puzzle, state.bulbs);
      state.solved = info.solved;
      if (info.solved && !state.endTimeMs) {
        state.endTimeMs = Date.now();
      }

      boardEl.style.gridTemplateColumns = `repeat(${info.cols}, 1fr)`;
      boardEl.style.gridTemplateRows = `repeat(${info.rows}, 1fr)`;

      const cells: string[] = [];
      for (let r = 0; r < info.rows; r++) {
        for (let c = 0; c < info.cols; c++) {
          const ch = state.puzzle.grid[r][c];
          if (isWall(ch)) {
            const clue = info.clueStatus[`${r},${c}`];
            let wallCls = "akari-cell akari-cell-wall";
            if (clue) {
              wallCls += clue.ok ? " akari-cell-clue-ok" : " akari-cell-clue-bad";
            }
            const label = clue ? String(clue.target) : "";
            cells.push(`<div class="${wallCls}" role="gridcell" data-r="${r}" data-c="${c}">${label}</div>`);
          } else {
            const hasBulb = state.bulbs[r][c];
            const isLit = info.lit[r][c];
            const isConf = info.conflictingBulb[r][c];
            let cls = "akari-cell akari-cell-empty";
            if (isConf) cls = "akari-cell akari-cell-conflict";
            else if (isLit) cls = "akari-cell akari-cell-lit";
            const glyph = hasBulb ? "💡" : "";
            cells.push(`<div class="${cls}" role="gridcell" data-r="${r}" data-c="${c}">${glyph}</div>`);
          }
        }
      }

      boardEl.innerHTML = cells.join("");
      litEl.textContent = `${info.litCount}/${info.whiteCount}`;
      bulbsEl.textContent = String(info.bulbCount);
      movesEl.textContent = String(state.moves);
      conflictsEl.textContent = String(info.conflictCells);
      winBannerEl.hidden = !info.solved;
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;

      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Active Moves", live.moves],
        ["Bulbs Placed / Removed", `${live.placements} / ${live.removals}`],
        ["Avg Time / Move", `${live.avgMoveMs} ms`],
        ["Median Move Time", `${live.medianMoveMs} ms`],
        ["Min / Max Move", `${live.minMoveMs} / ${live.maxMoveMs} ms`],
        ["Lit Ratio", `${live.litPct}%`],
        ["Bulb Conflicts", live.conflicts],
        ["Unmet Clues", live.unmetClues],
        ["Elapsed Time", `${live.durationSec} s`],
      ];

      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="akari-kpi"><div class="akari-kpi-name">${k}</div><div class="akari-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const totalMovesAll = pastSessions.reduce((a, s) => a + (s.moves || 0), 0);
      const totalWeightedMoveTime = pastSessions.reduce((a, s) => a + (s.avgMoveMs || 0) * (s.moves || 0), 0);
      const metaAvgMoveMs = totalMovesAll > 0 ? Math.round(totalWeightedMoveTime / totalMovesAll) : 0;
      const metaAvgMoves = n > 0 ? (totalMovesAll / n).toFixed(1) : "0.0";
      const metaAvgLitPct = n > 0 ? (pastSessions.reduce((a, s) => a + (s.litPct || 0), 0) / n).toFixed(1) : "0.0";
      const solvedCount = pastSessions.filter((s) => s.solved).length;
      const totalConflictsAll = pastSessions.reduce((a, s) => a + (s.conflicts || 0), 0);

      const metaItems: [string, string | number][] = [
        ["Stored Sessions", n],
        ["Puzzles Solved", `${solvedCount}/${n}`],
        ["Meta Avg Moves", metaAvgMoves],
        ["Total Moves (All)", totalMovesAll],
        ["Meta Avg Time / Move", `${metaAvgMoveMs} ms`],
        ["Meta Avg Lit %", `${metaAvgLitPct}%`],
        ["Total Bulb Conflicts", totalConflictsAll],
      ];

      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="akari-kpi"><div class="akari-kpi-name">${k}</div><div class="akari-kpi-value">${v}</div></div>`)
        .join("");

      const litPoints = pastSessions.map((s, i) => ({ label: `S${i + 1}`, y: s.litPct || 0 }));
      const movePoints = pastSessions.map((s, i) => ({ label: `S${i + 1}`, y: s.moves || 0 }));
      const pacePoints = pastSessions.map((s, i) => ({ label: `S${i + 1}`, y: s.avgMoveMs || 0 }));

      renderLineChart(chartLitEl, litPoints, "var(--secondary)");
      renderLineChart(chartMovesEl, movePoints, "var(--dark)");
      renderLineChart(chartPaceEl, pacePoints, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="10">No saved sessions yet. Toggle bulbs to record session telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            const status = s.solved ? "Solved" : "In Progress";
            return `<tr><td>${num}</td><td>${s.puzzleName}</td><td>${status}</td><td>${s.litPct}%</td><td>${s.moves}</td><td>${s.avgMoveMs}</td><td>${s.medianMoveMs}</td><td>${s.bulbCount}</td><td>${s.conflicts}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
    }

    function handleCellClick(e: Event) {
      const target = e.target as HTMLElement | null;
      const cell = target ? (target.closest("[data-r][data-c]") as HTMLElement | null) : null;
      if (!cell) return;
      const r = parseInt(cell.getAttribute("data-r") || "-1", 10);
      const c = parseInt(cell.getAttribute("data-c") || "-1", 10);
      if (r < 0 || c < 0) return;
      if (isWall(state.puzzle.grid[r][c])) return;

      const nowPerf = performance.now();
      const elapsed = Math.max(1, nowPerf - state.lastDecisionPerfMs);
      state.lastDecisionPerfMs = nowPerf;
      state.moveDurationsMs.push(elapsed);
      state.moves += 1;

      if (state.bulbs[r][c]) {
        state.bulbs[r][c] = false;
        state.removals += 1;
      } else {
        state.bulbs[r][c] = true;
        state.placements += 1;
      }

      const info = analyzeBoard(state.puzzle, state.bulbs);
      if (info.solved && !state.endTimeMs) {
        state.endTimeMs = Date.now();
      }

      upsertSession(info.solved);
      renderBoard();
      renderTelemetry();
    }

    function resetOrStartPuzzle(puzzleId: string) {
      if (state.moves > 0) upsertSession(true);
      const nextPuzzle = PUZZLES.find((p) => p.id === puzzleId) || PUZZLES[0];
      state = createSession(nextPuzzle);
      selectEl.value = state.puzzle.id;
      renderBoard();
      renderTelemetry();
    }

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
    renderBoard();

    const onSelectChange = () => resetOrStartPuzzle(selectEl.value);
    const onNewClick = () => resetOrStartPuzzle(selectEl.value);
    const onToggleTel = () => setTelemetryVisible(Boolean(telemetryEl.hidden));
    const onExportJson = () => {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          activeSession: computeSummary(state, Date.now()),
          sessions: pastSessions,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `akari-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderBoard();
      renderTelemetry();
    };

    boardEl.addEventListener("click", handleCellClick);
    selectEl.addEventListener("change", onSelectChange);
    newBtn.addEventListener("click", onNewClick);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      if (state.moves > 0) upsertSession(false);
      boardEl.removeEventListener("click", handleCellClick);
      selectEl.removeEventListener("change", onSelectChange);
      newBtn.removeEventListener("click", onNewClick);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initAkari);
  if (document.readyState !== "loading") initAkari();
})();