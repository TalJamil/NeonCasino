import React, { useState } from 'react';

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36
]);
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23,
  10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
const ANGLE_STEP = 360 / WHEEL_ORDER.length;

const CHIPS = [1, 5, 25, 100];

const colorOf = (n) => (n === 0 ? 'green' : RED_NUMBERS.has(n) ? 'red' : 'black');

const PAYOUTS = {
  straight: 35,
  red: 1, black: 1, odd: 1, even: 1, low: 1, high: 1,
  dozen: 2, column: 2
};

function betWins(bet, n) {
  switch (bet.type) {
    case 'straight': return bet.value === n;
    case 'red':      return n !== 0 && colorOf(n) === 'red';
    case 'black':    return n !== 0 && colorOf(n) === 'black';
    case 'odd':      return n !== 0 && n % 2 === 1;
    case 'even':     return n !== 0 && n % 2 === 0;
    case 'low':      return n >= 1 && n <= 18;
    case 'high':     return n >= 19 && n <= 36;
    case 'dozen':    return n >= (bet.value - 1) * 12 + 1 && n <= bet.value * 12;
    case 'column':   return n !== 0 && n % 3 === (bet.value === 3 ? 0 : bet.value);
    default:         return false;
  }
}

function payoutForBets(bets, n) {
  let p = 0;
  bets.forEach(b => {
    if (betWins(b, n)) p += b.amount + b.amount * PAYOUTS[b.type];
  });
  return p;
}

const ROWS = [
  [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
  [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
  [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34]
];

function polar(r, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return [r * Math.cos(rad), r * Math.sin(rad)];
}
function slicePath(a1, a2, rOuter, rInner) {
  const [x1, y1] = polar(rOuter, a1);
  const [x2, y2] = polar(rOuter, a2);
  const [x3, y3] = polar(rInner, a2);
  const [x4, y4] = polar(rInner, a1);
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M${x1} ${y1} A${rOuter} ${rOuter} 0 ${large} 1 ${x2} ${y2} L${x3} ${y3} A${rInner} ${rInner} 0 ${large} 0 ${x4} ${y4} Z`;
}

const BOT_DEFS = [
  { id: 'b1', name: 'NEON JACK',   avatar: '🤖', start: 800 },
  { id: 'b2', name: 'LUCKY LENA',  avatar: '💃', start: 800 }
];

function botPickBets(bot) {
  const bets = [];
  const n = 1 + Math.floor(Math.random() * 3);
  const types = ['red', 'black', 'odd', 'even', 'low', 'high', 'dozen', 'column', 'straight'];
  const spend = Math.min(bot.balance, 50 + Math.floor(Math.random() * 150));
  for (let i = 0; i < n; i++) {
    const t = types[Math.floor(Math.random() * types.length)];
    const amount = Math.max(1, Math.floor(spend / n));
    if (amount > bot.balance - bets.reduce((s, x) => s + x.amount, 0)) break;
    let value;
    if (t === 'straight') value = Math.floor(Math.random() * 37);
    else if (t === 'dozen' || t === 'column') value = 1 + Math.floor(Math.random() * 3);
    bets.push({ type: t, value, amount, key: t + ':' + (value ?? '') });
  }
  return bets;
}

export default function Roulette({ balance, setBalance }) {
  const [chip, setChip] = useState(5);
  const [bets, setBets] = useState([]);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [message, setMessage] = useState('Place your bets');

  const [wheelRot, setWheelRot] = useState(0);
  const [ballRot, setBallRot] = useState(0);
  const [ballRadius, setBallRadius] = useState(85);
  const [animating, setAnimating] = useState(false);

  const [bots, setBots] = useState(() =>
    BOT_DEFS.map(b => ({ ...b, balance: b.start, bets: [], lastWin: 0, lastMsg: 'Watching...' }))
  );

  const totalBet = bets.reduce((s, b) => s + b.amount, 0);

  const potentials = React.useMemo(() => {
    if (bets.length === 0) return null;
    const values = [];
    for (let n = 0; n < 37; n++) values.push({ n, p: payoutForBets(bets, n) });
    const wins = values.filter(v => v.p > 0);
    const best = values.reduce((a, v) => v.p > a.p ? v : a, values[0]);
    const winChance = wins.length / 37;
    const totalReturn = wins.reduce((s, v) => s + v.p, 0);
    const ev = totalReturn / 37 - totalBet;
    return {
      best,
      winNumbers: wins.length,
      winChance,
      bestMultiplier: totalBet > 0 ? best.p / totalBet : 0,
      ev
    };
  }, [bets, totalBet]);

  const addBet = (type, value) => {
    if (spinning) return;
    if (chip > balance - totalBet) { setMessage("Not enough balance for that chip"); return; }
    const key = type + ':' + (value ?? '');
    setBets(prev => {
      const existing = prev.find(b => b.key === key);
      if (existing) return prev.map(b => b.key === key ? { ...b, amount: b.amount + chip } : b);
      return [...prev, { type, value, amount: chip, key }];
    });
    setMessage('Bet placed');
    window.__sfx?.chip();
  };
  const clearBets = () => { if (!spinning) { setBets([]); setMessage('Bets cleared'); } };
  const undoBet = () => { if (!spinning) setBets(prev => prev.slice(0, -1)); };
  const betOn = (type, value) => {
    const key = type + ':' + (value ?? '');
    return bets.find(b => b.key === key)?.amount ?? 0;
  };

  const spin = () => {
    if (spinning) return;
    if (bets.length === 0) { setMessage('Place a bet first!'); return; }
    if (totalBet > balance) { setMessage('Insufficient balance'); return; }

    setSpinning(true);
    setAnimating(true);
    setResult(null);
    setMessage('Wheel spinning...');
    setBalance(b => b - totalBet);
    setBallRadius(85);
    window.__sfx?.spin();

    // Bots place bets
    const botsWithBets = bots.map(b => {
      const newBets = botPickBets(b);
      const spent = newBets.reduce((s, x) => s + x.amount, 0);
      return { ...b, bets: newBets, balance: b.balance - spent, lastWin: 0, lastMsg: `Bet $${spent}` };
    });
    setBots(botsWithBets);

    const winIdx = Math.floor(Math.random() * WHEEL_ORDER.length);
    const winning = WHEEL_ORDER[winIdx];

    // Wheel target: winning pocket appears at top (12 o'clock).
    // Pocket i is drawn from angle i*step to (i+1)*step. After rotating wheel by R (positive = clockwise),
    // its centre appears at ((i + 0.5)*step + R) mod 360. Want 0 -> R = -(i + 0.5)*step + 360k.
    const WHEEL_SPINS = 6;
    const currentMod = ((wheelRot % 360) + 360) % 360;
    const desiredMod = (360 - ((winIdx + 0.5) * ANGLE_STEP)) % 360;
    let delta = desiredMod - currentMod;
    if (delta <= 0) delta += 360;
    const targetWheel = wheelRot + WHEEL_SPINS * 360 + delta;

    // Ball goes the other way and lands at top of its own rotation (angle 0) -> same place as pointer.
    const BALL_SPINS = 10;
    const currentBallMod = ((ballRot % 360) + 360) % 360;
    let ballDelta = -currentBallMod;
    const targetBall = ballRot - BALL_SPINS * 360 + ballDelta;

    setWheelRot(targetWheel);
    setBallRot(targetBall);

    // Ball drops inward towards the end
    setTimeout(() => setBallRadius(72), 3600);

    setTimeout(() => {
      const payout = payoutForBets(bets, winning);
      setBalance(prev => prev + payout);
      setResult(winning);
      setHistory(h => [winning, ...h].slice(0, 12));
      const net = payout - totalBet;
      if (payout > 0) {
        setMessage(`🎉 ${winning} ${colorOf(winning).toUpperCase()} — Won $${payout.toFixed(2)} (net ${net >= 0 ? '+' : ''}$${net.toFixed(2)})`);
        if (payout >= totalBet * 10) window.__sfx?.jackpot(); else window.__sfx?.win();
      } else {
        setMessage(`${winning} ${colorOf(winning).toUpperCase()} — Lost $${totalBet.toFixed(2)}`);
        window.__sfx?.lose();
      }

      const updatedBots = botsWithBets.map(b => {
        const win = payoutForBets(b.bets, winning);
        const spent = b.bets.reduce((s, x) => s + x.amount, 0);
        const net = win - spent;
        let bal = b.balance + win;
        if (bal < 50) bal = 800;
        return {
          ...b,
          balance: bal,
          bets: [],
          lastWin: win,
          lastMsg: win > 0 ? `Won $${win} (${net >= 0 ? '+' : ''}$${net})` : `Lost $${spent}`
        };
      });
      setBots(updatedBots);

      setBets([]);
      setSpinning(false);
      setAnimating(false);
    }, 5000);
  };

  return (
    <div className="roulette">
      <div className="roulette-top">
        <div className="wheel-wrap">
          <svg className="wheel-svg" viewBox="-110 -110 220 220">
            <defs>
              <radialGradient id="wheelBg" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#2a0a5a" />
                <stop offset="100%" stopColor="#05000f" />
              </radialGradient>
              <filter id="ballGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="1.2" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <radialGradient id="ballGrad">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="70%" stopColor="#f0f0f0" />
                <stop offset="100%" stopColor="#888" />
              </radialGradient>
            </defs>

            <circle r="105" fill="url(#wheelBg)" stroke="#d4af37" strokeWidth="2" />
            <circle r="102" fill="none" stroke="#8a6a20" strokeWidth="0.5" />

            <g
              style={{
                transform: `rotate(${wheelRot}deg)`,
                transformOrigin: '0px 0px',
                transition: animating ? 'transform 5s cubic-bezier(0.18, 0.72, 0.22, 1)' : 'none'
              }}
            >
              {WHEEL_ORDER.map((n, i) => {
                const a1 = i * ANGLE_STEP;
                const a2 = (i + 1) * ANGLE_STEP;
                const mid = a1 + ANGLE_STEP / 2;
                const fill = colorOf(n) === 'red' ? '#c8163a' : colorOf(n) === 'black' ? '#0a0a0a' : '#0d8a47';
                const [tx, ty] = polar(82, mid);
                return (
                  <g key={i}>
                    <path d={slicePath(a1, a2, 95, 68)} fill={fill} stroke="#d4af37" strokeWidth="0.3" />
                    <g transform={`translate(${tx} ${ty}) rotate(${mid})`}>
                      <text
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize="6"
                        fontWeight="900"
                        fill="#fff"
                        style={{ paintOrder: 'stroke' }}
                        stroke="rgba(0,0,0,0.7)"
                        strokeWidth="0.3"
                      >{n}</text>
                    </g>
                  </g>
                );
              })}
              <circle r="68" fill="#0a0320" stroke="#d4af37" strokeWidth="0.8" />
              <circle r="42" fill="#160644" stroke="#d4af37" strokeWidth="0.5" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map(a => {
                const [x, y] = polar(42, a);
                return <line key={a} x1="0" y1="0" x2={x} y2={y} stroke="#d4af37" strokeWidth="0.6" opacity="0.6" />;
              })}
              <circle r="8" fill="#d4af37" />
              <circle r="4" fill="#160644" />
            </g>

            <g
              style={{
                transform: `rotate(${ballRot}deg)`,
                transformOrigin: '0px 0px',
                transition: animating ? 'transform 5s cubic-bezier(0.22, 0.74, 0.3, 1)' : 'none'
              }}
            >
              <circle
                cx="0"
                cy={-ballRadius}
                r="3.8"
                fill="url(#ballGrad)"
                filter="url(#ballGlow)"
                style={{ transition: 'cy 1.2s ease-in' }}
              />
            </g>

            <polygon points="0,-108 -5,-99 5,-99" fill="#ffd24a" stroke="#2a1400" strokeWidth="0.3" />
          </svg>

          <div className="wheel-history">
            <span className="hist-label">LAST:</span>
            {history.length === 0 && <span className="hist-empty">—</span>}
            {history.map((n, i) => (
              <span key={i} className={`hist-pill hist-${colorOf(n)}`}>{n}</span>
            ))}
          </div>
        </div>

        <div className="status-panel">
          <div className={`status-message ${result !== null ? 'status-has' : ''}`}>
            {message}
          </div>
          {result !== null && (
            <div className={`result-ball result-${colorOf(result)}`}>{result}</div>
          )}
          <div className="total-bet">Total bet: <b>${totalBet.toFixed(2)}</b></div>

          {potentials && (
            <div className="potential-box">
              <div className="potential-head">💰 POTENTIAL WIN</div>
              <div className="potential-row">
                <span>Best case:</span>
                <b className="potential-best">
                  ${potentials.best.p.toFixed(0)} ({potentials.bestMultiplier.toFixed(1)}×)
                </b>
              </div>
              <div className="potential-row">
                <span>Best hits:</span>
                <b>#{potentials.best.n} {colorOf(potentials.best.n).toUpperCase()}</b>
              </div>
              <div className="potential-row">
                <span>Win chance:</span>
                <b>{potentials.winNumbers}/37 · {(potentials.winChance * 100).toFixed(1)}%</b>
              </div>
              <div className="potential-row">
                <span>Expected:</span>
                <b className={potentials.ev >= 0 ? 'ev-pos' : 'ev-neg'}>
                  {potentials.ev >= 0 ? '+' : ''}${potentials.ev.toFixed(2)}
                </b>
              </div>
            </div>
          )}

          <div className="bots-panel">
            <div className="bots-head">AT THE TABLE</div>
            {bots.map(b => (
              <div key={b.id} className={`bot-row ${b.lastWin > 0 ? 'bot-win' : ''}`}>
                <span className="bot-avatar">{b.avatar}</span>
                <div className="bot-info">
                  <div className="bot-name">{b.name}</div>
                  <div className="bot-msg">{b.lastMsg}</div>
                </div>
                <div className="bot-balance">${b.balance}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="table">
        <div className="cell cell-zero" onClick={() => addBet('straight', 0)}>
          0
          {betOn('straight', 0) > 0 && <Chip amount={betOn('straight', 0)} />}
        </div>

        <div className="number-grid">
          {ROWS.map((row, ri) => (
            <React.Fragment key={ri}>
              {row.map(n => (
                <div key={n} className={`cell cell-num cell-${colorOf(n)}`} onClick={() => addBet('straight', n)}>
                  {n}
                  {betOn('straight', n) > 0 && <Chip amount={betOn('straight', n)} />}
                </div>
              ))}
              <div className="cell cell-col" onClick={() => addBet('column', ri === 0 ? 3 : ri === 1 ? 2 : 1)}>
                2:1
                {betOn('column', ri === 0 ? 3 : ri === 1 ? 2 : 1) > 0 && (
                  <Chip amount={betOn('column', ri === 0 ? 3 : ri === 1 ? 2 : 1)} />
                )}
              </div>
            </React.Fragment>
          ))}
        </div>

        <div className="outside-row dozens">
          {[1, 2, 3].map(d => (
            <div key={d} className="cell cell-outside" onClick={() => addBet('dozen', d)}>
              {d === 1 ? '1st' : d === 2 ? '2nd' : '3rd'} 12 <small>(2:1)</small>
              {betOn('dozen', d) > 0 && <Chip amount={betOn('dozen', d)} />}
            </div>
          ))}
        </div>

        <div className="outside-row evens">
          <div className="cell cell-outside" onClick={() => addBet('low')}>1 – 18{betOn('low') > 0 && <Chip amount={betOn('low')} />}</div>
          <div className="cell cell-outside" onClick={() => addBet('even')}>EVEN{betOn('even') > 0 && <Chip amount={betOn('even')} />}</div>
          <div className="cell cell-outside cell-red" onClick={() => addBet('red')}>◆ RED{betOn('red') > 0 && <Chip amount={betOn('red')} />}</div>
          <div className="cell cell-outside cell-black" onClick={() => addBet('black')}>◆ BLACK{betOn('black') > 0 && <Chip amount={betOn('black')} />}</div>
          <div className="cell cell-outside" onClick={() => addBet('odd')}>ODD{betOn('odd') > 0 && <Chip amount={betOn('odd')} />}</div>
          <div className="cell cell-outside" onClick={() => addBet('high')}>19 – 36{betOn('high') > 0 && <Chip amount={betOn('high')} />}</div>
        </div>
      </div>

      <div className="controls">
        <div className="chip-tray">
          <span className="tray-label">CHIPS</span>
          {CHIPS.map(c => (
            <button key={c} className={`chip-btn chip-${c} ${chip === c ? 'chip-active' : ''}`} onClick={() => setChip(c)}>${c}</button>
          ))}
        </div>
        <div className="action-tray">
          <button className="btn btn-ghost" onClick={undoBet} disabled={spinning || bets.length === 0}>UNDO</button>
          <button className="btn btn-ghost" onClick={clearBets} disabled={spinning || bets.length === 0}>CLEAR</button>
          <button className="btn btn-spin" onClick={spin} disabled={spinning || bets.length === 0}>
            {spinning ? 'SPINNING...' : 'SPIN ▸'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Chip({ amount }) {
  return <span className="placed-chip">${amount}</span>;
}
