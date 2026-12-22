(() => {
  const STORAGE_KEY = "manknotes_schelling_sessions_v1";
  const PREF_KEY = "manknotes_schelling_telemetry_open_v1";
  const SIZE = 40;
  const CELL = 12;
  const STEP_INTERVAL_MS = 160;

  let activeCleanup: (() => void) | null = null;

  interface PresetDef {
    id: string;
    name: string;
    thresh: number;
    occ: number;
    mix: number;
  }

  const PRESETS: PresetDef[] = [
    { id: "mild", name: "Mild Preference (τ = 0.38)", thresh: 0.38, occ: 85, mix: 50 },
    { id: "balanced", name: "Moderate Tipping (τ = 0.50)", thresh: 0.5, occ: 88, mix: 50 },
    { id: "strict", name: "Strict Homophily (τ = 0.70)", thresh: 0.7, occ: 85, mix: 50 },
    { id: "minority", name: "Skewed 25/75 Mix", thresh: 0.45, occ: 86, mix: 25 },
  ];

  interface SessionSummary {
    id: string;
    presetName: string;
    startedAt: number;
    savedAt: number;
    thresh: number;
    steps: number;
    happyPct: number;
    segPct: number;
    moves: number;
    equilibrium: boolean;
    durationSec: number;
  }

  interface SchellingState {
    id: string;
    presetName: string;
    // 0 = empty, 1 = group A, 2 = group B
    grid: Uint8Array;
    thresh: number;
    occ: number;
    mix: number;
    step: number;
    moves: number;
    happyPct: number;
    segPct: number;
    equilibrium: boolean;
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

  function evaluateMetrics(grid: Uint8Array, thresh: number): {
    happyPct: number;
    segPct: number;
    unhappyIndices: number[];
  } {
    let occupied = 0;
    let happy = 0;
    let sameNeighborSum = 0;
    const unhappyIndices: number[] = [];

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const idx = r * SIZE + c;
        const me = grid[idx];
        if (me === 0) continue;
        occupied += 1;

        let same = 0;
        let total = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
            const other = grid[nr * SIZE + nc];
            if (other !== 0) {
              total += 1;
              if (other === me) same += 1;
            }
          }
        }

        const ratio = total > 0 ? same / total : 1;
        sameNeighborSum += ratio;
        if (ratio >= thresh) happy += 1;
        else unhappyIndices.push(idx);
      }
    }

    return {
      happyPct: occupied > 0 ? Number(((happy / occupied) * 100).toFixed(1)) : 100,
      segPct: occupied > 0 ? Number(((sameNeighborSum / occupied) * 100).toFixed(1)) : 0,
      unhappyIndices,
    };
  }

  function computeSummary(st: SchellingState, nowTs: number): SessionSummary {
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));
    return {
      id: st.id,
      presetName: st.presetName,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      thresh: st.thresh,
      steps: st.step,
      happyPct: st.happyPct,
      segPct: st.segPct,
      moves: st.moves,
      equilibrium: st.equilibrium,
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
      container.innerHTML = `<div class="sch-chart-empty">No run data yet</div>`;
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
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(maxY)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(minY)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">R1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">R${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initSchelling() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("sch-app");
    if (!root) return;

    const stepEl = document.getElementById("sch-step")!;
    const happyEl = document.getElementById("sch-happy")!;
    const segEl = document.getElementById("sch-seg")!;
    const movesEl = document.getElementById("sch-moves")!;
    const presetSelect = document.getElementById("sch-preset-select") as HTMLSelectElement;
    const stepBtn = document.getElementById("sch-step-btn")!;
    const runBtn = document.getElementById("sch-run-btn")!;
    const resetBtn = document.getElementById("sch-reset-btn")!;
    const toggleTelBtn = document.getElementById("sch-toggle-telemetry")!;
    const threshInput = document.getElementById("sch-thresh") as HTMLInputElement;
    const occInput = document.getElementById("sch-occ") as HTMLInputElement;
    const mixInput = document.getElementById("sch-mix") as HTMLInputElement;
    const threshValEl = document.getElementById("sch-val-thresh")!;
    const occValEl = document.getElementById("sch-val-occ")!;
    const mixValEl = document.getElementById("sch-val-mix")!;
    const canvas = document.getElementById("sch-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const telemetryEl = document.getElementById("sch-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("sch-live-grid")!;
    const metaGridEl = document.getElementById("sch-meta-grid")!;
    const sessionsTbody = document.getElementById("sch-sessions-tbody")!;
    const exportBtn = document.getElementById("sch-export-json")!;
    const clearHistoryBtn = document.getElementById("sch-clear-history")!;
    const chartSegEl = document.getElementById("sch-chart-seg");
    const chartHappyEl = document.getElementById("sch-chart-happy");
    const chartMovesEl = document.getElementById("sch-chart-moves");

    presetSelect.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");

    let pastSessions = loadSessions();

    function createState(preset: PresetDef): SchellingState {
      const total = SIZE * SIZE;
      const grid = new Uint8Array(total);
      const occFrac = preset.occ / 100;
      const mixFrac = preset.mix / 100;

      for (let i = 0; i < total; i++) {
        if (Math.random() > occFrac) {
          grid[i] = 0;
        } else {
          grid[i] = Math.random() < mixFrac ? 1 : 2;
        }
      }

      const metrics = evaluateMetrics(grid, preset.thresh);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        presetName: preset.name,
        grid,
        thresh: preset.thresh,
        occ: preset.occ,
        mix: preset.mix,
        step: 0,
        moves: 0,
        happyPct: metrics.happyPct,
        segPct: metrics.segPct,
        equilibrium: metrics.unhappyIndices.length === 0,
        running: false,
        accumMs: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createState(PRESETS[0]);

    function syncControls() {
      presetSelect.value = PRESETS.find((p) => p.name === state.presetName)?.id || PRESETS[0].id;
      threshInput.value = String(state.thresh);
      occInput.value = String(state.occ);
      mixInput.value = String(state.mix);
      threshValEl.textContent = state.thresh.toFixed(2);
      occValEl.textContent = `${state.occ}%`;
      mixValEl.textContent = `${state.mix}%`;
    }

    function upsertSession(finalSave = false) {
      if (state.step === 0 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function stepSimulation() {
      const metrics = evaluateMetrics(state.grid, state.thresh);
      const unhappy = metrics.unhappyIndices;
      if (unhappy.length === 0) {
        state.equilibrium = true;
        state.running = false;
        state.endTimeMs = Date.now();
        upsertSession(true);
        return;
      }

      const emptyIndices: number[] = [];
      for (let i = 0; i < state.grid.length; i++) {
        if (state.grid[i] === 0) emptyIndices.push(i);
      }

      let moved = 0;
      const shuffledUnhappy = unhappy.slice().sort(() => Math.random() - 0.5);
      for (const src of shuffledUnhappy) {
        if (emptyIndices.length === 0) break;
        const pickPos = Math.floor(Math.random() * emptyIndices.length);
        const dst = emptyIndices[pickPos];
        const agent = state.grid[src];
        state.grid[dst] = agent;
        state.grid[src] = 0;
        emptyIndices[pickPos] = src;
        moved += 1;
      }

      state.step += 1;
      state.moves += moved;
      const after = evaluateMetrics(state.grid, state.thresh);
      state.happyPct = after.happyPct;
      state.segPct = after.segPct;
      state.equilibrium = after.unhappyIndices.length === 0;

      if (state.equilibrium || state.step >= 250) {
        state.running = false;
        state.endTimeMs = Date.now();
        upsertSession(true);
      } else if (state.step % 5 === 0) {
        upsertSession(false);
      }
    }

    function renderHudAndCanvas() {
      stepEl.textContent = String(state.step);
      happyEl.textContent = `${state.happyPct.toFixed(1)}%`;
      segEl.textContent = `${state.segPct.toFixed(1)}%`;
      movesEl.textContent = String(state.moves);
      runBtn.textContent = state.running ? "Pause" : "Run";

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const v = state.grid[r * SIZE + c];
          if (v === 0) continue;
          ctx.fillStyle = v === 1 ? "#38bdf8" : "#f97316";
          ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
        }
      }
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Steps", live.steps],
        ["Happy Share", `${live.happyPct.toFixed(1)}%`],
        ["Segregation", `${live.segPct.toFixed(1)}%`],
        ["Relocations", live.moves],
        ["Equilibrium", live.equilibrium ? "Yes" : "No"],
        ["Threshold (τ)", live.thresh.toFixed(2)],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="sch-kpi"><div class="sch-kpi-name">${k}</div><div class="sch-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const avgSeg = n > 0 ? (pastSessions.reduce((a, s) => a + (s.segPct || 0), 0) / n).toFixed(1) : "0.0";
      const avgHappy = n > 0 ? (pastSessions.reduce((a, s) => a + (s.happyPct || 0), 0) / n).toFixed(1) : "0.0";
      const eqCount = pastSessions.filter((s) => s.equilibrium).length;
      const totalMoves = pastSessions.reduce((a, s) => a + (s.moves || 0), 0);
      const metaItems: [string, string | number][] = [
        ["Stored Runs", n],
        ["Mean Seg %", `${avgSeg}%`],
        ["Mean Happy %", `${avgHappy}%`],
        ["Equilibrium Runs", eqCount],
        ["Total Moves", totalMoves],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="sch-kpi"><div class="sch-kpi-name">${k}</div><div class="sch-kpi-value">${v}</div></div>`)
        .join("");

      renderLineChart(
        chartSegEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.segPct || 0 })),
        "var(--secondary)"
      );
      renderLineChart(
        chartHappyEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.happyPct || 0 })),
        "var(--dark)"
      );
      renderLineChart(
        chartMovesEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.moves || 0 })),
        "var(--darkgray)"
      );

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="9">No saved runs yet. Step or run to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td>${s.presetName}</td><td>${s.thresh.toFixed(2)}</td><td>${s.steps}</td><td>${s.happyPct.toFixed(1)}%</td><td><strong>${s.segPct.toFixed(1)}%</strong></td><td>${s.moves}</td><td>${s.equilibrium ? "Yes" : "No"}</td><td>${s.durationSec}</td></tr>`;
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
    syncControls();
    renderHudAndCanvas();

    const onPresetChange = () => {
      upsertSession(false);
      const chosen = PRESETS.find((p) => p.id === presetSelect.value) || PRESETS[0];
      state = createState(chosen);
      syncControls();
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onThreshInput = () => {
      state.thresh = parseFloat(threshInput.value);
      threshValEl.textContent = state.thresh.toFixed(2);
      const m = evaluateMetrics(state.grid, state.thresh);
      state.happyPct = m.happyPct;
      state.segPct = m.segPct;
      state.equilibrium = m.unhappyIndices.length === 0;
      renderHudAndCanvas();
    };

    const onReset = () => {
      upsertSession(false);
      const chosen = PRESETS.find((p) => p.id === presetSelect.value) || PRESETS[0];
      state = createState({
        ...chosen,
        thresh: parseFloat(threshInput.value),
        occ: parseInt(occInput.value, 10),
        mix: parseInt(mixInput.value, 10),
      });
      occValEl.textContent = `${state.occ}%`;
      mixValEl.textContent = `${state.mix}%`;
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onCanvasClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const c = Math.floor(((e.clientX - rect.left) / rect.width) * SIZE);
      const r = Math.floor(((e.clientY - rect.top) / rect.height) * SIZE);
      if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return;
      const idx = r * SIZE + c;
      state.grid[idx] = (state.grid[idx] + 1) % 3;
      const m = evaluateMetrics(state.grid, state.thresh);
      state.happyPct = m.happyPct;
      state.segPct = m.segPct;
      state.equilibrium = m.unhappyIndices.length === 0;
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onStep = () => {
      state.running = false;
      stepSimulation();
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onRun = () => {
      state.running = !state.running;
      if (!state.running) upsertSession(false);
      renderHudAndCanvas();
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
      a.download = `schelling-segregation-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderHudAndCanvas();
      renderTelemetry();
    };

    let rafId = 0;
    let lastFrameMs = performance.now();
    let telemetryTickMs = 0;

    const loop = (nowMs: number) => {
      const dtMs = Math.min(100, Math.max(0, nowMs - lastFrameMs));
      lastFrameMs = nowMs;
      if (state.running) {
        state.accumMs += dtMs;
        while (state.accumMs >= STEP_INTERVAL_MS && state.running) {
          state.accumMs -= STEP_INTERVAL_MS;
          stepSimulation();
        }
        renderHudAndCanvas();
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

    presetSelect.addEventListener("change", onPresetChange);
    threshInput.addEventListener("input", onThreshInput);
    occInput.addEventListener("change", onReset);
    mixInput.addEventListener("change", onReset);
    canvas.addEventListener("click", onCanvasClick);
    stepBtn.addEventListener("click", onStep);
    runBtn.addEventListener("click", onRun);
    resetBtn.addEventListener("click", onReset);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearHistoryBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      presetSelect.removeEventListener("change", onPresetChange);
      threshInput.removeEventListener("input", onThreshInput);
      occInput.removeEventListener("change", onReset);
      mixInput.removeEventListener("change", onReset);
      canvas.removeEventListener("click", onCanvasClick);
      stepBtn.removeEventListener("click", onStep);
      runBtn.removeEventListener("click", onRun);
      resetBtn.removeEventListener("click", onReset);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearHistoryBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initSchelling);
  if (document.readyState !== "loading") initSchelling();
})();