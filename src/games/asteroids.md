---
title: Asteroids — Behavioral & RL Telemetry
description: Playable Asteroids arcade game with wraparound physics, multi-size splitting asteroids, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - tools
  - games
  - reinforcement-learning
  - behavioral-telemetry
---

Pilot the ship with **Left / Right Arrows** or **A / D** to rotate, **Up / W** to thrust, and **Space** to fire. Clearing all asteroids advances to the next wave; press **P** or use **Pause** to pause. Toggle **Show Telemetry** at any time to inspect shot accuracy, control intervals, past sessions, aggregate meta-scores, and longitudinal charts stored in `localStorage`.

<div id="ast-app" class="ast-root">
  <div class="ast-topbar">
    <div class="ast-stats">
      <div class="ast-stat-box">
        <span class="ast-stat-label">Score</span>
        <span id="ast-score" class="ast-stat-val">0</span>
      </div>
      <div class="ast-stat-box">
        <span class="ast-stat-label">Best</span>
        <span id="ast-best" class="ast-stat-val">0</span>
      </div>
      <div class="ast-stat-box">
        <span class="ast-stat-label">Wave</span>
        <span id="ast-wave" class="ast-stat-val">1</span>
      </div>
      <div class="ast-stat-box">
        <span class="ast-stat-label">Lives</span>
        <span id="ast-lives" class="ast-stat-val">3</span>
      </div>
    </div>
    <div class="ast-controls">
      <button id="ast-pause-btn" type="button" class="ast-btn">Pause</button>
      <button id="ast-new-session" type="button" class="ast-btn ast-btn-primary">New Session</button>
      <button id="ast-toggle-telemetry" type="button" class="ast-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="ast-stage-wrap">
    <canvas id="ast-canvas" class="ast-canvas" width="560" height="420" role="img" aria-label="Asteroids playfield"></canvas>
    <div id="ast-overlay" class="ast-overlay" hidden>
      <div class="ast-overlay-card">
        <h3 id="ast-overlay-title">Game Over</h3>
        <p id="ast-overlay-summary"></p>
        <button id="ast-overlay-restart" type="button" class="ast-btn ast-btn-primary">Start New Session</button>
      </div>
    </div>
  </div>
  <p class="ast-hint">Controls: <strong>A/D or Arrows</strong> to turn, <strong>W/Up</strong> to thrust, <strong>Space</strong> to fire, <strong>P</strong> to pause. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="ast-telemetry" class="ast-telemetry" hidden>
    <div class="ast-section-head">
      <h3>Experimenter Telemetry and Flight Heuristics</h3>
      <div class="ast-telemetry-actions">
        <button id="ast-export-json" type="button" class="ast-btn ast-btn-sm">Export JSON</button>
        <button id="ast-clear-history" type="button" class="ast-btn ast-btn-sm ast-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Session and Live Flight Telemetry</h4>
    <div id="ast-live-grid" class="ast-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Sessions)</h4>
    <div id="ast-meta-grid" class="ast-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="ast-charts-grid">
      <div class="ast-chart-card">
        <div class="ast-chart-title">High Score Over Sessions</div>
        <div id="ast-chart-high" class="ast-chart-box"></div>
      </div>
      <div class="ast-chart-card">
        <div class="ast-chart-title">Accuracy (%) Over Sessions</div>
        <div id="ast-chart-acc" class="ast-chart-box"></div>
      </div>
      <div class="ast-chart-card">
        <div class="ast-chart-title">Avg Control Interval (ms) Over Sessions</div>
        <div id="ast-chart-pace" class="ast-chart-box"></div>
      </div>
    </div>
    <h4>Past Sessions</h4>
    <div class="ast-table-wrap">
      <table class="ast-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Wave</th>
            <th>Score</th>
            <th>Shots</th>
            <th>Hits</th>
            <th>Acc %</th>
            <th>Avg Interval (ms)</th>
            <th>Median (ms)</th>
            <th>Lives Lost</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="ast-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.ast-root { margin: 1.5rem 0 2.5rem; max-width: 880px; }
.ast-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 1rem; }
.ast-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.ast-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.ast-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.ast-stat-val { font-size: 1.1rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.ast-controls, .ast-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.ast-btn { padding: 0.48rem 0.85rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.ast-btn:hover { background: var(--lightgray); }
.ast-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.ast-btn-primary:hover { opacity: 0.92; background: var(--secondary); }
.ast-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.ast-btn-danger { border-color: #c0392b; color: #c0392b; }
.ast-stage-wrap { position: relative; max-width: 560px; margin: 0 auto; }
.ast-canvas { width: 100%; height: auto; aspect-ratio: 4 / 3; display: block; border-radius: 10px; background: #0c1018; border: 2px solid var(--gray); }
.ast-overlay { position: absolute; inset: 0; border-radius: 10px; background: rgba(0, 0, 0, 0.68); display: flex; align-items: center; justify-content: center; padding: 1.25rem; z-index: 4; }
.ast-overlay[hidden] { display: none; }
.ast-overlay-card { background: var(--light); color: var(--dark); border: 1px solid var(--gray); border-radius: 10px; padding: 1.25rem; text-align: center; max-width: 300px; }
.ast-overlay-card h3 { margin: 0 0 0.4rem; }
.ast-overlay-card p { margin: 0 0 1rem; font-size: 0.9rem; color: var(--darkgray); }
.ast-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.ast-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.ast-telemetry[hidden] { display: none; }
.ast-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.ast-section-head h3 { margin: 0; }
.ast-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.ast-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.ast-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.ast-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.ast-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.ast-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.ast-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.ast-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.ast-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.ast-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.ast-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.ast-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.ast-table th, .ast-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.ast-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.ast-table tr:last-child td { border-bottom: none; }
</style>