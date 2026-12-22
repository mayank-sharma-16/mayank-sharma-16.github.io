(() => {
  const STORAGE_KEY = "manknotes_backgammon_sessions_v1";
  const PREF_KEY = "manknotes_backgammon_telemetry_open_v1";
  let activeCleanup: (() => void) | null = null;

  type Player = "W" | "B";

  interface MoveOption {
    from: number; // -1 = bar
    to: number;   // 25 = bear off
    die: number;
  }

  interface SessionSummary {
    id: string;
    startedAt: number;
    savedAt: number;
    winner: Player | null;
    borneWhite: number;
    borneBlack: number;
    moves: number;
    doublesRolled: number;
    hitsMade: number;
    capturedWhite: number;
    avgRtMs: number;
    medianRtMs: number;
    minRtMs: number;
    maxRtMs: number;
    durationSec: number;
  }

  interface BackgammonState {
    id: string;
    // points[0] unused; points[1..24]: positive = White count, negative = Black count
    points: number[];
    barWhite: number;
    barBlack: number;
    borneWhite: number;
    borneBlack: number;
    turn: Player;
    dice: number[];
    selectedFrom: number | null;
    moves: number;
    doublesRolled: number;
    hitsMade: number;
    capturedWhite: number;
    decisionRtsMs: number[];
    rollPerfMs: number;
    winner: Player | null;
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

  function createInitialPoints(): number[] {
    const pts = Array(25).fill(0);
    pts[24] = 2;
    pts[13] = 5;
    pts[8] = 3;
    pts[6] = 5;
    pts[1] = -2;
    pts[12] = -5;
    pts[17] = -3;
    pts[19] = -5;
    return pts;
  }

  function canBearOff(points: number[], barCount: number, player: Player): boolean {
    if (barCount > 0) return false;
    if (player === "W") {
      for (let i = 7; i <= 24; i++) {
        if (points[i] > 0) return false;
      }
      return true;
    } else {
      for (let i = 1; i <= 18; i++) {
        if (points[i] < 0) return false;
      }
      return true;
    }
  }

  function hasCheckerBehindHome(points: number[], from: number, player: Player): boolean {
    if (player === "W") {
      for (let i = from + 1; i <= 6; i++) {
        if (points[i] > 0) return true;
      }
      return false;
    } else {
      for (let i = 19; i < from; i++) {
        if (points[i] < 0) return true;
      }
      return false;
    }
  }

  function getLegalMoves(st: BackgammonState, player: Player): MoveOption[] {
    if (st.dice.length === 0 || st.winner) return [];
    const uniqueDice = Array.from(new Set(st.dice));
    const options: MoveOption[] = [];
    const bar = player === "W" ? st.barWhite : st.barBlack;

    if (bar > 0) {
      for (const d of uniqueDice) {
        const dest = player === "W" ? 25 - d : d;
        const occ = st.points[dest];
        const blocked = player === "W" ? occ <= -2 : occ >= 2;
        if (!blocked) {
          options.push({ from: -1, to: dest, die: d });
        }
      }
      return options;
    }

    const allowBearOff = canBearOff(st.points, bar, player);

    for (let pt = 1; pt <= 24; pt++) {
      const owns = player === "W" ? st.points[pt] > 0 : st.points[pt] < 0;
      if (!owns) continue;

      for (const d of uniqueDice) {
        const dest = player === "W" ? pt - d : pt + d;
        if (player === "W" && dest === 0) {
          if (allowBearOff) options.push({ from: pt, to: 25, die: d });
        } else if (player === "W" && dest < 0) {
          if (allowBearOff && !hasCheckerBehindHome(st.points, pt, "W")) {
            options.push({ from: pt, to: 25, die: d });
          }
        } else if (player === "B" && dest === 25) {
          if (allowBearOff) options.push({ from: pt, to: 25, die: d });
        } else if (player === "B" && dest > 25) {
          if (allowBearOff && !hasCheckerBehindHome(st.points, pt, "B")) {
            options.push({ from: pt, to: 25, die: d });
          }
        } else if (dest >= 1 && dest <= 24) {
          const occ = st.points[dest];
          const blocked = player === "W" ? occ <= -2 : occ >= 2;
          if (!blocked) {
            options.push({ from: pt, to: dest, die: d });
          }
        }
      }
    }

    return options;
  }

  function applyMove(st: BackgammonState, move: MoveOption, player: Player) {
    const idx = st.dice.indexOf(move.die);
    if (idx >= 0) st.dice.splice(idx, 1);

    if (move.from === -1) {
      if (player === "W") st.barWhite -= 1;
      else st.barBlack -= 1;
    } else {
      st.points[move.from] += player === "W" ? -1 : 1;
    }

    if (move.to === 25) {
      if (player === "W") st.borneWhite += 1;
      else st.borneBlack += 1;
    } else {
      const occ = st.points[move.to];
      if (player === "W" && occ === -1) {
        st.points[move.to] = 0;
        st.barBlack += 1;
        st.hitsMade += 1;
      } else if (player === "B" && occ === 1) {
        st.points[move.to] = 0;
        st.barWhite += 1;
        st.capturedWhite += 1;
      }
      st.points[move.to] += player === "W" ? 1 : -1;
    }

    if (player === "W") st.moves += 1;
    st.selectedFrom = null;

    if (st.borneWhite >= 15) {
      st.winner = "W";
      st.endTimeMs = Date.now();
      st.statusText = "White wins! All 15 checkers borne off.";
    } else if (st.borneBlack >= 15) {
      st.winner = "B";
      st.endTimeMs = Date.now();
      st.statusText = "Black wins! AI bore off all 15 checkers.";
    }
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(st: BackgammonState, nowTs: number): SessionSummary {
    const rts = st.decisionRtsMs;
    const count = rts.length;
    const avgRtMs = count > 0 ? Math.round(rts.reduce((a, b) => a + b, 0) / count) : 0;
    const medianRtMs = Math.round(median(rts));
    const minRtMs = count > 0 ? Math.round(Math.min(...rts)) : 0;
    const maxRtMs = count > 0 ? Math.round(Math.max(...rts)) : 0;
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));

    return {
      id: st.id,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      winner: st.winner,
      borneWhite: st.borneWhite,
      borneBlack: st.borneBlack,
      moves: st.moves,
      doublesRolled: st.doublesRolled,
      hitsMade: st.hitsMade,
      capturedWhite: st.capturedWhite,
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
      container.innerHTML = `<div class="bg-chart-empty">No match data yet</div>`;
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

  function initBackgammon() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("bg-app");
    if (!root) return;

    const turnEl = document.getElementById("bg-turn")!;
    const diceEl = document.getElementById("bg-dice")!;
    const borneEl = document.getElementById("bg-borne")!;
    const movesEl = document.getElementById("bg-moves")!;
    const statusEl = document.getElementById("bg-status")!;
    const boardEl = document.getElementById("bg-board")!;
    const barWhiteEl = document.getElementById("bg-bar-white")!;
    const barBlackEl = document.getElementById("bg-bar-black")!;
    const rollBtn = document.getElementById("bg-roll-btn") as HTMLButtonElement;
    const bearBtn = document.getElementById("bg-bear-btn") as HTMLButtonElement;
    const newBtn = document.getElementById("bg-new-session")!;
    const toggleTelBtn = document.getElementById("bg-toggle-telemetry")!;
    const telemetryEl = document.getElementById("bg-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("bg-live-grid")!;
    const metaGridEl = document.getElementById("bg-meta-grid")!;
    const sessionsTbody = document.getElementById("bg-sessions-tbody")!;
    const exportBtn = document.getElementById("bg-export-json")!;
    const clearBtn = document.getElementById("bg-clear-history")!;
    const chartWinEl = document.getElementById("bg-chart-win");
    const chartBorneEl = document.getElementById("bg-chart-borne");
    const chartPaceEl = document.getElementById("bg-chart-pace");

    let pastSessions = loadSessions();

    function createMatch(): BackgammonState {
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        points: createInitialPoints(),
        barWhite: 0,
        barBlack: 0,
        borneWhite: 0,
        borneBlack: 0,
        turn: "W",
        dice: [],
        selectedFrom: null,
        moves: 0,
        doublesRolled: 0,
        hitsMade: 0,
        capturedWhite: 0,
        decisionRtsMs: [],
        rollPerfMs: performance.now(),
        winner: null,
        startTimeMs: Date.now(),
        endTimeMs: null,
        statusText: "Click Roll Dice to begin your turn.",
      };
    }

    let state = createMatch();

    function upsertSession(finalSave = false) {
      if (state.moves === 0 && !state.winner && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function rollPair(): number[] {
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      if (d1 === d2) {
        if (state.turn === "W") state.doublesRolled += 1;
        return [d1, d1, d1, d1];
      }
      return [d1, d2];
    }

    function runAiTurn() {
      if (state.winner) return;
      state.turn = "B";
      state.dice = rollPair();
      let safety = 0;

      while (!state.winner && state.dice.length > 0 && safety < 8) {
        safety += 1;
        const legal = getLegalMoves(state, "B");
        if (legal.length === 0) break;

        // Heuristic AI: prefer hitting a blot, then bearing off, then advancing farthest
        legal.sort((a, b) => {
          const scoreMove = (m: MoveOption) => {
            let s = 0;
            if (m.to === 25) s += 80;
            if (m.to >= 1 && m.to <= 24 && state.points[m.to] === 1) s += 60;
            if (m.from === -1) s += 50;
            s += m.to;
            return s;
          };
          return scoreMove(b) - scoreMove(a);
        });

        applyMove(state, legal[0], "B");
      }

      if (!state.winner) {
        state.turn = "W";
        state.dice = [];
        state.selectedFrom = null;
        state.statusText = "AI finished. Click Roll Dice for your turn.";
      }
      upsertSession(Boolean(state.winner));
    }

    function render() {
      const legal = state.turn === "W" && !state.winner ? getLegalMoves(state, "W") : [];
      const movableFromSet = new Set(legal.map((m) => m.from));
      const targetToSet = new Set(
        state.selectedFrom !== null
          ? legal.filter((m) => m.from === state.selectedFrom).map((m) => m.to)
          : []
      );

      turnEl.textContent = state.winner ? (state.winner === "W" ? "White Won" : "Black Won") : state.turn === "W" ? "White" : "Black";
      diceEl.textContent = state.dice.length ? state.dice.join(", ") : "—";
      borneEl.textContent = `${state.borneWhite}/${state.borneBlack}`;
      movesEl.textContent = String(state.moves);
      statusEl.textContent = state.statusText;

      rollBtn.disabled = Boolean(state.winner) || state.turn !== "W" || state.dice.length > 0;
      bearBtn.disabled = !targetToSet.has(25);

      barWhiteEl.textContent = `Bar White: ${state.barWhite}`;
      barBlackEl.textContent = `Bar Black: ${state.barBlack}`;
      barWhiteEl.classList.toggle("bg-point-movable", movableFromSet.has(-1));
      barWhiteEl.classList.toggle("bg-point-selected", state.selectedFrom === -1);

      // Top row: 13..24; Bottom row: 12..1
      const order: number[] = [];
      for (let p = 13; p <= 24; p++) order.push(p);
      for (let p = 12; p >= 1; p--) order.push(p);

      const html: string[] = [];
      order.forEach((pt, idx) => {
        const isTop = idx < 12;
        const count = state.points[pt];
        const isMovable = movableFromSet.has(pt);
        const isSelected = state.selectedFrom === pt;
        const isTarget = targetToSet.has(pt);

        const cls = [
          "bg-point",
          isTop ? "bg-point-top" : "bg-point-bot",
          pt % 2 === 0 ? "bg-point-dark" : "bg-point-light",
          isMovable ? "bg-point-movable" : "",
          isSelected ? "bg-point-selected" : "",
          isTarget ? "bg-point-target" : "",
        ]
          .filter(Boolean)
          .join(" ");

        const checkerHtml =
          count !== 0
            ? `<div class="bg-checker-badge ${count > 0 ? "bg-checker-w" : "bg-checker-b"}">${count > 0 ? "W" : "B"}${Math.abs(count) > 1 ? Math.abs(count) : ""}</div>`
            : "";

        html.push(
          `<div class="${cls}" role="gridcell" data-pt="${pt}"><span class="bg-point-idx">${pt}</span>${checkerHtml}</div>`
        );
      });

      boardEl.innerHTML = html.join("");
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["White Moves", live.moves],
        ["Borne Off (W/B)", `${live.borneWhite} / ${live.borneBlack}`],
        ["Doubles Rolled", live.doublesRolled],
        ["Hits Made", live.hitsMade],
        ["Captured White", live.capturedWhite],
        ["Avg RT", `${live.avgRtMs} ms`],
        ["Median RT", `${live.medianRtMs} ms`],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="bg-kpi"><div class="bg-kpi-name">${k}</div><div class="bg-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const wins = pastSessions.filter((s) => s.winner === "W").length;
      const winRate = n > 0 ? ((wins / n) * 100).toFixed(1) : "0.0";
      const totalMovesAll = pastSessions.reduce((a, s) => a + (s.moves || 0), 0);
      const totalBorneAll = pastSessions.reduce((a, s) => a + (s.borneWhite || 0), 0);
      const totalHitsAll = pastSessions.reduce((a, s) => a + (s.hitsMade || 0), 0);
      const metaItems: [string, string | number][] = [
        ["Stored Matches", n],
        ["White Win Rate", `${winRate}%`],
        ["Total Moves", totalMovesAll],
        ["Total Borne Off", totalBorneAll],
        ["Total Hits Made", totalHitsAll],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="bg-kpi"><div class="bg-kpi-name">${k}</div><div class="bg-kpi-value">${v}</div></div>`)
        .join("");

      let winSum = 0;
      const winPts: { label: string; y: number }[] = [];
      const bornePts: { label: string; y: number }[] = [];
      const pacePts: { label: string; y: number }[] = [];
      pastSessions.forEach((s, i) => {
        const lbl = `M${i + 1}`;
        if (s.winner === "W") winSum += 1;
        winPts.push({ label: lbl, y: Number(((winSum / (i + 1)) * 100).toFixed(1)) });
        bornePts.push({ label: lbl, y: s.borneWhite || 0 });
        pacePts.push({ label: lbl, y: s.avgRtMs || 0 });
      });

      renderLineChart(chartWinEl, winPts, "var(--secondary)");
      renderLineChart(chartBorneEl, bornePts, "var(--dark)");
      renderLineChart(chartPaceEl, pacePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="10">No saved matches yet. Roll and move to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            const res = s.winner === "W" ? "Win" : s.winner === "B" ? "Loss" : "Active";
            return `<tr><td>${num}</td><td>${res}</td><td>${s.borneWhite}/15</td><td>${s.moves}</td><td>${s.doublesRolled}</td><td>${s.hitsMade}</td><td>${s.avgRtMs}</td><td>${s.medianRtMs}</td><td>${s.capturedWhite}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
    }

    function executeWhiteMove(move: MoveOption) {
      const rt = Math.max(10, performance.now() - state.rollPerfMs);
      state.decisionRtsMs.push(rt);
      state.rollPerfMs = performance.now();

      applyMove(state, move, "W");

      if (!state.winner) {
        const remaining = getLegalMoves(state, "W");
        if (state.dice.length === 0 || remaining.length === 0) {
          runAiTurn();
        } else {
          state.statusText = `Remaining dice: ${state.dice.join(", ")}. Choose your next move.`;
        }
      }
      upsertSession(Boolean(state.winner));
      render();
      renderTelemetry();
    }

    const onRoll = () => {
      if (state.winner || state.turn !== "W" || state.dice.length > 0) return;
      state.dice = rollPair();
      state.rollPerfMs = performance.now();
      const legal = getLegalMoves(state, "W");
      if (legal.length === 0) {
        state.statusText = `Rolled ${state.dice.join(", ")} — no legal moves. AI turn...`;
        render();
        runAiTurn();
        render();
        renderTelemetry();
      } else {
        state.statusText = `Rolled ${state.dice.join(", ")}. Select a highlighted checker.`;
        render();
      }
    };

    const onBoardClick = (e: Event) => {
      if (state.winner || state.turn !== "W" || state.dice.length === 0) return;
      const target = (e.target as HTMLElement | null)?.closest("[data-pt]") as HTMLElement | null;
      if (!target) return;
      const pt = parseInt(target.getAttribute("data-pt") || "-1", 10);
      if (pt < 1 || pt > 24) return;

      const legal = getLegalMoves(state, "W");
      if (state.selectedFrom !== null) {
        const match = legal.find((m) => m.from === state.selectedFrom && m.to === pt);
        if (match) {
          executeWhiteMove(match);
          return;
        }
      }
      if (legal.some((m) => m.from === pt)) {
        state.selectedFrom = state.selectedFrom === pt ? null : pt;
        render();
      }
    };

    const onBarWhiteClick = () => {
      if (state.winner || state.turn !== "W" || state.barWhite <= 0) return;
      const legal = getLegalMoves(state, "W");
      if (legal.some((m) => m.from === -1)) {
        state.selectedFrom = state.selectedFrom === -1 ? null : -1;
        render();
      }
    };

    const onBearOffClick = () => {
      if (state.selectedFrom === null) return;
      const legal = getLegalMoves(state, "W");
      const match = legal.find((m) => m.from === state.selectedFrom && m.to === 25);
      if (match) executeWhiteMove(match);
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
    render();

    const onNewClick = () => {
      upsertSession(false);
      state = createMatch();
      render();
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
      a.download = `backgammon-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      render();
      renderTelemetry();
    };

    rollBtn.addEventListener("click", onRoll);
    boardEl.addEventListener("click", onBoardClick);
    barWhiteEl.addEventListener("click", onBarWhiteClick);
    bearBtn.addEventListener("click", onBearOffClick);
    newBtn.addEventListener("click", onNewClick);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      upsertSession(false);
      rollBtn.removeEventListener("click", onRoll);
      boardEl.removeEventListener("click", onBoardClick);
      barWhiteEl.removeEventListener("click", onBarWhiteClick);
      bearBtn.removeEventListener("click", onBearOffClick);
      newBtn.removeEventListener("click", onNewClick);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initBackgammon);
  if (document.readyState !== "loading") initBackgammon();
})();