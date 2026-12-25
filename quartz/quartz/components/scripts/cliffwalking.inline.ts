(() => {
  const STORAGE_KEY = "manknotes_cliffwalking_sessions_v1";
  const PREF_KEY = "manknotes_cliffwalking_telemetry_open_v1";
  const ROWS = 4;
  const COLS = 12;
  const START: [number, number] = [3, 0];
  const GOAL: [number, number] = [3, 11];
  const ACTIONS: [number, number][] = [
    [-1, 0], // up
    [0, 1],  // right
    [1, 0],  // down
    [0, -1], // left
  ];
  const ARROWS = ["↑", "→", "↓", "←"];

  let activeCleanup: (() => void) | null = null;

  type Algo = "sarsa" | "qlearning";

  interface SessionSummary {
    id: string;
    algo: Algo;
    startedAt: number;
    savedAt: number;
    episodes: number;
    meanReturn: number;
    bestReturn: number;
    falls: number;
    alpha: number;
    epsilon: number;
    durationSec: number;
  }

  interface CliffState {
    id: string;
    algo: Algo;
    q: number[][][]; // [r][c][a]
    alpha: number;
    epsilon: number;
    gamma: number;
    pos: [number, number];
    currentAction: number;
    episode: number;
    episodeReturn: number;
    episodeSteps: number;
    returns: number[];
    bestReturn: number;
    falls: number;
    running: boolean;
    accumMs: number;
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

  function isCliff(r: number, c: number): boolean {
    return r === 3 && c > 0 && c < 11;
  }

  function createQTable(): number[][][] {
    return Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => [0, 0, 0, 0])
    );
  }

  function greedyAction(q: number[][][], r: number, c: number): number {
    const vals = q[r][c];
    let best = 0;
    for (let a = 1; a < 4; a++) {
      if (vals[a] > vals[best]) best = a;
    }
    return best;
  }

  function chooseAction(q: number[][][], r: number, c: number, eps: number): number {
    if (Math.random() < eps) return Math.floor(Math.random() * 4);
    return greedyAction(q, r, c);
  }

  function computeSummary(st: CliffState, nowTs: number): SessionSummary {
    const rets = st.returns;
    const meanReturn =
      rets.length > 0
        ? Number((rets.reduce((a, b) => a + b, 0) / rets.length).toFixed(1))
        : Number(st.episodeReturn.toFixed(1));
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));

    return {
      id: st.id,
      algo: st.algo,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      episodes: st.episode,
      meanReturn,
      bestReturn: st.returns.length > 0 ? st.bestReturn : st.episodeReturn,
      falls: st.falls,
      alpha: st.alpha,
      epsilon: st.epsilon,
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
      container.innerHTML = `<div class="cw-chart-empty">No run data yet</div>`;
      return;
    }
    const width = 280;
    const height = 140;
    const padL = 40;
    const padR = 10;
    const padT = 10;
    const padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const vals = points.map((p) => p.y);
    let minY = Math.min(...vals);
    let maxY = Math.max(...vals);
    if (minY === maxY) {
      minY = minY - 5;
      maxY = maxY + 5;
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
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(maxY)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(minY)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">R1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">R${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initCliffWalking() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("cw-app");
    if (!root) return;

    const epEl = document.getElementById("cw-ep")!;
    const retEl = document.getElementById("cw-ret")!;
    const avgEl = document.getElementById("cw-avg")!;
    const fallsEl = document.getElementById("cw-falls")!;
    const algoSelect = document.getElementById("cw-algo-select") as HTMLSelectElement;
    const stepBtn = document.getElementById("cw-step-btn")!;
    const runBtn = document.getElementById("cw-run-btn")!;
    const resetBtn = document.getElementById("cw-reset-btn")!;
    const toggleTelBtn = document.getElementById("cw-toggle-telemetry")!;
    const alphaInput = document.getElementById("cw-alpha") as HTMLInputElement;
    const epsInput = document.getElementById("cw-eps") as HTMLInputElement;
    const speedInput = document.getElementById("cw-speed") as HTMLInputElement;
    const alphaValEl = document.getElementById("cw-val-alpha")!;
    const epsValEl = document.getElementById("cw-val-eps")!;
    const speedValEl = document.getElementById("cw-val-speed")!;
    const gridEl = document.getElementById("cw-grid")!;
    const telemetryEl = document.getElementById("cw-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("cw-live-grid")!;
    const metaGridEl = document.getElementById("cw-meta-grid")!;
    const sessionsTbody = document.getElementById("cw-sessions-tbody")!;
    const exportBtn = document.getElementById("cw-export-json")!;
    const clearHistoryBtn = document.getElementById("cw-clear-history")!;
    const chartRetEl = document.getElementById("cw-chart-ret");
    const chartFallsEl = document.getElementById("cw-chart-falls");
    const chartBestEl = document.getElementById("cw-chart-best");

    let pastSessions = loadSessions();

    function createState(algo: Algo): CliffState {
      const q = createQTable();
      const alpha = parseFloat(alphaInput.value);
      const epsilon = parseFloat(epsInput.value);
      const pos: [number, number] = [START[0], START[1]];
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        algo,
        q,
        alpha,
        epsilon,
        gamma: 1,
        pos,
        currentAction: chooseAction(q, pos[0], pos[1], epsilon),
        episode: 0,
        episodeReturn: 0,
        episodeSteps: 0,
        returns: [],
        bestReturn: -Infinity,
        falls: 0,
        running: false,
        accumMs: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createState((algoSelect.value as Algo) || "sarsa");

    function upsertSession(finalSave = false) {
      if (state.episode === 0 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function stepAgent() {
      const [r, c] = state.pos;
      const a = state.currentAction;
      const [dr, dc] = ACTIONS[a];
      let nr = Math.min(ROWS - 1, Math.max(0, r + dr));
      let nc = Math.min(COLS - 1, Math.max(0, c + dc));

      let reward = -1;
      let done = false;

      if (isCliff(nr, nc)) {
        reward = -100;
        state.falls += 1;
        nr = START[0];
        nc = START[1];
      } else if (nr === GOAL[0] && nc === GOAL[1]) {
        done = true;
      }

      const nextAction = chooseAction(state.q, nr, nc, state.epsilon);
      let target = reward;
      if (!done) {
        if (state.algo === "sarsa") {
          target = reward + state.gamma * state.q[nr][nc][nextAction];
        } else {
          const maxNext = Math.max(...state.q[nr][nc]);
          target = reward + state.gamma * maxNext;
        }
      }

      state.q[r][c][a] += state.alpha * (target - state.q[r][c][a]);
      state.episodeReturn += reward;
      state.episodeSteps += 1;

      if (done || state.episodeSteps >= 250) {
        state.episode += 1;
        state.returns.push(state.episodeReturn);
        if (state.episodeReturn > state.bestReturn) state.bestReturn = state.episodeReturn;
        state.episodeReturn = 0;
        state.episodeSteps = 0;
        state.pos = [START[0], START[1]];
        state.currentAction = chooseAction(state.q, START[0], START[1], state.epsilon);
        if (state.episode % 10 === 0) upsertSession(false);
      } else {
        state.pos = [nr, nc];
        state.currentAction = nextAction;
      }
    }

    function renderGridAndHud() {
      const recent = state.returns.slice(-20);
      const avg20 =
        recent.length > 0 ? (recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(1) : "0.0";

      epEl.textContent = String(state.episode);
      retEl.textContent = String(state.episodeReturn);
      avgEl.textContent = avg20;
      fallsEl.textContent = String(state.falls);
      runBtn.textContent = state.running ? "Pause" : "Run";

      const cells: string[] = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const isAgent = state.pos[0] === r && state.pos[1] === c;
          const cliff = isCliff(r, c);
          const goal = r === GOAL[0] && c === GOAL[1];
          const start = r === START[0] && c === START[1];
          const cls = [
            "cw-cell",
            cliff ? "cw-cell-cliff" : "",
            goal ? "cw-cell-goal" : "",
            start ? "cw-cell-start" : "",
            isAgent ? "cw-cell-agent" : "",
          ]
            .filter(Boolean)
            .join(" ");

          let label = ARROWS[greedyAction(state.q, r, c)];
          if (cliff) label = "✕";
          else if (goal) label = "G";
          else if (start && !isAgent) label = "S";
          if (isAgent) label = "●";

          cells.push(`<div class="${cls}" role="gridcell">${label}</div>`);
        }
      }
      gridEl.innerHTML = cells.join("");
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Algorithm", state.algo === "sarsa" ? "SARSA" : "Q-Learning"],
        ["Episodes", live.episodes],
        ["Mean Return", live.meanReturn],
        ["Best Return", Number.isFinite(live.bestReturn) ? live.bestReturn : 0],
        ["Cliff Falls", live.falls],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="cw-kpi"><div class="cw-kpi-name">${k}</div><div class="cw-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const metaMean =
        n > 0 ? (pastSessions.reduce((a, s) => a + (s.meanReturn || 0), 0) / n).toFixed(1) : "0.0";
      const metaBest =
        n > 0 ? Math.max(...pastSessions.map((s) => s.bestReturn ?? -999)) : 0;
      const totalFalls = pastSessions.reduce((a, s) => a + (s.falls || 0), 0);
      const totalEps = pastSessions.reduce((a, s) => a + (s.episodes || 0), 0);
      const metaItems: [string, string | number][] = [
        ["Stored Runs", n],
        ["Mean Return", metaMean],
        ["Best Return", metaBest],
        ["Total Episodes", totalEps],
        ["Total Falls", totalFalls],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="cw-kpi"><div class="cw-kpi-name">${k}</div><div class="cw-kpi-value">${v}</div></div>`)
        .join("");

      renderLineChart(
        chartRetEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.meanReturn || 0 })),
        "var(--secondary)"
      );
      renderLineChart(
        chartFallsEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.falls || 0 })),
        "var(--dark)"
      );
      renderLineChart(
        chartBestEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.bestReturn || 0 })),
        "var(--darkgray)"
      );

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="8">No saved runs yet. Step or run episodes to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            const label = s.algo === "sarsa" ? "SARSA" : "Q-Learning";
            return `<tr><td>${num}</td><td>${label}</td><td>${s.episodes}</td><td><strong>${s.meanReturn}</strong></td><td>${s.bestReturn}</td><td>${s.falls}</td><td>${s.alpha.toFixed(2)} / ${s.epsilon.toFixed(2)}</td><td>${s.durationSec}</td></tr>`;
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

    let initialOpen = false;
    try {
      initialOpen = localStorage.getItem(PREF_KEY) === "1";
    } catch {}
    setTelemetryVisible(initialOpen);
    renderGridAndHud();

    const onParamInput = () => {
      state.alpha = parseFloat(alphaInput.value);
      state.epsilon = parseFloat(epsInput.value);
      alphaValEl.textContent = state.alpha.toFixed(2);
      epsValEl.textContent = state.epsilon.toFixed(2);
      speedValEl.textContent = `${speedInput.value}×`;
    };

    const onAlgoChange = () => {
      upsertSession(false);
      state = createState((algoSelect.value as Algo) || "sarsa");
      renderGridAndHud();
      renderTelemetry();
    };

    const onStep = () => {
      state.running = false;
      stepAgent();
      renderGridAndHud();
      renderTelemetry();
    };

    const onRun = () => {
      state.running = !state.running;
      if (!state.running) upsertSession(false);
      renderGridAndHud();
    };

    const onReset = () => {
      upsertSession(false);
      state = createState((algoSelect.value as Algo) || "sarsa");
      renderGridAndHud();
      renderTelemetry();
    };

    const onToggleTel = () => setTelemetryVisible(Boolean(telemetryEl.hidden));
    const onExportJson = () => {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          activeRun: computeSummary(state, Date.now()),
          runs: pastSessions,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cliffwalking-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderGridAndHud();
      renderTelemetry();
    };

    let rafId = 0;
    let lastFrameMs = performance.now();
    let telemetryTickMs = 0;

    const loop = (nowMs: number) => {
      const dtMs = Math.min(100, Math.max(0, nowMs - lastFrameMs));
      lastFrameMs = nowMs;
      if (state.running) {
        const stepsPerFrame = Math.max(1, Math.round(parseInt(speedInput.value, 10) / 4));
        for (let i = 0; i < stepsPerFrame; i++) stepAgent();
        renderGridAndHud();
      }
      telemetryTickMs += dtMs;
      if (telemetryTickMs >= 500) {
        telemetryTickMs = 0;
        if (!Boolean(telemetryEl.hidden) && state.running) {
          renderTelemetry();
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    algoSelect.addEventListener("change", onAlgoChange);
    alphaInput.addEventListener("input", onParamInput);
    epsInput.addEventListener("input", onParamInput);
    speedInput.addEventListener("input", onParamInput);
    stepBtn.addEventListener("click", onStep);
    runBtn.addEventListener("click", onRun);
    resetBtn.addEventListener("click", onReset);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearHistoryBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      algoSelect.removeEventListener("change", onAlgoChange);
      alphaInput.removeEventListener("input", onParamInput);
      epsInput.removeEventListener("input", onParamInput);
      speedInput.removeEventListener("input", onParamInput);
      stepBtn.removeEventListener("click", onStep);
      runBtn.removeEventListener("click", onRun);
      resetBtn.removeEventListener("click", onReset);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearHistoryBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initCliffWalking);
  if (document.readyState !== "loading") initCliffWalking();
})();