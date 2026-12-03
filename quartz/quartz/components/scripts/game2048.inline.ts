(() => {
  const STORAGE_KEY = "manknotes_2048_sessions_v1";
  const PREF_KEY = "manknotes_2048_telemetry_open_v1";
  let activeCleanup: (() => void) | null = null;

  interface SessionSummary {
    id: string;
    startedAt: number;
    savedAt: number;
    completed: boolean;
    score: number;
    maxTile: number;
    moves: number;
    merges: number;
    avgMoveMs: number;
    medianMoveMs: number;
    minMoveMs: number;
    maxMoveMs: number;
    durationSec: number;
    ptsPerMove: number;
    emptyCells: number;
    smoothness: number;
    monotonicity: number;
  }

  interface GameState {
    id: string;
    board: number[][];
    score: number;
    moves: number;
    merges: number;
    moveDurationsMs: number[];
    startTimeMs: number;
    endTimeMs: number | null;
    lastDecisionPerfMs: number;
    gameOver: boolean;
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

  function emptyBoard(): number[][] {
    return [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
  }

  function cloneBoard(b: number[][]): number[][] {
    return b.map((row) => row.slice());
  }

  function getEmptyCells(board: number[][]): [number, number][] {
    const cells: [number, number][] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (board[r][c] === 0) cells.push([r, c]);
      }
    }
    return cells;
  }

  function spawnTile(board: number[][]): boolean {
    const empty = getEmptyCells(board);
    if (empty.length === 0) return false;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    board[r][c] = Math.random() < 0.9 ? 2 : 4;
    return true;
  }

  function operateRowLeft(row: number[]) {
    const filtered = row.filter((v) => v !== 0);
    const out: number[] = [];
    let gained = 0;
    let merges = 0;
    for (let i = 0; i < filtered.length; i++) {
      if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
        const mergedVal = filtered[i] * 2;
        out.push(mergedVal);
        gained += mergedVal;
        merges += 1;
        i += 1;
      } else {
        out.push(filtered[i]);
      }
    }
    while (out.length < 4) out.push(0);
    const changed = out.some((v, idx) => v !== row[idx]);
    return { row: out, gained, merges, changed };
  }

  function rotateCW(board: number[][]): number[][] {
    const next = emptyBoard();
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) next[c][3 - r] = board[r][c];
    }
    return next;
  }

  function rotateCCW(board: number[][]): number[][] {
    const next = emptyBoard();
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) next[3 - c][r] = board[r][c];
    }
    return next;
  }

  function applyMove(board: number[][], dir: number) {
    let working = cloneBoard(board);
    if (dir === 1) working = rotateCCW(working);
    else if (dir === 2) working = working.map((r) => r.slice().reverse());
    else if (dir === 3) working = rotateCW(working);

    let totalGained = 0;
    let totalMerges = 0;
    let anyChanged = false;

    const movedRows = working.map((row) => {
      const res = operateRowLeft(row);
      totalGained += res.gained;
      totalMerges += res.merges;
      if (res.changed) anyChanged = true;
      return res.row;
    });

    if (!anyChanged) return { changed: false, board, gained: 0, merges: 0 };

    let restored = movedRows;
    if (dir === 1) restored = rotateCW(restored);
    else if (dir === 2) restored = restored.map((r) => r.slice().reverse());
    else if (dir === 3) restored = rotateCCW(restored);

    return { changed: true, board: restored, gained: totalGained, merges: totalMerges };
  }

  function hasAnyMoves(board: number[][]): boolean {
    if (getEmptyCells(board).length > 0) return true;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = board[r][c];
        if (c + 1 < 4 && board[r][c + 1] === v) return true;
        if (r + 1 < 4 && board[r + 1][c] === v) return true;
      }
    }
    return false;
  }

  function getMaxTile(board: number[][]): number {
    let max = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (board[r][c] > max) max = board[r][c];
      }
    }
    return max;
  }

  function computeSmoothness(board: number[][]): number {
    let smoothness = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const v = board[r][c];
        if (!v) continue;
        const lv = Math.log2(v);
        if (c + 1 < 4 && board[r][c + 1]) smoothness -= Math.abs(lv - Math.log2(board[r][c + 1]));
        if (r + 1 < 4 && board[r + 1][c]) smoothness -= Math.abs(lv - Math.log2(board[r + 1][c]));
      }
    }
    return Number(smoothness.toFixed(2));
  }

  function computeMonotonicity(board: number[][]): number {
    let mono = 0;
    for (let r = 0; r < 4; r++) {
      let inc = 0;
      let dec = 0;
      for (let c = 0; c < 3; c++) {
        const a = board[r][c] ? Math.log2(board[r][c]) : 0;
        const b = board[r][c + 1] ? Math.log2(board[r][c + 1]) : 0;
        if (a > b) inc += b - a;
        else if (b > a) dec += a - b;
      }
      mono += Math.max(inc, dec);
    }
    for (let c = 0; c < 4; c++) {
      let inc = 0;
      let dec = 0;
      for (let r = 0; r < 3; r++) {
        const a = board[r][c] ? Math.log2(board[r][c]) : 0;
        const b = board[r + 1][c] ? Math.log2(board[r + 1][c]) : 0;
        if (a > b) inc += b - a;
        else if (b > a) dec += a - b;
      }
      mono += Math.max(inc, dec);
    }
    return Number(mono.toFixed(2));
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSessionSummary(state: GameState, nowTs: number): SessionSummary {
    const durations = state.moveDurationsMs;
    const moves = state.moves;
    const sumDur = durations.reduce((a, b) => a + b, 0);
    const avgMoveMs = moves > 0 ? sumDur / moves : 0;
    const medMoveMs = median(durations);
    const minMoveMs = durations.length ? Math.min(...durations) : 0;
    const maxMoveMs = durations.length ? Math.max(...durations) : 0;
    const endRef = state.endTimeMs ?? nowTs;
    const totalDurationMs = Math.max(0, endRef - state.startTimeMs);
    const ptsPerMove = moves > 0 ? state.score / moves : 0;
    return {
      id: state.id,
      startedAt: state.startTimeMs,
      savedAt: nowTs,
      completed: state.gameOver,
      score: state.score,
      maxTile: getMaxTile(state.board),
      moves,
      merges: state.merges,
      avgMoveMs: Math.round(avgMoveMs),
      medianMoveMs: Math.round(medMoveMs),
      minMoveMs: Math.round(minMoveMs),
      maxMoveMs: Math.round(maxMoveMs),
      durationSec: Number((totalDurationMs / 1000).toFixed(1)),
      ptsPerMove: Number(ptsPerMove.toFixed(2)),
      emptyCells: getEmptyCells(state.board).length,
      smoothness: computeSmoothness(state.board),
      monotonicity: computeMonotonicity(state.board),
    };
  }

  function renderLineChart(
    container: HTMLElement | null,
    points: { label: string; y: number }[],
    colorVar: string
  ) {
    if (!container) return;
    if (!points || points.length === 0) {
      container.innerHTML = `<div class="g2048-chart-empty">No session data yet</div>`;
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

  function initPage() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
    const root = document.getElementById("g2048-app");
    if (!root) return;

    const boardEl = document.getElementById("g2048-board")!;
    const scoreEl = document.getElementById("g2048-score")!;
    const bestEl = document.getElementById("g2048-best")!;
    const movesEl = document.getElementById("g2048-moves")!;
    const overlayEl = document.getElementById("g2048-overlay") as HTMLElement;
    const overlayTitleEl = document.getElementById("g2048-overlay-title")!;
    const overlaySummaryEl = document.getElementById("g2048-overlay-summary")!;
    const newGameBtn = document.getElementById("g2048-new-game")!;
    const restartBtn = document.getElementById("g2048-overlay-restart")!;
    const toggleTelBtn = document.getElementById("g2048-toggle-telemetry")!;
    const telemetrySection = document.getElementById("g2048-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("g2048-live-grid")!;
    const metaGridEl = document.getElementById("g2048-meta-grid")!;
    const sessionsTbody = document.getElementById("g2048-sessions-tbody")!;
    const exportBtn = document.getElementById("g2048-export-json")!;
    const clearBtn = document.getElementById("g2048-clear-data")!;
    const chartHighEl = document.getElementById("g2048-chart-high");
    const chartAvgEl = document.getElementById("g2048-chart-avg");
    const chartPaceEl = document.getElementById("g2048-chart-pace");

    let pastSessions = loadSessions();

    function createFreshState(): GameState {
      const b = emptyBoard();
      spawnTile(b);
      spawnTile(b);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        board: b,
        score: 0,
        moves: 0,
        merges: 0,
        moveDurationsMs: [],
        startTimeMs: Date.now(),
        endTimeMs: null,
        lastDecisionPerfMs: performance.now(),
        gameOver: false,
      };
    }

    let state = createFreshState();

    function getAllTimeBest(): number {
      const storedBest = pastSessions.reduce((m, s) => Math.max(m, s.score || 0), 0);
      return Math.max(storedBest, state.score);
    }

    function upsertCurrentSession(finalSave = false) {
      if (state.moves === 0 && !finalSave) return;
      const nowTs = Date.now();
      if (state.gameOver && !state.endTimeMs) state.endTimeMs = nowTs;
      const summary = computeSessionSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function renderBoard() {
      const tiles: string[] = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const val = state.board[r][c];
          const cls =
            val === 0
              ? "g2048-tile"
              : val <= 2048
                ? `g2048-tile g2048-tile-${val}`
                : "g2048-tile g2048-tile-super";
          tiles.push(`<div class="${cls}" role="gridcell">${val || ""}</div>`);
        }
      }
      boardEl.innerHTML = tiles.join("");
      scoreEl.textContent = String(state.score);
      bestEl.textContent = String(getAllTimeBest());
      movesEl.textContent = String(state.moves);
      if (state.gameOver) {
        overlayTitleEl.textContent = getMaxTile(state.board) >= 2048 ? "2048 Reached / Board Full" : "No Moves Left";
        overlaySummaryEl.textContent = `Score: ${state.score} / Moves: ${state.moves} / Max Tile: ${getMaxTile(state.board)}`;
        overlayEl.hidden = false;
      } else {
        overlayEl.hidden = true;
      }
    }

    function renderTelemetry() {
      if (telemetrySection.hidden) return;
      const live = computeSessionSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Active Moves", live.moves],
        ["Avg Time / Move", `${live.avgMoveMs} ms`],
        ["Median Move Time", `${live.medianMoveMs} ms`],
        ["Min / Max Move", `${live.minMoveMs} / ${live.maxMoveMs} ms`],
        ["Pts / Move", live.ptsPerMove],
        ["Total Merges", live.merges],
        ["Empty Cells", live.emptyCells],
        ["Smoothness", live.smoothness],
        ["Monotonicity", live.monotonicity],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="g2048-kpi"><div class="g2048-kpi-name">${k}</div><div class="g2048-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const totalMovesAll = pastSessions.reduce((a, s) => a + (s.moves || 0), 0);
      const totalWeightedMoveTime = pastSessions.reduce((a, s) => a + (s.avgMoveMs || 0) * (s.moves || 0), 0);
      const metaAvgMoveMs = totalMovesAll > 0 ? Math.round(totalWeightedMoveTime / totalMovesAll) : 0;
      const metaAvgScore = n > 0 ? Math.round(pastSessions.reduce((a, s) => a + (s.score || 0), 0) / n) : 0;
      const metaHighScore = n > 0 ? Math.max(...pastSessions.map((s) => s.score || 0)) : 0;
      const metaAvgMoves = n > 0 ? (totalMovesAll / n).toFixed(1) : "0.0";
      const metaTotalMerges = pastSessions.reduce((a, s) => a + (s.merges || 0), 0);
      const metaMaxTile = n > 0 ? Math.max(...pastSessions.map((s) => s.maxTile || 0)) : 0;

      const metaItems: [string, string | number][] = [
        ["Stored Sessions", n],
        ["Meta High Score", metaHighScore],
        ["Meta Avg Score", metaAvgScore],
        ["Meta Avg Moves", metaAvgMoves],
        ["Total Moves (All)", totalMovesAll],
        ["Meta Avg Time / Move", `${metaAvgMoveMs} ms`],
        ["Highest Tile Ever", metaMaxTile || 0],
        ["Total Merges (All)", metaTotalMerges],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="g2048-kpi"><div class="g2048-kpi-name">${k}</div><div class="g2048-kpi-value">${v}</div></div>`)
        .join("");

      let runningMax = -Infinity;
      let runningSum = 0;
      const highPoints: { label: string; y: number }[] = [];
      const avgPoints: { label: string; y: number }[] = [];
      const pacePoints: { label: string; y: number }[] = [];

      pastSessions.forEach((s, i) => {
        const label = `Session ${i + 1}`;
        runningMax = Math.max(runningMax, s.score || 0);
        runningSum += s.score || 0;
        highPoints.push({ label, y: runningMax });
        avgPoints.push({ label, y: Number((runningSum / (i + 1)).toFixed(1)) });
        pacePoints.push({ label, y: s.avgMoveMs || 0 });
      });

      renderLineChart(chartHighEl, highPoints, "var(--secondary)");
      renderLineChart(chartAvgEl, avgPoints, "var(--dark)");
      renderLineChart(chartPaceEl, pacePoints, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="10">No saved sessions yet. Play a few moves to record session telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, sessionNum: idx + 1 }))
          .reverse()
          .map(({ s, sessionNum }) => {
            const dt = new Date(s.savedAt || Date.now()).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            return `<tr><td>${sessionNum}</td><td>${dt}</td><td><strong>${s.score}</strong></td><td>${s.maxTile}</td><td>${s.moves}</td><td>${s.avgMoveMs}</td><td>${s.medianMoveMs}</td><td>${s.durationSec}</td><td>${s.ptsPerMove}</td><td>${s.merges}</td></tr>`;
          })
          .join("");
      }
    }

    function handleDirection(dir: number) {
      if (state.gameOver) return;
      const res = applyMove(state.board, dir);
      if (!res.changed) return;
      const nowPerf = performance.now();
      const elapsed = Math.max(1, nowPerf - state.lastDecisionPerfMs);
      state.lastDecisionPerfMs = nowPerf;
      state.moveDurationsMs.push(elapsed);
      state.moves += 1;
      state.score += res.gained;
      state.merges += res.merges;
      state.board = res.board;
      spawnTile(state.board);
      if (!hasAnyMoves(state.board)) {
        state.gameOver = true;
        state.endTimeMs = Date.now();
      }
      upsertCurrentSession(state.gameOver);
      renderBoard();
      renderTelemetry();
    }

    function startNewSession() {
      if (state.moves > 0) upsertCurrentSession(true);
      state = createFreshState();
      renderBoard();
      renderTelemetry();
    }

    function setTelemetryVisible(open: boolean) {
      telemetrySection.hidden = !open;
      telemetrySection.toggleAttribute("hidden", !open);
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

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      let dir: number | null = null;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") dir = 0;
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") dir = 1;
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") dir = 2;
      else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") dir = 3;
      if (dir !== null) {
        e.preventDefault();
        handleDirection(dir);
      }
    };

    let touchStartX = 0;
    let touchStartY = 0;
    const onTouchStart = (e: TouchEvent) => {
      if (!e.touches || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) handleDirection(dx > 0 ? 2 : 0);
      else handleDirection(dy > 0 ? 3 : 1);
    };
    const onToggleTel = () => setTelemetryVisible(Boolean(telemetrySection.hidden));
    const onExportJson = () => {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          activeSession: computeSessionSummary(state, Date.now()),
          sessions: pastSessions,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `2048-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearData = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderBoard();
      renderTelemetry();
    };

    window.addEventListener("keydown", onKeyDown);
    boardEl.addEventListener("touchstart", onTouchStart, { passive: true });
    boardEl.addEventListener("touchend", onTouchEnd, { passive: true });
    newGameBtn.addEventListener("click", startNewSession);
    restartBtn.addEventListener("click", startNewSession);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearData);

    activeCleanup = () => {
      if (state.moves > 0) upsertCurrentSession(false);
      window.removeEventListener("keydown", onKeyDown);
      boardEl.removeEventListener("touchstart", onTouchStart);
      boardEl.removeEventListener("touchend", onTouchEnd);
      newGameBtn.removeEventListener("click", startNewSession);
      restartBtn.removeEventListener("click", startNewSession);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearData);
    };
  }

  document.addEventListener("nav", initPage);
  if (document.readyState !== "loading") initPage();
})();