---
title: Battleship — Behavioral & Search Telemetry
description: Playable 10x10 Battleship against a hunt-and-target AI with fleet randomization, axis toggle, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - tools
  - games
  - search-strategy
  - behavioral-telemetry
---

Place or randomize your fleet on the **Own Fleet** board (click a ship origin or use **Rotate Axis** before your first shot), then fire on the **Enemy Waters** grid to sink all five ships (`5, 4, 3, 3, 2`). Toggle **Show Telemetry** to inspect hit rate, shots-to-sink, decision latency, past matches, meta-scores, and charts stored in `localStorage`.

<div id="bs-app" class="bs-root">
  <div class="bs-topbar">
    <div class="bs-stats">
      <div class="bs-stat-box">
        <span class="bs-stat-label">Shots</span>
        <span id="bs-shots" class="bs-stat-val">0</span>
      </div>
      <div class="bs-stat-box">
        <span class="bs-stat-label">Accuracy</span>
        <span id="bs-acc" class="bs-stat-val">0%</span>
      </div>
      <div class="bs-stat-box">
        <span class="bs-stat-label">Enemy Left</span>
        <span id="bs-enemy-left" class="bs-stat-val">5</span>
      </div>
      <div class="bs-stat-box">
        <span class="bs-stat-label">Own Left</span>
        <span id="bs-own-left" class="bs-stat-val">5</span>
      </div>
    </div>
    <div class="bs-controls">
      <button id="bs-randomize-btn" type="button" class="bs-btn">Randomize Fleet</button>
      <button id="bs-new-session" type="button" class="bs-btn bs-btn-primary">New Match</button>
      <button id="bs-toggle-telemetry" type="button" class="bs-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div id="bs-status" class="bs-status">Fire on <strong>Enemy Waters</strong> to begin. You can also randomize your fleet before your first shot.</div>
  <div class="bs-boards">
    <div class="bs-board-col">
      <div class="bs-board-title">Enemy Waters (Click to Fire)</div>
      <div id="bs-enemy-board" class="bs-grid" role="grid" aria-label="Enemy tracking grid"></div>
    </div>
    <div class="bs-board-col">
      <div class="bs-board-title">Own Fleet</div>
      <div id="bs-own-board" class="bs-grid" role="grid" aria-label="Own fleet grid"></div>
    </div>
  </div>
  <p class="bs-hint">Legend: <code>·</code> untargeted, <code>○</code> miss, <code>✕</code> hit, <code>■</code> own ship. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="bs-telemetry" class="bs-telemetry" hidden>
    <div class="bs-section-head">
      <h3>Experimenter Telemetry and Search Heuristics</h3>
      <div class="bs-telemetry-actions">
        <button id="bs-export-json" type="button" class="bs-btn bs-btn-sm">Export JSON</button>
        <button id="bs-clear-history" type="button" class="bs-btn bs-btn-sm bs-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Match and Live Targeting Telemetry</h4>
    <div id="bs-live-grid" class="bs-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Matches)</h4>
    <div id="bs-meta-grid" class="bs-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="bs-charts-grid">
      <div class="bs-chart-card">
        <div class="bs-chart-title">Win Rate (%) Rolling Over Matches</div>
        <div id="bs-chart-win" class="bs-chart-box"></div>
      </div>
      <div class="bs-chart-card">
        <div class="bs-chart-title">Shot Accuracy (%) Over Matches</div>
        <div id="bs-chart-acc" class="bs-chart-box"></div>
      </div>
      <div class="bs-chart-card">
        <div class="bs-chart-title">Avg Shot RT (ms) Over Matches</div>
        <div id="bs-chart-pace" class="bs-chart-box"></div>
      </div>
    </div>
    <h4>Past Matches</h4>
    <div class="bs-table-wrap">
      <table class="bs-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Result</th>
            <th>Shots</th>
            <th>Hits</th>
            <th>Acc %</th>
            <th>Sunk (P/E)</th>
            <th>Avg RT (ms)</th>
            <th>Median (ms)</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="bs-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.bs-root { margin: 1.5rem 0 2.5rem; max-width: 880px; }
.bs-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 0.75rem; }
.bs-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.bs-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.bs-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.bs-stat-val { font-size: 1.05rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.bs-controls, .bs-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.bs-btn { padding: 0.48rem 0.85rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.bs-btn:hover:not(:disabled) { background: var(--lightgray); }
.bs-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.bs-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.bs-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.bs-btn-danger { border-color: #c0392b; color: #c0392b; }
.bs-status { padding: 0.55rem 0.85rem; border-radius: 8px; background: var(--lightgray); border: 1px solid var(--gray); font-size: 0.88rem; margin-bottom: 0.85rem; color: var(--dark); }
.bs-boards { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; }
.bs-board-col { border: 1px solid var(--lightgray); border-radius: 10px; padding: 0.75rem; background: var(--light); }
.bs-board-title { font-size: 0.88rem; font-weight: 700; margin-bottom: 0.5rem; color: var(--dark); text-align: center; }
.bs-grid { display: grid; grid-template-columns: repeat(10, 1fr); gap: 3px; aspect-ratio: 1 / 1; background: #0f2942; padding: 5px; border-radius: 8px; }
.bs-cell { display: flex; align-items: center; justify-content: center; border-radius: 4px; background: #163a5f; color: #bae6fd; font-size: 0.8rem; font-weight: 800; user-select: none; }
.bs-cell-clickable { cursor: pointer; }
.bs-cell-clickable:hover { filter: brightness(1.18); }
.bs-cell-ship { background: #475569; color: #f8fafc; }
.bs-cell-miss { background: #1e3a5f; color: #94a3b8; }
.bs-cell-hit { background: #dc2626; color: #ffffff; }
.bs-cell-sunk { background: #7f1d1d; color: #fecaca; outline: 1px solid #fca5a5; }
.bs-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.bs-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.bs-telemetry[hidden] { display: none; }
.bs-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.bs-section-head h3 { margin: 0; }
.bs-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.bs-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.bs-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.bs-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.bs-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.bs-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.bs-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.bs-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.bs-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.bs-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.bs-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.bs-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.bs-table th, .bs-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.bs-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.bs-table tr:last-child td { border-bottom: none; }
</style>