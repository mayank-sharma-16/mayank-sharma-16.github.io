---
title: Cliff Walking
description: Interactive 4x12 Cliff Walking reinforcement learning simulation comparing SARSA and Q-Learning with live Q-value arrows, policy toggle, experimenter telemetry, session history, meta-scores, and charts.
tags:
  - models
  - reinforcement-learning
  - sarsa
  - q-learning
  - behavioral-telemetry
---

Navigate from the **Start** (`S`) to the **Goal** (`G`) across a `4 × 12` grid without falling off the **Cliff** (`-100` penalty, resets to `S`). Compare **SARSA** (safer, risk-averse path) against **Q-Learning** (optimal cliff-edge path), inspect live greedy arrows, and toggle **Show Telemetry** for episode rewards, falls, past runs, meta-scores, and SVG charts stored in `localStorage`.

<div id="cw-app" class="cw-root">
  <div class="cw-topbar">
    <div class="cw-stats">
      <div class="cw-stat-box">
        <span class="cw-stat-label">Episode</span>
        <span id="cw-ep" class="cw-stat-val">0</span>
      </div>
      <div class="cw-stat-box">
        <span class="cw-stat-label">Return</span>
        <span id="cw-ret" class="cw-stat-val">0</span>
      </div>
      <div class="cw-stat-box">
        <span class="cw-stat-label">Avg (20)</span>
        <span id="cw-avg" class="cw-stat-val">0.0</span>
      </div>
      <div class="cw-stat-box">
        <span class="cw-stat-label">Falls</span>
        <span id="cw-falls" class="cw-stat-val">0</span>
      </div>
    </div>
    <div class="cw-controls">
      <select id="cw-algo-select" class="cw-select" aria-label="Select RL algorithm">
        <option value="sarsa">SARSA (On-Policy)</option>
        <option value="qlearning">Q-Learning (Off-Policy)</option>
      </select>
      <button id="cw-step-btn" type="button" class="cw-btn">Step</button>
      <button id="cw-run-btn" type="button" class="cw-btn cw-btn-primary">Run</button>
      <button id="cw-reset-btn" type="button" class="cw-btn">Reset</button>
      <button id="cw-toggle-telemetry" type="button" class="cw-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="cw-sliders">
    <label class="cw-slider">
      <span>Learning Rate (α): <strong id="cw-val-alpha">0.50</strong></span>
      <input id="cw-alpha" type="range" min="0.05" max="1" step="0.05" value="0.5" />
    </label>
    <label class="cw-slider">
      <span>Exploration (ε): <strong id="cw-val-eps">0.10</strong></span>
      <input id="cw-eps" type="range" min="0" max="0.5" step="0.02" value="0.1" />
    </label>
    <label class="cw-slider">
      <span>Speed: <strong id="cw-val-speed">16×</strong></span>
      <input id="cw-speed" type="range" min="1" max="60" step="1" value="16" />
    </label>
  </div>
  <div class="cw-stage-wrap">
    <div id="cw-grid" class="cw-grid" role="grid" aria-label="Cliff Walking 4 by 12 grid"></div>
  </div>
  <p class="cw-hint">Legend: <code>S</code> start, <code>G</code> goal, red cells = cliff (<code>-100</code>), arrows = greedy policy, gold dot = agent. Telemetry saves in <code>localStorage</code>.</p>
  <section id="cw-telemetry" class="cw-telemetry" hidden>
    <div class="cw-section-head">
      <h3>Experimenter Telemetry and Learning Metrics</h3>
      <div class="cw-telemetry-actions">
        <button id="cw-export-json" type="button" class="cw-btn cw-btn-sm">Export JSON</button>
        <button id="cw-clear-history" type="button" class="cw-btn cw-btn-sm cw-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Run and Live Policy Telemetry</h4>
    <div id="cw-live-grid" class="cw-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Runs)</h4>
    <div id="cw-meta-grid" class="cw-kpi-grid"></div>
    <h4>Learning Curves Over Runs</h4>
    <div class="cw-charts-grid">
      <div class="cw-chart-card">
        <div class="cw-chart-title">Mean Episode Return Over Runs</div>
        <div id="cw-chart-ret" class="cw-chart-box"></div>
      </div>
      <div class="cw-chart-card">
        <div class="cw-chart-title">Cliff Falls Over Runs</div>
        <div id="cw-chart-falls" class="cw-chart-box"></div>
      </div>
      <div class="cw-chart-card">
        <div class="cw-chart-title">Best Episode Return Over Runs</div>
        <div id="cw-chart-best" class="cw-chart-box"></div>
      </div>
    </div>
    <h4>Past Runs</h4>
    <div class="cw-table-wrap">
      <table class="cw-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Algorithm</th>
            <th>Episodes</th>
            <th>Mean Ret</th>
            <th>Best Ret</th>
            <th>Falls</th>
            <th>α / ε</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="cw-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.cw-root { margin: 1.5rem 0 2.5rem; max-width: 920px; }
.cw-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 0.75rem; }
.cw-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.cw-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 78px; display: flex; flex-direction: column; align-items: center; }
.cw-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.cw-stat-val { font-size: 1.08rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.cw-controls, .cw-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
.cw-select { padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.84rem; font-weight: 600; }
.cw-btn { padding: 0.46rem 0.8rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.84rem; cursor: pointer; }
.cw-btn:hover { background: var(--lightgray); }
.cw-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.cw-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.cw-btn-danger { border-color: #c0392b; color: #c0392b; }
.cw-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0.65rem; margin-bottom: 0.85rem; padding: 0.7rem 0.85rem; border: 1px solid var(--lightgray); border-radius: 10px; background: var(--light); }
.cw-slider { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--dark); }
.cw-slider input[type="range"] { width: 100%; accent-color: var(--secondary); cursor: pointer; }
.cw-stage-wrap { max-width: 780px; margin: 0 auto; }
.cw-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 4px; padding: 8px; border-radius: 10px; background: #0f172a; border: 2px solid var(--gray); }
.cw-cell { aspect-ratio: 1.25 / 1; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 0.95rem; font-weight: 800; background: #1e293b; color: #e2e8f0; position: relative; user-select: none; }
.cw-cell-cliff { background: #7f1d1d; color: #fecaca; }
.cw-cell-goal { background: #14532d; color: #bbf7d0; }
.cw-cell-start { background: #1d4ed8; color: #dbeafe; }
.cw-cell-agent { outline: 3px solid #facc15; box-shadow: inset 0 0 0 2px #facc15; }
.cw-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.cw-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.cw-telemetry[hidden] { display: none; }
.cw-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.cw-section-head h3 { margin: 0; }
.cw-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.cw-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.cw-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.cw-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.cw-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.cw-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.cw-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.cw-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.cw-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.cw-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.cw-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.cw-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.cw-table th, .cw-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.cw-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.cw-table tr:last-child td { border-bottom: none; }
</style>