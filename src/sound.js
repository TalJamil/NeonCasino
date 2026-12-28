// Procedural sound engine using Web Audio API — no external audio files.
// Exposes window.__sfx = { click, win, lose, spin, deal, chip } for games to trigger.

const MUTE_KEY = 'neon-casino-muted';
const MUSIC_VOL_KEY = 'neon-casino-music-vol';

let ctx = null;
let masterGain = null;
let musicGain = null;
let sfxGain = null;
let musicNodes = [];
let musicStarted = false;
let muted = localStorage.getItem(MUTE_KEY) === '1';
let musicVol = Number(localStorage.getItem(MUSIC_VOL_KEY) ?? 0.35);

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : 1;
  masterGain.connect(ctx.destination);

  musicGain = ctx.createGain();
  musicGain.gain.value = musicVol;
  musicGain.connect(masterGain);

  sfxGain = ctx.createGain();
  sfxGain.gain.value = 0.6;
  sfxGain.connect(masterGain);
  return ctx;
}

/* ========== BACKGROUND MUSIC ========== */
// Synthwave-ish loop: bass arp + pad chords + occasional lead blips
const BPM = 96;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

// A minor progression (Am - F - C - G) — classic synthwave
const CHORDS = [
  [57, 60, 64, 67], // Am
  [53, 57, 60, 65], // F
  [48, 52, 55, 60], // C
  [55, 59, 62, 67], // G
];
const BASS_NOTES = [33, 29, 24, 31]; // root notes one octave lower than chord root

function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

function scheduleMusic(startAt) {
  if (!ctx) return;
  const t0 = startAt;

  CHORDS.forEach((chord, barIdx) => {
    const barStart = t0 + barIdx * BAR;

    // PAD (chord) — slow attack, long release
    chord.forEach(note => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const freq = midiToFreq(note);
      osc.frequency.value = freq;

      // subtle detune for chorus
      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = freq * 1.005;

      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0, barStart);
      padGain.gain.linearRampToValueAtTime(0.025, barStart + 0.4);
      padGain.gain.linearRampToValueAtTime(0.02, barStart + BAR - 0.3);
      padGain.gain.linearRampToValueAtTime(0, barStart + BAR);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.8;

      osc.connect(filter); osc2.connect(filter);
      filter.connect(padGain); padGain.connect(musicGain);
      osc.start(barStart); osc2.start(barStart);
      osc.stop(barStart + BAR + 0.05); osc2.stop(barStart + BAR + 0.05);
      musicNodes.push(osc, osc2);
    });

    // BASS arpeggio — 8th notes
    const bassRoot = BASS_NOTES[barIdx];
    const bassPattern = [0, 0, 7, 0, 0, 12, 7, 0];
    bassPattern.forEach((interval, i) => {
      const time = barStart + i * (BEAT / 2);
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = midiToFreq(bassRoot + interval);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(0.08, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, time + BEAT / 2 - 0.02);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;

      osc.connect(filter); filter.connect(g); g.connect(musicGain);
      osc.start(time); osc.stop(time + BEAT / 2);
      musicNodes.push(osc);
    });

    // LEAD blips — sparse, higher chord tones
    if (barIdx % 2 === 1) {
      [0, 2].forEach((step, i) => {
        const note = chord[step] + 12;
        const time = barStart + (1 + i) * BEAT;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = midiToFreq(note);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0, time);
        g.gain.linearRampToValueAtTime(0.04, time + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.3);

        osc.connect(g); g.connect(musicGain);
        osc.start(time); osc.stop(time + 0.35);
        musicNodes.push(osc);
      });
    }
  });
}

function startMusicLoop() {
  if (!ctx || musicStarted) return;
  musicStarted = true;
  const loopLen = BAR * CHORDS.length;
  let nextStart = ctx.currentTime + 0.1;
  scheduleMusic(nextStart);
  nextStart += loopLen;

  // keep scheduling next loop ahead of time
  const tick = () => {
    if (!musicStarted) return;
    if (ctx.currentTime > nextStart - 1.5) {
      scheduleMusic(nextStart);
      nextStart += loopLen;
      // garbage collect old nodes
      musicNodes = musicNodes.filter(n => n.context.currentTime < n.stopTime || true).slice(-200);
    }
    setTimeout(tick, 500);
  };
  setTimeout(tick, 500);
}

/* ========== SFX ========== */
function sfxBeep({ freq = 660, type = 'square', dur = 0.08, vol = 0.25, sweep = 0, filterFreq = null }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (sweep) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);

  let node = osc;
  if (filterFreq) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    osc.connect(f); node = f;
  }
  node.connect(g); g.connect(sfxGain);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function sfxNoise({ dur = 0.1, vol = 0.2, filterFreq = 4000 }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const bufSize = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass'; f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(sfxGain);
  src.start(t);
}

const sfx = {
  click() { sfxBeep({ freq: 880, type: 'square', dur: 0.04, vol: 0.15, sweep: -200 }); },
  hover() { sfxBeep({ freq: 1200, type: 'sine', dur: 0.03, vol: 0.06 }); },
  chip() {
    sfxBeep({ freq: 1400, type: 'triangle', dur: 0.05, vol: 0.15, sweep: -400 });
    setTimeout(() => sfxNoise({ dur: 0.05, vol: 0.1, filterFreq: 6000 }), 10);
  },
  deal() { sfxNoise({ dur: 0.08, vol: 0.12, filterFreq: 3500 }); },
  spin() {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(80, t + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 4;
    osc.connect(f); f.connect(g); g.connect(sfxGain);
    osc.start(t); osc.stop(t + 1.4);
  },
  win() {
    if (!ctx || muted) return;
    // ascending arpeggio C-E-G-C
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      setTimeout(() => sfxBeep({ freq: f, type: 'triangle', dur: 0.25, vol: 0.25 }), i * 90);
    });
    // sparkle
    setTimeout(() => {
      for (let i = 0; i < 5; i++) setTimeout(() => sfxBeep({ freq: 2000 + Math.random() * 2000, type: 'sine', dur: 0.06, vol: 0.08 }), i * 60);
    }, 400);
  },
  jackpot() {
    if (!ctx || muted) return;
    const pattern = [523, 659, 784, 1046, 784, 1046, 1318];
    pattern.forEach((f, i) => setTimeout(() => sfxBeep({ freq: f, type: 'square', dur: 0.15, vol: 0.22 }), i * 110));
  },
  lose() {
    sfxBeep({ freq: 220, type: 'sawtooth', dur: 0.35, vol: 0.2, sweep: -150, filterFreq: 800 });
  },
  card() { sfxNoise({ dur: 0.06, vol: 0.15, filterFreq: 2000 }); },
};

/* ========== PUBLIC API ========== */
export function initAudio() {
  ensureCtx();
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (!muted) startMusicLoop();
}

export function isMuted() { return muted; }

export function setMuted(m) {
  muted = !!m;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  if (masterGain) {
    masterGain.gain.cancelScheduledValues(ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, ctx.currentTime + 0.15);
  }
  if (!muted && ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    if (!musicStarted) startMusicLoop();
  }
}

export function getMusicVolume() { return musicVol; }
export function setMusicVolume(v) {
  musicVol = Math.max(0, Math.min(1, v));
  localStorage.setItem(MUSIC_VOL_KEY, String(musicVol));
  if (musicGain) musicGain.gain.linearRampToValueAtTime(musicVol, ctx.currentTime + 0.1);
}

export const SFX = sfx;

// Expose globally so game components can import-free trigger sounds
if (typeof window !== 'undefined') {
  window.__sfx = sfx;
}
