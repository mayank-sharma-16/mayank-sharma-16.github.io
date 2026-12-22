(() => {
  const STORAGE_KEY = "manknotes_asteroids_sessions_v1";
  const PREF_KEY = "manknotes_asteroids_telemetry_open_v1";
  const CANVAS_W = 560;
  const CANVAS_H = 420;
  const SHIP_R = 13;
  const TURN_SPEED = 4.3;
  const THRUST = 260;
  const DRAG = 0.992;
  const BULLET_SPEED = 490;
  const BULLET_LIFE = 1.15;
  const FIRE_COOLDOWN_MS = 180;

  let activeCleanup: (() => void) | null = null;

  interface Bullet {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
  }

  interface Asteroid {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    tier: 3 | 2 | 1; // 3 = large, 2 = medium, 1 = small
    offsets: number[];
  }

  interface SessionSummary {
    id: string;
    startedAt: number;
    savedAt: number;
    ended: boolean;
    wave: number;
    score: number;
    shotsFired: number;
    shotsHit: number;
    accuracyPct: number;
    asteroidsDestroyed: number;
    livesLost: number;
    controlEvents: number;
    avgIntervalMs: number;
    medianIntervalMs: number;
    minIntervalMs: number;
    maxIntervalMs: number;
    durationSec: number;
  }

  interface AsteroidsState {
    id: string;
    shipX: number;
    shipY: number;
    shipVx: number;
    shipVy: number;
    angle: number;
    invulnSec: number;
    bullets: Bullet[];
    asteroids: Asteroid[];
    wave: number;
    score: number;
    lives: number;
    livesLost: number;
    shotsFired: number;
    shotsHit: number;
    asteroidsDestroyed: number;
    controlEvents: number;
    controlIntervalsMs: number[];
    lastControlPerfMs: number;
    lastFirePerfMs: number;
    lastInputMask: number;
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

  function wrapCoord(v: number, max: number): number {
    if (v < 0) return v + max;
    if (v >= max) return v - max;
    return v;
  }

  function makeAsteroid(x: number, y: number, tier: 3 | 2 | 1, wave: number): Asteroid {
    const radius = tier === 3 ? 34 : tier === 2 ? 21 : 12;
    const speedScale = 1 + (wave - 1) * 0.1;
    const baseSpeed = (tier === 3 ? 58 : tier === 2 ? 95 : 138) * speedScale;
    const ang = Math.random() * Math.PI * 2;
    const verts = 10;
    const offsets: number[] = [];
    for (let i = 0; i < verts; i++) {
      offsets.push(0.78 + Math.random() * 0.36);
    }
    return {
      x,
      y,
      vx: Math.cos(ang) * baseSpeed,
      vy: Math.sin(ang) * baseSpeed,
      radius,
      tier,
      offsets,
    };
  }

  function spawnWave(wave: number, shipX: number, shipY: number): Asteroid[] {
    const count = Math.min(9, 3 + wave);
    const list: Asteroid[] = [];
    for (let i = 0; i < count; i++) {
      let x = Math.random() * CANVAS_W;
      let y = Math.random() * CANVAS_H;
      if (Math.hypot(x - shipX, y - shipY) < 120) {
        x = (x + CANVAS_W / 2) % CANVAS_W;
        y = (y + CANVAS_H / 2) % CANVAS_H;
      }
      list.push(makeAsteroid(x, y, 3, wave));
    }
    return list;
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(state: AsteroidsState, nowTs: number): SessionSummary {
    const intervals = state.controlIntervalsMs;
    const count = intervals.length;
    const sumInt = intervals.reduce((a, b) => a + b, 0);
    const avgIntervalMs = count > 0 ? Math.round(sumInt / count) : 0;
    const medianIntervalMs = Math.round(median(intervals));
    const minIntervalMs = count > 0 ? Math.round(Math.min(...intervals)) : 0;
    const maxIntervalMs = count > 0 ? Math.round(Math.max(...intervals)) : 0;
    const endRef = state.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - state.startTimeMs) / 1000).toFixed(1));
    const accuracyPct =
      state.shotsFired > 0 ? Number(((state.shotsHit / state.shotsFired) * 100).toFixed(1)) : 0;

    return {
      id: state.id,
      startedAt: state.startTimeMs,
      savedAt: nowTs,
      ended: state.gameOver,
      wave: state.wave,
      score: state.score,
      shotsFired: state.shotsFired,
      shotsHit: state.shotsHit,
      accuracyPct,
      asteroidsDestroyed: state.asteroidsDestroyed,
      livesLost: state.livesLost,
      controlEvents: state.controlEvents,
      avgIntervalMs,
      medianIntervalMs,
      minIntervalMs,
      maxIntervalMs,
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
      container.innerHTML = `<div class="ast-chart-empty">No session data yet</div>`;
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

  function initAsteroids() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("ast-app");
    if (!root) return;

    const scoreEl = document.getElementById("ast-score")!;
    const bestEl = document.getElementById("ast-best")!;
    const waveEl = document.getElementById("ast-wave")!;
    const livesEl = document.getElementById("ast-lives")!;
    const pauseBtn = document.getElementById("ast-pause-btn") as HTMLButtonElement;
    const newBtn = document.getElementById("ast-new-session")!;
    const toggleTelBtn = document.getElementById("ast-toggle-telemetry")!;
    const canvas = document.getElementById("ast-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const overlayEl = document.getElementById("ast-overlay") as HTMLElement;
    const overlayTitleEl = document.getElementById("ast-overlay-title")!;
    const overlaySummaryEl = document.getElementById("ast-overlay-summary")!;
    const overlayRestartBtn = document.getElementById("ast-overlay-restart")!;
    const telemetryEl = document.getElementById("ast-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("ast-live-grid")!;
    const metaGridEl = document.getElementById("ast-meta-grid")!;
    const sessionsTbody = document.getElementById("ast-sessions-tbody")!;
    const exportBtn = document.getElementById("ast-export-json")!;
    const clearBtn = document.getElementById("ast-clear-history")!;
    const chartHighEl = document.getElementById("ast-chart-high");
    const chartAccEl = document.getElementById("ast-chart-acc");
    const chartPaceEl = document.getElementById("ast-chart-pace");

    let pastSessions = loadSessions();

    function createSession(): AsteroidsState {
      const shipX = CANVAS_W / 2;
      const shipY = CANVAS_H / 2;
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        shipX,
        shipY,
        shipVx: 0,
        shipVy: 0,
        angle: -Math.PI / 2,
        invulnSec: 1.5,
        bullets: [],
        asteroids: spawnWave(1, shipX, shipY),
        wave: 1,
        score: 0,
        lives: 3,
        livesLost: 0,
        shotsFired: 0,
        shotsHit: 0,
        asteroidsDestroyed: 0,
        controlEvents: 0,
        controlIntervalsMs: [],
        lastControlPerfMs: performance.now(),
        lastFirePerfMs: 0,
        lastInputMask: 0,
        paused: false,
        gameOver: false,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createSession();

    const keys = {
      left: false,
      right: false,
      thrust: false,
      fire: false,
    };

    function getBestScore(): number {
      const storedMax = pastSessions.reduce((m, s) => Math.max(m, s.score || 0), 0);
      return Math.max(storedMax, state.score);
    }

    function upsertSession(finalSave = false) {
      const hasActivity =
        state.score > 0 || state.shotsFired > 0 || state.controlEvents > 0 || state.livesLost > 0;
      if (!hasActivity && !finalSave) return;
      const nowTs = Date.now();
      if (state.gameOver && !state.endTimeMs) state.endTimeMs = nowTs;
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function renderHudAndOverlay() {
      scoreEl.textContent = String(state.score);
      bestEl.textContent = String(getBestScore());
      waveEl.textContent = String(state.wave);
      livesEl.textContent = String(state.lives);
      pauseBtn.textContent = state.paused ? "Resume" : "Pause";

      if (state.gameOver) {
        const s = computeSummary(state, Date.now());
        overlayTitleEl.textContent = "Game Over";
        overlaySummaryEl.textContent = `Score: ${s.score} · Wave: ${s.wave} · Accuracy: ${s.accuracyPct}%`;
        overlayEl.hidden = false;
      } else {
        overlayEl.hidden = true;
      }
    }

    function drawCanvas() {
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = "#0c1018";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Asteroids
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.8;
      for (const a of state.asteroids) {
        ctx.beginPath();
        const n = a.offsets.length;
        for (let i = 0; i < n; i++) {
          const theta = (i / n) * Math.PI * 2;
          const r = a.radius * a.offsets[i];
          const px = a.x + Math.cos(theta) * r;
          const py = a.y + Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Bullets
      ctx.fillStyle = "#facc15";
      for (const b of state.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ship
      if (!state.gameOver) {
        const blinkSkip = state.invulnSec > 0 && Math.floor(state.invulnSec * 12) % 2 === 0;
        if (!blinkSkip) {
          ctx.save();
          ctx.translate(state.shipX, state.shipY);
          ctx.rotate(state.angle);
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(SHIP_R + 3, 0);
          ctx.lineTo(-SHIP_R, -SHIP_R * 0.72);
          ctx.lineTo(-SHIP_R * 0.55, 0);
          ctx.lineTo(-SHIP_R, SHIP_R * 0.72);
          ctx.closePath();
          ctx.stroke();

          if (keys.thrust && !state.paused) {
            ctx.strokeStyle = "#fb923c";
            ctx.beginPath();
            ctx.moveTo(-SHIP_R * 0.65, -4);
            ctx.lineTo(-SHIP_R - 9, 0);
            ctx.lineTo(-SHIP_R * 0.65, 4);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      if (state.paused && !state.gameOver) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 22px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PAUSED", CANVAS_W / 2, CANVAS_H / 2);
      }
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const liveItems: [string, string | number][] = [
        ["Score", live.score],
        ["Wave", live.wave],
        ["Shots / Hits", `${live.shotsFired} / ${live.shotsHit}`],
        ["Shot Accuracy", `${live.accuracyPct}%`],
        ["Asteroids Cleared", live.asteroidsDestroyed],
        ["Control Shifts", live.controlEvents],
        ["Avg Interval", `${live.avgIntervalMs} ms`],
        ["Median Interval", `${live.medianIntervalMs} ms`],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="ast-kpi"><div class="ast-kpi-name">${k}</div><div class="ast-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const metaHigh = n > 0 ? Math.max(...pastSessions.map((s) => s.score || 0)) : 0;
      const totalShotsAll = pastSessions.reduce((a, s) => a + (s.shotsFired || 0), 0);
      const totalHitsAll = pastSessions.reduce((a, s) => a + (s.shotsHit || 0), 0);
      const metaAcc = totalShotsAll > 0 ? ((totalHitsAll / totalShotsAll) * 100).toFixed(1) : "0.0";
      const totalEventsAll = pastSessions.reduce((a, s) => a + (s.controlEvents || 0), 0);
      const weightedInterval = pastSessions.reduce(
        (a, s) => a + (s.avgIntervalMs || 0) * (s.controlEvents || 0),
        0
      );
      const metaAvgInterval = totalEventsAll > 0 ? Math.round(weightedInterval / totalEventsAll) : 0;
      const maxWave = n > 0 ? Math.max(...pastSessions.map((s) => s.wave || 1)) : 0;

      const metaItems: [string, string | number][] = [
        ["Stored Sessions", n],
        ["Meta High Score", metaHigh],
        ["Peak Wave", maxWave],
        ["Meta Accuracy", `${metaAcc}%`],
        ["Total Shots / Hits", `${totalShotsAll} / ${totalHitsAll}`],
        ["Total Control Shifts", totalEventsAll],
        ["Meta Avg Interval", `${metaAvgInterval} ms`],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="ast-kpi"><div class="ast-kpi-name">${k}</div><div class="ast-kpi-value">${v}</div></div>`)
        .join("");

      let runMax = -Infinity;
      const highPts: { label: string; y: number }[] = [];
      const accPts: { label: string; y: number }[] = [];
      const pacePts: { label: string; y: number }[] = [];
      pastSessions.forEach((s, i) => {
        const lbl = `S${i + 1}`;
        runMax = Math.max(runMax, s.score || 0);
        highPts.push({ label: lbl, y: runMax });
        accPts.push({ label: lbl, y: s.accuracyPct || 0 });
        pacePts.push({ label: lbl, y: s.avgIntervalMs || 0 });
      });

      renderLineChart(chartHighEl, highPts, "var(--secondary)");
      renderLineChart(chartAccEl, accPts, "var(--dark)");
      renderLineChart(chartPaceEl, pacePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="10">No saved sessions yet. Pilot the ship to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td>${s.wave}</td><td><strong>${s.score}</strong></td><td>${s.shotsFired}</td><td>${s.shotsHit}</td><td>${s.accuracyPct}%</td><td>${s.avgIntervalMs}</td><td>${s.medianIntervalMs}</td><td>${s.livesLost}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
    }

    function stepSimulation(dtSec: number, nowPerfMs: number) {
      if (state.paused || state.gameOver) return;

      const mask =
        (keys.left ? 1 : 0) |
        (keys.right ? 2 : 0) |
        (keys.thrust ? 4 : 0) |
        (keys.fire ? 8 : 0);
      if (mask !== 0 && mask !== state.lastInputMask) {
        const dt = nowPerfMs - state.lastControlPerfMs;
        if (dt >= 15 && dt <= 15000) state.controlIntervalsMs.push(dt);
        state.lastControlPerfMs = nowPerfMs;
        state.controlEvents += 1;
      }
      state.lastInputMask = mask;

      if (keys.left) state.angle -= TURN_SPEED * dtSec;
      if (keys.right) state.angle += TURN_SPEED * dtSec;
      if (keys.thrust) {
        state.shipVx += Math.cos(state.angle) * THRUST * dtSec;
        state.shipVy += Math.sin(state.angle) * THRUST * dtSec;
      }

      state.shipVx *= Math.pow(DRAG, dtSec * 60);
      state.shipVy *= Math.pow(DRAG, dtSec * 60);
      state.shipX = wrapCoord(state.shipX + state.shipVx * dtSec, CANVAS_W);
      state.shipY = wrapCoord(state.shipY + state.shipVy * dtSec, CANVAS_H);
      if (state.invulnSec > 0) state.invulnSec = Math.max(0, state.invulnSec - dtSec);

      // Firing
      if (keys.fire && nowPerfMs - state.lastFirePerfMs >= FIRE_COOLDOWN_MS && state.bullets.length < 8) {
        state.lastFirePerfMs = nowPerfMs;
        state.bullets.push({
          x: state.shipX + Math.cos(state.angle) * (SHIP_R + 4),
          y: state.shipY + Math.sin(state.angle) * (SHIP_R + 4),
          vx: state.shipVx + Math.cos(state.angle) * BULLET_SPEED,
          vy: state.shipVy + Math.sin(state.angle) * BULLET_SPEED,
          life: BULLET_LIFE,
        });
        state.shotsFired += 1;
      }

      // Move bullets
      for (let i = state.bullets.length - 1; i >= 0; i--) {
        const b = state.bullets[i];
        b.x = wrapCoord(b.x + b.vx * dtSec, CANVAS_W);
        b.y = wrapCoord(b.y + b.vy * dtSec, CANVAS_H);
        b.life -= dtSec;
        if (b.life <= 0) state.bullets.splice(i, 1);
      }

      // Move asteroids
      for (const a of state.asteroids) {
        a.x = wrapCoord(a.x + a.vx * dtSec, CANVAS_W);
        a.y = wrapCoord(a.y + a.vy * dtSec, CANVAS_H);
      }

      // Bullet vs asteroid collisions
      const spawned: Asteroid[] = [];
      let scoreChanged = false;
      for (let bi = state.bullets.length - 1; bi >= 0; bi--) {
        const b = state.bullets[bi];
        let hit = false;
        for (let ai = state.asteroids.length - 1; ai >= 0; ai--) {
          const a = state.asteroids[ai];
          if (Math.hypot(b.x - a.x, b.y - a.y) <= a.radius + 3) {
            state.bullets.splice(bi, 1);
            state.asteroids.splice(ai, 1);
            state.shotsHit += 1;
            state.asteroidsDestroyed += 1;
            state.score += a.tier === 3 ? 50 : a.tier === 2 ? 100 : 150;
            scoreChanged = true;
            if (a.tier === 3) {
              spawned.push(makeAsteroid(a.x, a.y, 2, state.wave));
              spawned.push(makeAsteroid(a.x, a.y, 2, state.wave));
            } else if (a.tier === 2) {
              spawned.push(makeAsteroid(a.x, a.y, 1, state.wave));
              spawned.push(makeAsteroid(a.x, a.y, 1, state.wave));
            }
            hit = true;
            break;
          }
        }
        if (hit) continue;
      }
      if (spawned.length > 0) state.asteroids.push(...spawned);

      // Wave clear
      if (state.asteroids.length === 0) {
        state.wave += 1;
        state.score += 250;
        state.asteroids = spawnWave(state.wave, state.shipX, state.shipY);
        state.invulnSec = 1.2;
        upsertSession(false);
        renderHudAndOverlay();
      } else if (scoreChanged) {
        renderHudAndOverlay();
      }

      // Ship vs asteroid collision
      if (state.invulnSec <= 0) {
        for (const a of state.asteroids) {
          if (Math.hypot(state.shipX - a.x, state.shipY - a.y) < a.radius + SHIP_R * 0.72) {
            state.lives -= 1;
            state.livesLost += 1;
            state.shipX = CANVAS_W / 2;
            state.shipY = CANVAS_H / 2;
            state.shipVx = 0;
            state.shipVy = 0;
            state.invulnSec = 2.0;
            if (state.lives <= 0) {
              state.lives = 0;
              state.gameOver = true;
              state.endTimeMs = Date.now();
              upsertSession(true);
            } else {
              upsertSession(false);
            }
            renderHudAndOverlay();
            renderTelemetry();
            break;
          }
        }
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
      keys.left = false;
      keys.right = false;
      keys.thrust = false;
      keys.fire = false;
      renderHudAndOverlay();
      drawCanvas();
      renderTelemetry();
    }

    let initialOpen = false;
    try {
      initialOpen = localStorage.getItem(PREF_KEY) === "1";
    } catch {}
    setTelemetryVisible(initialOpen);
    renderHudAndOverlay();
    drawCanvas();

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        keys.left = true;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        keys.right = true;
      } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        keys.thrust = true;
      } else if (e.key === " ") {
        e.preventDefault();
        keys.fire = true;
      } else if (e.key === "p" || e.key === "P") {
        if (!state.gameOver) {
          e.preventDefault();
          state.paused = !state.paused;
          renderHudAndOverlay();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") keys.thrust = false;
      else if (e.key === " ") keys.fire = false;
    };

    const onPauseClick = () => {
      if (state.gameOver) return;
      state.paused = !state.paused;
      renderHudAndOverlay();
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
      a.download = `asteroids-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      renderHudAndOverlay();
      renderTelemetry();
    };

    let rafId = 0;
    let lastFrameMs = performance.now();
    let telemetryTickMs = 0;

    const loop = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      stepSimulation(dtSec, nowMs);
      drawCanvas();

      telemetryTickMs += dtSec * 1000;
      if (telemetryTickMs >= 250) {
        telemetryTickMs = 0;
        if (!Boolean(telemetryEl.hidden) && !state.paused && !state.gameOver) {
          renderTelemetry();
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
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
      window.removeEventListener("keyup", onKeyUp);
      pauseBtn.removeEventListener("click", onPauseClick);
      newBtn.removeEventListener("click", onNewClick);
      overlayRestartBtn.removeEventListener("click", onNewClick);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initAsteroids);
  if (document.readyState !== "loading") initAsteroids();
})();