---
title: Acrobot
description: Interactive two-link Acrobot simulation with manual and energy-shaping controllers, perturbation impulses, mobile touch controls, experimenter telemetry, session history, meta-scores, and charts.
tags:
  - models
  - control-theory
  - underactuated-systems
  - behavioral-telemetry
---

Drive the two-link **Acrobot** so its tip rises above the target height line (`y ≤ -L1 - 0.65 * L2` in pivot-down coordinates, or `height ≥ target`). Switch between **Energy Controller** and **Manual** mode, tap **Impulse** to inject a disturbance, or use the mobile torque pad / `A`–`D` keys. Toggle **Show Telemetry** to inspect peak tip height, swing-up times, past runs, meta-scores, and SVG charts stored in `localStorage`.

<div id="acb-app" class="acb-root">
  <div class="acb-topbar">
    <div class="acb-stats">
      <div class="acb-stat-box">
        <span class="acb-stat-label">Tip Height</span>
        <span id="acb-height" class="acb-stat-val">0.00</span>
      </div>
      <div class="acb-stat-box">
        <span class="acb-stat-label">Swings</span>
        <span id="acb-swings" class="acb-stat-val">0</span>
      </div>
      <div class="acb-stat-box">
        <span class="acb-stat-label">Torque</span>
        <span id="acb-torque" class="acb-stat-val">0.0</span>
      </div>
      <div class="acb-stat-box">
        <span class="acb-stat-label">Energy</span>
        <span id="acb-energy" class="acb-stat-val">0.0</span>
      </div>
    </div>
    <div class="acb-controls">
      <select id="acb-mode-select" class="acb-select" aria-label="Select Acrobot controller">
        <option value="energy">Energy Controller</option>
        <option value="manual">Manual Torque</option>
      </select>
      <button id="acb-step-btn" type="button" class="acb-btn">Step</button>
      <button id="acb-run-btn" type="button" class="acb-btn acb-btn-primary">Pause</button>
      <button id="acb-impulse-btn" type="button" class="acb-btn">Impulse</button>
      <button id="acb-reset-btn" type="button" class="acb-btn">Reset</button>
      <button id="acb-toggle-telemetry" type="button" class="acb-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="acb-sliders">
    <label class="acb-slider">
      <span>Max Torque (τ): <strong id="acb-val-tau">6.0</strong></span>
      <input id="acb-tau" type="range" min="1" max="15" step="0.5" value="6" />
    </label>
    <label class="acb-slider">
      <span>Damping (b): <strong id="acb-val-damp">0.08</strong></span>
      <input id="acb-damp" type="range" min="0" max="0.4" step="0.01" value="0.08" />
    </label>
    <label class="acb-slider">
      <span>Target Ratio: <strong id="acb-val-target">1.55</strong></span>
      <input id="acb-target" type="range" min="0.8" max="1.9" step="0.05" value="1.55" />
    </label>
  </div>
  <div class="acb-stage-wrap">
    <canvas id="acb-canvas" class="acb-canvas" width="560" height="400" role="img" aria-label="Acrobot two-link pendulum simulation"></canvas>
    <div class="acb-touch-pad" aria-label="Mobile torque controls">
      <button id="acb-ccw-btn" type="button" class="acb-btn acb-touch-btn">↺ CCW Torque</button>
      <button id="acb-cw-btn" type="button" class="acb-btn acb-touch-btn">CW Torque ↻</button>
    </div>
  </div>
  <p class="acb-hint">Desktop: <code>A</code>/<code>Left</code> and <code>D</code>/<code>Right</code> in Manual mode. Mobile: hold the torque buttons above. Telemetry saves in <code>localStorage</code>.</p>
  <section id="acb-telemetry" class="acb-telemetry" hidden>
    <div class="acb-section-head">
      <h3>Experimenter Telemetry and Control Metrics</h3>
      <div class="acb-telemetry-actions">
        <button id="acb-export-json" type="button" class="acb-btn acb-btn-sm">Export JSON</button>
        <button id="acb-clear-history" type="button" class="acb-btn acb-btn-sm acb-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Run and Live Control State</h4>
    <div id="acb-live-grid" class="acb-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Runs)</h4>
    <div id="acb-meta-grid" class="acb-kpi-grid"></div>
    <h4>Dynamics Over Runs</h4>
    <div class="acb-charts-grid">
      <div class="acb-chart-card">
        <div class="acb-chart-title">Peak Tip Height Over Runs</div>
        <div id="acb-chart-height" class="acb-chart-box"></div>
      </div>
      <div class="acb-chart-card">
        <div class="acb-chart-title">Goal Swings Over Runs</div>
        <div id="acb-chart-swings" class="acb-chart-box"></div>
      </div>
      <div class="acb-chart-card">
        <div class="acb-chart-title">Control Effort (∫|τ|) Over Runs</div>
        <div id="acb-chart-effort" class="acb-chart-box"></div>
      </div>
    </div>
    <h4>Past Runs</h4>
    <div class="acb-table-wrap">
      <table class="acb-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Mode</th>
            <th>Swings</th>
            <th>Peak H</th>
            <th>Effort</th>
            <th>Impulses</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="acb-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.acb-root { margin: 1.5rem 0 2.5rem; max-width: 920px; }
.acb-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
.acb-stats { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.acb-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.7rem; min-width: 74px; display: flex; flex-direction: column; align-items: center; }
.acb-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.acb-stat-val { font-size: 1.05rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.acb-controls, .acb-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
.acb-select { min-height: 42px; padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.85rem; font-weight: 600; }
.acb-btn { min-height: 42px; padding: 0.48rem 0.82rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.85rem; cursor: pointer; }
.acb-btn:hover { background: var(--lightgray); }
.acb-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.acb-btn-sm { min-height: 36px; padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.acb-btn-danger { border-color: #c0392b; color: #c0392b; }
.acb-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.65rem; margin-bottom: 0.85rem; padding: 0.7rem 0.85rem; border: 1px solid var(--lightgray); border-radius: 10px; background: var(--light); }
.acb-slider { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--dark); }
.acb-slider input[type="range"] { width: 100%; min-height: 28px; accent-color: var(--secondary); cursor: pointer; }
.acb-stage-wrap { max-width: 560px; margin: 0 auto; }
.acb-canvas { width: 100%; height: auto; aspect-ratio: 7 / 5; display: block; border-radius: 10px; background: #09111b; border: 2px solid var(--gray); touch-action: none; }
.acb-touch-pad { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin-top: 0.65rem; }
.acb-touch-btn { min-height: 48px; font-size: 0.92rem; touch-action: none; user-select: none; }
.acb-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.acb-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.acb-telemetry[hidden] { display: none; }
.acb-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.acb-section-head h3 { margin: 0; }
.acb-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.acb-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.65rem; }
.acb-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.acb-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.acb-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.acb-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.85rem; }
.acb-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.acb-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.acb-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.acb-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.acb-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid var(--lightgray); border-radius: 8px; }
.acb-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.acb-table th, .acb-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.acb-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.acb-table tr:last-child td { border-bottom: none; }
@media (max-width: 600px) {
  .acb-topbar { flex-direction: column; align-items: stretch; }
  .acb-stats { justify-content: space-between; }
  .acb-stat-box { flex: 1 1 calc(50% - 0.5rem); min-width: 0; }
  .acb-controls .acb-btn, .acb-controls .acb-select { flex: 1 1 calc(50% - 0.45rem); }
}
</style>