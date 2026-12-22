---
title: Block Stacker — Behavioral & Planning Telemetry
description: Playable 10x20 falling-block puzzle with hold queue, next-piece preview, ghost landing guide, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - tools
  - games
  - planning
  - behavioral-telemetry
---

Rotate and stack falling polyominoes on a **10×20** well to clear horizontal lines before the stack reaches the top. Use **Hold** (`C`) to store a piece and **Space** for a hard drop. Toggle **Show Telemetry** at any time to inspect line-clear efficiency, decision latency, past sessions, aggregate meta-scores, and longitudinal charts stored in `localStorage`.

<div id="bsk-app" class="bsk-root">
  <div class="bsk-topbar">
    <div class="bsk-stats">
      <div class="bsk-stat-box">
        <span class="bsk-stat-label">Score</span>
        <span id="bsk-score" class="bsk-stat-val">0</span>
      </div>
      <div class="bsk-stat-box">
        <span class="bsk-stat-label">Best</span>
        <span id="bsk-best" class="bsk-stat-val">0</span>
      </div>
      <div class="bsk-stat-box">
        <span class="bsk-stat-label">Lines</span>
        <span id="bsk-lines" class="bsk-stat-val">0</span>
      </div>
      <div class="bsk-stat-box">
        <span class="bsk-stat-label">Level</span>
        <span id="bsk-level" class="bsk-stat-val">1</span>
      </div>
    </div>
    <div class="bsk-controls">
      <button id="bsk-pause-btn" type="button" class="bsk-btn">Pause</button>
      <button id="bsk-new-session" type="button" class="bsk-btn bsk-btn-primary">New Session</button>
      <button id="bsk-toggle-telemetry" type="button" class="bsk-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="bsk-stage-layout">
    <div class="bsk-side-panel">
      <div class="bsk-mini-card">
        <div class="bsk-mini-title">Hold (C)</div>
        <canvas id="bsk-hold-canvas" width="96" height="96"></canvas>
      </div>
      <div class="bsk-mini-card">
        <div class="bsk-mini-title">Next</div>
        <canvas id="bsk-next-canvas" width="96" height="96"></canvas>
      </div>
    </div>
    <div class="bsk-stage-wrap">
      <canvas id="bsk-canvas" class="bsk-canvas" width="300" height="600" role="img" aria-label="Block Stacker playfield"></canvas>
      <div id="bsk-overlay" class="bsk-overlay" hidden>
        <div class="bsk-overlay-card">
          <h3 id="bsk-overlay-title">Stack Overflow</h3>
          <p id="bsk-overlay-summary"></p>
          <button id="bsk-overlay-restart" type="button" class="bsk-btn bsk-btn-primary">Start New Session</button>
        </div>
      </div>
    </div>
  </div>
  <p class="bsk-hint">Controls: <strong>A/D or Left/Right</strong> move, <strong>W/Up/X</strong> rotate CW, <strong>Z</strong> CCW, <strong>S/Down</strong> soft drop, <strong>Space</strong> hard drop, <strong>C</strong> hold, <strong>P</strong> pause.</p>
  <section id="bsk-telemetry" class="bsk-telemetry" hidden>
    <div class="bsk-section-head">
      <h3>Experimenter Telemetry and Planning Heuristics</h3>
      <div class="bsk-telemetry-actions">
        <button id="bsk-export-json" type="button" class="bsk-btn bsk-btn-sm">Export JSON</button>
        <button id="bsk-clear-history" type="button" class="bsk-btn bsk-btn-sm bsk-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Session and Live Stacking Telemetry</h4>
    <div id="bsk-live-grid" class="bsk-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Sessions)</h4>
    <div id="bsk-meta-grid" class="bsk-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="bsk-charts-grid">
      <div class="bsk-chart-card">
        <div class="bsk-chart-title">High Score Over Sessions</div>
        <div id="bsk-chart-high" class="bsk-chart-box"></div>
      </div>
      <div class="bsk-chart-card">
        <div class="bsk-chart-title">Lines Cleared Over Sessions</div>
        <div id="bsk-chart-lines" class="bsk-chart-box"></div>
      </div>
      <div class="bsk-chart-card">
        <div class="bsk-chart-title">Avg Decision RT (ms) Over Sessions</div>
        <div id="bsk-chart-pace" class="bsk-chart-box"></div>
      </div>
    </div>
    <h4>Past Sessions</h4>
    <div class="bsk-table-wrap">
      <table class="bsk-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Score</th>
            <th>Lines</th>
            <th>Level</th>
            <th>Pieces</th>
            <th>Quads</th>
            <th>Avg RT (ms)</th>
            <th>Median (ms)</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="bsk-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.bsk-root { margin: 1.5rem 0 2.5rem; max-width: 880px; }
.bsk-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 1rem; }
.bsk-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.bsk-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.bsk-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.bsk-stat-val { font-size: 1.1rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.bsk-controls, .bsk-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.bsk-btn { padding: 0.48rem 0.85rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.bsk-btn:hover { background: var(--lightgray); }
.bsk-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.bsk-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.bsk-btn-danger { border-color: #c0392b; color: #c0392b; }
.bsk-stage-layout { display: flex; justify-content: center; align-items: flex-start; gap: 0.9rem; flex-wrap: wrap; }
.bsk-side-panel { display: flex; flex-direction: column; gap: 0.75rem; }
.bsk-mini-card { border: 1px solid var(--gray); border-radius: 8px; padding: 0.5rem; background: #11151e; text-align: center; }
.bsk-mini-title { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; color: #cbd5e1; font-weight: 700; margin-bottom: 0.35rem; }
.bsk-stage-wrap { position: relative; width: 300px; }
.bsk-canvas { width: 300px; height: 600px; display: block; border-radius: 10px; background: #0d111a; border: 2px solid var(--gray); }
.bsk-overlay { position: absolute; inset: 0; border-radius: 10px; background: rgba(0, 0, 0, 0.68); display: flex; align-items: center; justify-content: center; padding: 1.25rem; z-index: 4; }
.bsk-overlay[hidden] { display: none; }
.bsk-overlay-card { background: var(--light); color: var(--dark); border: 1px solid var(--gray); border-radius: 10px; padding: 1.25rem; text-align: center; max-width: 240px; }
.bsk-overlay-card h3 { margin: 0 0 0.4rem; }
.bsk-overlay-card p { margin: 0 0 1rem; font-size: 0.9rem; color: var(--darkgray); }
.bsk-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.bsk-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.bsk-telemetry[hidden] { display: none; }
.bsk-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.bsk-section-head h3 { margin: 0; }
.bsk-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.bsk-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.bsk-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.bsk-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.bsk-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.bsk-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.bsk-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.bsk-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.bsk-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.bsk-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.bsk-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.bsk-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.bsk-table th, .bsk-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.bsk-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.bsk-table tr:last-child td { border-bottom: none; }
</style>