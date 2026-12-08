---
title: Discounting Models Simulator
---

Select any of the **32 discounting models** below to inspect its mathematical formulation, adjust model and Smaller-Sooner (SS) vs. Larger-Later (LL) parameters, compare subjective value curves across delay $D$ (and compute **AUC**, **Log-AUC**, and **Ordinal AUC** where applicable), and test choice/indifference behavior.

<div id="idm-app" class="idm-root">
  <div class="idm-toolbar">
    <div class="idm-model-select-wrap">
      <label for="idm-model-select" class="idm-label">Discounting Model (1-32)</label>
      <select id="idm-model-select" class="idm-select"></select>
    </div>
    <div class="idm-toolbar-actions">
      <button id="idm-compare-toggle" type="button" class="idm-btn" aria-pressed="false">Overlay Reference (Hyperbolic)</button>
      <button id="idm-reset-btn" type="button" class="idm-btn">Reset Defaults</button>
    </div>
  </div>
  <div id="idm-model-banner" class="idm-banner"></div>
  <div class="idm-layout">
    <div class="idm-panel">
      <div class="idm-panel-title">Model and Choice Parameters</div>
      <div id="idm-params-list" class="idm-params-list"></div>
    </div>
    <div class="idm-panel">
      <div id="idm-metrics" class="idm-metrics"></div>
      <div class="idm-svg-box">
        <svg id="idm-svg" viewBox="0 0 680 350" role="img" aria-label="Discounting curve plot"></svg>
      </div>
      <div id="idm-legend" class="idm-legend"></div>
      <div id="idm-notes" class="idm-notes"></div>
    </div>
  </div>
</div>
<style>
.idm-root { margin: 1.5rem 0 2.5rem; }
.idm-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 0.75rem; margin-bottom: 0.85rem; }
.idm-model-select-wrap { flex: 1 1 340px; display: flex; flex-direction: column; gap: 0.3rem; }
.idm-label { font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--darkgray); }
.idm-select { width: 100%; padding: 0.5rem 0.65rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.9rem; font-weight: 600; }
.idm-toolbar-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.idm-btn { padding: 0.48rem 0.8rem; border-radius: 8px; border: 1px solid var(--gray); background: var(--light); color: var(--dark); font-size: 0.84rem; font-weight: 600; cursor: pointer; }
.idm-btn:hover { background: var(--lightgray); }
.idm-btn[aria-pressed="true"] { background: var(--secondary); border-color: var(--secondary); color: var(--light); }
.idm-banner { border: 1px solid var(--lightgray); border-left: 4px solid var(--secondary); border-radius: 8px; padding: 0.75rem 0.95rem; background: var(--light); margin-bottom: 1rem; }
.idm-banner-top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; align-items: baseline; }
.idm-banner-name { font-size: 1.02rem; font-weight: 700; color: var(--dark); }
.idm-banner-ref { font-size: 0.82rem; color: var(--darkgray); font-style: italic; }
.idm-formula { margin-top: 0.4rem; padding: 0.4rem 0.6rem; border-radius: 6px; background: var(--lightgray); font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 0.82rem; color: var(--dark); overflow-x: auto; }
.idm-layout { display: grid; grid-template-columns: minmax(270px, 330px) minmax(0, 1fr); gap: 1.15rem; align-items: start; }
@media (max-width: 840px) { .idm-layout { grid-template-columns: 1fr; } }
.idm-panel { border: 1px solid var(--lightgray); border-radius: 10px; padding: 0.95rem; background: var(--light); }
.idm-panel-title { font-size: 0.92rem; font-weight: 700; margin-bottom: 0.75rem; color: var(--dark); }
.idm-params-list { display: flex; flex-direction: column; gap: 0.75rem; }
.idm-param { display: flex; flex-direction: column; gap: 0.2rem; }
.idm-param-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 0.82rem; font-weight: 600; }
.idm-param-val { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--secondary); }
.idm-param input[type="range"] { width: 100%; accent-color: var(--secondary); cursor: pointer; }
.idm-param-desc { font-size: 0.72rem; color: var(--darkgray); }
.idm-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 0.55rem; margin-bottom: 0.85rem; }
.idm-metric { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.5rem 0.65rem; background: var(--light); }
.idm-metric-lbl { font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--darkgray); }
.idm-metric-val { font-size: 0.96rem; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--dark); margin-top: 0.1rem; }
.idm-svg-box { border: 1px solid var(--lightgray); border-radius: 8px; padding: 0.35rem; background: var(--light); }
.idm-svg-box svg { width: 100%; height: auto; display: block; }
.idm-legend { display: flex; flex-wrap: wrap; gap: 0.85rem; font-size: 0.78rem; color: var(--darkgray); margin-top: 0.55rem; }
.idm-leg-item { display: inline-flex; align-items: center; gap: 0.35rem; }
.idm-leg-swatch { width: 14px; height: 3px; border-radius: 2px; display: inline-block; }
.idm-notes { margin-top: 0.8rem; padding-top: 0.7rem; border-top: 1px solid var(--lightgray); font-size: 0.82rem; color: var(--darkgray); line-height: 1.45; }
</style>