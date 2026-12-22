---
title: Conway's Game of Life — Emergent Dynamics & Telemetry
description: Interactive Conway's Game of Life cellular automaton with presets, step/run controls, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - simulations
  - cellular-automata
  - emergence
  - behavioral-telemetry
---

Click or drag across cells to toggle live organisms, or load a **Preset** (`Glider Gun`, `Pulsar`, `R-Pentomino`, `Acorn`) and step or run generations. Toggle **Show Telemetry** to inspect population stability, birth/death flux, past runs, meta-scores, and longitudinal charts stored in `localStorage`.

<div id="gol-app" class="gol-root">
  <div class="gol-topbar">
    <div class="gol-stats">
      <div class="gol-stat-box">
        <span class="gol-stat-label">Gen</span>
        <span id="gol-gen" class="gol-stat-val">0</span>
      </div>
      <div class="gol-stat-box">
        <span class="gol-stat-label">Alive</span>
        <span id="gol-alive" class="gol-stat-val">0</span>
      </div>
      <div class="gol-stat-box">
        <span class="gol-stat-label">Density</span>
        <span id="gol-density" class="gol-stat-val">0.0%</span>
      </div>
      <div class="gol-stat-box">
        <span class="gol-stat-label">Δ Pop</span>
        <span id="gol-delta" class="gol-stat-val">0</span>
      </div>
    </div>
    <div class="gol-controls">
      <select id="gol-preset-select" class="gol-select" aria-label="Select Game of Life preset"></select>
      <button id="gol-step-btn" type="button" class="gol-btn">Step</button>
      <button id="gol-run-btn" type="button" class="gol-btn gol-btn-primary">Run</button>
      <button id="gol-random-btn" type="button" class="gol-btn">Randomize</button>
      <button id="gol-clear-btn" type="button" class="gol-btn">Clear</button>
      <button id="gol-toggle-telemetry" type="button" class="gol-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="gol-stage-wrap">
    <canvas id="gol-canvas" class="gol-canvas" width="600" height="420" role="img" aria-label="Conway's Game of Life grid"></canvas>
  </div>
  <p class="gol-hint">Click or drag on the grid to paint/erase cells. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="gol-telemetry" class="gol-telemetry" hidden>
    <div class="gol-section-head">
      <h3>Experimenter Telemetry and Automaton Metrics</h3>
      <div class="gol-telemetry-actions">
        <button id="gol-export-json" type="button" class="gol-btn gol-btn-sm">Export JSON</button>
        <button id="gol-clear-history" type="button" class="gol-btn gol-btn-sm gol-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Run and Live Dynamics</h4>
    <div id="gol-live-grid" class="gol-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Runs)</h4>
    <div id="gol-meta-grid" class="gol-kpi-grid"></div>
    <h4>Dynamics Over Runs</h4>
    <div class="gol-charts-grid">
      <div class="gol-chart-card">
        <div class="gol-chart-title">Peak Population Over Runs</div>
        <div id="gol-chart-peak" class="gol-chart-box"></div>
      </div>
      <div class="gol-chart-card">
        <div class="gol-chart-title">Generations Reached Over Runs</div>
        <div id="gol-chart-gens" class="gol-chart-box"></div>
      </div>
      <div class="gol-chart-card">
        <div class="gol-chart-title">Mean Births / Gen Over Runs</div>
        <div id="gol-chart-births" class="gol-chart-box"></div>
      </div>
    </div>
    <h4>Past Runs</h4>
    <div class="gol-table-wrap">
      <table class="gol-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Preset</th>
            <th>Gens</th>
            <th>Peak Pop</th>
            <th>Final Pop</th>
            <th>Births</th>
            <th>Deaths</th>
            <th>Extinct</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="gol-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.gol-root { margin: 1.5rem 0 2.5rem; max-width: 900px; }
.gol-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 1rem; }
.gol-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.gol-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.gol-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.gol-stat-val { font-size: 1.08rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.gol-controls, .gol-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
.gol-select { padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.84rem; font-weight: 600; }
.gol-btn { padding: 0.46rem 0.8rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.84rem; cursor: pointer; }
.gol-btn:hover { background: var(--lightgray); }
.gol-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.gol-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.gol-btn-danger { border-color: #c0392b; color: #c0392b; }
.gol-stage-wrap { max-width: 600px; margin: 0 auto; }
.gol-canvas { width: 100%; height: auto; aspect-ratio: 10 / 7; display: block; border-radius: 10px; background: #0b111a; border: 2px solid var(--gray); cursor: crosshair; touch-action: none; }
.gol-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.gol-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.gol-telemetry[hidden] { display: none; }
.gol-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.gol-section-head h3 { margin: 0; }
.gol-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.gol-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.gol-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.gol-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.gol-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.gol-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.gol-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.gol-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.gol-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.gol-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.gol-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.gol-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.gol-table th, .gol-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.gol-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.gol-table tr:last-child td { border-bottom: none; }
</style>