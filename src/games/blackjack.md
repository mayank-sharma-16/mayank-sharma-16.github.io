---
title: Blackjack — Behavioral & Risk Telemetry
description: Playable 6-deck Blackjack with Hit, Stand, Double Down, Hi-Lo running count, mobile-friendly controls, toggleable experimenter telemetry, session history, meta-scores, and charts.
tags:
  - tools
  - games
  - risk-taking
  - behavioral-telemetry
---

Play 6-deck **Blackjack** against the dealer (dealer stands on all 17s; natural blackjacks pay `3:2`). Adjust your bet before a hand, then use **Hit**, **Stand**, or **Double** on mobile or desktop. Toggle **Show Telemetry** to inspect decision latency, Hi-Lo exposure, past sessions, meta-scores, and SVG charts stored in `localStorage`.

<div id="bj-app" class="bj-root">
  <div class="bj-topbar">
    <div class="bj-stats">
      <div class="bj-stat-box">
        <span class="bj-stat-label">Bankroll</span>
        <span id="bj-bankroll" class="bj-stat-val">1000</span>
      </div>
      <div class="bj-stat-box">
        <span class="bj-stat-label">Bet</span>
        <span id="bj-bet" class="bj-stat-val">25</span>
      </div>
      <div class="bj-stat-box">
        <span class="bj-stat-label">Record</span>
        <span id="bj-record" class="bj-stat-val">0-0-0</span>
      </div>
      <div class="bj-stat-box">
        <span class="bj-stat-label">Hi-Lo</span>
        <span id="bj-count" class="bj-stat-val">0</span>
      </div>
    </div>
    <div class="bj-controls">
      <button id="bj-bet-down" type="button" class="bj-btn">-10</button>
      <button id="bj-bet-up" type="button" class="bj-btn">+10</button>
      <button id="bj-deal-btn" type="button" class="bj-btn bj-btn-primary">Deal</button>
      <button id="bj-hit-btn" type="button" class="bj-btn" disabled>Hit</button>
      <button id="bj-stand-btn" type="button" class="bj-btn" disabled>Stand</button>
      <button id="bj-double-btn" type="button" class="bj-btn" disabled>Double</button>
      <button id="bj-new-shoe" type="button" class="bj-btn">New Shoe</button>
      <button id="bj-toggle-telemetry" type="button" class="bj-btn" aria-expanded="false">Show Telemetry</button>
    </div>
  </div>
  <div id="bj-status" class="bj-status">Set your bet and tap <strong>Deal</strong> to start a hand.</div>
  <div class="bj-table-felt">
    <div class="bj-hand-zone">
      <div class="bj-hand-head">
        <span>Dealer</span>
        <span id="bj-dealer-total" class="bj-total">—</span>
      </div>
      <div id="bj-dealer-cards" class="bj-cards" aria-live="polite"></div>
    </div>
    <div class="bj-hand-zone">
      <div class="bj-hand-head">
        <span>Player</span>
        <span id="bj-player-total" class="bj-total">—</span>
      </div>
      <div id="bj-player-cards" class="bj-cards" aria-live="polite"></div>
    </div>
  </div>
  <p class="bj-hint">Shortcuts: <code>Space</code>/<code>Enter</code> deal, <code>H</code> hit, <code>S</code> stand, <code>D</code> double. Telemetry saves locally in <code>localStorage</code>.</p>
  <section id="bj-telemetry" class="bj-telemetry" hidden>
    <div class="bj-section-head">
      <h3>Experimenter Telemetry and Risk Heuristics</h3>
      <div class="bj-telemetry-actions">
        <button id="bj-export-json" type="button" class="bj-btn bj-btn-sm">Export JSON</button>
        <button id="bj-clear-history" type="button" class="bj-btn bj-btn-sm bj-btn-danger">Clear History</button>
      </div>
    </div>
    <h4>Active Session and Live Decision Telemetry</h4>
    <div id="bj-live-grid" class="bj-kpi-grid"></div>
    <h4>Meta-Scores (All Stored Sessions)</h4>
    <div id="bj-meta-grid" class="bj-kpi-grid"></div>
    <h4>Performance Over Time</h4>
    <div class="bj-charts-grid">
      <div class="bj-chart-card">
        <div class="bj-chart-title">Ending Bankroll Over Sessions</div>
        <div id="bj-chart-bankroll" class="bj-chart-box"></div>
      </div>
      <div class="bj-chart-card">
        <div class="bj-chart-title">Win Rate (%) Over Sessions</div>
        <div id="bj-chart-win" class="bj-chart-box"></div>
      </div>
      <div class="bj-chart-card">
        <div class="bj-chart-title">Avg Decision RT (ms) Over Sessions</div>
        <div id="bj-chart-pace" class="bj-chart-box"></div>
      </div>
    </div>
    <h4>Past Sessions</h4>
    <div class="bj-table-wrap">
      <table class="bj-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Bankroll</th>
            <th>Hands</th>
            <th>W-L-P</th>
            <th>BJ</th>
            <th>Doubles</th>
            <th>Avg RT (ms)</th>
            <th>Median (ms)</th>
            <th>Duration (s)</th>
          </tr>
        </thead>
        <tbody id="bj-sessions-tbody"></tbody>
      </table>
    </div>
  </section>
</div>
<style>
.bj-root { margin: 1.5rem 0 2.5rem; max-width: 900px; }
.bj-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
.bj-stats { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.bj-stat-box { background: var(--lightgray); border: 1px solid var(--gray); border-radius: 8px; padding: 0.4rem 0.72rem; min-width: 78px; display: flex; flex-direction: column; align-items: center; }
.bj-stat-label { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--darkgray); font-weight: 600; }
.bj-stat-val { font-size: 1.06rem; font-weight: 700; color: var(--dark); font-variant-numeric: tabular-nums; }
.bj-controls, .bj-telemetry-actions { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
.bj-btn { min-height: 42px; padding: 0.48rem 0.82rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-weight: 600; font-size: 0.85rem; cursor: pointer; touch-action: manipulation; }
.bj-btn:hover:not(:disabled) { background: var(--lightgray); }
.bj-btn:disabled { opacity: 0.48; cursor: not-allowed; }
.bj-btn-primary { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.bj-btn-sm { min-height: 36px; padding: 0.34rem 0.65rem; font-size: 0.8rem; }
.bj-btn-danger { border-color: #c0392b; color: #c0392b; }
.bj-status { padding: 0.6rem 0.85rem; border-radius: 8px; background: var(--lightgray); border: 1px solid var(--gray); font-size: 0.88rem; margin-bottom: 0.85rem; color: var(--dark); }
.bj-table-felt { background: #14452f; border: 3px solid #0d2e20; border-radius: 12px; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; }
.bj-hand-zone { display: flex; flex-direction: column; gap: 0.45rem; }
.bj-hand-head { display: flex; justify-content: space-between; align-items: center; color: #ecfdf5; font-weight: 700; font-size: 0.92rem; }
.bj-total { background: rgba(0, 0, 0, 0.32); padding: 0.18rem 0.55rem; border-radius: 999px; font-variant-numeric: tabular-nums; }
.bj-cards { display: flex; flex-wrap: wrap; gap: 0.5rem; min-height: 84px; align-items: center; }
.bj-card { width: 58px; height: 82px; border-radius: 8px; background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; display: flex; flex-direction: column; justify-content: space-between; padding: 0.32rem 0.4rem; font-weight: 800; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28); user-select: none; }
.bj-card-red { color: #dc2626; }
.bj-card-back { background: repeating-linear-gradient(45deg, #1e3a8a, #1e3a8a 6px, #1d4ed8 6px, #1d4ed8 12px); color: #eff6ff; border-color: #93c5fd; justify-content: center; align-items: center; font-size: 1.1rem; }
.bj-card-rank { font-size: 0.9rem; line-height: 1; }
.bj-card-suit { font-size: 1.15rem; text-align: center; line-height: 1; }
.bj-hint { text-align: center; font-size: 0.84rem; color: var(--darkgray); margin: 0.75rem 0 0; }
.bj-telemetry { margin-top: 1.75rem; padding-top: 1.25rem; border-top: 1px solid var(--lightgray); }
.bj-telemetry[hidden] { display: none; }
.bj-section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
.bj-section-head h3 { margin: 0; }
.bj-telemetry h4 { margin: 1.25rem 0 0.6rem; font-size: 0.98rem; }
.bj-kpi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.65rem; }
.bj-kpi { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.65rem 0.75rem; background: var(--light); }
.bj-kpi-name { font-size: 0.72rem; color: var(--darkgray); text-transform: uppercase; letter-spacing: 0.04em; }
.bj-kpi-value { font-size: 1.05rem; font-weight: 700; color: var(--dark); margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
.bj-charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.85rem; }
.bj-chart-card { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.75rem; background: var(--light); }
.bj-chart-title { font-size: 0.82rem; font-weight: 600; margin-bottom: 0.45rem; color: var(--dark); }
.bj-chart-box svg { width: 100%; height: 150px; display: block; overflow: visible; }
.bj-chart-empty { height: 150px; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; color: var(--darkgray); border: 1px dashed var(--lightgray); border-radius: 6px; }
.bj-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid var(--lightgray); border-radius: 8px; }
.bj-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.bj-table th, .bj-table td { padding: 0.5rem 0.65rem; text-align: left; border-bottom: 1px solid var(--lightgray); white-space: nowrap; }
.bj-table th { background: var(--lightgray); font-weight: 600; color: var(--dark); }
.bj-table tr:last-child td { border-bottom: none; }
@media (max-width: 600px) {
  .bj-topbar { flex-direction: column; align-items: stretch; }
  .bj-stat-box { flex: 1 1 calc(50% - 0.5rem); min-width: 0; }
  .bj-controls .bj-btn { flex: 1 1 calc(33.33% - 0.45rem); min-height: 46px; }
  .bj-card { width: 52px; height: 74px; }
}
</style>