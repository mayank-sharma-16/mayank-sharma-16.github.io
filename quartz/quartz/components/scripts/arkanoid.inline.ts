(() => {
  const STORAGE_KEY = "manknotes_arkanoid_sessions_v1";
  const PREF_KEY = "manknotes_arkanoid_telemetry_open_v1";
  const CANVAS_W = 560;
  const CANVAS_H = 420;
  const PADDLE_W = 86;
  const PADDLE_H = 13;
  const PADDLE_Y = CANVAS_H - 32;
  const PADDLE_SPEED = 430;
  const BALL_R = 7;

  let activeCleanup: (() => void) | null = null;

  interface LevelDef {
    id: string;
    name: string;
    baseSpeed: number;
    rows: string[];
  }

  // Row chars: "." = empty, "1"-"3" = hit points (armor)
  const LEVELS: LevelDef[] = [
    {
      id: "stage-1",
      name: "Stage 1: Classic Wall",
      baseSpeed: 295,
      rows: [
        "1111111111",
        "2222222222",
        "1111111111",
        "1111111111",
      ],
    },
    {
      id: "stage-2",
      name: "Stage 2: Fortress",
      baseSpeed: 325,
      rows: [
        "3322112233",
        "2211111122",
        "1122112211",
        "1111221111",
        "1111111111",
      ],
    },
    {
      id: "stage-3",
      name: "Stage 3: High-Tempo",
      baseSpeed: 355,
      rows: [
        "3333223333",
        "2222112222",
        "3112222113",
        "1122112211",
        "2211221122",
      ],
    },
  ];

  interface Brick {
    x: number;
    y: number;
    w: number;
    h: number;
    hp: number;
    maxHp: number;
    alive: boolean;
  }

  interface SessionSummary {
    id: string;
    levelId: string;
    levelName: string;
    startedAt: number;
    savedAt: number;
    won: boolean;
    ended: boolean;
    score: number;
    bricksCleared: number;
    totalBricks: number;
    paddleContacts: number;
    ballBounces: number;
    livesLost: number;
    controlEvents: number;
    avgIntervalMs: number;
    medianIntervalMs: number;
    minIntervalMs: number;
    maxIntervalMs: number;
    ptsPerBrick: number;
    durationSec: number;
  }

  interface ArkanoidState {
    id: string;
    level: LevelDef;
    paddleX: number;
    ballX: number;
    ballY: number;
    vx: number;
    vy: number;
    bricks: Brick[];
    totalBricks: number;
    bricksCleared: number;
    score: number;
    lives: number;
    livesLost: number;
    paddleContacts: number;
    ballBounces: number;
    controlEvents: number;
    controlIntervalsMs: number[];
    lastControlPerfMs: number;
    lastInputDir: -1 | 0 | 1;
    paused: boolean;
    gameOver: boolean;
    won: boolean;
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

  function buildBricks(level: LevelDef): Brick[] {
    const cols = level.rows[0].length;
    const marginX = 28;
    const gap = 6;
    const topOffset = 44;
    const brickH = 18;
    const usableW = CANVAS_W - marginX * 2 - gap * (cols - 1);
    const brickW = usableW / cols;
    const list: Brick[] = [];

    for (let r = 0; r < level.rows.length; r++) {
      const rowStr = level.rows[r];
      for (let c = 0; c < cols; c++) {
        const ch = rowStr[c];
        const hp = ch >= "1" && ch <= "9" ? parseInt(ch, 10) : 0;
        if (hp > 0) {
          list.push({
            x: marginX + c * (brickW + gap),
            y: topOffset + r * (brickH + gap),
            w: brickW,
            h: brickH,
            hp,
            maxHp: hp,
            alive: true,
          });
        }
      }
    }
    return list;
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(state: ArkanoidState, nowTs: number): SessionSummary {
    const intervals = state.controlIntervalsMs;
    const count = intervals.length;
    const sumInt = intervals.reduce((a, b) => a + b, 0);
    const avgIntervalMs = count > 0 ? Math.round(sumInt / count) : 0;
    const medianIntervalMs = Math.round(median(intervals));
    const minIntervalMs = count > 0 ? Math.round(Math.min(...intervals)) : 0;
    const maxIntervalMs = count > 0 ? Math.round(Math.max(...intervals)) : 0;
    const endRef = state.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - state.startTimeMs) / 1000).toFixed(1));
    const ptsPerBrick =
      state.bricksCleared > 0 ? Number((state.score / state.bricksCleared).toFixed(1)) : 0;

    return {
      id: state.id,
      levelId: state.level.id,
      levelName: state.level.name,
      startedAt: state.startTimeMs,
      savedAt: nowTs,
      won: state.won,
      ended: state.gameOver,
      score: state.score,
      bricksCleared: state.bricksCleared,
      totalBricks: state.totalBricks,
      paddleContacts: state.paddleContacts,
      ballBounces: state.ballBounces,
      livesLost: state.livesLost,
      controlEvents: state.controlEvents,
      avgIntervalMs,
      medianIntervalMs,
      minIntervalMs,
      maxIntervalMs,
      ptsPerBrick,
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
      container.innerHTML = `<div class="ark-chart-empty">No session data yet</div>`;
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

  function initArkanoid() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("ark-app");
    if (!root) return;

    const scoreEl = document.getElementById("ark-score")!;
    const bestEl = document.getElementById("ark-best")!;
    const livesEl = document.getElementById("ark-lives")!;
    const bricksEl = document.getElementById("ark-bricks")!;
    const levelSelect = document.getElementById("ark-level-select") as HTMLSelectElement;
    const pauseBtn = document.getElementById("ark-pause-btn") as HTMLButtonElement;
    const newBtn = document.getElementById("ark-new-session")!;
    const toggleTelBtn = document.getElementById("ark-toggle-telemetry")!;
    const canvas = document.getElementById("ark-canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const overlayEl = document.getElementById("ark-overlay") as HTMLElement;
    const overlayTitleEl = document.getElementById("ark-overlay-title")!;
    const overlaySummaryEl = document.getElementById("ark-overlay-summary")!;
    const overlayRestartBtn = document.getElementById("ark-overlay-restart")!;
    const telemetryEl = document.getElementById("ark-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("ark-live-grid")!;
    const metaGridEl = document.getElementById("ark-meta-grid")!;
    const sessionsTbody = document.getElementById("ark-sessions-tbody")!;
    const exportBtn = document.getElementById("ark-export-json")!;
    const clearBtn = document.getElementById("ark-clear-history")!;
    const chartHighEl = document.getElementById("ark-chart-high");
    const chartAvgEl = document.getElementById("ark-chart-avg");
    const chartPaceEl = document.getElementById("ark-chart-pace");

    levelSelect.innerHTML = LEVELS.map((l) => `<option value="${l.id}">${l.name}</option>`).join("");

    let pastSessions = loadSessions();

    function resetBallOnPaddle(st: ArkanoidState) {
      st.paddleX = (CANVAS_W - PADDLE_W) / 2;
      st.ballX = CANVAS_W / 2;
      st.ballY = PADDLE_Y - BALL_R - 2;
      const angle = -Math.PI / 2 + (Math.random() * 0.5 - 0.25);
      st.vx = Math.cos(angle) * st.level.baseSpeed;
      st.vy = Math.sin(angle) * st.level.baseSpeed;
      if (Math.abs(st.vy) < 120) st.vy = -st.level.baseSpeed * 0.85;
    }

    function createSession(level: LevelDef): ArkanoidState {
      const bricks = buildBricks(level);
      const st: ArkanoidState = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        level,
        paddleX: (CANVAS_W - PADDLE_W) / 2,
        ballX: CANVAS_W / 2,
        ballY: PADDLE_Y - BALL_R - 2,
        vx: 0,
        vy: 0,
        bricks,
        totalBricks: bricks.length,
        bricksCleared: 0,
        score: 0,
        lives: 3,
        livesLost: 0,
        paddleContacts: 0,
        ballBounces: 0,
        controlEvents: 0,
        controlIntervalsMs: [],
        lastControlPerfMs: performance.now(),
        lastInputDir: 0,
        paused: false,
        gameOver: false,
        won: false,
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
      resetBallOnPaddle(st);
      return st;
    }

    let state = createSession(LEVELS[0]);
    levelSelect.value = state.level.id;

    let leftHeld = false;
    let rightHeld = false;

    function getBestScore(): number {
      const storedMax = pastSessions.reduce((m, s) => Math.max(m, s.score || 0), 0);
      return Math.max(storedMax, state.score);
    }

    function recordControlShift(dir: -1 | 0 | 1) {
      if (dir !== 0 && dir !== state.lastInputDir && !state.paused && !state.gameOver) {
        const nowPerf = performance.now();
        const dt = nowPerf - state.lastControlPerfMs;
        if (dt >= 15 && dt <= 15000) {
          state.controlIntervalsMs.push(dt);
        }
        state.lastControlPerfMs = nowPerf;
        state.controlEvents += 1;
      }
      state.lastInputDir = dir;
    }

    function upsertSession(finalSave = false) {
      const hasActivity = state.score > 0 || state.controlEvents > 0 || state.ballBounces > 0 || state.livesLost > 0;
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
      livesEl.textContent = String(state.lives);
      bricksEl.textContent = `${state.bricksCleared}/${state.totalBricks}`;
      pauseBtn.textContent = state.paused ? "Resume" : "Pause";

      if (state.gameOver) {
        overlayTitleEl.textContent = state.won ? "Stage Cleared!" : "Game Over";
        overlaySummaryEl.textContent = `Score: ${state.score} · Bricks: ${state.bricksCleared}/${state.totalBricks} · Lives Lost: ${state.livesLost}`;
        overlayEl.hidden = false;
      } else {
        overlayEl.hidden = true;
      }
    }

    function drawCanvas() {
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = "#14171f";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Bricks
      const hpColors: Record<number, string> = {
        1: "#38bdf8",
        2: "#f59e0b",
        3: "#ef4444",
      };
      for (const b of state.bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = hpColors[b.hp] || "#a855f7";
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 4);
        ctx.fill();
        if (b.maxHp > 1) {
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 11px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(b.hp), b.x + b.w / 2, b.y + b.h / 2 + 0.5);
        }
      }

      // Paddle
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.roundRect(state.paddleX, PADDLE_Y, PADDLE_W, PADDLE_H, 6);
      ctx.fill();

      // Ball
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
      ctx.fill();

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
        ["Bricks Cleared", `${live.bricksCleared}/${live.totalBricks}`],
        ["Paddle Contacts", live.paddleContacts],
        ["Ball Bounces", live.ballBounces],
        ["Control Shifts", live.controlEvents],
        ["Avg Control Interval", `${live.avgIntervalMs} ms`],
        ["Median Interval", `${live.medianIntervalMs} ms`],
        ["Pts / Brick", live.ptsPerBrick],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="ark-kpi"><div class="ark-kpi-name">${k}</div><div class="ark-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const totalScoreAll = pastSessions.reduce((a, s) => a + (s.score || 0), 0);
      const metaHigh = n > 0 ? Math.max(...pastSessions.map((s) => s.score || 0)) : 0;
      const metaAvgScore = n > 0 ? Math.round(totalScoreAll / n) : 0;
      const winsCount = pastSessions.filter((s) => s.won).length;
      const totalBricksAll = pastSessions.reduce((a, s) => a + (s.bricksCleared || 0), 0);
      const totalEventsAll = pastSessions.reduce((a, s) => a + (s.controlEvents || 0), 0);
      const weightedIntervalSum = pastSessions.reduce(
        (a, s) => a + (s.avgIntervalMs || 0) * (s.controlEvents || 0),
        0
      );
      const metaAvgInterval = totalEventsAll > 0 ? Math.round(weightedIntervalSum / totalEventsAll) : 0;

      const metaItems: [string, string | number][] = [
        ["Stored Sessions", n],
        ["Stages Cleared", `${winsCount}/${n}`],
        ["Meta High Score", metaHigh],
        ["Meta Avg Score", metaAvgScore],
        ["Total Bricks Cleared", totalBricksAll],
        ["Total Control Shifts", totalEventsAll],
        ["Meta Avg Interval", `${metaAvgInterval} ms`],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="ark-kpi"><div class="ark-kpi-name">${k}</div><div class="ark-kpi-value">${v}</div></div>`)
        .join("");

      let runMax = -Infinity;
      let runSum = 0;
      const highPts: { label: string; y: number }[] = [];
      const avgPts: { label: string; y: number }[] = [];
      const pacePts: { label: string; y: number }[] = [];
      pastSessions.forEach((s, i) => {
        const lbl = `S${i + 1}`;
        runMax = Math.max(runMax, s.score || 0);
        runSum += s.score || 0;
        highPts.push({ label: lbl, y: runMax });
        avgPts.push({ label: lbl, y: Number((runSum / (i + 1)).toFixed(1)) });
        pacePts.push({ label: lbl, y: s.avgIntervalMs || 0 });
      });

      renderLineChart(chartHighEl, highPts, "var(--secondary)");
      renderLineChart(chartAvgEl, avgPts, "var(--dark)");
      renderLineChart(chartPaceEl, pacePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="10">No saved sessions yet. Play a round to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            const resLabel = s.won ? "Cleared" : s.ended ? "Lost" : "Active";
            return `<tr><td>${num}</td><td>${s.levelName}</td><td>${resLabel}</td><td><strong>${s.score}</strong></td><td>${s.bricksCleared}/${s.totalBricks}</td><td>${s.paddleContacts}</td><td>${s.avgIntervalMs}</td><td>${s.medianIntervalMs}</td><td>${s.livesLost}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
    }

    function stepSimulation(dtSec: number) {
      if (state.paused || state.gameOver) return;

      const dir: -1 | 0 | 1 = leftHeld && !rightHeld ? -1 : rightHeld && !leftHeld ? 1 : 0;
      recordControlShift(dir);
      if (dir !== 0) {
        state.paddleX = Math.min(
          CANVAS_W - PADDLE_W,
          Math.max(0, state.paddleX + dir * PADDLE_SPEED * dtSec)
        );
      }

      state.ballX += state.vx * dtSec;
      state.ballY += state.vy * dtSec;

      // Left / right walls
      if (state.ballX - BALL_R < 0) {
        state.ballX = BALL_R;
        state.vx = Math.abs(state.vx);
        state.ballBounces += 1;
      } else if (state.ballX + BALL_R > CANVAS_W) {
        state.ballX = CANVAS_W - BALL_R;
        state.vx = -Math.abs(state.vx);
        state.ballBounces += 1;
      }

      // Top wall
      if (state.ballY - BALL_R < 0) {
        state.ballY = BALL_R;
        state.vy = Math.abs(state.vy);
        state.ballBounces += 1;
      }

      // Paddle bounce
      if (
        state.vy > 0 &&
        state.ballY + BALL_R >= PADDLE_Y &&
        state.ballY - BALL_R <= PADDLE_Y + PADDLE_H &&
        state.ballX + BALL_R >= state.paddleX &&
        state.ballX - BALL_R <= state.paddleX + PADDLE_W
      ) {
        const hitRel = (state.ballX - (state.paddleX + PADDLE_W / 2)) / (PADDLE_W / 2);
        const clampedRel = Math.max(-1, Math.min(1, hitRel));
        const bounceAngle = -Math.PI / 2 + clampedRel * (Math.PI / 3);
        const speed = Math.hypot(state.vx, state.vy) * 1.015;
        state.vx = Math.cos(bounceAngle) * speed;
        state.vy = Math.sin(bounceAngle) * speed;
        if (state.vy > -110) state.vy = -Math.abs(speed * 0.75);
        state.ballY = PADDLE_Y - BALL_R - 0.5;
        state.paddleContacts += 1;
        state.ballBounces += 1;
      }

      // Brick collisions
      for (const b of state.bricks) {
        if (!b.alive) continue;
        const closestX = Math.max(b.x, Math.min(state.ballX, b.x + b.w));
        const closestY = Math.max(b.y, Math.min(state.ballY, b.y + b.h));
        const dx = state.ballX - closestX;
        const dy = state.ballY - closestY;
        if (dx * dx + dy * dy <= BALL_R * BALL_R) {
          b.hp -= 1;
          state.ballBounces += 1;
          if (Math.abs(dx) > Math.abs(dy)) {
            state.vx = -state.vx;
          } else {
            state.vy = -state.vy;
          }
          if (b.hp <= 0) {
            b.alive = false;
            state.bricksCleared += 1;
            state.score += b.maxHp * 100;
          } else {
            state.score += 25;
          }
          break;
        }
      }

      // Win check
      if (state.bricksCleared >= state.totalBricks) {
        state.won = true;
        state.gameOver = true;
        state.endTimeMs = Date.now();
        state.score += state.lives * 250;
        upsertSession(true);
        renderHudAndOverlay();
        renderTelemetry();
        return;
      }

      // Bottom out check
      if (state.ballY - BALL_R > CANVAS_H) {
        state.lives -= 1;
        state.livesLost += 1;
        if (state.lives <= 0) {
          state.lives = 0;
          state.gameOver = true;
          state.endTimeMs = Date.now();
          upsertSession(true);
        } else {
          resetBallOnPaddle(state);
          upsertSession(false);
        }
        renderHudAndOverlay();
        renderTelemetry();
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

    function startNewSession(levelId?: string) {
      upsertSession(false);
      const chosen = LEVELS.find((l) => l.id === (levelId || levelSelect.value)) || LEVELS[0];
      state = createSession(chosen);
      levelSelect.value = state.level.id;
      leftHeld = false;
      rightHeld = false;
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
        leftHeld = true;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        rightHeld = true;
      } else if (e.key === " ") {
        if (!state.gameOver) {
          e.preventDefault();
          state.paused = !state.paused;
          renderHudAndOverlay();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        leftHeld = false;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        rightHeld = false;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (state.paused || state.gameOver) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const relX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
      const nextX = Math.min(CANVAS_W - PADDLE_W, Math.max(0, relX - PADDLE_W / 2));
      const delta = nextX - state.paddleX;
      if (Math.abs(delta) > 2) {
        recordControlShift(delta > 0 ? 1 : -1);
        state.paddleX = nextX;
      }
    };

    const onPauseClick = () => {
      if (state.gameOver) return;
      state.paused = !state.paused;
      renderHudAndOverlay();
    };
    const onNewClick = () => startNewSession(levelSelect.value);
    const onLevelChange = () => startNewSession(levelSelect.value);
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
      a.download = `arkanoid-telemetry-${Date.now()}.json`;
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
      stepSimulation(dtSec);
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
    canvas.addEventListener("pointermove", onPointerMove);
    pauseBtn.addEventListener("click", onPauseClick);
    newBtn.addEventListener("click", onNewClick);
    overlayRestartBtn.addEventListener("click", onNewClick);
    levelSelect.addEventListener("change", onLevelChange);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearHistory);

    activeCleanup = () => {
      cancelAnimationFrame(rafId);
      upsertSession(false);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointermove", onPointerMove);
      pauseBtn.removeEventListener("click", onPauseClick);
      newBtn.removeEventListener("click", onNewClick);
      overlayRestartBtn.removeEventListener("click", onNewClick);
      levelSelect.removeEventListener("change", onLevelChange);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
    };
  }

  document.addEventListener("nav", initArkanoid);
  if (document.readyState !== "loading") initArkanoid();
})();