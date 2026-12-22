(() => {
  const STORAGE_KEY = "manknotes_gol_sessions_v1";
  const PREF_KEY = "manknotes_gol_telemetry_open_v1";
  const COLS = 60;
  const ROWS = 42;
  const CELL = 10;
  const STEP_INTERVAL_MS = 110;

  let activeCleanup: (() => void) | null = null;

  interface PresetDef {
    id: string;
    name: string;
    coords: [number, number][];
  }

  const PRESETS: PresetDef[] = [
    {
      id: "r-pentomino",
      name: "R-Pentomino (Methuselah)",
      coords: [
        [29, 19], [30, 19],
        [28, 20], [29, 20],
        [29, 21],
      ],
    },
    {
      id: "glider-gun",
      name: "Gosper Glider Gun",
      coords: [
        [5, 13], [5, 14], [6, 13], [6, 14],
        [15, 13], [15, 14], [15, 15], [16, 12], [16, 16], [17, 11], [17, 17],
        [18, 11], [18, 17], [19, 14], [20, 12], [20, 16], [21, 13], [21, 14], [21, 15], [22, 14],
        [25, 11], [25, 12], [25, 13], [26, 11], [26, 12], [26, 13], [27, 10], [27, 14],
        [29, 9], [29, 10], [29, 14], [29, 15],
        [39, 11], [39, 12], [40, 11], [40, 12],
      ],
    },
    {
      id: "pulsar",
      name: "Pulsar (Period 3)",
      coords: (() => {
        const out: [number, number][] = [];
        const cx = 30;
        const cy = 21;
        const offsets = [
          [-6, -4], [-6, -3], [-6, -2], [-6, 2], [-6, 3], [-6, 4],
          [6, -4], [6, -3], [6, -2], [6, 2], [6, 3], [6, 4],
          [-4, -6], [-3, -6], [-2, -6], [2, -6], [3, -6], [4, -6],
          [-4, 6], [-3, 6], [-2, 6], [2, 6], [3, 6], [4, 6],
          [-1, -4], [-1, -3], [-1, -2], [1, -4], [1, -3], [1, -2],
          [-1, 2], [-1, 3], [-1, 4], [1, 2], [1, 3], [1, 4],
          [-4, -1], [-3, -1], [-2, -1], [-4, 1], [-3, 1], [-2, 1],
          [2, -1], [3, -1], [4, -1], [2, 1], [3, 1], [4, 1],
        ];
        offsets.forEach(([dx, dy]) => out.push([cx + dx, cy + dy]));
        return out;
      })(),
    },
    {
      id: "acorn",
      name: "Acorn",
      coords: [
        [26, 22], [27, 20], [27, 22], [29, 21], [30, 22], [31, 22], [32, 22],
      ],
    },
  ];

  interface SessionSummary {
    id: string;
    presetName: string;
    startedAt: number;
    savedAt: number;
    generations: number;
    peakPop: number;
    finalPop: number;
    birthsTotal: number;
    deathsTotal: number;
    meanBirthsPerGen: number;
    extinct: boolean;
    durationSec: number;
  }

  interface GolState {
    id: string;
    presetName: string;
    grid: Uint8Array;
    gen: number;
    prevAlive: number;
    lastDelta: number;
    peakPop: number;
    birthsTotal: number;
    deathsTotal: number;
    manualEdits: number;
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

  function countAlive(grid: Uint8Array): number {
    let n = 0;
    for (let i = 0; i < grid.length; i++) n += grid[i];
    return n;
  }

  function computeSummary(st: GolState, nowTs: number): SessionSummary {
    const finalPop = countAlive(st.grid);
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));
    const meanBirthsPerGen =
      st.gen > 0 ? Number((st.birthsTotal / st.gen).toFixed(1)) : 0;

    return {
      id: st.id,
      presetName: st.presetName,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      generations: st.gen,
      peakPop: st.peakPop,
      finalPop,
      birthsTotal: st.birthsTotal,
      deathsTotal: st.deathsTotal,
      meanBirthsPerGen,
      extinct: st.gen > 0 && finalPop === 0,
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
      container.innerHTML = `<div class="gol-chart-empty">No run data yet</div>`;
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

  function initGameOfLife() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("gol-app");
    if (!root) return;

    const genEl = document.getElementById("gol-gen")!;
    const aliveEl = document.getElementById("gol-alive")!;
    const densityEl = document.getElementById("gol-density")!;
    const deltaEl = document.getElementById("gol-delta")!;
    const presetSelect = document.getElementById("gol-preset-select") as HTMLSelectElement;
    const stepBtn = document.getElementById("gol-step-btn")!;
    const runBtn = document.getElementById("gol-run-btn")!;
    const randomBtn = document.getElementById("gol-random-btn")!;
    const clearBtn = document.getElementById("gol-clear-btn")!;
    const toggleTelBtn = document.getElementById("gol-toggle-telemetry")!;
    const canvas = document.getElementById("gol-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const telemetryEl = document.getElementById("gol-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("gol-live-grid")!;
    const metaGridEl = document.getElementById("gol-meta-grid")!;
    const sessionsTbody = document.getElementById("gol-sessions-tbody")!;
    const exportBtn = document.getElementById("gol-export-json")!;
    const clearHistoryBtn = document.getElementById("gol-clear-history")!;
    const chartPeakEl = document.getElementById("gol-chart-peak");
    const chartGensEl = document.getElementById("gol-chart-gens");
    const chartBirthsEl = document.getElementById("gol-chart-births");

    presetSelect.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");

    let pastSessions = loadSessions();

    function createFromPreset(preset: PresetDef): GolState {
      const grid = new Uint8Array(ROWS * COLS);
      for (const [x, y] of preset.coords) {
        if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
          grid[y * COLS + x] = 1;
        }
      }
      const alive = countAlive(grid);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        presetName: preset.name,
        grid,
        gen: 0,
        prevAlive: alive,
        lastDelta: 0,
        peakPop: alive,
        birthsTotal: 0,
        deathsTotal: 0,
        manualEdits: 0,
        running: false,
        accumMs: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createFromPreset(PRESETS[0]);
    presetSelect.value = PRESETS[0].id;

    function upsertSession(finalSave = false) {
      if (state.gen === 0 && state.manualEdits === 0 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function stepGeneration() {
      const next = new Uint8Array(ROWS * COLS);
      let births = 0;
      let deaths = 0;
      let alive = 0;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          let neighbors = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = (r + dr + ROWS) % ROWS;
              const nc = (c + dc + COLS) % COLS;
              neighbors += state.grid[nr * COLS + nc];
            }
          }
          const idx = r * COLS + c;
          const cur = state.grid[idx];
          if (cur === 1 && (neighbors === 2 || neighbors === 3)) {
            next[idx] = 1;
            alive += 1;
          } else if (cur === 0 && neighbors === 3) {
            next[idx] = 1;
            births += 1;
            alive += 1;
          } else if (cur === 1) {
            deaths += 1;
          }
        }
      }

      state.grid = next;
      state.gen += 1;
      state.lastDelta = alive - state.prevAlive;
      state.prevAlive = alive;
      state.birthsTotal += births;
      state.deathsTotal += deaths;
      if (alive > state.peakPop) state.peakPop = alive;

      if (alive === 0) {
        state.running = false;
        state.endTimeMs = Date.now();
        upsertSession(true);
      } else if (state.gen % 10 === 0) {
        upsertSession(false);
      }
    }

    function renderHudAndCanvas() {
      const alive = countAlive(state.grid);
      const density = ((alive / (ROWS * COLS)) * 100).toFixed(1);
      genEl.textContent = String(state.gen);
      aliveEl.textContent = String(alive);
      densityEl.textContent = `${density}%`;
      deltaEl.textContent = state.lastDelta > 0 ? `+${state.lastDelta}` : String(state.lastDelta);
      runBtn.textContent = state.running ? "Pause" : "Run";

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0b111a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#38bdf8";
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (state.grid[r * COLS + c]) {
            ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
          }
        }
      }
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Generations", live.generations],
        ["Peak Population", live.peakPop],
        ["Final / Current Pop", live.finalPop],
        ["Births / Deaths", `${live.birthsTotal} / ${live.deathsTotal}`],
        ["Mean Births / Gen", live.meanBirthsPerGen],
        ["Manual Edits", state.manualEdits],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="gol-kpi"><div class="gol-kpi-name">${k}</div><div class="gol-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const metaPeak = n > 0 ? Math.max(...pastSessions.map((s) => s.peakPop || 0)) : 0;
      const metaMaxGens = n > 0 ? Math.max(...pastSessions.map((s) => s.generations || 0)) : 0;
      const totalBirths = pastSessions.reduce((a, s) => a + (s.birthsTotal || 0), 0);
      const extinctCount = pastSessions.filter((s) => s.extinct).length;
      const metaItems: [string, string | number][] = [
        ["Stored Runs", n],
        ["Meta Peak Pop", metaPeak],
        ["Max Generations", metaMaxGens],
        ["Total Births", totalBirths],
        ["Extinct Runs", extinctCount],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="gol-kpi"><div class="gol-kpi-name">${k}</div><div class="gol-kpi-value">${v}</div></div>`)
        .join("");

      const peakPts = pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.peakPop || 0 }));
      const gensPts = pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.generations || 0 }));
      const birthPts = pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.meanBirthsPerGen || 0 }));

      renderLineChart(chartPeakEl, peakPts, "var(--secondary)");
      renderLineChart(chartGensEl, gensPts, "var(--dark)");
      renderLineChart(chartBirthsEl, birthPts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="9">No saved runs yet. Step or run generations to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td>${s.presetName}</td><td>${s.generations}</td><td><strong>${s.peakPop}</strong></td><td>${s.finalPop}</td><td>${s.birthsTotal}</td><td>${s.deathsTotal}</td><td>${s.extinct ? "Yes" : "No"}</td><td>${s.durationSec}</td></tr>`;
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
    renderHudAndCanvas();

    let painting = false;
    let paintVal: 0 | 1 = 1;

    function cellFromPointer(e: PointerEvent): [number, number] | null {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const c = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
      const r = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
      return [r, c];
    }

    const onPointerDown = (e: PointerEvent) => {
      const pos = cellFromPointer(e);
      if (!pos) return;
      const [r, c] = pos;
      const idx = r * COLS + c;
      paintVal = state.grid[idx] ? 0 : 1;
      state.grid[idx] = paintVal;
      state.manualEdits += 1;
      painting = true;
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!painting) return;
      const pos = cellFromPointer(e);
      if (!pos) return;
      const [r, c] = pos;
      const idx = r * COLS + c;
      if (state.grid[idx] !== paintVal) {
        state.grid[idx] = paintVal;
        state.manualEdits += 1;
        renderHudAndCanvas();
      }
    };

    const onPointerUp = () => {
      painting = false;
    };

    const onPresetChange = () => {
      upsertSession(false);
      const chosen = PRESETS.find((p) => p.id === presetSelect.value) || PRESETS[0];
      state = createFromPreset(chosen);
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onStep = () => {
      state.running = false;
      stepGeneration();
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onRun = () => {
      state.running = !state.running;
      if (!state.running) upsertSession(false);
      renderHudAndCanvas();
    };

    const onRandom = () => {
      upsertSession(false);
      const grid = new Uint8Array(ROWS * COLS);
      for (let i = 0; i < grid.length; i++) grid[i] = Math.random() < 0.28 ? 1 : 0;
      const alive = countAlive(grid);
      state = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        presetName: "Random (28%)",
        grid,
        gen: 0,
        prevAlive: alive,
        lastDelta: 0,
        peakPop: alive,
        birthsTotal: 0,
        deathsTotal: 0,
        manualEdits: 0,
        running: false,
        accumMs: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onClear = () => {
      upsertSession(false);
      state = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        presetName: "Blank Canvas",
        grid: new Uint8Array(ROWS * COLS),
        gen: 0,
        prevAlive: 0,
        lastDelta: 0,
        peakPop: 0,
        birthsTotal: 0,
        deathsTotal: 0,
        manualEdits: 0,
        running: false,
        accumMs: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
      renderHudAndCanvas();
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
      a.download = `game-of-life-telemetry-${Date.now()}.json`;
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
          stepGeneration();
        }
        renderHudAndCanvas();
      }
      telemetryTickMs += dtMs;
      if (telemetryTickMs >= 450) {
        telemetryTickMs = 0;
        if (!Boolean(telemetryEl.hidden) && state.running) {
          renderTelemetry();
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    presetSelect.addEventListener("change", onPresetChange);
    stepBtn.addEventListener("click", onStep);
    runBtn.addEventListener("click", onRun);
    randomBtn.addEventListener("click", onRandom);
    clearBtn.addEventListener("click", onClear);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearHistoryBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      presetSelect.removeEventListener("change", onPresetChange);
      stepBtn.removeEventListener("click", onStep);
      runBtn.removeEventListener("click", onRun);
      randomBtn.removeEventListener("click", onRandom);
      clearBtn.removeEventListener("click", onClear);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearHistoryBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initGameOfLife);
  if (document.readyState !== "loading") initGameOfLife();
})();