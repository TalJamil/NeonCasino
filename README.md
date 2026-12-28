# 🎰 Neon Casino

A desktop casino app built with **Electron + React + Vite**.
Includes **European Roulette**, a **5-reel Slot Machine** and **No-Limit Texas Hold'em** against 3 bots.
Play money only: no real money, no server.

## Install

```powershell
npm install
```

## Run (dev, with hot reload)

```powershell
npm run dev
```

This starts Vite on port 5173 and launches Electron once it's ready.

## Build for production

```powershell
npm run build
npm start
```

## Games

### European Roulette (single zero, house edge 2.7%)
- Straight up number — 35:1
- Red / Black, Odd / Even, 1–18 / 19–36 — 1:1
- Dozens (1-12, 13-24, 25-36) — 2:1
- Columns — 2:1

Click a chip denomination, then click any bet area to place chips.
Stack multiple bets, then hit SPIN.

### Slot Machine (5 reels × 3 rows, 5 paylines)
Left-to-right matches (3, 4, or 5 of a kind on a payline).
Paylines: middle, top, bottom, V, inverted V.

Symbol payouts (× bet per line):

| Symbol | 3× | 4× | 5× |
|--------|----|----|----|
| 🍒 Cherry   | 2   | 5   | 15   |
| 🍋 Lemon    | 3   | 8   | 20   |
| 🍇 Grape    | 4   | 12  | 30   |
| 🔔 Bell     | 8   | 20  | 60   |
| ⭐ Star     | 12  | 40  | 120  |
| 7️⃣ Seven    | 25  | 100 | 400  |
| 💎 Diamond  | 50  | 250 | 1000 |

### Texas Hold'em (No-Limit, 3 bots, blinds $5/$10)
Fold, check, call, raise or go all-in. Side pots, split pots and unmatched bets are settled automatically.

Your balance auto-saves to localStorage. If you go broke, a "Reload $1000" button appears in the top bar.
