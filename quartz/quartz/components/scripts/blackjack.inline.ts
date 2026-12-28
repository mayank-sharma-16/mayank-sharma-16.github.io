(() => {
  const STORAGE_KEY = "manknotes_blackjack_sessions_v1";
  const PREF_KEY = "manknotes_blackjack_telemetry_open_v1";
  const NUM_DECKS = 6;
  const START_BANKROLL = 1000;
  const MIN_BET = 10;
  const MAX_BET = 500;

  let activeCleanup: (() => void) | null = null;

  type Suit = "♠" | "♥" | "♦" | "♣";
  type Rank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

  interface Card {
    suit: Suit;
    rank: Rank;
  }

  interface SessionSummary {
    id: string;
    startedAt: number;
    savedAt: number;
    bankroll: number;
    hands: number;
    wins: number;
    losses: number;
    pushes: number;
    blackjacks: number;
    doubles: number;
    avgRtMs: number;
    medianRtMs: number;
    minRtMs: number;
    maxRtMs: number;
    durationSec: number;
  }

  interface BlackjackState {
    id: string;
    shoe: Card[];
    runningCount: number;
    bankroll: number;
    bet: number;
    playerHand: Card[];
    dealerHand: Card[];
    inRound: boolean;
    hideDealerHole: boolean;
    hands: number;
    wins: number;
    losses: number;
    pushes: number;
    blackjacks: number;
    doubles: number;
    decisionRtsMs: number[];
    decisionStartPerfMs: number;
    statusText: string;
    startTimeMs: number;
    endTimeMs: number | null;
  }

  function loadSessions(): SessionSummary[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveSessions(sessions: SessionSummary[]) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {}
  }

  function buildShoe(): Card[] {
    const suits: Suit[] = ["♠", "♥", "♦", "♣"];
    const ranks: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    const shoe: Card[] = [];
    for (let d = 0; d < NUM_DECKS; d++) {
      for (const suit of suits) {
        for (const rank of ranks) {
          shoe.push({ suit, rank });
        }
      }
    }
    for (let i = shoe.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
    }
    return shoe;
  }

  function hiLoDelta(card: Card): number {
    if (["2", "3", "4", "5", "6"].includes(card.rank)) return 1;
    if (["10", "J", "Q", "K", "A"].includes(card.rank)) return -1;
    return 0;
  }

  function handValue(hand: Card[]): { total: number; soft: boolean; isBlackjack: boolean } {
    let total = 0;
    let aces = 0;
    for (const c of hand) {
      if (c.rank === "A") {
        total += 11;
        aces += 1;
      } else if (["K", "Q", "J", "10"].includes(c.rank)) {
        total += 10;
      } else {
        total += parseInt(c.rank, 10);
      }
    }
    while (total > 21 && aces > 0) {
      total -= 10;
      aces -= 1;
    }
    const soft = aces > 0 && total <= 21;
    const isBlackjack = hand.length === 2 && total === 21;
    return { total, soft, isBlackjack };
  }

  function median(nums: number[]): number {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function computeSummary(st: BlackjackState, nowTs: number): SessionSummary {
    const rts = st.decisionRtsMs;
    const count = rts.length;
    const avgRtMs = count > 0 ? Math.round(rts.reduce((a, b) => a + b, 0) / count) : 0;
    const medianRtMs = Math.round(median(rts));
    const minRtMs = count > 0 ? Math.round(Math.min(...rts)) : 0;
    const maxRtMs = count > 0 ? Math.round(Math.max(...rts)) : 0;
    const endRef = st.endTimeMs ?? nowTs;
    const durationSec = Number((Math.max(0, endRef - st.startTimeMs) / 1000).toFixed(1));

    return {
      id: st.id,
      startedAt: st.startTimeMs,
      savedAt: nowTs,
      bankroll: st.bankroll,
      hands: st.hands,
      wins: st.wins,
      losses: st.losses,
      pushes: st.pushes,
      blackjacks: st.blackjacks,
      doubles: st.doubles,
      avgRtMs,
      medianRtMs,
      minRtMs,
      maxRtMs,
      durationSec,
    };
  }

  function renderLineChart(
    container: HTMLElement | null,
    points: { label: string; y: number }[],
    colorVar: string
  ) {
    if (!container) return;
    if (!points || points.length === 0) {
      container.innerHTML = `<div class="bj-chart-empty">No session data yet</div>`;
      return;
    }
    const width = 280;
    const height = 140;
    const padL = 40;
    const padR = 10;
    const padT = 10;
    const padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const vals = points.map((p) => p.y);
    let minY = Math.min(...vals);
    let maxY = Math.max(...vals);
    if (minY === maxY) {
      minY = Math.max(0, minY - 10);
      maxY = maxY + 10;
    }
    const coords = points.map((p, idx) => {
      const x = points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
      const y = padT + plotH - ((p.y - minY) / (maxY - minY)) * plotH;
      return { x, y, label: p.label, val: p.y };
    });
    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const dots = coords
      .map(
        (c) =>
          `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3" fill="${colorVar}"><title>${c.label}: ${c.val}</title></circle>`
      )
      .join("");
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="var(--lightgray)" stroke-width="1" /><text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(maxY)}</text><text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--darkgray)">${Math.round(minY)}</text><text x="${padL}" y="${height - 5}" text-anchor="start" font-size="9" fill="var(--darkgray)">S1</text><text x="${padL + plotW}" y="${height - 5}" text-anchor="end" font-size="9" fill="var(--darkgray)">S${points.length}</text><polyline fill="none" stroke="${colorVar}" stroke-width="2" points="${polyline}" />${dots}</svg>`;
  }

  function initBlackjack() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    const root = document.getElementById("bj-app");
    if (!root) return;

    const bankrollEl = document.getElementById("bj-bankroll")!;
    const betEl = document.getElementById("bj-bet")!;
    const recordEl = document.getElementById("bj-record")!;
    const countEl = document.getElementById("bj-count")!;
    const statusEl = document.getElementById("bj-status")!;
    const dealerTotalEl = document.getElementById("bj-dealer-total")!;
    const playerTotalEl = document.getElementById("bj-player-total")!;
    const dealerCardsEl = document.getElementById("bj-dealer-cards")!;
    const playerCardsEl = document.getElementById("bj-player-cards")!;
    const betDownBtn = document.getElementById("bj-bet-down") as HTMLButtonElement;
    const betUpBtn = document.getElementById("bj-bet-up") as HTMLButtonElement;
    const dealBtn = document.getElementById("bj-deal-btn") as HTMLButtonElement;
    const hitBtn = document.getElementById("bj-hit-btn") as HTMLButtonElement;
    const standBtn = document.getElementById("bj-stand-btn") as HTMLButtonElement;
    const doubleBtn = document.getElementById("bj-double-btn") as HTMLButtonElement;
    const newShoeBtn = document.getElementById("bj-new-shoe") as HTMLButtonElement;
    const toggleTelBtn = document.getElementById("bj-toggle-telemetry")!;
    const telemetryEl = document.getElementById("bj-telemetry") as HTMLElement;
    const liveGridEl = document.getElementById("bj-live-grid")!;
    const metaGridEl = document.getElementById("bj-meta-grid")!;
    const sessionsTbody = document.getElementById("bj-sessions-tbody")!;
    const exportBtn = document.getElementById("bj-export-json")!;
    const clearBtn = document.getElementById("bj-clear-history")!;
    const chartBankrollEl = document.getElementById("bj-chart-bankroll");
    const chartWinEl = document.getElementById("bj-chart-win");
    const chartPaceEl = document.getElementById("bj-chart-pace");

    let pastSessions = loadSessions();

    function createSession(): BlackjackState {
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        shoe: buildShoe(),
        runningCount: 0,
        bankroll: START_BANKROLL,
        bet: 25,
        playerHand: [],
        dealerHand: [],
        inRound: false,
        hideDealerHole: false,
        hands: 0,
        wins: 0,
        losses: 0,
        pushes: 0,
        blackjacks: 0,
        doubles: 0,
        decisionRtsMs: [],
        decisionStartPerfMs: performance.now(),
        statusText: "Set your bet and tap Deal to start a hand.",
        startTimeMs: Date.now(),
        endTimeMs: null,
      };
    }

    let state = createSession();

    function drawCard(countIt = true): Card {
      if (state.shoe.length < 40) {
        state.shoe = buildShoe();
        state.runningCount = 0;
      }
      const card = state.shoe.pop()!;
      if (countIt) state.runningCount += hiLoDelta(card);
      return card;
    }

    function upsertSession(finalSave = false) {
      if (state.hands === 0 && !finalSave) return;
      const nowTs = Date.now();
      const summary = computeSummary(state, nowTs);
      const idx = pastSessions.findIndex((s) => s.id === summary.id);
      if (idx >= 0) pastSessions[idx] = summary;
      else pastSessions.push(summary);
      saveSessions(pastSessions);
    }

    function recordDecisionRt() {
      const rt = Math.max(15, performance.now() - state.decisionStartPerfMs);
      state.decisionRtsMs.push(rt);
      state.decisionStartPerfMs = performance.now();
    }

    function settleRound(wager: number, outcome: "win" | "loss" | "push" | "bj") {
      state.inRound = false;
      state.hideDealerHole = false;
      state.hands += 1;

      if (outcome === "bj") {
        const payout = Math.round(wager * 1.5);
        state.bankroll += wager + payout;
        state.wins += 1;
        state.blackjacks += 1;
        state.statusText = `Blackjack! Paid 3:2 (+${payout}).`;
      } else if (outcome === "win") {
        state.bankroll += wager * 2;
        state.wins += 1;
        state.statusText = `You win (+${wager}).`;
      } else if (outcome === "push") {
        state.bankroll += wager;
        state.pushes += 1;
        state.statusText = "Push — wager returned.";
      } else {
        state.losses += 1;
        state.statusText = `Dealer wins (-${wager}).`;
      }

      if (state.bankroll < MIN_BET) {
        state.bankroll = START_BANKROLL;
        state.endTimeMs = Date.now();
        upsertSession(true);
        state.statusText += " Bankroll reset to 1000 for a fresh session.";
      } else {
        upsertSession(false);
      }
    }

    function dealerPlayAndSettle(wager: number) {
      state.hideDealerHole = false;
      if (state.dealerHand.length === 2) {
        state.runningCount += hiLoDelta(state.dealerHand[1]);
      }
      while (handValue(state.dealerHand).total < 17) {
        state.dealerHand.push(drawCard(true));
      }
      const pVal = handValue(state.playerHand).total;
      const dVal = handValue(state.dealerHand).total;
      if (dVal > 21 || pVal > dVal) settleRound(wager, "win");
      else if (pVal < dVal) settleRound(wager, "loss");
      else settleRound(wager, "push");
    }

    function renderCards(container: HTMLElement, hand: Card[], hideSecond: boolean) {
      container.innerHTML = hand
        .map((c, i) => {
          if (hideSecond && i === 1) {
            return `<div class="bj-card bj-card-back" aria-label="Hidden card">?</div>`;
          }
          const isRed = c.suit === "♥" || c.suit === "♦";
          return `<div class="bj-card ${isRed ? "bj-card-red" : ""}"><span class="bj-card-rank">${c.rank}</span><span class="bj-card-suit">${c.suit}</span><span class="bj-card-rank" style="align-self:flex-end;transform:rotate(180deg)">${c.rank}</span></div>`;
        })
        .join("");
    }

    function render() {
      bankrollEl.textContent = String(state.bankroll);
      betEl.textContent = String(state.bet);
      recordEl.textContent = `${state.wins}-${state.losses}-${state.pushes}`;
      countEl.textContent = state.runningCount > 0 ? `+${state.runningCount}` : String(state.runningCount);
      statusEl.textContent = state.statusText;

      renderCards(dealerCardsEl, state.dealerHand, state.hideDealerHole);
      renderCards(playerCardsEl, state.playerHand, false);

      if (state.dealerHand.length === 0) {
        dealerTotalEl.textContent = "—";
      } else if (state.hideDealerHole) {
        dealerTotalEl.textContent = `${handValue([state.dealerHand[0]]).total} + ?`;
      } else {
        dealerTotalEl.textContent = String(handValue(state.dealerHand).total);
      }
      playerTotalEl.textContent = state.playerHand.length ? String(handValue(state.playerHand).total) : "—";

      const pVal = handValue(state.playerHand);
      betDownBtn.disabled = state.inRound || state.bet <= MIN_BET;
      betUpBtn.disabled = state.inRound || state.bet >= Math.min(MAX_BET, state.bankroll);
      dealBtn.disabled = state.inRound || state.bankroll < state.bet;
      hitBtn.disabled = !state.inRound;
      standBtn.disabled = !state.inRound;
      doubleBtn.disabled = !state.inRound || state.playerHand.length !== 2 || state.bankroll < state.bet || pVal.total >= 21;
    }

    function renderTelemetry() {
      if (Boolean(telemetryEl.hidden)) return;
      const live = computeSummary(state, Date.now());
      const winRate = live.hands > 0 ? ((live.wins / live.hands) * 100).toFixed(1) : "0.0";
      const liveItems: [string, string | number][] = [
        ["Hands Played", live.hands],
        ["Win Rate", `${winRate}%`],
        ["Blackjacks", live.blackjacks],
        ["Doubles", live.doubles],
        ["Avg RT", `${live.avgRtMs} ms`],
        ["Median RT", `${live.medianRtMs} ms`],
        ["Elapsed Time", `${live.durationSec} s`],
      ];
      liveGridEl.innerHTML = liveItems
        .map(([k, v]) => `<div class="bj-kpi"><div class="bj-kpi-name">${k}</div><div class="bj-kpi-value">${v}</div></div>`)
        .join("");

      const n = pastSessions.length;
      const bestBankroll = n > 0 ? Math.max(...pastSessions.map((s) => s.bankroll || 0)) : START_BANKROLL;
      const totalHands = pastSessions.reduce((a, s) => a + (s.hands || 0), 0);
      const totalWins = pastSessions.reduce((a, s) => a + (s.wins || 0), 0);
      const metaWin = totalHands > 0 ? ((totalWins / totalHands) * 100).toFixed(1) : "0.0";
      const metaItems: [string, string | number][] = [
        ["Stored Sessions", n],
        ["Peak Bankroll", bestBankroll],
        ["Total Hands", totalHands],
        ["Meta Win Rate", `${metaWin}%`],
      ];
      metaGridEl.innerHTML = metaItems
        .map(([k, v]) => `<div class="bj-kpi"><div class="bj-kpi-name">${k}</div><div class="bj-kpi-value">${v}</div></div>`)
        .join("");

      const brPts = pastSessions.map((s, i) => ({ label: `S${i + 1}`, y: s.bankroll || 0 }));
      const winPts = pastSessions.map((s, i) => ({
        label: `S${i + 1}`,
        y: s.hands > 0 ? Number(((s.wins / s.hands) * 100).toFixed(1)) : 0,
      }));
      const pacePts = pastSessions.map((s, i) => ({ label: `S${i + 1}`, y: s.avgRtMs || 0 }));

      renderLineChart(chartBankrollEl, brPts, "var(--secondary)");
      renderLineChart(chartWinEl, winPts, "var(--dark)");
      renderLineChart(chartPaceEl, pacePts, "var(--darkgray)");

      if (n === 0) {
        sessionsTbody.innerHTML = `<tr><td colspan="9">No saved sessions yet. Play a hand to record telemetry.</td></tr>`;
      } else {
        sessionsTbody.innerHTML = pastSessions
          .map((s, idx) => ({ s, num: idx + 1 }))
          .reverse()
          .map(({ s, num }) => {
            return `<tr><td>${num}</td><td><strong>${s.bankroll}</strong></td><td>${s.hands}</td><td>${s.wins}-${s.losses}-${s.pushes}</td><td>${s.blackjacks}</td><td>${s.doubles}</td><td>${s.avgRtMs}</td><td>${s.medianRtMs}</td><td>${s.durationSec}</td></tr>`;
          })
          .join("");
      }
    }

    const onBetDown = () => {
      if (state.inRound) return;
      state.bet = Math.max(MIN_BET, state.bet - 10);
      render();
    };

    const onBetUp = () => {
      if (state.inRound) return;
      state.bet = Math.min(MAX_BET, state.bankroll, state.bet + 10);
      render();
    };

    const onDeal = () => {
      if (state.inRound || state.bankroll < state.bet) return;
      const wager = state.bet;
      state.bankroll -= wager;
      state.inRound = true;
      state.hideDealerHole = true;
      state.playerHand = [drawCard(true), drawCard(true)];
      const dUp = drawCard(true);
      const dHole = drawCard(false);
      state.dealerHand = [dUp, dHole];
      state.decisionStartPerfMs = performance.now();

      const pBJ = handValue(state.playerHand).isBlackjack;
      const dBJ = handValue(state.dealerHand).isBlackjack;
      if (pBJ || dBJ) {
        state.runningCount += hiLoDelta(dHole);
        if (pBJ && dBJ) settleRound(wager, "push");
        else if (pBJ) settleRound(wager, "bj");
        else settleRound(wager, "loss");
      } else {
        state.statusText = "Your turn: Hit, Stand, or Double Down.";
      }
      render();
      renderTelemetry();
    };

    const onHit = () => {
      if (!state.inRound) return;
      recordDecisionRt();
      state.playerHand.push(drawCard(true));
      const val = handValue(state.playerHand).total;
      if (val > 21) {
        settleRound(state.bet, "loss");
      } else if (val === 21) {
        dealerPlayAndSettle(state.bet);
      } else {
        state.statusText = `Total ${val}. Hit or Stand?`;
      }
      render();
      renderTelemetry();
    };

    const onStand = () => {
      if (!state.inRound) return;
      recordDecisionRt();
      dealerPlayAndSettle(state.bet);
      render();
      renderTelemetry();
    };

    const onDouble = () => {
      if (!state.inRound || state.playerHand.length !== 2 || state.bankroll < state.bet) return;
      recordDecisionRt();
      const extra = state.bet;
      state.bankroll -= extra;
      state.doubles += 1;
      state.playerHand.push(drawCard(true));
      const totalWager = state.bet + extra;
      if (handValue(state.playerHand).total > 21) {
        settleRound(totalWager, "loss");
      } else {
        dealerPlayAndSettle(totalWager);
      }
      render();
      renderTelemetry();
    };

    const onNewShoe = () => {
      upsertSession(false);
      state = createSession();
      render();
      renderTelemetry();
    };

    function setTelemetryVisible(open: boolean) {
      telemetryEl.hidden = !open;
      telemetryEl.toggleAttribute("hidden", !open);
      toggleTelBtn.setAttribute("aria-expanded", String(open));
      toggleTelBtn.textContent = open ? "Hide Telemetry" : "Show Telemetry";
      try {
        localStorage.setItem(PREF_KEY, open ? "1" : "0");
      } catch {}
      if (open) renderTelemetry();
    }

    let initialOpen = false;
    try {
      initialOpen = localStorage.getItem(PREF_KEY) === "1";
    } catch {}
    setTelemetryVisible(initialOpen);
    render();

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (!state.inRound && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        onDeal();
      } else if (state.inRound && (e.key === "h" || e.key === "H")) {
        e.preventDefault();
        onHit();
      } else if (state.inRound && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        onStand();
      } else if (state.inRound && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        onDouble();
      }
    };

    const onToggleTel = () => setTelemetryVisible(Boolean(telemetryEl.hidden));
    const onExportJson = () => {
      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          activeSession: computeSummary(state, Date.now()),
          sessions: pastSessions,
        },
        null,
        2
      );
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `blackjack-telemetry-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    const onClearHistory = () => {
      pastSessions = [];
      saveSessions(pastSessions);
      render();
      renderTelemetry();
    };

    betDownBtn.addEventListener("click", onBetDown);
    betUpBtn.addEventListener("click", onBetUp);
    dealBtn.addEventListener("click", onDeal);
    hitBtn.addEventListener("click", onHit);
    standBtn.addEventListener("click", onStand);
    doubleBtn.addEventListener("click", onDouble);
    newShoeBtn.addEventListener("click", onNewShoe);
    toggleTelBtn.addEventListener("click", onToggleTel);
    exportBtn.addEventListener("click", onExportJson);
    clearBtn.addEventListener("click", onClearHistory);
    window.addEventListener("keydown", onKeyDown);

    activeCleanup = () => {
      upsertSession(false);
      betDownBtn.removeEventListener("click", onBetDown);
      betUpBtn.removeEventListener("click", onBetUp);
      dealBtn.removeEventListener("click", onDeal);
      hitBtn.removeEventListener("click", onHit);
      standBtn.removeEventListener("click", onStand);
      doubleBtn.removeEventListener("click", onDouble);
      newShoeBtn.removeEventListener("click", onNewShoe);
      toggleTelBtn.removeEventListener("click", onToggleTel);
      exportBtn.removeEventListener("click", onExportJson);
      clearBtn.removeEventListener("click", onClearHistory);
      window.removeEventListener("keydown", onKeyDown);
    };
  }

  document.addEventListener("nav", initBlackjack);
  if (document.readyState !== "loading") initBlackjack();
})();