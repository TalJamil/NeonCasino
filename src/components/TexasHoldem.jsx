import React, { useReducer, useEffect, useRef, useState } from 'react';
import './poker.css';

const SUITS = [
  { s: '♠', color: 'black' },
  { s: '♥', color: 'red'   },
  { s: '♦', color: 'red'   },
  { s: '♣', color: 'black' }
];
const RANKS = [
  { r: '2', v: 2 },  { r: '3', v: 3 },  { r: '4', v: 4 },  { r: '5', v: 5 },
  { r: '6', v: 6 },  { r: '7', v: 7 },  { r: '8', v: 8 },  { r: '9', v: 9 },
  { r: '10', v: 10 },{ r: 'J', v: 11 }, { r: 'Q', v: 12 }, { r: 'K', v: 13 }, { r: 'A', v: 14 }
];

function makeDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ r: r.r, v: r.v, suit: s.s, color: s.color });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// ---- Hand evaluator (5 cards) ----
function rank5(cards) {
  const vals = cards.map(c => c.v).sort((a, b) => b - a);
  const suits = cards.map(c => c.suit);
  const flush = suits.every(s => s === suits[0]);
  const counts = {};
  vals.forEach(v => { counts[v] = (counts[v] || 0) + 1; });
  const groups = Object.entries(counts)
    .map(([v, c]) => ({ v: Number(v), c }))
    .sort((a, b) => b.c - a.c || b.v - a.v);

  const uniq = [...new Set(vals)];
  let straight = false;
  let topStraight = 0;
  if (uniq.length >= 5) {
    for (let i = 0; i <= uniq.length - 5; i++) {
      if (uniq[i] - uniq[i + 4] === 4) { straight = true; topStraight = uniq[i]; break; }
    }
    if (!straight && [14, 5, 4, 3, 2].every(v => uniq.includes(v))) {
      straight = true; topStraight = 5;
    }
  }
  if (flush && straight) return topStraight === 14 ? [9] : [8, topStraight];
  if (groups[0].c === 4) return [7, groups[0].v, groups[1].v];
  if (groups[0].c === 3 && groups[1]?.c === 2) return [6, groups[0].v, groups[1].v];
  if (flush) return [5, ...vals];
  if (straight) return [4, topStraight];
  if (groups[0].c === 3) return [3, groups[0].v, ...groups.slice(1).map(g => g.v)];
  if (groups[0].c === 2 && groups[1]?.c === 2) {
    return [2, Math.max(groups[0].v, groups[1].v), Math.min(groups[0].v, groups[1].v), groups[2].v];
  }
  if (groups[0].c === 2) return [1, groups[0].v, ...groups.slice(1).map(g => g.v)];
  return [0, ...vals];
}

const CATEGORY_NAMES = [
  'High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight',
  'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush'
];

function bestOf(cards) {
  if (cards.length < 5) {
    // Evaluate partial with only available cards (for preflop/flop bot strength)
    if (cards.length === 0) return [0];
    // Just use rank5-style on however many but pad with lowest
    return rank5Partial(cards);
  }
  let best = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++) {
            const s = rank5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || cmp(s, best) > 0) best = s;
          }
  return best;
}

function rank5Partial(cards) {
  // Rough strength for 2-4 cards: detect pairs and high cards
  const vals = cards.map(c => c.v).sort((a, b) => b - a);
  const counts = {};
  vals.forEach(v => { counts[v] = (counts[v] || 0) + 1; });
  const groups = Object.entries(counts)
    .map(([v, c]) => ({ v: Number(v), c }))
    .sort((a, b) => b.c - a.c || b.v - a.v);
  if (groups[0].c >= 4) return [7, groups[0].v];
  if (groups[0].c === 3) return [3, groups[0].v];
  if (groups[0].c === 2 && groups[1]?.c === 2) return [2, groups[0].v, groups[1].v];
  if (groups[0].c === 2) return [1, groups[0].v];
  return [0, ...vals];
}

function cmp(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0, bv = b[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

// ---- Bot AI: strength 0..1 ----
function strength(hole, community) {
  const all = [...hole, ...community];
  const rank = bestOf(all);
  const cat = rank[0];
  // Map category to base strength
  const base = [0.08, 0.22, 0.42, 0.55, 0.65, 0.72, 0.85, 0.93, 0.98, 1.0][cat];
  // Add high-card bonus from top kicker
  const kicker = (rank[1] ?? 0) / 14 * 0.05;
  return Math.min(1, base + kicker);
}

// ---- Seats / game state ----
const SB = 5;
const BB = 10;
const BOT_NAMES = [
  { name: 'NEON JACK', avatar: '🤖', aggression: 0.55, tightness: 0.35 },
  { name: 'LUCKY LENA', avatar: '💃', aggression: 0.4, tightness: 0.25 },
  { name: 'CYBER SAM', avatar: '🕶️', aggression: 0.7, tightness: 0.45 }
];

function createSeats(playerStack) {
  return [
    { name: 'YOU', avatar: '👤', stack: playerStack, hole: [], bet: 0, totalBet: 0, folded: false, allIn: false, isBot: false, hasActed: false, lastAction: '' },
    ...BOT_NAMES.map(b => ({
      name: b.name, avatar: b.avatar, stack: 1000,
      aggression: b.aggression, tightness: b.tightness,
      hole: [], bet: 0, totalBet: 0, folded: false, allIn: false,
      isBot: true, hasActed: false, lastAction: ''
    }))
  ];
}

const initial = (playerStack) => ({
  seats: createSeats(playerStack),
  dealer: 0,
  street: 'idle', // idle | preflop | flop | turn | river | showdown
  community: [],
  pot: 0,
  currentBet: 0,
  lastRaise: BB,
  toAct: null,
  deck: [],
  log: ['Welcome to the table'],
  showdownResult: null
});

function nextIndex(seats, start, predicate) {
  for (let i = 1; i <= seats.length; i++) {
    const idx = (start + i) % seats.length;
    if (predicate(seats[idx])) return idx;
  }
  return -1;
}

function activeCount(seats) {
  return seats.filter(s => !s.folded).length;
}
function canActCount(seats) {
  return seats.filter(s => !s.folded && !s.allIn).length;
}

// Check if betting round is finished
function roundDone(seats, currentBet) {
  const live = seats.filter(s => !s.folded && !s.allIn);
  if (live.length === 0) return true;
  // Everyone else is folded or all-in: the last player still has to answer the bet
  if (live.length === 1) return live[0].bet >= currentBet;
  return live.every(s => s.hasActed && s.bet === currentBet);
}

function resetStreetBets(seats) {
  return seats.map(s => ({ ...s, bet: 0, hasActed: false, lastAction: s.folded ? 'FOLD' : '' }));
}

function distributePots(seats, community, log) {
  // Returns { payouts: { idx: amount }, lines: [] }
  const payouts = {};
  const lines = [];
  const all = seats.map((s, i) => ({ ...s, idx: i }));
  const levels = [...new Set(all.map(s => s.totalBet).filter(v => v > 0))].sort((a, b) => a - b);
  let prev = 0;
  for (const L of levels) {
    let layerPot = 0;
    all.forEach(s => {
      if (s.totalBet >= L) layerPot += (L - prev);
      else if (s.totalBet > prev) layerPot += (s.totalBet - prev);
    });
    prev = L;
    if (layerPot <= 0) continue;
    // Chips nobody matched simply go back to their owner
    const contributors = all.filter(s => s.totalBet >= L);
    if (contributors.length === 1) {
      const { idx } = contributors[0];
      payouts[idx] = (payouts[idx] || 0) + layerPot;
      lines.push(`${seats[idx].name} takes back $${layerPot.toFixed(0)} (unmatched bet)`);
      continue;
    }
    const eligible = all.filter(s => !s.folded && s.totalBet >= L);
    if (eligible.length === 0) continue;
    const scored = eligible.map(s => ({ idx: s.idx, score: bestOf([...s.hole, ...community]) }));
    scored.sort((a, b) => cmp(b.score, a.score));
    const bestScore = scored[0].score;
    const winners = scored.filter(x => cmp(x.score, bestScore) === 0);
    // Split in whole dollars; the odd ones go to the first winners
    const share = Math.floor(layerPot / winners.length);
    const odd = layerPot - share * winners.length;
    winners.forEach((w, k) => {
      const extra = k < odd ? 1 : 0;
      payouts[w.idx] = (payouts[w.idx] || 0) + share + extra;
    });
    lines.push(`Pot $${layerPot.toFixed(0)}: ${winners.map(w => seats[w.idx].name).join(' & ')} wins with ${CATEGORY_NAMES[bestScore[0]]}`);
  }
  return { payouts, lines };
}

function reducer(state, action) {
  switch (action.type) {
    case 'START_HAND': {
      const seats = state.seats.map((s, i) => {
        let stack = s.stack;
        if (i === 0 && action.playerStack != null) stack = action.playerStack;
        if (stack < BB) stack = i === 0 ? stack : 1000; // bot auto-reload
        return { ...s, stack, hole: [], bet: 0, totalBet: 0, folded: false, allIn: false, hasActed: false, lastAction: '' };
      });
      // Advance dealer
      const newDealer = (state.dealer + 1) % seats.length;
      const sbIdx = (newDealer + 1) % seats.length;
      const bbIdx = (newDealer + 2) % seats.length;
      // Post blinds
      const sbAmt = Math.min(SB, seats[sbIdx].stack);
      seats[sbIdx].stack -= sbAmt; seats[sbIdx].bet = sbAmt; seats[sbIdx].totalBet = sbAmt;
      if (seats[sbIdx].stack === 0) seats[sbIdx].allIn = true;
      const bbAmt = Math.min(BB, seats[bbIdx].stack);
      seats[bbIdx].stack -= bbAmt; seats[bbIdx].bet = bbAmt; seats[bbIdx].totalBet = bbAmt;
      if (seats[bbIdx].stack === 0) seats[bbIdx].allIn = true;

      // Deal hole cards
      const deck = makeDeck();
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < seats.length; i++) {
          const who = (newDealer + 1 + i) % seats.length;
          seats[who].hole.push(deck.pop());
        }
      }
      const firstToAct = nextIndex(seats, bbIdx, s => !s.folded && !s.allIn);
      return {
        ...state,
        seats, dealer: newDealer, street: 'preflop',
        community: [], pot: sbAmt + bbAmt,
        currentBet: bbAmt, lastRaise: BB, toAct: firstToAct,
        deck, log: [`--- New hand. Blinds $${SB}/$${BB}. Dealer: ${seats[newDealer].name} ---`],
        showdownResult: null
      };
    }
    case 'ACTION': {
      const { kind, amount } = action;
      const seats = state.seats.map(s => ({ ...s }));
      const i = state.toAct;
      const seat = seats[i];
      let { pot, currentBet, lastRaise, deck, community, log } = state;
      const newLog = [...log];

      if (kind === 'fold') {
        seat.folded = true;
        seat.lastAction = 'FOLD';
        seat.hasActed = true;
        newLog.push(`${seat.name} folds`);
      } else if (kind === 'check') {
        seat.lastAction = 'CHECK';
        seat.hasActed = true;
        newLog.push(`${seat.name} checks`);
      } else if (kind === 'call') {
        const toCall = Math.min(currentBet - seat.bet, seat.stack);
        seat.stack -= toCall;
        seat.bet += toCall;
        seat.totalBet += toCall;
        pot += toCall;
        if (seat.stack === 0) seat.allIn = true;
        seat.lastAction = toCall === 0 ? 'CHECK' : `CALL $${toCall}`;
        seat.hasActed = true;
        newLog.push(`${seat.name} ${toCall === 0 ? 'checks' : `calls $${toCall}`}`);
      } else if (kind === 'raise') {
        // amount = new total bet (to this street). Must be >= currentBet + lastRaise, or all-in.
        const toPut = Math.min(amount - seat.bet, seat.stack);
        seat.stack -= toPut;
        seat.bet += toPut;
        seat.totalBet += toPut;
        pot += toPut;
        const raiseSize = seat.bet - currentBet;
        lastRaise = Math.max(lastRaise, raiseSize);
        currentBet = Math.max(currentBet, seat.bet);
        if (seat.stack === 0) seat.allIn = true;
        seat.lastAction = `RAISE to $${seat.bet}`;
        seat.hasActed = true;
        // Reset hasActed for others who need to respond
        seats.forEach((s, idx) => {
          if (idx !== i && !s.folded && !s.allIn && s.bet < currentBet) s.hasActed = false;
        });
        newLog.push(`${seat.name} raises to $${seat.bet}`);
      }

      // Determine next state
      // If only one player left → award pot
      if (activeCount(seats) === 1) {
        const winner = seats.findIndex(s => !s.folded);
        seats[winner].stack += pot;
        newLog.push(`${seats[winner].name} wins $${pot.toFixed(0)} (others folded)`);
        return {
          ...state, seats, pot: 0, currentBet: 0, toAct: null, street: 'idle',
          showdownResult: { payouts: { [winner]: pot }, lines: [newLog[newLog.length - 1]] },
          log: newLog
        };
      }

      // If round done → advance street
      if (roundDone(seats, currentBet)) {
        return advanceStreet({ ...state, seats, pot, currentBet, lastRaise, deck, community, log: newLog });
      }

      // Else, next to act
      const next = nextIndex(seats, i, s => !s.folded && !s.allIn);
      return { ...state, seats, pot, currentBet, lastRaise, toAct: next, log: newLog };
    }
    case 'RESET':
      return initial(action.playerStack);
    default:
      return state;
  }
}

function advanceStreet(state) {
  let { seats, pot, deck, community, log, street, dealer } = state;
  let newLog = [...log];
  let next = seats.map(s => ({ ...s, bet: 0, hasActed: false, lastAction: s.folded ? 'FOLD' : (s.allIn ? 'ALL-IN' : '') }));

  const doShowdown = (src) => {
    const { payouts, lines } = distributePots(src, community, newLog);
    const after = src.map((s, i) => ({ ...s, stack: s.stack + (payouts[i] || 0) }));
    lines.forEach(l => newLog.push(l));
    return {
      ...state, seats: after, community, deck, log: newLog,
      street: 'idle', pot: 0, currentBet: 0, toAct: null,
      showdownResult: { payouts, lines }
    };
  };

  if (street === 'preflop') {
    deck = [...deck]; deck.pop(); // burn
    const flop = [deck.pop(), deck.pop(), deck.pop()];
    community = [...flop];
    newLog.push(`Flop: ${flop.map(c => c.r + c.suit).join(' ')}`);
    street = 'flop';
  } else if (street === 'flop') {
    deck = [...deck]; deck.pop();
    const turn = deck.pop();
    community = [...community, turn];
    newLog.push(`Turn: ${turn.r}${turn.suit}`);
    street = 'turn';
  } else if (street === 'turn') {
    deck = [...deck]; deck.pop();
    const river = deck.pop();
    community = [...community, river];
    newLog.push(`River: ${river.r}${river.suit}`);
    street = 'river';
  } else if (street === 'river') {
    // Showdown
    return doShowdown(next);
  }

  // If only all-ins remain on later streets, fast-forward by dealing remaining and showdown
  if (canActCount(next) < 2) {
    while (community.length < 5) {
      deck.pop();
      community = [...community, deck.pop()];
    }
    const names = { 3: 'Flop', 4: 'Turn', 5: 'River' };
    newLog.push(`Runs out to: ${community.map(c => c.r + c.suit).join(' ')}`);
    return doShowdown(next);
  }

  // First to act postflop is first active after dealer
  const toAct = nextIndex(next, dealer, s => !s.folded && !s.allIn);
  return {
    ...state, seats: next, community, pot, deck, log: newLog,
    street, currentBet: 0, lastRaise: BB, toAct
  };
}

function botDecide(state) {
  const seat = state.seats[state.toAct];
  const toCall = state.currentBet - seat.bet;
  const s = strength(seat.hole, state.community);
  const potOdds = toCall / (state.pot + toCall || 1);
  const fold_t = seat.tightness ?? 0.3;
  const raise_t = seat.aggression ?? 0.55;
  const rand = Math.random();

  if (toCall === 0) {
    // Check or bet
    if (s > raise_t && rand < 0.6) {
      const raiseTo = Math.min(seat.bet + seat.stack, state.currentBet + Math.max(BB, Math.floor(state.pot * (0.4 + rand * 0.4))));
      return { kind: 'raise', amount: raiseTo };
    }
    return { kind: 'check' };
  }

  // Need to call or fold
  if (s < fold_t && potOdds > 0.25) return { kind: 'fold' };
  if (s > raise_t + 0.1 && rand < 0.5 && seat.stack > toCall * 2) {
    const raiseTo = Math.min(seat.bet + seat.stack, state.currentBet * 2 + Math.floor(state.pot * 0.3));
    return { kind: 'raise', amount: raiseTo };
  }
  if (toCall >= seat.stack) {
    // All-in decision
    return s > fold_t + 0.1 ? { kind: 'call' } : { kind: 'fold' };
  }
  return { kind: 'call' };
}

export default function TexasHoldem({ balance, setBalance }) {
  const [state, dispatch] = useReducer(reducer, balance, initial);
  const [raiseAmt, setRaiseAmt] = useState(BB * 2);
  const [revealAll, setRevealAll] = useState(false);
  const handStart = useRef(balance);

  // Keep the wallet equal to the stack at all times, so chips already bet
  // are not refunded by leaving the table mid-hand
  const myStack = state.seats[0].stack;
  useEffect(() => {
    setBalance(myStack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStack]);

  // When hand ends, reveal the cards and play the result
  useEffect(() => {
    if (state.street === 'idle' && state.showdownResult) {
      const newBalance = state.seats[0].stack;
      const oldStack = handStart.current;
      setRevealAll(true);
      // Win/lose SFX based on player delta
      if (newBalance > oldStack) window.__sfx?.win();
      else if (newBalance < oldStack) window.__sfx?.lose();
    } else {
      setRevealAll(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.showdownResult]);

  // SFX on street changes (deal/flop/turn/river)
  useEffect(() => {
    if (state.street === 'preflop') window.__sfx?.deal();
    else if (['flop', 'turn', 'river'].includes(state.street)) window.__sfx?.card();
  }, [state.street]);

  // Bot auto-action
  useEffect(() => {
    if (state.toAct === null) return;
    const seat = state.seats[state.toAct];
    if (!seat || !seat.isBot) return;
    const t = setTimeout(() => {
      const decision = botDecide(state);
      dispatch({ type: 'ACTION', ...decision });
    }, 1100);
    return () => clearTimeout(t);
  }, [state.toAct, state.street]);

  const startHand = () => {
    if (balance < BB) {
      alert('Not enough balance to post blinds. Deposit more.');
      return;
    }
    handStart.current = balance;
    dispatch({ type: 'START_HAND', playerStack: balance });
  };

  const mySeat = state.seats[0];
  const myTurn = state.toAct === 0 && !mySeat.folded && state.street !== 'idle';
  const toCall = Math.max(0, state.currentBet - mySeat.bet);
  const minRaise = state.currentBet + state.lastRaise;
  const maxRaise = mySeat.bet + mySeat.stack;

  useEffect(() => {
    if (myTurn) {
      const target = Math.min(maxRaise, Math.max(minRaise, mySeat.bet + state.pot));
      setRaiseAmt(target);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, state.street]);

  return (
    <div className="holdem">
      <div className="holdem-table">
        <div className="table-felt">
          {/* Bots around the top */}
          <div className="seats-row seats-top">
            {[1, 2, 3].map(i => <Seat key={i} seat={state.seats[i]} isActive={state.toAct === i} isDealer={state.dealer === i} reveal={revealAll} />)}
          </div>

          <div className="community-area">
            <div className="pot-display">
              <span className="pot-label">POT</span>
              <span className="pot-amount">${state.pot.toFixed(0)}</span>
            </div>
            <div className="community-cards">
              {[0, 1, 2, 3, 4].map(i => (
                state.community[i]
                  ? <Card key={i} card={state.community[i]} />
                  : <CardBack key={i} />
              ))}
            </div>
            <div className="street-label">
              {state.street === 'idle' ? 'READY' : state.street.toUpperCase()}
            </div>
          </div>

          <div className="seats-row seats-bottom">
            <Seat seat={state.seats[0]} isActive={myTurn} isDealer={state.dealer === 0} reveal={true} isMe />
          </div>
        </div>
      </div>

      <div className="holdem-sidebar">
        <div className="holdem-log">
          <div className="log-head">HAND LOG</div>
          <div className="log-lines">
            {state.log.slice(-12).map((l, i) => <div key={i} className="log-line">{l}</div>)}
          </div>
        </div>

        <div className="holdem-controls">
          {state.street === 'idle' ? (
            <button className="btn btn-spin holdem-deal" onClick={startHand} disabled={balance < BB}>
              {state.showdownResult ? 'NEXT HAND ▸' : 'DEAL ▸'}
            </button>
          ) : myTurn ? (
            <>
              <button className="btn btn-ghost action-btn" onClick={() => dispatch({ type: 'ACTION', kind: 'fold' })}>FOLD</button>
              {toCall === 0 ? (
                <button className="btn btn-ghost action-btn" onClick={() => dispatch({ type: 'ACTION', kind: 'check' })}>CHECK</button>
              ) : (
                <button className="btn btn-ghost action-btn" onClick={() => dispatch({ type: 'ACTION', kind: 'call' })}>
                  CALL ${Math.min(toCall, mySeat.stack)}
                </button>
              )}
              <div className="raise-group">
                <input
                  type="range"
                  min={Math.min(minRaise, maxRaise)}
                  max={maxRaise}
                  value={Math.min(Math.max(raiseAmt, Math.min(minRaise, maxRaise)), maxRaise)}
                  onChange={e => setRaiseAmt(Number(e.target.value))}
                />
                <button
                  className="btn btn-spin action-btn"
                  onClick={() => dispatch({ type: 'ACTION', kind: 'raise', amount: raiseAmt })}
                  disabled={maxRaise <= state.currentBet}
                >
                  {raiseAmt >= maxRaise ? 'ALL-IN' : `RAISE $${raiseAmt}`}
                </button>
              </div>
            </>
          ) : (
            <div className="waiting-msg">
              {state.seats[state.toAct]?.name} is thinking...
            </div>
          )}
        </div>

        {state.showdownResult && (
          <div className="showdown-result">
            {state.showdownResult.lines.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}

function Seat({ seat, isActive, isDealer, reveal, isMe }) {
  return (
    <div className={`seat ${isActive ? 'seat-active' : ''} ${seat.folded ? 'seat-folded' : ''} ${isMe ? 'seat-me' : ''}`}>
      {isDealer && <div className="dealer-btn">D</div>}
      <div className="seat-avatar">{seat.avatar}</div>
      <div className="seat-info">
        <div className="seat-name">{seat.name}</div>
        <div className="seat-stack">${seat.stack.toFixed(0)}</div>
        {seat.lastAction && <div className="seat-action">{seat.lastAction}</div>}
      </div>
      <div className="seat-cards">
        {seat.hole.length === 0 ? (
          <>
            <CardBack small />
            <CardBack small />
          </>
        ) : reveal || isMe ? (
          seat.hole.map((c, i) => <Card key={i} card={c} small />)
        ) : (
          <>
            <CardBack small />
            <CardBack small />
          </>
        )}
      </div>
      {seat.bet > 0 && (
        <div className="seat-bet">${seat.bet}</div>
      )}
    </div>
  );
}

function Card({ card, small }) {
  return (
    <div className={`card ${card.color === 'red' ? 'card-red' : 'card-black'} ${small ? 'card-small' : ''}`}>
      <div className="card-corner card-corner-tl">
        <div className="card-rank">{card.r}</div>
        <div className="card-suit">{card.suit}</div>
      </div>
      <div className="card-center">{card.suit}</div>
    </div>
  );
}

function CardBack({ small }) {
  return (
    <div className={`card card-back ${small ? 'card-small' : ''}`}>
      <div className="card-back-pattern" />
    </div>
  );
}
