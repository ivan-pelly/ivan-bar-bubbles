# ivan.bar · bubbles

A casual web game for [ivan.bar](https://www.ivan.bar). Bubbles drift around a
playfield as the four bar flavors (almond, peanut butter, dark chocolate, tart
cherry). Drop a **magic bubble**: it expands for 10s, and every bubble it touches
starts growing too — sooner touch = more points locked in. Growing bubbles chain
to their neighbors, then pop. Clear the level's quota using as few magic bubbles
as possible. Popped bubbles sometimes spill their ingredient — catch four
different ones to **build a bar** and unlock a promo code.

## Run it locally

```bash
npm install
npm run dev      # hot-reload dev server at http://localhost:5173
```

Open the printed URL. To test on your phone, use the Network URL Vite prints
(same Wi-Fi).

```bash
npm run build    # type-check + produce static bundle in dist/
npm run preview  # serve the built bundle locally
```

Deploy = copy the contents of `dist/` to ivan.bar. No backend required.

## Where the levers live

Almost all tuning is data in [`src/config.ts`](src/config.ts):

- `FLAVORS` — color, point value, spawn rarity, ingredient drop chance per flavor
- `TUNING` — grow times, magic reach, timing-bonus curve, fill/size caps,
  bounciness, token/efficiency/bar bonuses, promo code
- `makeLevel(n)` — the difficulty curve (bubble count, target fill, speed,
  quota, magic budget)

## Structure

- `src/main.ts` — boots PixiJS, wires the HUD and the game loop
- `src/Game.ts` — state, spawning, physics step, scoring, level flow, effects
- `src/Bubble.ts` — bubble entity + its visuals (glow / glass body / pulse ring)
- `src/grid.ts` — spatial hash grid for ~O(n) collision pairs
- `src/ingredients.ts` — in-engine token shapes (almond/peanut/chocolate/cherry)
- `src/hud.ts` — DOM HUD (score, level, quota, build-a-bar, modals)
- `src/config.ts` — all the knobs
