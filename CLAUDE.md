# Project memory — ivan.bar · bubbles

Context for future sessions (and any agent) working on this repo. Safe to commit.

## What this is & why

A sleek, addictive web game whose real job is to **draw traffic to
[ivan.bar](https://www.ivan.bar)** (Ivan's premium nutrition-bar store) and act as
a soft **conversion funnel**: play → crave → earn a promo code → buy. It is not a
generic bubble game — the theme is woven into the mechanics.

## Gameplay

- Bubbles drift around the playfield, bouncing off walls and each other (elastic
  momentum trade).
- The player taps to drop a **magic bubble**. It expands over 10s; any bubble it
  touches gets **tagged** and starts growing.
- **Sooner = more points**: the points locked in for a tagged bubble scale with
  how early in the magic bubble's life it was touched (no penalty for waiting to
  drop into a good cluster).
- **Chain reaction**: a growing tagged bubble also tags idle neighbors it touches.
  This is core to the feel — confirm it stays in.
- A tagged bubble grows for 10s, then **pops**, awarding its locked points.
- **Countdown ring**: tagged bubbles and the magic bubble show a radial ring that
  starts as a full circle and depletes to nothing as their lifespan runs out,
  shifting white -> amber -> red for urgency. Idle bubbles show no ring (the ring
  appearing is the "on the clock" signal). See `drawLifeRing` in `Bubble.ts`.
- Clear the level's **quota** using as few magic bubbles as possible; unused
  magic vs. the level's `magicBudget` ("par") yields an **efficiency bonus**.
- Difficulty ramps: more bubbles per level, tighter fill (each grows smaller),
  faster drift.

## Theme integration (the brand hook)

The four bubble colors **are** the four ivan.bar flavors, ordered by rarity/value:

| flavor          | role        | rarity  | base value |
| --------------- | ----------- | ------- | ---------- |
| almond          | common      | highest | 10         |
| peanut butter   | uncommon    |         | 20         |
| dark chocolate  | rare        |         | 35         |
| tart cherry     | rarest      | lowest  | 60         |

- Popped bubbles can **drop their ingredient** (almond / peanut / chocolate
  square / cherry). Rarer flavors drop more often.
- Catch all four different ingredients to **"build a bar"**, which reveals a
  **promo code** (currently the static `BUBBLES10`) — the conversion payoff.

## Key design decisions (don't silently reverse these)

- **Warm/flavor palette on a plum-dark field**, not cool neon — chosen because
  the brand is food; the dark base keeps it premium, warm glows make it crave-able.
- **Fill-factor sizing**: max grown radius is *derived* from a target coverage
  fraction of the play area (`targetFill`), not hard-coded. This auto-scales to
  any screen, and because bubble count is in the denominator, higher levels
  shrink bubbles automatically — preserving the "will they collide?" tension.
  Don't replace it with a fixed radius.
- **Chocolate token is a square**, deliberately — a chip/teardrop shape reads as
  the poop emoji. Almond is an asymmetric teardrop (pointed top, round base,
  brown skin); peanut is a figure-8 pod (small top lobe, larger bottom).
- **Reward seam**: `BUBBLES10` is intentionally a single static code with a clean
  place to swap in real per-play generated codes via a backend later.

## Tech & deploy

- **Vite + TypeScript + PixiJS v8**, single static bundle. No backend.
- Glow is faked with a tinted additive radial-gradient sprite (no filters) for
  perf and to avoid streaming flash.
- Collision uses a uniform spatial hash grid (`src/grid.ts`) to stay ~O(n).
- Deploy = `npm run build`, copy `dist/` to ivan.bar. Runs fine from any static
  host or a local `npm run dev` / `npm run preview`.

## Where the levers live

Almost all tuning is **data in `src/config.ts`**:

- `FLAVORS` — color, value, spawn rarity weight, ingredient drop chance.
- `TUNING` — grow times, magic reach factor/cap, timing-bonus curve
  (`timingMultMax/Min`), fill/size caps, restitution, token/efficiency/bar
  bonuses, `promoCode`.
- `makeLevel(n)` — the difficulty curve.

## File map

- `src/main.ts` — boots Pixi, wires HUD + game loop.
- `src/Game.ts` — state, spawning, physics step, tagging, scoring, level flow, FX.
- `src/Bubble.ts` — bubble entity + visuals (glow / glass body / pulse ring).
- `src/grid.ts` — spatial hash grid.
- `src/ingredients.ts` — in-engine ingredient token shapes.
- `src/hud.ts` — DOM HUD + modals (start, level complete, promo, game over).
- `src/audio.ts` — procedural Web Audio SFX + ambient pad (no asset files).
- `src/config.ts` — all knobs.

## Tuning history

- Starting bubble size: `idleRadiusFactor` 0.3 -> 0.06 (bubbles start ~20% size,
  lots of breathing room).
- Almond gray fix (done): added per-flavor `bodyAlpha`/`glowAlpha` overrides on
  `Flavor`; almond now `0xf2d79a` with denser body + brighter glow.
- Magic reach (done): `magicMaxRadiusFactor` 2.2 -> 1.7 and timing curve steepened
  (`timingMultMax` 2.5 -> 3.0) so early/well-placed contact is the skill.
- Bubble-count curve: designed 10-round arc `BUBBLE_COUNTS =
  [6,8,11,15,19,24,30,37,43,50]`, accelerating to a ~50 finale (+8/round past 10).

## Game flow

`Game.mode`: `start` (title/attract — level-1 bubbles drift behind the card, no
interaction) -> `play` -> `paused` (a modal is up, board frozen) -> `over`.

- **Start screen** (`hud.showStart`): title card over attract-mode drift; "play"
  calls `beginFromStart()`.
- **Fail state**: each level has a `magicCap` (= `magicBudget + magicCapSlack`).
  Exhaust the cap and let the board "settle" (no magic active, nothing growing)
  short of `quota` -> `gameOver()`. Beating `magicBudget` still pays the
  efficiency bonus. HUD shows `magic used / cap · par budget`, reddening near cap.
- **Level complete** (`hud.showLevelComplete`): star rating (magic used vs par),
  round + efficiency point tally, animated count-up total, next-level teaser.
- **Game over** (`hud.showGameOver`): final score + level reached, a "share"
  button (Web Share API, clipboard fallback, links to ivan.bar) and "play again"
  (`restart()` -> level 1 with score reset).
- Dev-only: `window.game` is exposed when `import.meta.env.DEV` (stripped from
  prod) for console tuning/inspection.

## Audio (`src/audio.ts`)

Procedural Web Audio — all sounds synthesized, no asset files to load/license.
SFX: rising-pitch pop chain (combo climbs as bubbles cascade), magic drop, catch,
level-up arpeggio, game-over. Plus a soft ambient pad. Created lazily on the first
user gesture (autoplay policy); mute toggle (HUD top-right) persists in
localStorage.

## Roadmap / open

1. Retention extras: optional leaderboard, daily-seed challenge, richer
   share card (score image instead of plain text).
2. Mobile/UX polish pass on a real device (touch feel, safe areas, audio unlock).
