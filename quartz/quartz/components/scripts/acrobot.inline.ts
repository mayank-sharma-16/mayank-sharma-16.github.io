(() => {
  const STORAGE_KEY = "manknotes_acrobot_sessions_v1";
  const PREF_KEY = "manknotes_acrobot_telemetry_open_v1";
  const WIDTH = 560;
  const HEIGHT = 400;
  const L1 = 1.0;
  const L2 = 1.0;
  const M1 = 1.0;
  const M2 = 1.0;
  const G = 9.81;

  let activeCleanup: (() => void) | null = null;

  type Mode = "energy" | "manual";

  interface SessionSummary {
    id: string;
    mode: Mode;
    startedAt: number;
    savedAt: number;
    swings: number;
    peakHeight: number;
    effort: number;
    impulses: number;
    durationSec: number;
  }

  interface AcrobotState {
    id: string;
    mode: Mode;
    theta1: number; // angle from downward vertical
    theta2: number; // relative elbow angle
    omega1: number;
    omega2: number;
    maxTorque: number;
    damping: number;
    targetRatio: number;
    lastTorque: number;
    lastHeight: number;
    peakHeight: number;
    energy: number;
    effort: number;
    swings: number;
    impulses: number;
    armedForSwing: boolean;
    trail: [number, number][];
    running: boolean;
    ticks: number;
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

  function computeTipHeight(theta1: number, theta2: number): number {
    const y1 = L1 * Math.cos(theta1);
    const y2 = y1 + L2 * Math.cos(theta1 + theta2);
    // Positive = higher above pivot (inverted = +2.0)
    return -y2;
  }

  function computeEnergy(st: AcrobotState): number {
    const y1 = -L1 * Math.cos(st.theta1);
    const y2 = y1 - L2 * Math.cos(st.theta1 + st.theta2);
    const potential = M1 * G * y1 + M2 * G * y2;
    const vx1 = L1 * Math.cos(st.theta1) * st.omega1;
    const vy1 = L1 * Math.sin(st.theta1) * st.omega1;
    const vx2 = vx1 + L2 * Math.cos(st.theta1 + st.theta2) * (st.omega1 + st.omega2);
    const vy2 = vy1 + L2 * Math.sin(st.theta1 + st.theta2) * (st.omega1 + st.omega2);
    const kinetic = 0.5 * M1 * (vx1 * vx1 + vy1 * vy1) + 0.5 * M2 * (vx2 * vx2 + vy2 * vy2);
    return potential + kinetic;
  }

  function computeSummary(st: AcrobotState, nowTs: number): SessionSummary {
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));
    return {
      id: st.id,
      mode: st.mode,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      swings: st.swings,
      peakHeight: Number(st.peakHeight.toFixed(2)),
      effort: Number(st.effort.toFixed(1)),
      impulses: st.impulses,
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
      container.innerHTML = `<div class="acb-chart-empty">No run data yet</div>`;
      return;
    }
    const width = 280;
    const height = 140;
    const padL = 38;
    const padR = 10;
    const padT = 10;
    const padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const vals = points.map((p) => p.y);
    let minY = Math.min(...vals);
    let maxY = Math.max(...vals);
    if (minY === maxY) {
      minY = minY - 1;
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
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${maxY.toFixed(1)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${minY.toFixed(1)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">R1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">R${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initAcrobot() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("acb-app");
    if (!root) return;

    const heightEl = document.getElementById("acb-height")!;
    const swingsEl = document.getElementById("acb-swings")!;
    const torqueEl = document.getElementById("acb-torque")!;
    const energyEl = document.getElementById("acb-energy")!;
    const modeSelect = document.getElementById("acb-mode-select") as HTMLSelectElement;
    const stepBtn = document.getElementById("acb-step-btn")!;
    const runBtn = document.getElementById("acb-run-btn")!;
    const impulseBtn = document.getElementById("acb-impulse-btn")!;
    const resetBtn = document.getElementById("acb-reset-btn")!;
    const toggleTelBtn = document.getElementById("acb-toggle-telemetry")!;
    const tauInput = document.getElementById("acb-tau") as HTMLInputElement;
    const dampInput = document.getElementById("acb-damp") as HTMLInputElement;
    const targetInput = document.getElementById("acb-target") as HTMLInputElement;
    const tauValEl = document.getElementById("acb-val-tau")!;
    const dampValEl = document.getElementById("acb-val-damp")!;
    const targetValEl = document.getElementById("acb-val-target")!;
    const ccwBtn = document.getElementById("acb-ccw-btn")!;
    const cwBtn = document.getElementById("acb-cw-btn")!;
    const canvas = document.getElementById("acb-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const telemetryEl = document.getElementById("acb-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("acb-live-grid")!;
    const metaGridEl = document.getElementById("acb-meta-grid")!;
    const sessionsTbody = document.getElementById("acb-sessions-tbody")!;
    const exportBtn = document.getElementById("acb-export-json")!;
    const clearHistoryBtn = document.getElementById("acb-clear-history")!;
    const chartHeightEl = document.getElementById("acb-chart-height");
    const chartSwingsEl = document.getElementById("acb-chart-swings");
    const chartEffortEl = document.getElementById("acb-chart-effort");

    let pastSessions = loadSessions();
    let heldDir = 0; // -1 CCW, +1 CW
    const keysDown = new Set<string>();

    function createState(mode: Mode): AcrobotState {
      const theta1 = 0.28 + (Math.random() - 0.5) * 0.2;
      const theta2 = 0.15;
      const h = computeTipHeight(theta1, theta2);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        mode,
        theta1,
        theta2,
        omega1: 0,
        omega2: 0,
        maxTorque: parseFloat(tauInput.value),
        damping: parseFloat(dampInput.value),
        targetRatio: parseFloat(targetInput.value),
        lastTorque: 0,
        lastHeight: h,
        peakHeight: h,
        energy: 0,
        effort: 0,
        swings: 0,
        impulses: 0,
        armedForSwing: true,
        trail: [],
        running: true,
        ticks: 0,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createState((modeSelect.value as Mode) || "energy");

    function upsertSession(finalSave = false) {
      if (state.ticks < 30 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function computeControllerTorque(st: AcrobotState): number {
      if (st.mode === "manual") {
        let dir = heldDir;
        if (keysDown.has("ArrowLeft") || keysDown.has("a") || keysDown.has("A")) dir -= 1;
        if (keysDown.has("ArrowRight") || keysDown.has("d") || keysDown.has("D")) dir += 1;
        dir = Math.max(-1, Math.min(1, dir));
        return dir * st.maxTorque;
      }
      // Energy-pumping + elbow damping swing-up heuristic
      const pump = Math.sign(st.omega1 * Math.cos(st.theta1) + 0.001) * st.maxTorque * 0.85;
      const fold = -st.theta2 * 1.4 - st.omega2 * 0.45;
      const raw = pump + fold;
      return Math.max(-st.maxTorque, Math.min(st.maxTorque, raw));
    }

    function stepPhysics(dtSec: number) {
      const substeps = 4;
      const h = dtSec / substeps;
      const tau = computeControllerTorque(state);
      state.lastTorque = tau;

      for (let s = 0; s < substeps; s++) {
        const t1 = state.theta1;
        const t2 = state.theta2;
        const w1 = state.omega1;
        const w2 = state.omega2;

        const c1 = Math.sin(t1);
        const c12 = Math.sin(t1 + t2);
        const cos2 = Math.cos(t2);

        const d1 = M1 * L1 * L1 + M2 * (L1 * L1 + L2 * L2 + 2 * L1 * L2 * cos2) + 0.4;
        const d2 = M2 * (L2 * L2 + L1 * L2 * cos2) + 0.25;

        const g1 = -(M1 + M2) * L1 * G * c1 - M2 * L2 * G * c12;
        const g2 = -M2 * L2 * G * c12;

        const coupling = M2 * L1 * L2 * Math.sin(t2);
        const a2 = (tau + g2 - coupling * w1 * w1 * 0.35 - state.damping * w2) / d2;
        const a1 = (g1 - d2 * a2 + coupling * w2 * w2 * 0.25 - state.damping * w1) / d1;

        state.omega1 = Math.max(-14, Math.min(14, w1 + a1 * h));
        state.omega2 = Math.max(-16, Math.min(16, w2 + a2 * h));
        state.theta1 += state.omega1 * h;
        state.theta2 += state.omega2 * h;
      }

      const tipH = computeTipHeight(state.theta1, state.theta2);
      state.lastHeight = tipH;
      if (tipH > state.peakHeight) state.peakHeight = tipH;
      state.energy = computeEnergy(state);
      state.effort += Math.abs(tau) * dtSec;
      state.ticks += 1;

      if (tipH < state.targetRatio - 0.35) {
        state.armedForSwing = true;
      } else if (tipH >= state.targetRatio && state.armedForSwing) {
        state.swings += 1;
        state.armedForSwing = false;
      }

      const pivotX = WIDTH / 2;
      const pivotY = HEIGHT / 2 + 25;
      const scale = 78;
      const x1 = pivotX + L1 * Math.sin(state.theta1) * scale;
      const y1 = pivotY + L1 * Math.cos(state.theta1) * scale;
      const x2 = x1 + L2 * Math.sin(state.theta1 + state.theta2) * scale;
      const y2 = y1 + L2 * Math.cos(state.theta1 + state.theta2) * scale;
      state.trail.push([x2, y2]);
      if (state.trail.length > 75) state.trail.shift();

      if (state.ticks % 180 === 0) {
        upsertSession(false);
      }
    }

    function renderHudAndCanvas() {
      heightEl.textContent = state.lastHeight.toFixed(2);
      swingsEl.textContent = String(state.swings);
      torqueEl.textContent = state.lastTorque.toFixed(1);
      energyEl.textContent = state.energy.toFixed(1);
      runBtn.textContent = state.running ? "Pause" : "Run";

      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = "#09111b";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      const pivotX = WIDTH / 2;
      const pivotY = HEIGHT / 2 + 25;
      const scale = 78;

      // Target height line
      const targetY = pivotY - state.targetRatio * scale;
      ctx.save();
      ctx.strokeStyle = "rgba(74, 222, 128, 0.55)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(18, targetY);
      ctx.lineTo(WIDTH - 18, targetY);
      ctx.stroke();
      ctx.restore();

      // Tip trail
      if (state.trail.length > 1) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        state.trail.forEach(([tx, ty], i) => {
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.stroke();
      }

      const x1 = pivotX + L1 * Math.sin(state.theta1) * scale;
      const y1 = pivotY + L1 * Math.cos(state.theta1) * scale;
      const x2 = x1 + L2 * Math.sin(state.theta1 + state.theta2) * scale;
      const y2 = y1 + L2 * Math.cos(state.theta1 + state.theta2) * scale;

      // Link 1
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Link 2 (actuated)
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Joints
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fb923c";
      ctx.beginPath();
      ctx.arc(x1, y1, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(x2, y2, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Controller", state.mode === "energy" ? "Energy" : "Manual"],
        ["Goal Swings", live.swings],
        ["Peak Tip Height", live.peakHeight.toFixed(2)],
        ["Control Effort", live.effort.toFixed(1)],
        ["Impulses", live.impulses],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="acb-kpi"><div class="acb-kpi-name">${k}</div><div class="acb-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const metaPeak = n > 0 ? Math.max(...pastSessions.map((s) => s.peakHeight || 0)).toFixed(2) : "0.00";
      const totalSwings = pastSessions.reduce((a, s) => a + (s.swings || 0), 0);
      const meanEffort =
        n > 0 ? (pastSessions.reduce((a, s) => a + (s.effort || 0), 0) / n).toFixed(1) : "0.0";
      const totalImpulses = pastSessions.reduce((a, s) => a + (s.impulses || 0), 0);
      const metaItems: [string, string | number][] = [
        ["Stored Runs", n],
        ["Meta Peak H", metaPeak],
        ["Total Swings", totalSwings],
        ["Mean Effort", meanEffort],
        ["Total Impulses", totalImpulses],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="acb-kpi"><div class="acb-kpi-name">${k}</div><div class="acb-kpi-value">${v}</div></div>`)
        .join("");

      renderLineChart(
        chartHeightEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.peakHeight || 0 })),
        "var(--secondary)"
      );
      renderLineChart(
        chartSwingsEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.swings || 0 })),
        "var(--dark)"
      );
      renderLineChart(
        chartEffortEl,
        pastSessions.map((s, i) => ({ label: `R${i + 1}`, y: s.effort || 0 })),
        "var(--darkgray)"
      );

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="7">No saved runs yet. Let the Acrobot swing to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td>${s.mode === "energy" ? "Energy" : "Manual"}</td><td>${s.swings}</td><td><strong>${s.peakHeight.toFixed(2)}</strong></td><td>${s.effort.toFixed(1)}</td><td>${s.impulses}</td><td>${s.durationSec}</td></tr>`;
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

    const onParamInput = () => {
      state.maxTorque = parseFloat(tauInput.value);
      state.damping = parseFloat(dampInput.value);
      state.targetRatio = parseFloat(targetInput.value);
      tauValEl.textContent = state.maxTorque.toFixed(1);
      dampValEl.textContent = state.damping.toFixed(2);
      targetValEl.textContent = state.targetRatio.toFixed(2);
    };

    const onModeChange = () => {
      upsertSession(false);
      state = createState((modeSelect.value as Mode) || "energy");
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onStep = () => {
      state.running = false;
      stepPhysics(0.02);
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onRun = () => {
      state.running = !state.running;
      if (!state.running) upsertSession(false);
      renderHudAndCanvas();
    };

    const onImpulse = () => {
      state.omega1 += (Math.random() < 0.5 ? -1 : 1) * 3.2;
      state.omega2 += (Math.random() < 0.5 ? -1 : 1) * 3.8;
      state.impulses += 1;
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onReset = () => {
      upsertSession(false);
      state = createState((modeSelect.value as Mode) || "energy");
      renderHudAndCanvas();
      renderTelemetry();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      keysDown.add(e.key);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.key);
    };

    const setCcw = (active: boolean) => {
      heldDir = active ? -1 : 0;
    };
    const setCw = (active: boolean) => {
      heldDir = active ? 1 : 0;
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
      a.download = `acrobot-telemetry-${Date.now()}.json`;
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
      const dtSec = Math.min(0.04, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      if (state.running) {
        stepPhysics(dtSec);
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

    modeSelect.addEventListener("change", onModeChange);
    tauInput.addEventListener("input", onParamInput);
    dampInput.addEventListener("input", onParamInput);
    targetInput.addEventListener("input", onParamInput);
    stepBtn.addEventListener("click", onStep);
    runBtn.addEventListener("click", onRun);
    impulseBtn.addEventListener("click", onImpulse);
    resetBtn.addEventListener("click", onReset);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    ccwBtn.addEventListener("pointerdown", () => setCcw(true));
    ccwBtn.addEventListener("pointerup", () => setCcw(false));
    ccwBtn.addEventListener("pointercancel", () => setCcw(false));
    ccwBtn.addEventListener("pointerleave", () => setCcw(false));
    cwBtn.addEventListener("pointerdown", () => setCw(true));
    cwBtn.addEventListener("pointerup", () => setCw(false));
    cwBtn.addEventListener("pointercancel", () => setCw(false));
    cwBtn.addEventListener("pointerleave", () => setCw(false));
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearHistoryBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      modeSelect.removeEventListener("change", onModeChange);
      tauInput.removeEventListener("input", onParamInput);
      dampInput.removeEventListener("input", onParamInput);
      targetInput.removeEventListener("input", onParamInput);
      stepBtn.removeEventListener("click", onStep);
      runBtn.removeEventListener("click", onRun);
      impulseBtn.removeEventListener("click", onImpulse);
      resetBtn.removeEventListener("click", onReset);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearHistoryBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initAcrobot);
  if (document.readyState !== "loading") initAcrobot();
})();