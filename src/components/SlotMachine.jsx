import React, { useState, useRef, useEffect } from 'react';

// Symbols with weights (higher = more common) and 3/4/5-of-a-kind payouts (x bet per line)
const SYMBOLS = [
  { id: 'cherry',  emoji: '🍒', weight: 22, pay: [0, 0, 2, 5, 15] },
  { id: 'lemon',   emoji: '🍋', weight: 20, pay: [0, 0, 3, 8, 20] },
  { id: 'grape',   emoji: '🍇', weight: 16, pay: [0, 0, 4, 12, 30] },
  { id: 'bell',    emoji: '🔔', weight: 12, pay: [0, 0, 8, 20, 60] },
  { id: 'star',    emoji: '⭐', weight: 9,  pay: [0, 0, 12, 40, 120] },
  { id: 'seven',   emoji: '7️⃣', weight: 5,  pay: [0, 0, 25, 100, 400] },
  { id: 'diamond', emoji: '💎', weight: 2,  pay: [0, 0, 50, 250, 1000] }
];

const REELS = 5;
const ROWS = 3;

// 5 paylines on a 5x3 grid. Each payline = row index per reel.
// Standard lines: top, middle, bottom, V, inverted V
const PAYLINES = [
  { name: 'Middle', rows: [1, 1, 1, 1, 1], color: '#ff2d95' },
  { name: 'Top',    rows: [0, 0, 0, 0, 0], color: '#00e5ff' },
  { name: 'Bottom', rows: [2, 2, 2, 2, 2], color: '#fff200' },
  { name: 'V',      rows: [0, 1, 2, 1, 0], color: '#7cff00' },
  { name: '^',      rows: [2, 1, 0, 1, 2], color: '#ff7a00' }
];

// Weighted pick of symbol
function pickSymbol() {
  const total = SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const s of SYMBOLS) {
    r -= s.weight;
    if (r <= 0) return s.id;
  }
  return SYMBOLS[0].id;
}

function symbolById(id) {
  return SYMBOLS.find(s => s.id === id);
}

// Generate a grid [reel][row] of symbol ids
function spinGrid() {
  const g = [];
  for (let r = 0; r < REELS; r++) {
    const col = [];
    for (let i = 0; i < ROWS; i++) col.push(pickSymbol());
    g.push(col);
  }
  return g;
}

// Evaluate wins (left-to-right matches from reel 0)
function evaluate(grid, bet) {
  const perLine = bet / PAYLINES.length;
  const wins = [];
  let total = 0;
  PAYLINES.forEach((line, li) => {
    const first = grid[0][line.rows[0]];
    let count = 1;
    for (let r = 1; r < REELS; r++) {
      if (grid[r][line.rows[r]] === first) count++;
      else break;
    }
    if (count >= 3) {
      const sym = symbolById(first);
      const mult = sym.pay[count - 1];
      if (mult > 0) {
        const amount = perLine * mult;
        total += amount;
        wins.push({ line: li, count, symbol: first, amount });
      }
    }
  });
  return { total, wins };
}

const BET_STEPS = [5, 10, 25, 50, 100, 250];

export default function SlotMachine({ balance, setBalance }) {
  const [bet, setBet] = useState(10);
  const [grid, setGrid] = useState(() => spinGrid());
  const [spinning, setSpinning] = useState(false);
  const [reelStates, setReelStates] = useState(Array(REELS).fill(false));
  const [message, setMessage] = useState('Press SPIN to play');
  const [lastWins, setLastWins] = useState([]);
  const [lastAmount, setLastAmount] = useState(0);
  const [autoSpin, setAutoSpin] = useState(false);
  const autoRef = useRef(autoSpin);
  autoRef.current = autoSpin;
  // Auto-spin runs from timers, so it reads the latest values through refs
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  const betRef = useRef(bet);
  betRef.current = bet;
  const spinningRef = useRef(false);

  // Stop auto-spin when leaving the machine
  useEffect(() => () => { autoRef.current = false; }, []);

  const changeBet = (delta) => {
    if (spinning) return;
    const idx = BET_STEPS.indexOf(bet);
    const next = Math.max(0, Math.min(BET_STEPS.length - 1, idx + delta));
    setBet(BET_STEPS[next]);
  };

  const doSpin = () => {
    if (spinningRef.current) return;
    const bet = betRef.current;
    if (bet > balanceRef.current) {
      setMessage('Insufficient balance');
      setAutoSpin(false);
      return;
    }

    spinningRef.current = true;
    setSpinning(true);
    setBalance(b => b - bet);
    setLastWins([]);
    setLastAmount(0);
    setMessage('Reels spinning...');
    window.__sfx?.spin();

    const finalGrid = spinGrid();
    setGrid(finalGrid);
    setReelStates(Array(REELS).fill(true));

    // Stop reels one by one
    REELS_TIMES.forEach((t, i) => {
      setTimeout(() => {
        setReelStates(prev => {
          const next = [...prev];
          next[i] = false;
          return next;
        });
      }, t);
    });

    setTimeout(() => {
      const { total, wins } = evaluate(finalGrid, bet);
      setLastWins(wins);
      setLastAmount(total);
      if (total > 0) {
        setBalance(prev => prev + total);
        const biggest = wins.reduce((a, b) => b.amount > a.amount ? b : a, wins[0]);
        const net = total - bet;
        if (total >= bet * 20) {
          setMessage(`💥 BIG WIN! $${total.toFixed(2)} (net ${net >= 0 ? '+' : ''}$${net.toFixed(2)})`);
          window.__sfx?.jackpot();
        } else {
          setMessage(`You won $${total.toFixed(2)} on ${wins.length} line${wins.length > 1 ? 's' : ''}`);
          window.__sfx?.win();
        }
      } else {
        setMessage(`No win. Lost $${bet.toFixed(2)}`);
        window.__sfx?.lose();
      }
      spinningRef.current = false;
      setSpinning(false);
      if (autoRef.current) {
        setTimeout(() => {
          if (autoRef.current) doSpin();
        }, 800);
      }
    }, REELS_TIMES[REELS - 1] + 200);
  };

  const toggleAuto = () => {
    const next = !autoSpin;
    setAutoSpin(next);
    if (next && !spinning) {
      setTimeout(() => { if (autoRef.current) doSpin(); }, 100);
    }
  };

  return (
    <div className="slots">
      <div className="slots-marquee">
        <span>💎 PROGRESSIVE • FIVE DIAMONDS PAYS 1000× PER LINE • 5 PAYLINES • LEFT-TO-RIGHT • 💎</span>
      </div>

      <div className="slots-cabinet">
        <div className="slots-screen">
          <svg className="paylines-overlay" viewBox="0 0 500 300" preserveAspectRatio="none">
            {lastWins.map((w, i) => {
              const line = PAYLINES[w.line];
              const pts = line.rows
                .slice(0, w.count)
                .map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`)
                .join(' ');
              return (
                <polyline
                  key={i}
                  points={pts}
                  stroke={line.color}
                  strokeWidth="6"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: `drop-shadow(0 0 8px ${line.color})` }}
                />
              );
            })}
          </svg>

          <div className="reels">
            {grid.map((col, ri) => (
              <div key={ri} className={`reel ${reelStates[ri] ? 'reel-spinning' : ''}`}>
                <div className="reel-inner">
                  {reelStates[ri] ? (
                    <div className="reel-blur">
                      {[...Array(20)].map((_, i) => (
                        <div key={i} className="slot-cell">
                          {symbolById(SYMBOLS[i % SYMBOLS.length].id).emoji}
                        </div>
                      ))}
                    </div>
                  ) : (
                    col.map((sym, row) => {
                      const isWinning = lastWins.some(w =>
                        PAYLINES[w.line].rows[ri] === row && ri < w.count
                      );
                      return (
                        <div
                          key={row}
                          className={`slot-cell ${isWinning ? 'slot-win' : ''}`}
                        >
                          {symbolById(sym).emoji}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="slots-panel">
          <div className="slot-info">
            <div className="slot-info-block">
              <div className="info-label">BET</div>
              <div className="info-value">${bet.toFixed(2)}</div>
            </div>
            <div className="slot-info-block">
              <div className="info-label">WIN</div>
              <div className={`info-value ${lastAmount > 0 ? 'info-win' : ''}`}>
                ${lastAmount.toFixed(2)}
              </div>
            </div>
            <div className="slot-info-block slot-info-msg">
              <div className="info-label">STATUS</div>
              <div className="info-value info-msg">{message}</div>
            </div>
          </div>

          <div className="slot-actions">
            <button className="btn btn-ghost" onClick={() => changeBet(-1)} disabled={spinning}>
              − BET
            </button>
            <button className="btn btn-ghost" onClick={() => changeBet(1)} disabled={spinning}>
              + BET
            </button>
            <button
              className={`btn ${autoSpin ? 'btn-auto-on' : 'btn-ghost'}`}
              onClick={toggleAuto}
              disabled={spinning && !autoSpin}
            >
              AUTO {autoSpin ? '■' : '▸'}
            </button>
            <button className="btn btn-spin" onClick={doSpin} disabled={spinning}>
              {spinning ? 'SPINNING...' : 'SPIN ▸'}
            </button>
          </div>
        </div>
      </div>

      <div className="paytable">
        <h3>PAYTABLE <small>(per line, x bet/line)</small></h3>
        <div className="paytable-grid">
          {SYMBOLS.slice().reverse().map(s => (
            <div key={s.id} className="pay-row">
              <div className="pay-sym">{s.emoji}</div>
              <div className="pay-vals">
                <span>3×: <b>{s.pay[2]}×</b></span>
                <span>4×: <b>{s.pay[3]}×</b></span>
                <span>5×: <b>{s.pay[4]}×</b></span>
              </div>
            </div>
          ))}
        </div>
        <div className="paylines-legend">
          {PAYLINES.map((l, i) => (
            <span key={i} className="pl-chip" style={{ '--pl-color': l.color }}>
              Line {i + 1}: {l.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const REELS_TIMES = [700, 1000, 1300, 1600, 1950];
