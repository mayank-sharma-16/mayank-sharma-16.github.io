(() => {
  const STORAGE_KEY = "manknotes_block_stacker_sessions_v1";
  const PREF_KEY = "manknotes_block_stacker_telemetry_open_v1";
  const COLS = 10;
  const ROWS = 20;
  const CELL = 30;

  let activeCleanup: (() => void) | null = null;

  type PieceKey = "I" | "J" | "L" | "O" | "S" | "T" | "Z";

  const SHAPES: Record<PieceKey, number[][][]> = {
    I: [
      [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
      [[0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0]],
      [[0, 0, 0, 0], [0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0]],
      [[0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]],
    ],
    J: [
      [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
      [[0, 1, 1], [0, 1, 0], [0, 1, 0]],
      [[0, 0, 0], [1, 1, 1], [0, 0, 1]],
      [[0, 1, 0], [0, 1, 0], [1, 1, 0]],
    ],
    L: [
      [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
      [[0, 1, 0], [0, 1, 0], [0, 1, 1]],
      [[0, 0, 0], [1, 1, 1], [1, 0, 0]],
      [[1, 1, 0], [0, 1, 0], [0, 1, 0]],
    ],
    O: [
      [[1, 1], [1, 1]],
      [[1, 1], [1, 1]],
      [[1, 1], [1, 1]],
      [[1, 1], [1, 1]],
    ],
    S: [
      [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
      [[0, 1, 0], [0, 1, 1], [0, 0, 1]],
      [[0, 0, 0], [0, 1, 1], [1, 1, 0]],
      [[1, 0, 0], [1, 1, 0], [0, 1, 0]],
    ],
    T: [
      [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
      [[0, 1, 0], [0, 1, 1], [0, 1, 0]],
      [[0, 0, 0], [1, 1, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 1, 0], [0, 1, 0]],
    ],
    Z: [
      [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
      [[0, 0, 1], [0, 1, 1], [0, 1, 0]],
      [[0, 0, 0], [1, 1, 0], [0, 1, 1]],
      [[0, 1, 0], [1, 1, 0], [1, 0, 0]],
    ],
  };

  const COLORS: Record<PieceKey, string> = {
    I: "#22d3ee",
    J: "#60a5fa",
    L: "#fb923c",
    O: "#facc15",
    S: "#4ade80",
    T: "#c084fc",
    Z: "#f87171",
  };

  const ALL_KEYS: PieceKey[] = ["I", "J", "L", "O", "S", "T", "Z"];

  interface ActivePiece {
    key: PieceKey;
    rot: number;
    r: number;
    c: number;
  }

  interface SessionSummary {
    id: string;
    startedAt: number;
    savedAt: number;
    ended: boolean;
    score: number;
    lines: number;
    level: number;
    piecesPlaced: number;
    quads: number;
    hardDrops: number;
    holdsUsed: number;
    avgRtMs: number;
    medianRtMs: number;
    minRtMs: number;
    maxRtMs: number;
    durationSec: number;
  }

  interface StackerState {
    id: string;
    board: (PieceKey | null)[][];
    bag: PieceKey[];
    active: ActivePiece;
    holdKey: PieceKey | null;
    holdUsedThisTurn: boolean;
    score: number;
    lines: number;
    level: number;
    piecesPlaced: number;
    quads: number;
    hardDrops: number;
    holdsUsed: number;
    pieceRtsMs: number[];
    spawnPerfMs: number;
    dropAccumMs: number;
    paused: boolean;
    gameOver: boolean;
    startTimeMs: number;
    endTimeMs: number | null;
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

  function refillBag(bag: PieceKey[]) {
    const copy = ALL_KEYS.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    bag.push(...copy);
  }

  function drawPiece(bag: PieceKey[]): PieceKey {
    if (bag.length < 3) refillBag(bag);
    return bag.shift() || "T";
  }

  function collides(
    board: (PieceKey | null)[][],
    key: PieceKey,
    rot: number,
    r0: number,
    c0: number
  ): boolean {
    const mat = SHAPES[key][rot % 4];
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const br = r0 + r;
        const bc = c0 + c;
        if (bc < 0 || bc >= COLS || br >= ROWS) return true;
        if (br >= 0 && board[br][bc] !== null) return true;
      }
    }
    return false;
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(st: StackerState, nowTs: number): SessionSummary {
    const rts = st.pieceRtsMs;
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
      ended: st.gameOver,
      score: st.score,
      lines: st.lines,
      level: st.level,
      piecesPlaced: st.piecesPlaced,
      quads: st.quads,
      hardDrops: st.hardDrops,
      holdsUsed: st.holdsUsed,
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
      container.innerHTML = `<div class="bsk-chart-empty">No session data yet</div>`;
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

  function initBlockStacker() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("bsk-app");
    if (!root) return;

    const scoreEl = document.getElementById("bsk-score")!;
    const bestEl = document.getElementById("bsk-best")!;
    const linesEl = document.getElementById("bsk-lines")!;
    const levelEl = document.getElementById("bsk-level")!;
    const pauseBtn = document.getElementById("bsk-pause-btn") as HTMLButtonElement;
    const newBtn = document.getElementById("bsk-new-session")!;
    const toggleTelBtn = document.getElementById("bsk-toggle-telemetry")!;
    const canvas = document.getElementById("bsk-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const holdCanvas = document.getElementById("bsk-hold-canvas") as HTMLCanvasElement;
    const holdCtx = holdCanvas.getContext("2d")!;
    const nextCanvas = document.getElementById("bsk-next-canvas") as HTMLCanvasElement;
    const nextCtx = nextCanvas.getContext("2d")!;
    const overlayEl = document.getElementById("bsk-overlay") as HTMLElement;
    const overlayTitleEl = document.getElementById("bsk-overlay-title")!;
    const overlaySummaryEl = document.getElementById("bsk-overlay-summary")!;
    const overlayRestartBtn = document.getElementById("bsk-overlay-restart")!;
    const telemetryEl = document.getElementById("bsk-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("bsk-live-grid")!;
    const metaGridEl = document.getElementById("bsk-meta-grid")!;
    const sessionsTbody = document.getElementById("bsk-sessions-tbody")!;
    const exportBtn = document.getElementById("bsk-export-json")!;
    const clearBtn = document.getElementById("bsk-clear-history")!;
    const chartHighEl = document.getElementById("bsk-chart-high");
    const chartLinesEl = document.getElementById("bsk-chart-lines");
    const chartPaceEl = document.getElementById("bsk-chart-pace");

    let pastSessions = loadSessions();

    function createSession(): StackerState {
      const board: (PieceKey | null)[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      const bag: PieceKey[] = [];
      refillBag(bag);
      const firstKey = drawPiece(bag);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        board,
        bag,
        active: { key: firstKey, rot: 0, r: -1, c: 3 },
        holdKey: null,
        holdUsedThisTurn: false,
        score: 0,
        lines: 0,
        level: 1,
        piecesPlaced: 0,
        quads: 0,
        hardDrops: 0,
        holdsUsed: 0,
        pieceRtsMs: [],
        spawnPerfMs: performance.now(),
        dropAccumMs: 0,
        paused: false,
        gameOver: false,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createSession();

    function getBestScore(): number {
      const storedMax = pastSessions.reduce((m, s) => Math.max(m, s.score || 0), 0);
      return Math.max(storedMax, state.score);
    }

    function upsertSession(finalSave = false) {
      if (state.piecesPlaced === 0 && !state.gameOver && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function getGhostRow(): number {
      let gr = state.active.r;
      while (!collides(state.board, state.active.key, state.active.rot, gr + 1, state.active.c)) {
        gr += 1;
      }
      return gr;
    }

    function lockPiece(extraDropPts = 0) {
      const rt = Math.max(15, performance.now() - state.spawnPerfMs);
      state.pieceRtsMs.push(rt);
      state.spawnPerfMs = performance.now();

      const mat = SHAPES[state.active.key][state.active.rot % 4];
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (!mat[r][c]) continue;
          const br = state.active.r + r;
          const bc = state.active.c + c;
          if (br >= 0 && br < ROWS && bc >= 0 && bc < COLS) {
            state.board[br][bc] = state.active.key;
          }
        }
      }

      let cleared = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (state.board[r].every((cell) => cell !== null)) {
          state.board.splice(r, 1);
          state.board.unshift(Array(COLS).fill(null));
          cleared += 1;
          r += 1;
        }
      }

      const lineScores = [0, 100, 300, 500, 800];
      state.lines += cleared;
      if (cleared === 4) state.quads += 1;
      state.level = Math.floor(state.lines / 10) + 1;
      state.score += (lineScores[cleared] || 0) * state.level + extraDropPts;
      state.piecesPlaced += 1;
      state.holdUsedThisTurn = false;

      const nextKey = drawPiece(state.bag);
      state.active = { key: nextKey, rot: 0, r: -1, c: 3 };
      if (collides(state.board, nextKey, 0, state.active.r, state.active.c)) {
        state.gameOver = true;
        state.endTimeMs = Date.now();
        upsertSession(true);
      } else {
        upsertSession(false);
      }
      renderHud();
      renderTelemetry();
    }

    function tryMove(dr: number, dc: number): boolean {
      if (state.paused || state.gameOver) return false;
      const nr = state.active.r + dr;
      const nc = state.active.c + dc;
      if (!collides(state.board, state.active.key, state.active.rot, nr, nc)) {
        state.active.r = nr;
        state.active.c = nc;
        return true;
      }
      return false;
    }

    function tryRotate(deltaRot: number) {
      if (state.paused || state.gameOver) return;
      const nextRot = (state.active.rot + deltaRot + 4) % 4;
      const kicks = [0, -1, 1, -2, 2];
      for (const kick of kicks) {
        if (!collides(state.board, state.active.key, nextRot, state.active.r, state.active.c + kick)) {
          state.active.rot = nextRot;
          state.active.c += kick;
          return;
        }
      }
    }

    function hardDrop() {
      if (state.paused || state.gameOver) return;
      let dist = 0;
      while (tryMove(1, 0)) dist += 1;
      state.hardDrops += 1;
      lockPiece(dist * 2);
    }

    function holdPiece() {
      if (state.paused || state.gameOver || state.holdUsedThisTurn) return;
      const curKey = state.active.key;
      if (state.holdKey === null) {
        state.holdKey = curKey;
        state.active = { key: drawPiece(state.bag), rot: 0, r: -1, c: 3 };
      } else {
        const swap = state.holdKey;
        state.holdKey = curKey;
        state.active = { key: swap, rot: 0, r: -1, c: 3 };
      }
      state.holdUsedThisTurn = true;
      state.holdsUsed += 1;
    }

    function drawMini(ctx2d: CanvasRenderingContext2D, key: PieceKey | null) {
      ctx2d.clearRect(0, 0, 96, 96);
      ctx2d.fillStyle = "#11151e";
      ctx2d.fillRect(0, 0, 96, 96);
      if (!key) return;
      const mat = SHAPES[key][0];
      const sz = 18;
      const offsetX = Math.floor((96 - mat[0].length * sz) / 2);
      const offsetY = Math.floor((96 - mat.length * sz) / 2);
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (!mat[r][c]) continue;
          ctx2d.fillStyle = COLORS[key];
          ctx2d.fillRect(offsetX + c * sz + 1, offsetY + r * sz + 1, sz - 2, sz - 2);
        }
      }
    }

    function renderHud() {
      scoreEl.textContent = String(state.score);
      bestEl.textContent = String(getBestScore());
      linesEl.textContent = String(state.lines);
      levelEl.textContent = String(state.level);
      pauseBtn.textContent = state.paused ? "Resume" : "Pause";

      if (state.gameOver) {
        overlayTitleEl.textContent = "Stack Overflow";
        overlaySummaryEl.textContent = `Score: ${state.score} · Lines: ${state.lines} · Level: ${state.level}`;
        overlayEl.hidden = false;
      } else {
        overlayEl.hidden = true;
      }
    }

    function drawBoard() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0d111a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Grid lines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(c * CELL, 0);
        ctx.lineTo(c * CELL, ROWS * CELL);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * CELL);
        ctx.lineTo(COLS * CELL, r * CELL);
        ctx.stroke();
      }

      // Locked blocks
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const k = state.board[r][c];
          if (!k) continue;
          ctx.fillStyle = COLORS[k];
          ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
        }
      }

      // Ghost piece
      if (!state.gameOver) {
        const gr = getGhostRow();
        const mat = SHAPES[state.active.key][state.active.rot % 4];
        ctx.strokeStyle = COLORS[state.active.key];
        ctx.lineWidth = 1.5;
        for (let r = 0; r < mat.length; r++) {
          for (let c = 0; c < mat[r].length; c++) {
            if (!mat[r][c]) continue;
            const br = gr + r;
            const bc = state.active.c + c;
            if (br >= 0 && br < ROWS) {
              ctx.strokeRect(bc * CELL + 2, br * CELL + 2, CELL - 4, CELL - 4);
            }
          }
        }

        // Active piece
        ctx.fillStyle = COLORS[state.active.key];
        for (let r = 0; r < mat.length; r++) {
          for (let c = 0; c < mat[r].length; c++) {
            if (!mat[r][c]) continue;
            const br = state.active.r + r;
            const bc = state.active.c + c;
            if (br >= 0 && br < ROWS) {
              ctx.fillRect(bc * CELL + 1, br * CELL + 1, CELL - 2, CELL - 2);
            }
          }
        }
      }

      drawMini(holdCtx, state.holdKey);
      drawMini(nextCtx, state.bag[0] || null);

      if (state.paused && !state.gameOver) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 24px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2);
      }
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Score", live.score],
        ["Lines / Level", `${live.lines} / L${live.level}`],
        ["Pieces Placed", live.piecesPlaced],
        ["Quads (4-line)", live.quads],
        ["Hard Drops", live.hardDrops],
        ["Holds Used", live.holdsUsed],
        ["Avg RT / Piece", `${live.avgRtMs} ms`],
        ["Median RT", `${live.medianRtMs} ms`],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="bsk-kpi"><div class="bsk-kpi-name">${k}</div><div class="bsk-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const metaHigh = n > 0 ? Math.max(...pastSessions.map((s) => s.score || 0)) : 0;
      const totalLines = pastSessions.reduce((a, s) => a + (s.lines || 0), 0);
      const totalQuads = pastSessions.reduce((a, s) => a + (s.quads || 0), 0);
      const totalPieces = pastSessions.reduce((a, s) => a + (s.piecesPlaced || 0), 0);
      const metaItems: [string, string | number][] = [
        ["Stored Sessions", n],
        ["Meta High Score", metaHigh],
        ["Total Lines", totalLines],
        ["Total Quads", totalQuads],
        ["Total Pieces", totalPieces],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="bsk-kpi"><div class="bsk-kpi-name">${k}</div><div class="bsk-kpi-value">${v}</div></div>`)
        .join("");

      let runMax = -Infinity;
      const highPts: { label: string; y: number }[] = [];
      const linePts: { label: string; y: number }[] = [];
      const pacePts: { label: string; y: number }[] = [];
      pastSessions.forEach((s, i) => {
        const lbl = `S${i + 1}`;
        runMax = Math.max(runMax, s.score || 0);
        highPts.push({ label: lbl, y: runMax });
        linePts.push({ label: lbl, y: s.lines || 0 });
        pacePts.push({ label: lbl, y: s.avgRtMs || 0 });
      });

      renderLineChart(chartHighEl, highPts, "var(--secondary)");
      renderLineChart(chartLinesEl, linePts, "var(--dark)");
      renderLineChart(chartPaceEl, pacePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="9">No saved sessions yet. Stack blocks to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td><strong>${s.score}</strong></td><td>${s.lines}</td><td>${s.level}</td><td>${s.piecesPlaced}</td><td>${s.quads}</td><td>${s.avgRtMs}</td><td>${s.medianRtMs}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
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

    function startNewSession() {
      upsertSession(false);
      state = createSession();
      renderHud();
      drawBoard();
      renderTelemetry();
    }

    let initialOpen = false;
    try {
      initialOpen = localStorage.getItem(PREF_KEY) === "1";
    } catch {}
    setTelemetryVisible(initialOpen);
    renderHud();
    drawBoard();

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        tryMove(0, -1);
        drawBoard();
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        tryMove(0, 1);
        drawBoard();
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        if (tryMove(1, 0)) state.score += 1;
        renderHud();
        drawBoard();
      } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === "x" || e.key === "X") {
        e.preventDefault();
        tryRotate(1);
        drawBoard();
      } else if (e.key === "z" || e.key === "Z") {
        e.preventDefault();
        tryRotate(-1);
        drawBoard();
      } else if (e.key === " ") {
        e.preventDefault();
        hardDrop();
        drawBoard();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        holdPiece();
        drawBoard();
      } else if (e.key === "p" || e.key === "P") {
        if (!state.gameOver) {
          e.preventDefault();
          state.paused = !state.paused;
          renderHud();
          drawBoard();
        }
      }
    };

    const onPauseClick = () => {
      if (state.gameOver) return;
      state.paused = !state.paused;
      renderHud();
      drawBoard();
    };
    const onNewClick = () => startNewSession();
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
      a.download = `block-stacker-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderHud();
      renderTelemetry();
    };

    let rafId = 0;
    let lastFrameMs = performance.now();
    let telemetryTickMs = 0;

    const loop = (nowMs: number) => {
      const dtMs = Math.min(80, Math.max(0, nowMs - lastFrameMs));
      lastFrameMs = nowMs;

      if (!state.paused && !state.gameOver) {
        state.dropAccumMs += dtMs;
        const intervalMs = Math.max(110, 820 - (state.level - 1) * 65);
        while (state.dropAccumMs >= intervalMs) {
          state.dropAccumMs -= intervalMs;
          if (!tryMove(1, 0)) {
            lockPiece(0);
            break;
          }
        }
      }

      drawBoard();

      telemetryTickMs += dtMs;
      if (telemetryTickMs >= 400) {
        telemetryTickMs = 0;
        if (!Boolean(telemetryEl.hidden) && !state.paused && !state.gameOver) {
          renderTelemetry();
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    window.addEventListener("keydown", onKeyDown);
    pauseBtn.addEventListener("click", onPauseClick);
    newBtn.addEventListener("click", onNewClick);
    overlayRestartBtn.addEventListener("click", onNewClick);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      window.removeEventListener("keydown", onKeyDown);
      pauseBtn.removeEventListener("click", onPauseClick);
      newBtn.removeEventListener("click", onNewClick);
      overlayRestartBtn.removeEventListener("click", onNewClick);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initBlockStacker);
  if (document.readyState !== "loading") initBlockStacker();
})();