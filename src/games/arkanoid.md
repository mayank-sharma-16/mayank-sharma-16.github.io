---
title: Arkanoid — Behavioral & RL Telemetry
description: Playable Arkanoid brick-breaker with toggleable experimenter telemetry, session history, meta-scores, and longitudinal charts.
tags:
  - tools
  - games
  - reinforcement-learning
  - behavioral-telemetry
---

Move the paddle with **Arrow Keys** or **A / D**, **pointer/mouse**, or **touch** to bounce the ball and clear bricks without losing all lives. Press **Space** or use **Pause** to pause. Toggle **Show Telemetry** at any time to inspect action timing, brick efficiency, past sessions, aggregate meta-scores, and longitudinal charts stored in `localStorage`.

<div id="ark-app" class="ark-root">
  <div class="ark-topbar">
    <div class="ark-stats">
      <div class="ark-stat-box">
        <span class="ark-stat-label">Score</span>
        <span id="ark-score" class="ark-stat-val">0</span>
      </div>
      <div class="ark-stat-box">
        <span class="ark-stat-label">Best</span>
        <span id="ark-best" class="ark-stat-val">0</span>
      </div>
      <div class="ark-stat-box">
        <span class="ark-stat-label">Lives</span>
        <span id="ark-lives" class="ark-stat-val">3</span>
      </div>
      <div class="ark-stat-box">
        <span class="ark-stat-label">Bricks</span>
        <span id="ark-bricks" class="ark-stat-val">0/0</span>
      </div>
    </div>
    <div class="ark-controls">
      <select id="ark-level-select" class="ark-select" aria-label="Select Arkanoid stage"></select>
      <button id="ark-pause-btn" type="button" class="ark-btn">Pause</button>
      <button id="ark-new-session" type="button" class="ark-btn ark-btn-primary">New Session</button>
      <button id="ark-toggle-telemetry" type="button" class="ark-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="ark-stage-wrap">
    <canvas id="ark-canvas" class="ark-canvas" width="560" height="420" role="img" aria-label="Arkanoid playfield"></canvas>
    <div id="ark-overlay" class="ark-overlay" hidden>
      <div class="ark-overlay-card">
        <h3 id="ark-overlay-title">Game Over</h3>
        <p id="ark-overlay-summary"></p>
        <button id="ark-overlay-restart" type="button" class="ark-btn ark-btn-primary">Start New Session</button>
      </div>
    </div>
  </div>
  <p class="ark-hint">Controls: <strong>Left / Right Arrows</strong>, <strong>A / D</strong>, <strong>Mouse</strong>, or <strong>Touch</strong>; <strong>Space</strong> to pause. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="ark-telemetry" class="ark-telemetry" hidden>
    <div class="ark-section-head">
      <h3>Experimenter Telemetry and Control Heuristics</h3>
      <div class="ark-telemetry-actions">
        <button id="ark-export-json" type="button" class="ark-btn ark-btn-sm">Export JSON</button>
        <button id="ark-clear-history" type="button" class="ark-btn ark-btn-sm ark-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Session and Live Control Telemetry</h4>
    <div id="ark-live-grid" class="ark-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Sessions)</h4>
    <div id="ark-meta-grid" class="ark-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="ark-charts-grid">
      <div class="ark-chart-card">
        <div class="ark-chart-title">High Score Over Sessions</div>
        <div id="ark-chart-high" class="ark-chart-box"></div>
      </div>
      <div class="ark-chart-card">
        <div class="ark-chart-title">Running Average Score Over Sessions</div>
        <div id="ark-chart-avg" class="ark-chart-box"></div>
      </div>
      <div class="ark-chart-card">
        <div class="ark-chart-title">Avg Control Interval (ms) Over Sessions</div>
        <div id="ark-chart-pace" class="ark-chart-box"></div>
      </div>
    </div>
    <h4>Past Sessions</h4>
    <div class="ark-table-wrap">
      <table class="ark-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Stage</th>
            <th>Result</th>
            <th>Score</th>
            <th>Bricks Cleared</th>
            <th>Paddle Contacts</th>
            <th>Avg Interval (ms)</th>
            <th>Median (ms)</th>
            <th>Lives Lost</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="ark-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.ark-root { margin: 1.5rem 0 2.5rem; max-width: 880px; }
.ark-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 1rem; }
.ark-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.ark-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.ark-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.ark-stat-val { font-size: 1.1rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.ark-controls, .ark-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.ark-select { padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.85rem; font-weight: 600; }
.ark-btn { padding: 0.48rem 0.85rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.ark-btn:hover { background: var(--lightgray); }
.ark-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.ark-btn-primary:hover { opacity: 0.92; background: var(--secondary); }
.ark-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.ark-btn-danger { border-color: #c0392b; color: #c0392b; }
.ark-stage-wrap { position: relative; max-width: 560px; margin: 0 auto; }
.ark-canvas { width: 100%; height: auto; aspect-ratio: 4 / 3; display: block; border-radius: 10px; background: #14171f; border: 2px solid var(--gray); touch-action: none; }
.ark-overlay { position: absolute; inset: 0; border-radius: 10px; background: rgba(0, 0, 0, 0.68); display: flex; align-items: center; justify-content: center; padding: 1.25rem; z-index: 4; }
.ark-overlay[hidden] { display: none; }
.ark-overlay-card { background: var(--light); color: var(--dark); border: 1px solid var(--gray); border-radius: 10px; padding: 1.25rem; text-align: center; max-width: 300px; }
.ark-overlay-card h3 { margin: 0 0 0.4rem; }
.ark-overlay-card p { margin: 0 0 1rem; font-size: 0.9rem; color: var(--darkgray); }
.ark-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.ark-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.ark-telemetry[hidden] { display: none; }
.ark-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.ark-section-head h3 { margin: 0; }
.ark-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.ark-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.ark-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.ark-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.ark-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.ark-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.ark-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.ark-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.ark-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.ark-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.ark-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.ark-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.ark-table th, .ark-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.ark-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.ark-table tr:last-child td { border-bottom: none; }
</style>