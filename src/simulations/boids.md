---
title: Boids — Flocking & Collective Motion Telemetry
description: Interactive 2D Boids flocking simulation with separation, alignment, and cohesion sliders, presets, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - simulations
  - flocking
  - collective-motion
  - behavioral-telemetry
---

Adjust **Separation**, **Alignment**, **Cohesion**, and **Population** to explore emergent schooling, milling, and dispersion. Click inside the canvas to add a brief repulsion/scatter pulse. Toggle **Show Telemetry** to inspect polarization/order, nearest-neighbor spacing, past runs, meta-scores, and longitudinal charts stored in `localStorage`.

<div id="boid-app" class="boid-root">
  <div class="boid-topbar">
    <div class="boid-stats">
      <div class="boid-stat-box">
        <span class="boid-stat-label">Boids</span>
        <span id="boid-count" class="boid-stat-val">0</span>
      </div>
      <div class="boid-stat-box">
        <span class="boid-stat-label">Order (Φ)</span>
        <span id="boid-order" class="boid-stat-val">0.00</span>
      </div>
      <div class="boid-stat-box">
        <span class="boid-stat-label">Avg Speed</span>
        <span id="boid-speed" class="boid-stat-val">0.0</span>
      </div>
      <div class="boid-stat-box">
        <span class="boid-stat-label">Pulses</span>
        <span id="boid-pulses" class="boid-stat-val">0</span>
      </div>
    </div>
    <div class="boid-controls">
      <select id="boid-preset-select" class="boid-select" aria-label="Select Boids regime preset"></select>
      <button id="boid-run-btn" type="button" class="boid-btn boid-btn-primary">Pause</button>
      <button id="boid-reset-btn" type="button" class="boid-btn">Reset Run</button>
      <button id="boid-toggle-telemetry" type="button" class="boid-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="boid-sliders">
    <label class="boid-slider">
      <span>Separation: <strong id="boid-val-sep">1.50</strong></span>
      <input id="boid-sep" type="range" min="0" max="4" step="0.05" value="1.5" />
    </label>
    <label class="boid-slider">
      <span>Alignment: <strong id="boid-val-ali">1.00</strong></span>
      <input id="boid-ali" type="range" min="0" max="4" step="0.05" value="1.0" />
    </label>
    <label class="boid-slider">
      <span>Cohesion: <strong id="boid-val-coh">1.00</strong></span>
      <input id="boid-coh" type="range" min="0" max="4" step="0.05" value="1.0" />
    </label>
    <label class="boid-slider">
      <span>Count: <strong id="boid-val-cnt">90</strong></span>
      <input id="boid-cnt" type="range" min="20" max="200" step="5" value="90" />
    </label>
  </div>
  <div class="boid-stage-wrap">
    <canvas id="boid-canvas" class="boid-canvas" width="640" height="400" role="img" aria-label="Boids flocking simulation"></canvas>
  </div>
  <p class="boid-hint">Click/tap the canvas to trigger a scatter pulse. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="boid-telemetry" class="boid-telemetry" hidden>
    <div class="boid-section-head">
      <h3>Experimenter Telemetry and Collective Metrics</h3>
      <div class="boid-telemetry-actions">
        <button id="boid-export-json" type="button" class="boid-btn boid-btn-sm">Export JSON</button>
        <button id="boid-clear-history" type="button" class="boid-btn boid-btn-sm boid-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Run and Live Flocking State</h4>
    <div id="boid-live-grid" class="boid-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Runs)</h4>
    <div id="boid-meta-grid" class="boid-kpi-grid"></div>
    <h4>Dynamics Over Runs</h4>
    <div class="boid-charts-grid">
      <div class="boid-chart-card">
        <div class="boid-chart-title">Peak Order (Φ) Over Runs</div>
        <div id="boid-chart-order" class="boid-chart-box"></div>
      </div>
      <div class="boid-chart-card">
        <div class="boid-chart-title">Mean Nearest-Neighbor Dist Over Runs</div>
        <div id="boid-chart-spacing" class="boid-chart-box"></div>
      </div>
      <div class="boid-chart-card">
        <div class="boid-chart-title">Scatter Pulses Over Runs</div>
        <div id="boid-chart-pulses" class="boid-chart-box"></div>
      </div>
    </div>
    <h4>Past Runs</h4>
    <div class="boid-table-wrap">
      <table class="boid-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Preset</th>
            <th>Boids</th>
            <th>Mean Φ</th>
            <th>Peak Φ</th>
            <th>NN Dist</th>
            <th>Pulses</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="boid-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.boid-root { margin: 1.5rem 0 2.5rem; max-width: 920px; }
.boid-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 0.75rem; }
.boid-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.boid-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.boid-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.boid-stat-val { font-size: 1.08rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.boid-controls, .boid-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
.boid-select { padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.84rem; font-weight: 600; }
.boid-btn { padding: 0.46rem 0.8rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.84rem; cursor: pointer; }
.boid-btn:hover { background: var(--lightgray); }
.boid-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.boid-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.boid-btn-danger { border-color: #c0392b; color: #c0392b; }
.boid-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 0.65rem; margin-bottom: 0.85rem; padding: 0.7rem 0.85rem; border: 1px solid var(--lightgray); border-radius: 10px; background: var(--light); }
.boid-slider { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--dark); }
.boid-slider input[type="range"] { width: 100%; accent-color: var(--secondary); cursor: pointer; }
.boid-stage-wrap { max-width: 640px; margin: 0 auto; }
.boid-canvas { width: 100%; height: auto; aspect-ratio: 8 / 5; display: block; border-radius: 10px; background: #09111b; border: 2px solid var(--gray); cursor: pointer; touch-action: none; }
.boid-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.boid-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.boid-telemetry[hidden] { display: none; }
.boid-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.boid-section-head h3 { margin: 0; }
.boid-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.boid-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.boid-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.boid-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.boid-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.boid-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.boid-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.boid-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.boid-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.boid-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.boid-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.boid-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.boid-table th, .boid-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.boid-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.boid-table tr:last-child td { border-bottom: none; }
</style>