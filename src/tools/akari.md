---
title: Akari
---

Click or tap white cells to place or remove light bulbs (`💡`). Illuminate every white cell without two bulbs shining directly into one another, and satisfy all numbered wall constraints (`0`–`4`). Toggle **Show Telemetry** to inspect constraint/lighting heuristics, past sessions, aggregate meta-scores, and longitudinal charts stored in `localStorage`.

<div id="akari-app" class="akari-root">
  <div class="akari-topbar">
    <div class="akari-stats">
      <div class="akari-stat-box">
        <span class="akari-stat-label">Lit Cells</span>
        <span id="akari-lit" class="akari-stat-val">0/0</span>
      </div>
      <div class="akari-stat-box">
        <span class="akari-stat-label">Bulbs</span>
        <span id="akari-bulbs" class="akari-stat-val">0</span>
      </div>
      <div class="akari-stat-box">
        <span class="akari-stat-label">Moves</span>
        <span id="akari-moves" class="akari-stat-val">0</span>
      </div>
      <div class="akari-stat-box">
        <span class="akari-stat-label">Conflicts</span>
        <span id="akari-conflicts" class="akari-stat-val">0</span>
      </div>
    </div>
    <div class="akari-controls">
      <select id="akari-puzzle-select" class="akari-select" aria-label="Select Akari puzzle"></select>
      <button id="akari-new-session" type="button" class="akari-btn akari-btn-primary">Reset / New</button>
      <button id="akari-toggle-telemetry" type="button" class="akari-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div class="akari-stage-wrap">
    <div id="akari-board" class="akari-board" role="grid" aria-label="Akari puzzle board"></div>
    <div id="akari-win-banner" class="akari-win-banner" hidden>
      <strong>Puzzle Solved!</strong> All white cells are lit with zero bulb conflicts and all numbered clues satisfied.
    </div>
  </div>
  <p class="akari-hint">Click/tap a white cell to toggle a bulb. Red borders indicate direct bulb line-of-sight conflicts or clue mismatches. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="akari-telemetry" class="akari-telemetry" hidden>
    <div class="akari-section-head">
      <h3>Experimenter Telemetry and Constraint Heuristics</h3>
      <div class="akari-telemetry-actions">
        <button id="akari-export-json" type="button" class="akari-btn akari-btn-sm">Export JSON</button>
        <button id="akari-clear-history" type="button" class="akari-btn akari-btn-sm akari-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Session and Live Board State</h4>
    <div id="akari-live-grid" class="akari-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Sessions)</h4>
    <div id="akari-meta-grid" class="akari-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="akari-charts-grid">
      <div class="akari-chart-card">
        <div class="akari-chart-title">Lit Ratio (%) Over Sessions</div>
        <div id="akari-chart-lit" class="akari-chart-box"></div>
      </div>
      <div class="akari-chart-card">
        <div class="akari-chart-title">Moves per Session Over Time</div>
        <div id="akari-chart-moves" class="akari-chart-box"></div>
      </div>
      <div class="akari-chart-card">
        <div class="akari-chart-title">Avg Time / Move (ms) Over Sessions</div>
        <div id="akari-chart-pace" class="akari-chart-box"></div>
      </div>
    </div>
    <h4>Past Sessions</h4>
    <div class="akari-table-wrap">
      <table class="akari-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Puzzle</th>
            <th>Status</th>
            <th>Lit %</th>
            <th>Moves</th>
            <th>Avg Move (ms)</th>
            <th>Median (ms)</th>
            <th>Bulbs</th>
            <th>Conflicts</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="akari-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.akari-root { margin: 1.5rem 0 2.5rem; max-width: 880px; }
.akari-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.85rem; margin-bottom: 1rem; }
.akari-stats { display: flex; gap: 0.55rem; flex-wrap: wrap; }
.akari-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.75rem; min-width: 74px; display: flex; flex-direction: column; align-items: center; }
.akari-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.akari-stat-val { font-size: 1.1rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.akari-controls, .akari-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.akari-select { padding: 0.46rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.85rem; font-weight: 600; }
.akari-btn { padding: 0.48rem 0.85rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.akari-btn:hover { background: var(--lightgray); }
.akari-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.akari-btn-primary:hover { opacity: 0.92; background: var(--secondary); }
.akari-btn-sm { padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.akari-btn-danger { border-color: #c0392b; color: #c0392b; }
.akari-stage-wrap { max-width: 440px; margin: 0 auto; }
.akari-board { width: 100%; aspect-ratio: 1 / 1; display: grid; gap: 2px; padding: 6px; border-radius: 10px; background: var(--gray); border: 2px solid var(--dark); box-sizing: border-box; }
.akari-cell { display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: clamp(0.9rem, 3vw, 1.35rem); user-select: none; border-radius: 3px; transition: background-color 0.08s ease; }
.akari-cell-empty { background: var(--light); color: var(--dark); cursor: pointer; }
.akari-cell-empty:hover { filter: brightness(0.96); }
.akari-cell-lit { background: #fff3b0; color: #222222; cursor: pointer; }
.akari-cell-conflict { background: #ffd6d6; color: #9b1c1c; outline: 2px solid #dc2626; cursor: pointer; }
.akari-cell-wall { background: #262626; color: #ffffff; cursor: default; }
.akari-cell-clue-bad { outline: 2px solid #dc2626; }
.akari-cell-clue-ok { color: #86efac; }
.akari-win-banner { margin-top: 0.85rem; padding: 0.65rem 0.9rem; border-radius: 8px; background: #dcfce7; color: #14532d; border: 1px solid #22c55e; font-size: 0.88rem; text-align: center; }
.akari-win-banner[hidden] { display: none; }
.akari-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.akari-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.akari-telemetry[hidden] { display: none; }
.akari-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.akari-section-head h3 { margin: 0; }
.akari-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.akari-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 0.65rem; }
.akari-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.akari-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.akari-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.akari-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.85rem; }
.akari-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.akari-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.akari-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.akari-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.akari-table-wrap { overflow-x: auto; border: 1px solid var(--lightgray); border-radius: 8px; }
.akari-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.akari-table th, .akari-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.akari-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.akari-table tr:last-child td { border-bottom: none; }
</style>