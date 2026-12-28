import React from 'react';

const games = [
  {
    id: 'roulette',
    title: 'ROULETTE',
    sub: 'European • Single Zero',
    desc: 'Place bets on numbers, colors, dozens and columns. House edge 2.7%.',
    emoji: '🎡',
    color: 'var(--neon-red)'
  },
  {
    id: 'slots',
    title: 'SLOT MACHINE',
    sub: '5 Reels • 3 Rows • 5 Paylines',
    desc: 'Match symbols across paylines. Hit the diamonds for the jackpot.',
    emoji: '🎰',
    color: 'var(--neon-cyan)'
  },
  {
    id: 'poker',
    title: 'TEXAS HOLD’EM',
    sub: 'No-Limit • 3 Bot Opponents',
    desc: 'Play against 3 AI opponents. Blinds, side pots, all-ins — the real deal.',
    emoji: '🃏',
    color: 'var(--neon-green)'
  }
];

export default function MainMenu({ onSelect }) {
  return (
    <div className="lobby">
      <div className="lobby-hero">
        <h1 className="hero-title">
          <span className="glitch" data-text="WELCOME">WELCOME</span>
          <span className="hero-to"> TO THE </span>
          <span className="glitch" data-text="FLOOR">FLOOR</span>
        </h1>
        <p className="hero-sub">Pick your poison. Fortune favors the neon.</p>
      </div>

      <div className="game-grid">
        {games.map(g => (
          <button
            key={g.id}
            className="game-card"
            style={{ '--card-accent': g.color }}
            onClick={() => onSelect(g.id)}
          >
            <div className="game-card-emoji">{g.emoji}</div>
            <div className="game-card-title">{g.title}</div>
            <div className="game-card-sub">{g.sub}</div>
            <div className="game-card-desc">{g.desc}</div>
            <div className="game-card-cta">PLAY ▸</div>
          </button>
        ))}
      </div>

      <div className="lobby-footer">
        <span className="marquee">
          ★ BETS ARE HOT ★ JACKPOT RISING ★ RED 7'S PAYING BIG ★ TABLE OPEN ★
          BETS ARE HOT ★ JACKPOT RISING ★ RED 7'S PAYING BIG ★ TABLE OPEN ★
        </span>
      </div>
    </div>
  );
}
