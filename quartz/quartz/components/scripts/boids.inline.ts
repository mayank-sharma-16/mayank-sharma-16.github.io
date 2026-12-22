(() => {
  const STORAGE_KEY = "manknotes_boids_sessions_v1";
  const PREF_KEY = "manknotes_boids_telemetry_open_v1";
  const WIDTH = 640;
  const HEIGHT = 400;
  const PERCEPTION_R = 54;
  const SEPARATION_R = 20;
  const MAX_SPEED = 175;
  const MIN_SPEED = 65;

  let activeCleanup: (() => void) | null = null;

  interface PresetDef {
    id: string;
    name: string;
    sep: number;
    ali: number;
    coh: number;
    count: number;
  }

  const PRESETS: PresetDef[] = [
    { id: "schooling", name: "Balanced Schooling", sep: 1.5, ali: 1.0, coh: 1.0, count: 90 },
    { id: "tornado", name: "Tight Vortex / Milling", sep: 1.1, ali: 0.45, coh: 2.3, count: 120 },
    { id: "stream", name: "Aligned Stream", sep: 1.3, ali: 2.8, coh: 0.6, count: 100 },
    { id: "scatter", name: "Dispersed / Repulsive", sep: 3.4, ali: 0.4, coh: 0.25, count: 75 },
  ];

  interface Boid {
    x: number;
    y: number;
    vx: number;
    vy: number;
  }

  interface Pulse {
    x: number;
    y: number;
    ageSec: number;
    maxAgeSec: number;
  }

  interface SessionSummary {
    id: string;
    presetName: string;
    startedAt: number;
    savedAt: number;
    count: number;
    meanOrder: number;
    peakOrder: number;
    meanNnDist: number;
    pulses: number;
    durationSec: number;
  }

  interface BoidsState {
    id: string;
    presetName: string;
    boids: Boid[];
    pulses: Pulse[];
    pulseCount: number;
    sep: number;
    ali: number;
    coh: number;
    running: boolean;
    ticks: number;
    orderSum: number;
    peakOrder: number;
    lastOrder: number;
    lastSpeed: number;
    lastNnDist: number;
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

  function createBoids(n: number): Boid[] {
    const out: Boid[] = [];
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = MIN_SPEED + Math.random() * (MAX_SPEED - MIN_SPEED);
      out.push({
        x: Math.random() * WIDTH,
        y: Math.random() * HEIGHT,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
      });
    }
    return out;
  }

  function computeSummary(st: BoidsState, nowTs: number): SessionSummary {
    const meanOrder = st.ticks > 0 ? Number((st.orderSum / st.ticks).toFixed(3)) : Number(st.lastOrder.toFixed(3));
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));
    return {
      id: st.id,
      presetName: st.presetName,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      count: st.boids.length,
      meanOrder,
      peakOrder: Number(st.peakOrder.toFixed(3)),
      meanNnDist: Number(st.lastNnDist.toFixed(1)),
      pulses: st.pulseCount,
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
      container.innerHTML = `<div class="boid-chart-empty">No run data yet</div>`;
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
      minY = Math.max(0, minY - 0.1);
      maxY = maxY + 0.1;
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
    const fmt = (v: number) => (maxY <= 1.2 ? v.toFixed(2) : String(Math.round(v)));
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${fmt(maxY)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${fmt(minY)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">R1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">R${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initBoids() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("boid-app");
    if (!root) return;

    const countEl = document.getElementById("boid-count")!;
    const orderEl = document.getElementById("boid-order")!;
    const speedEl = document.getElementById("boid-speed")!;
    const pulsesEl = document.getElementById("boid-pulses")!;
    const presetSelect = document.getElementById("boid-preset-select") as HTMLSelectElement;
    const runBtn = document.getElementById("boid-run-btn")!;
    const resetBtn = document.getElementById("boid-reset-btn")!;
    const toggleTelBtn = document.getElementById("boid-toggle-telemetry")!;
    const sepInput = document.getElementById("boid-sep") as HTMLInputElement;
    const aliInput = document.getElementById("boid-ali") as HTMLInputElement;
    const cohInput = document.getElementById("boid-coh") as HTMLInputElement;
    const cntInput = document.getElementById("boid-cnt") as HTMLInputElement;
    const sepValEl = document.getElementById("boid-val-sep")!;
    const aliValEl = document.getElementById("boid-val-ali")!;
    const cohValEl = document.getElementById("boid-val-coh")!;
    const cntValEl = document.getElementById("boid-val-cnt")!;
    const canvas = document.getElementById("boid-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const telemetryEl = document.getElementById("boid-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("boid-live-grid")!;
    const metaGridEl = document.getElementById("boid-meta-grid")!;
    const sessionsTbody = document.getElementById("boid-sessions-tbody")!;
    const exportBtn = document.getElementById("boid-export-json")!;
    const clearHistoryBtn = document.getElementById("boid-clear-history")!;
    const chartOrderEl = document.getElementById("boid-chart-order");
    const chartSpacingEl = document.getElementById("boid-chart-spacing");
    const chartPulsesEl = document.getElementById("boid-chart-pulses");

    presetSelect.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");

    let pastSessions = loadSessions();

    function createStateFromPreset(preset: PresetDef): BoidsState {
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        presetName: preset.name,
        boids: createBoids(preset.count),
        pulses: [],
        pulseCount: 0,
        sep: preset.sep,
        ali: preset.ali,
        coh: preset.coh,
        running: true,
        ticks: 0,
        orderSum: 0,
        peakOrder: 0,
        lastOrder: 0,
        lastSpeed: 0,
        lastNnDist: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createStateFromPreset(PRESETS[0]);

    function syncSlidersFromState() {
      presetSelect.value = PRESETS.find((p) => p.name === state.presetName)?.id || PRESETS[0].id;
      sepInput.value = String(state.sep);
      aliInput.value = String(state.ali);
      cohInput.value = String(state.coh);
      cntInput.value = String(state.boids.length);
      sepValEl.textContent = state.sep.toFixed(2);
      aliValEl.textContent = state.ali.toFixed(2);
      cohValEl.textContent = state.coh.toFixed(2);
      cntValEl.textContent = String(state.boids.length);
    }

    function upsertSession(finalSave = false) {
      if (state.ticks < 10 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function stepBoids(dtSec: number) {
      const boids = state.boids;
      const n = boids.length;
      if (n === 0) return;

      const nextVx = new Float32Array(n);
      const nextVy = new Float32Array(n);

      let sumDirX = 0;
      let sumDirY = 0;
      let sumSpeed = 0;
      let sumNnDist = 0;

      for (let i = 0; i < n; i++) {
        const b = boids[i];
        let sepX = 0;
        let sepY = 0;
        let aliX = 0;
        let aliY = 0;
        let cohX = 0;
        let cohY = 0;
        let neighbors = 0;
        let minDist = Infinity;

        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const o = boids[j];
          const dx = o.x - b.x;
          const dy = o.y - b.y;
          const d = Math.hypot(dx, dy);
          if (d < minDist) minDist = d;
          if (d < PERCEPTION_R && d > 0.0001) {
            neighbors += 1;
            aliX += o.vx;
            aliY += o.vy;
            cohX += o.x;
            cohY += o.y;
            if (d < SEPARATION_R) {
              sepX -= dx / d;
              sepY -= dy / d;
            }
          }
        }

        if (minDist < Infinity) sumNnDist += minDist;

        let ax = sepX * state.sep * 95;
        let ay = sepY * state.sep * 95;

        if (neighbors > 0) {
          aliX = (aliX / neighbors - b.vx) * state.ali * 1.8;
          aliY = (aliY / neighbors - b.vy) * state.ali * 1.8;
          cohX = (cohX / neighbors - b.x) * state.coh * 0.9;
          cohY = (cohY / neighbors - b.y) * state.coh * 0.9;
          ax += aliX + cohX;
          ay += aliY + cohY;
        }

        for (const p of state.pulses) {
          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const d = Math.hypot(dx, dy);
          const radius = 140;
          if (d < radius && d > 0.001) {
            const strength = (1 - d / radius) * 420;
            ax += (dx / d) * strength;
            ay += (dy / d) * strength;
          }
        }

        let vx = b.vx + ax * dtSec;
        let vy = b.vy + ay * dtSec;
        const spd = Math.hypot(vx, vy) || 1;
        const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, spd));
        vx = (vx / spd) * clamped;
        vy = (vy / spd) * clamped;

        nextVx[i] = vx;
        nextVy[i] = vy;

        sumDirX += vx / clamped;
        sumDirY += vy / clamped;
        sumSpeed += clamped;
      }

      for (let i = 0; i < n; i++) {
        const b = boids[i];
        b.vx = nextVx[i];
        b.vy = nextVy[i];
        b.x = (b.x + b.vx * dtSec + WIDTH) % WIDTH;
        b.y = (b.y + b.vy * dtSec + HEIGHT) % HEIGHT;
      }

      for (let i = state.pulses.length - 1; i >= 0; i--) {
        state.pulses[i].ageSec += dtSec;
        if (state.pulses[i].ageSec >= state.pulses[i].maxAgeSec) {
          state.pulses.splice(i, 1);
        }
      }

      const order = Math.hypot(sumDirX, sumDirY) / n;
      state.lastOrder = order;
      state.lastSpeed = sumSpeed / n;
      state.lastNnDist = sumNnDist / n;
      state.ticks += 1;
      state.orderSum += order;
      if (order > state.peakOrder) state.peakOrder = order;

      if (state.ticks % 120 === 0) {
        upsertSession(false);
      }
    }

    function renderHudAndCanvas() {
      countEl.textContent = String(state.boids.length);
      orderEl.textContent = state.lastOrder.toFixed(2);
      speedEl.textContent = state.lastSpeed.toFixed(0);
      pulsesEl.textContent = String(state.pulseCount);
      runBtn.textContent = state.running ? "Pause" : "Run";

      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = "#09111b";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      for (const p of state.pulses) {
        const frac = p.ageSec / p.maxAgeSec;
        ctx.strokeStyle = `rgba(250, 204, 21, ${Math.max(0, 1 - frac)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12 + frac * 120, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const b of state.boids) {
        const ang = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(ang);
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -4);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Population", live.count],
        ["Order (Φ)", live.meanOrder.toFixed(3)],
        ["Peak Order", live.peakOrder.toFixed(3)],
        ["Mean NN Dist", `${live.meanNnDist} px`],
        ["Scatter Pulses", live.pulses],
        ["Ticks", state.ticks],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="boid-kpi"><div class="boid-kpi-name">${k}</div><div class="boid-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const metaPeakOrder = n > 0 ? Math.max(...pastSessions.map((s) => s.peakOrder || 0)).toFixed(3) : "0.000";
      const metaMeanOrder =
        n > 0 ? (pastSessions.reduce((a, s) => a + (s.meanOrder || 0), 0) / n).toFixed(3) : "0.000";
      const metaNn =
        n > 0 ? (pastSessions.reduce((a, s) => a + (s.meanNnDist || 0), 0) / n).toFixed(1) : "0.0";
      const totalPulses = pastSessions.reduce((a, s) => a + (s.pulses || 0), 0);
      const metaItems: [string, string | number][] = [
        ["Stored Runs", n],
        ["Meta Mean Φ", metaMeanOrder],
        ["Meta Peak Φ", metaPeakOrder],
        ["Meta NN Dist", `${metaNn} px`],
        ["Total Pulses", totalPulses],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="boid-kpi"><div class="boid-kpi-name">${k}</div><div class="boid-kpi-value">${v}</div></div>`)
        .join("");

      const orderPts = pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.peakOrder || 0 }));
      const spacingPts = pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.meanNnDist || 0 }));
      const pulsePts = pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.pulses || 0 }));

      renderLineChart(chartOrderEl, orderPts, "var(--secondary)");
      renderLineChart(chartSpacingEl, spacingPts, "var(--dark)");
      renderLineChart(chartPulsesEl, pulsePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="8">No saved runs yet. Let the flock run to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td>${s.presetName}</td><td>${s.count}</td><td>${s.meanOrder.toFixed(3)}</td><td><strong>${s.peakOrder.toFixed(3)}</strong></td><td>${s.meanNnDist}</td><td>${s.pulses}</td><td>${s.durationSec}</td></tr>`;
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
    syncSlidersFromState();
    stepBoids(0.016);
    renderHudAndCanvas();

    const onPresetChange = () => {
      upsertSession(false);
      const chosen = PRESETS.find((p) => p.id === presetSelect.value) || PRESETS[0];
      state = createStateFromPreset(chosen);
      syncSlidersFromState();
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onSliderInput = () => {
      state.sep = parseFloat(sepInput.value);
      state.ali = parseFloat(aliInput.value);
      state.coh = parseFloat(cohInput.value);
      const targetCount = parseInt(cntInput.value, 10);
      if (targetCount !== state.boids.length) {
        state.boids = createBoids(targetCount);
      }
      sepValEl.textContent = state.sep.toFixed(2);
      aliValEl.textContent = state.ali.toFixed(2);
      cohValEl.textContent = state.coh.toFixed(2);
      cntValEl.textContent = String(state.boids.length);
      renderHudAndCanvas();
    };

    const onCanvasClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
      state.pulses.push({ x, y, ageSec: 0, maxAgeSec: 0.75 });
      state.pulseCount += 1;
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onRunClick = () => {
      state.running = !state.running;
      if (!state.running) upsertSession(false);
      renderHudAndCanvas();
    };

    const onResetClick = () => {
      upsertSession(false);
      const chosen = PRESETS.find((p) => p.id === presetSelect.value) || PRESETS[0];
      state = createStateFromPreset({
        ...chosen,
        sep: state.sep,
        ali: state.ali,
        coh: state.coh,
        count: state.boids.length,
      });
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
      a.download = `boids-telemetry-${Date.now()}.json`;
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
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      if (state.running) {
        stepBoids(dtSec);
        renderHudAndCanvas();
      }
      telemetryTickMs += dtSec * 1000;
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
    sepInput.addEventListener("input", onSliderInput);
    aliInput.addEventListener("input", onSliderInput);
    cohInput.addEventListener("input", onSliderInput);
    cntInput.addEventListener("input", onSliderInput);
    canvas.addEventListener("click", onCanvasClick);
    runBtn.addEventListener("click", onRunClick);
    resetBtn.addEventListener("click", onResetClick);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearHistoryBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      presetSelect.removeEventListener("change", onPresetChange);
      sepInput.removeEventListener("input", onSliderInput);
      aliInput.removeEventListener("input", onSliderInput);
      cohInput.removeEventListener("input", onSliderInput);
      cntInput.removeEventListener("input", onSliderInput);
      canvas.removeEventListener("click", onCanvasClick);
      runBtn.removeEventListener("click", onRunClick);
      resetBtn.removeEventListener("click", onResetClick);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearHistoryBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initBoids);
  if (document.readyState !== "loading") initBoids();
})();