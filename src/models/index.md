---
title: Models
---

- [Acrobot](/models/acrobot)

Drive the two-link Acrobot so its tip rises above the target height line (y ≤ -L1 - 0.65 * L2 in pivot-down coordinates, or height ≥ target). Switch between Energy Controller and Manual mode, tap Impulse to inject a disturbance, or use the mobile torque pad / A–D keys. Toggle Show Telemetry to inspect peak tip height, swing-up times, past runs, meta-scores, and SVG charts stored in localStorage.…

- [Cliffwalking](/models/cliffwalking)

Navigate from the Start (S) to the Goal (G) across a 4 × 12 grid without falling off the Cliff (-100 penalty, resets to S). Compare SARSA (safer, risk-averse path) against Q-Learning (optimal cliff-edge path), inspect live greedy arrows, and toggle Show Telemetry for episode rewards, falls, past runs, meta-scores, and SVG charts stored in localStorage. Episode 0 Return 0 Avg (20) 0.0 Falls 0…

- [Discounting](/models/discounting)

Select any of the 32 discounting models below to inspect its mathematical formulation, adjust model and Smaller-Sooner (SS) vs. Larger-Later (LL) parameters, compare subjective value curves across delay $D$ (and compute AUC, Log-AUC, and Ordinal AUC where applicable), and test choice/indifference behavior. Discounting Model (1-32) Overlay Reference (Hyperbolic) Reset Defaults Model and Choice…

- [Schelling Segregation](/models/schelling-segregation)

Adjust the Similarity Threshold (τ), Occupancy, and Group Mix to test how individual same-group preferences produce macro-level clustering. Click any cell to cycle its state (Empty, Group A, Group B). Toggle Show Telemetry to inspect segregation index, happiness rate, relocations, past runs, meta-scores, and charts stored in localStorage. Step 0 Happy 0.0% Segregation 0.0% Moves 0 Step Run Reset…
