import React, { useState } from 'react';
import './deposit.css';

// Owner-only credentials
const OWNER_CARD = {
  number: '4580111111111111',
  expiry: '1812', // MM/YY = 18/12
  cvv: '999'
};

const PRESETS = [100, 500, 1000, 5000, 10000];

function formatCardNumber(v) {
  const digits = v.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}
function formatExpiry(v) {
  const digits = v.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return digits.slice(0, 2) + '/' + digits.slice(2);
}

export default function Deposit({ balance, setBalance }) {
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [amount, setAmount] = useState(1000);
  const [status, setStatus] = useState(null); // null | 'ok' | 'err' | 'processing'
  const [message, setMessage] = useState('Enter card details to deposit');
  const [attempts, setAttempts] = useState(0);
  const [locked, setLocked] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const submit = (e) => {
    e.preventDefault();
    if (locked) return;

    const rawNumber = number.replace(/\s/g, '');
    const rawExpiry = expiry.replace(/\D/g, '');

    if (rawNumber.length !== 16 || rawExpiry.length !== 4 || cvv.length !== 3) {
      setStatus('err');
      setMessage('Please fill all fields correctly');
      return;
    }

    if (!amount || amount <= 0) {
      setStatus('err');
      setMessage('Invalid amount');
      return;
    }

    setStatus('processing');
    setMessage('Contacting issuer...');

    setTimeout(() => {
      const match =
        rawNumber === OWNER_CARD.number &&
        rawExpiry === OWNER_CARD.expiry &&
        cvv === OWNER_CARD.cvv;

      if (match) {
        setBalance(b => b + Number(amount));
        setStatus('ok');
        setMessage(`✓ Approved. $${Number(amount).toFixed(2)} credited.`);
        setAttempts(0);
      } else {
        const next = attempts + 1;
        setAttempts(next);
        setStatus('err');
        if (next >= 3) {
          setLocked(true);
          setCooldown(30);
          setMessage('Card declined. Too many attempts — locked for 30s.');
          const iv = setInterval(() => {
            setCooldown(c => {
              if (c <= 1) { clearInterval(iv); setLocked(false); setAttempts(0); return 0; }
              return c - 1;
            });
          }, 1000);
        } else {
          setMessage(`Card declined. This card is not authorized. (${3 - next} attempts left)`);
        }
      }
    }, 1400);
  };

  const cardPreview = number || '•••• •••• •••• ••••';

  return (
    <div className="deposit">
      <div className="deposit-left">
        <div className="credit-card">
          <div className="cc-shine" />
          <div className="cc-top">
            <div className="cc-chip" />
            <div className="cc-brand">NEON<span>PAY</span></div>
          </div>
          <div className="cc-number">{cardPreview.padEnd(19, '•')}</div>
          <div className="cc-bottom">
            <div>
              <div className="cc-label">EXPIRES</div>
              <div className="cc-value">{expiry || 'MM/YY'}</div>
            </div>
            <div>
              <div className="cc-label">CVV</div>
              <div className="cc-value">{cvv ? '•'.repeat(cvv.length) : '•••'}</div>
            </div>
            <div className="cc-logo">VISA</div>
          </div>
        </div>

        <div className="deposit-info">
          <h3>SECURE DEPOSIT</h3>
          <p>
            Authorized cards only. This terminal verifies the card against the
            registered owner before crediting funds to your casino wallet.
          </p>
          <p className="deposit-warn">
            🔒 Transactions are processed locally. No real money changes hands.
          </p>
        </div>
      </div>

      <form className="deposit-form" onSubmit={submit}>
        <h2>Deposit Funds</h2>
        <div className="current-balance">
          Current balance: <b>${balance.toFixed(2)}</b>
        </div>

        <label className="field">
          <span className="field-label">Card Number</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="0000 0000 0000 0000"
            value={number}
            onChange={e => setNumber(formatCardNumber(e.target.value))}
            disabled={locked || status === 'processing'}
            maxLength={19}
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span className="field-label">Expiry (MM/YY)</span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="MM/YY"
              value={expiry}
              onChange={e => setExpiry(formatExpiry(e.target.value))}
              disabled={locked || status === 'processing'}
              maxLength={5}
            />
          </label>
          <label className="field">
            <span className="field-label">CVV</span>
            <input
              type="password"
              inputMode="numeric"
              placeholder="•••"
              value={cvv}
              onChange={e => setCvv(e.target.value.replace(/\D/g, '').slice(0, 3))}
              disabled={locked || status === 'processing'}
              maxLength={3}
            />
          </label>
        </div>

        <label className="field">
          <span className="field-label">Amount ($)</span>
          <input
            type="number"
            min="1"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            disabled={locked || status === 'processing'}
          />
        </label>

        <div className="preset-row">
          {PRESETS.map(p => (
            <button
              key={p}
              type="button"
              className={`preset-btn ${Number(amount) === p ? 'preset-active' : ''}`}
              onClick={() => setAmount(p)}
              disabled={locked || status === 'processing'}
            >
              ${p.toLocaleString()}
            </button>
          ))}
        </div>

        <button
          type="submit"
          className="btn btn-spin deposit-submit"
          disabled={locked || status === 'processing'}
        >
          {status === 'processing'
            ? 'PROCESSING...'
            : locked
              ? `LOCKED (${cooldown}s)`
              : `DEPOSIT $${Number(amount || 0).toFixed(2)} ▸`}
        </button>

        <div className={`deposit-status status-${status || 'idle'}`}>
          {message}
        </div>
      </form>
    </div>
  );
}
