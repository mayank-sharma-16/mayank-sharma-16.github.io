---
title: Schelling's Segregation Model — Micro-Motives & Macro-Patterns
description: Interactive Schelling segregation model with similarity threshold, occupancy and group-ratio controls, step/run controls, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - models
  - agent-based-modeling
  - segregation
  - behavioral-telemetry
---

Adjust the **Similarity Threshold** (`τ`), **Occupancy**, and **Group Mix** to test how individual same-group preferences produce macro-level clustering. Click any cell to cycle its state (`Empty`, `Group A`, `Group B`). Toggle **Show Telemetry** to inspect segregation index, happiness rate, relocations, past runs, meta-scores, and charts stored in `localStorage`.

<div id="sch-app" class="sch-root">
  <div class="sch-topbar">
    <div class="sch-stats">
      <div class="sch-stat-box">
        <span class="sch-stat-label">Step</span>
        <span id="sch-step" class="sch-stat-val">0</span>
      </div>
      <div class="sch-stat-box">
        <span class="sch-stat-label">Happy</span>
        <span id="sch-happy" class="sch-stat-val">0.0%</span>
      </div>
      <div class="sch-stat-box">
        <span class="sch-stat-label">Segregation</span>
        <span id="sch-seg" class="sch-stat-val">0.0%</span>
      </div>
      <div class="sch-stat-box">
        <span class="sch-stat-label">Moves</span>
        <span id="sch-moves" class="sch-stat-val">0</span>
      </div>
    </div>
    <div class="sch-controls">
      <select id="sch-preset-select" class="sch-select" aria-label="Select Schelling scenario preset"></select>
      <button id="sch-step-btn" type="button" class="sch-btn">Step</button>
      <button id="sch-run-btn" type="button" class="sch-btn sch-btn-primary">Run</button>
      <button id="sch-reset-btn" type="button" class="sch-btn">Reset</button>
      <button id="sch-toggle-telemetry" type="button" class="sch-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="sch-sliders">
    <label class="sch-slider">
      <span>Similarity Threshold (τ): <strong id="sch-val-thresh">0.38</strong></span>
      <input id="sch-thresh" type="range" min="0.1" max="0.85" step="0.01" value="0.38" />
    </label>
    <label class="sch-slider">
      <span>Occupancy: <strong id="sch-val-occ">85%</strong></span>
      <input id="sch-occ" type="range" min="50" max="96" step="1" value="85" />
    </label>
    <label class="sch-slider">
      <span>Group A Share: <strong id="sch-val-mix">50%</strong></span>
      <input id="sch-mix" type="range" min="20" max="80" step="1" value="50" />
    </label>
  </div>
  <div class="sch-stage-wrap">
    <canvas id="sch-canvas" class="sch-canvas" width="480" height="480" role="img" aria-label="Schelling segregation grid"></canvas>
  </div>
  <p class="sch-hint">Legend: <span class="sch-dot sch-dot-a"></span> Group A, <span class="sch-dot sch-dot-b"></span> Group B, <span class="sch-dot sch-dot-e"></span> Empty. Click a cell to cycle. Telemetry saves in <code>localStorage</code>.</p>
  <section id="sch-telemetry" class="sch-telemetry" hidden>
    <div class="sch-section-head">
      <h3>Experimenter Telemetry and Segregation Metrics</h3>
      <div class="sch-telemetry-actions">
        <button id="sch-export-json" type="button" class="sch-btn sch-btn-sm">Export JSON</button>
        <button id="sch-clear-history" type="button" class="sch-btn sch-btn-sm sch-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Run and Live Dynamics</h4>
    <div id="sch-live-grid" class="sch-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Runs)</h4>
    <div id="sch-meta-grid" class="sch-kpi-grid"></div>
    <h4>Dynamics Over Runs</h4>
    <div class="sch-charts-grid">
      <div class="sch-chart-card">
        <div class="sch-chart-title">Final Segregation (%) Over Runs</div>
        <div id="sch-chart-seg" class="sch-chart-box"></div>
      </div>
      <div class="sch-chart-card">
        <div class="sch-chart-title">Final Happiness (%) Over Runs</div>
        <div id="sch-chart-happy" class="sch-chart-box"></div>
      </div>
      <div class="sch-chart-card">
        <div class="sch-chart-title">Total Relocations Over Runs</div>
        <div id="sch-chart-moves" class="sch-chart-box"></div>
      </div>
    </div>
    <h4>Past Runs</h4>
    <div class="sch-table-wrap">
      <table class="sch-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Scenario</th>
            <th>τ</th>
            <th>Steps</th>
            <th>Happy %</th>
            <th>Seg %</th>
            <th>Moves</th>
            <th>Equilibrium</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="sch-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.sch-root { margin: 1.5rem 0 2.5rem; max-width: 900px; }
.sch-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 0.75rem; }
.sch-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.sch-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 78px; display: flex; flex-direction: column; align-items: center; }
.sch-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.sch-stat-val { font-size: 1.08rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.sch-controls, .sch-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
.sch-select { padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.84rem; font-weight: 600; }
.sch-btn { padding: 0.46rem 0.8rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.84rem; cursor: pointer; }
.sch-btn:hover { background: var(--lightgray); }
.sch-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.sch-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.sch-btn-danger { border-color: #c0392b; color: #c0392b; }
.sch-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0.65rem; margin-bottom: 0.85rem; padding: 0.7rem 0.85rem; border: 1px solid var(--lightgray); border-radius: 10px; background: var(--light); }
.sch-slider { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--dark); }
.sch-slider input[type="range"] { width: 100%; accent-color: var(--secondary); cursor: pointer; }
.sch-stage-wrap { max-width: 480px; margin: 0 auto; }
.sch-canvas { width: 100%; height: auto; aspect-ratio: 1 / 1; display: block; border-radius: 10px; background: #0f172a; border: 2px solid var(--gray); cursor: pointer; touch-action: none; }
.sch-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.sch-dot { display: inline-block; width: 10px; height: 10px; border-radius: 2px; vertical-align: middle; margin: 0 2px 0 6px; }
.sch-dot-a { background: #38bdf8; }
.sch-dot-b { background: #f97316; }
.sch-dot-e { background: #1e293b; border: 1px solid #64748b; }
.sch-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.sch-telemetry[hidden] { display: none; }
.sch-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.sch-section-head h3 { margin: 0; }
.sch-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.sch-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.sch-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.sch-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.sch-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.sch-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.sch-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.sch-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.sch-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.sch-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.sch-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.sch-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.sch-table th, .sch-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.sch-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.sch-table tr:last-child td { border-bottom: none; }
</style>