---
title: Backgammon — Behavioral & Decision Telemetry
description: Playable Backgammon against an AI opponent with dice rolling, bar entry, bearing off, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - tools
  - games
  - decision-making
  - behavioral-telemetry
---

Play **White** (moving from point `24` down to `1`, then bearing off) against **Black** (moving from `1` up to `24`). Click **Roll Dice**, select one of your movable checkers (or the **Bar** slot if a checker is captured), and click a highlighted destination point. Toggle **Show Telemetry** to inspect decision latency, hits/blots, past sessions, meta-scores, and charts stored in `localStorage`.

<div id="bg-app" class="bg-root">
  <div class="bg-topbar">
    <div class="bg-stats">
      <div class="bg-stat-box">
        <span class="bg-stat-label">Turn</span>
        <span id="bg-turn" class="bg-stat-val">White</span>
      </div>
      <div class="bg-stat-box">
        <span class="bg-stat-label">Dice</span>
        <span id="bg-dice" class="bg-stat-val">—</span>
      </div>
      <div class="bg-stat-box">
        <span class="bg-stat-label">Off (W/B)</span>
        <span id="bg-borne" class="bg-stat-val">0/0</span>
      </div>
      <div class="bg-stat-box">
        <span class="bg-stat-label">Moves</span>
        <span id="bg-moves" class="bg-stat-val">0</span>
      </div>
    </div>
    <div class="bg-controls">
      <button id="bg-roll-btn" type="button" class="bg-btn bg-btn-primary">Roll Dice</button>
      <button id="bg-bear-btn" type="button" class="bg-btn" disabled>Bear Off</button>
      <button id="bg-new-session" type="button" class="bg-btn">New Match</button>
      <button id="bg-toggle-telemetry" type="button" class="bg-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div id="bg-status" class="bg-status">Click <strong>Roll Dice</strong> to begin your turn.</div>
  <div class="bg-board-wrap">
    <div id="bg-board" class="bg-board" role="grid" aria-label="Backgammon board"></div>
    <div class="bg-trays">
      <div id="bg-bar-white" class="bg-tray" role="button" tabindex="0">Bar White: 0</div>
      <div id="bg-bar-black" class="bg-tray">Bar Black: 0</div>
    </div>
  </div>
  <p class="bg-hint">White moves <code>24 → 1</code> and bears off past <code>0</code>. Gold borders mark legal destinations; yellow outlines mark movable checkers. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="bg-telemetry" class="bg-telemetry" hidden>
    <div class="bg-section-head">
      <h3>Experimenter Telemetry and Decision Heuristics</h3>
      <div class="bg-telemetry-actions">
        <button id="bg-export-json" type="button" class="bg-btn bg-btn-sm">Export JSON</button>
        <button id="bg-clear-history" type="button" class="bg-btn bg-btn-sm bg-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Match and Live Decision Telemetry</h4>
    <div id="bg-live-grid" class="bg-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Matches)</h4>
    <div id="bg-meta-grid" class="bg-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="bg-charts-grid">
      <div class="bg-chart-card">
        <div class="bg-chart-title">Win Rate (%) Rolling Over Matches</div>
        <div id="bg-chart-win" class="bg-chart-box"></div>
      </div>
      <div class="bg-chart-card">
        <div class="bg-chart-title">Checkers Borne Off Over Matches</div>
        <div id="bg-chart-borne" class="bg-chart-box"></div>
      </div>
      <div class="bg-chart-card">
        <div class="bg-chart-title">Avg Decision Time (ms) Over Matches</div>
        <div id="bg-chart-pace" class="bg-chart-box"></div>
      </div>
    </div>
    <h4>Past Matches</h4>
    <div class="bg-table-wrap">
      <table class="bg-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Result</th>
            <th>Borne Off</th>
            <th>Moves</th>
            <th>Doubles</th>
            <th>Hits Made</th>
            <th>Avg RT (ms)</th>
            <th>Median (ms)</th>
            <th>Captured</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="bg-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.bg-root { margin: 1.5rem 0 2.5rem; max-width: 880px; }
.bg-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 0.75rem; }
.bg-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.bg-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 76px; display: flex; flex-direction: column; align-items: center; }
.bg-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.bg-stat-val { font-size: 1.05rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.bg-controls, .bg-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.bg-btn { padding: 0.48rem 0.85rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.bg-btn:hover:not(:disabled) { background: var(--lightgray); }
.bg-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.bg-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.bg-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.bg-btn-danger { border-color: #c0392b; color: #c0392b; }
.bg-status { padding: 0.55rem 0.85rem; border-radius: 8px; background: var(--lightgray); border: 1px solid var(--gray); font-size: 0.88rem; margin-bottom: 0.85rem; color: var(--dark); }
.bg-board-wrap { max-width: 760px; margin: 0 auto; }
.bg-board { display: grid; grid-template-columns: repeat(12, 1fr); grid-template-rows: repeat(2, 132px); gap: 4px; padding: 8px; border-radius: 10px; background: #3b2618; border: 3px solid #23150c; }
.bg-point { position: relative; border-radius: 6px; padding: 0.25rem; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; cursor: pointer; user-select: none; font-size: 0.72rem; font-weight: 700; }
.bg-point-bot { justify-content: flex-end; }
.bg-point-dark { background: #7a4928; color: #f5e6d3; }
.bg-point-light { background: #d8b589; color: #2b1a0e; }
.bg-point-movable { outline: 2px solid #facc15; }
.bg-point-selected { outline: 3px solid #38bdf8; }
.bg-point-target { box-shadow: inset 0 0 0 3px #22c55e; background-color: #4f7748; }
.bg-point-idx { opacity: 0.85; font-size: 0.68rem; }
.bg-checker-badge { margin-top: 0.35rem; width: 30px; height: 30px; border-radius: 999px; display: flex; align-items: center; justify-content: center; font-size: 0.78rem; font-weight: 800; }
.bg-checker-w { background: #f8fafc; color: #0f172a; border: 2px solid #64748b; }
.bg-checker-b { background: #1e293b; color: #f8fafc; border: 2px solid #94a3b8; }
.bg-trays { display: flex; gap: 0.6rem; margin-top: 0.6rem; flex-wrap: wrap; }
.bg-tray { padding: 0.45rem 0.8rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--lightgray); font-size: 0.84rem; font-weight: 600; cursor: pointer; }
.bg-tray-target { outline: 3px solid #22c55e; }
.bg-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.bg-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.bg-telemetry[hidden] { display: none; }
.bg-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.bg-section-head h3 { margin: 0; }
.bg-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.bg-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.bg-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.bg-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.bg-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.bg-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.bg-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.bg-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.bg-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.bg-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.bg-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.bg-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.bg-table th, .bg-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.bg-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.bg-table tr:last-child td { border-bottom: none; }
</style>