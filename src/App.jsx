import React, { useState, useEffect } from 'react';
import MainMenu from './components/MainMenu.jsx';
import Roulette from './components/Roulette.jsx';
import SlotMachine from './components/SlotMachine.jsx';
import VideoPoker from './components/TexasHoldem.jsx';
import Deposit from './components/Deposit.jsx';
import { initAudio, isMuted, setMuted, getMusicVolume, setMusicVolume, SFX } from './sound.js';

const STORAGE_KEY = 'neon-casino-balance';

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [balance, setBalance] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? Number(saved) : 1000;
  });
  const [muted, setMutedState] = useState(isMuted());
  const [musicVol, setMusicVolState] = useState(getMusicVolume());
  const [showAudio, setShowAudio] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, String(balance));
  }, [balance]);

  // Init audio on first user interaction (browser autoplay policy)
  useEffect(() => {
    const onFirst = () => {
      initAudio();
      window.removeEventListener('pointerdown', onFirst);
      window.removeEventListener('keydown', onFirst);
    };
    window.addEventListener('pointerdown', onFirst);
    window.addEventListener('keydown', onFirst);

    // Global click SFX on buttons
    const onClick = (e) => {
      const el = e.target.closest('button, .game-card, .chip-btn, .bet-cell');
      if (el && !el.disabled) SFX.click();
    };
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('pointerdown', onFirst);
      window.removeEventListener('keydown', onFirst);
      document.removeEventListener('click', onClick);
    };
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };
  const onVolChange = (v) => {
    setMusicVolume(v);
    setMusicVolState(v);
  };

  const resetBalance = () => setBalance(1000);

  return (
    <div className="app">
      <div className="bg-glow" />
      <div className="bg-grid" />

      <header className="topbar">
        <div className="brand" onClick={() => setScreen('menu')}>
          <span className="brand-neon">NEON</span>
          <span className="brand-sub">CASINO</span>
        </div>
        <div className="topbar-right">
          <div className="chip-balance">
            <span className="chip-label">BALANCE</span>
            <span className="chip-amount">${balance.toFixed(2)}</span>
          </div>
          <button
            className="btn btn-deposit"
            onClick={() => setScreen('deposit')}
          >
            + DEPOSIT
          </button>
          <div className="audio-wrap">
            <button
              className={`btn btn-audio ${muted ? 'is-muted' : ''}`}
              onClick={toggleMute}
              onContextMenu={(e) => { e.preventDefault(); setShowAudio(s => !s); }}
              title={muted ? 'Unmute (right-click for volume)' : 'Mute (right-click for volume)'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              className="btn btn-audio-settings"
              onClick={() => setShowAudio(s => !s)}
              title="Audio settings"
            >⚙</button>
            {showAudio && (
              <div className="audio-panel" onClick={e => e.stopPropagation()}>
                <div className="audio-row">
                  <span>Music</span>
                  <input
                    type="range" min="0" max="1" step="0.05"
                    value={musicVol}
                    onChange={e => onVolChange(Number(e.target.value))}
                  />
                  <span className="audio-val">{Math.round(musicVol * 100)}%</span>
                </div>
                <button className="btn btn-small" onClick={toggleMute}>
                  {muted ? '🔊 Unmute all' : '🔇 Mute all'}
                </button>
              </div>
            )}
          </div>
          {balance <= 0 && (
            <button className="btn btn-small" onClick={resetBalance}>
              Reload $1000
            </button>
          )}
          {screen !== 'menu' && (
            <button className="btn btn-ghost" onClick={() => setScreen('menu')}>
              ← Lobby
            </button>
          )}
        </div>
      </header>

      <main className="main">
        {screen === 'menu' && <MainMenu onSelect={setScreen} />}
        {screen === 'roulette' && (
          <Roulette balance={balance} setBalance={setBalance} />
        )}
        {screen === 'slots' && (
          <SlotMachine balance={balance} setBalance={setBalance} />
        )}
        {screen === 'poker' && (
          <VideoPoker balance={balance} setBalance={setBalance} />
        )}
        {screen === 'deposit' && (
          <Deposit balance={balance} setBalance={setBalance} />
        )}
      </main>
    </div>
  );
}
