// All the game's "levers" live here. Tuning the feel = editing this file,
// not hunting through engine logic.

export type FlavorKey = 'almond' | 'peanut' | 'chocolate' | 'cherry';

export interface Flavor {
  key: FlavorKey;
  name: string;
  color: number; // body fill / glow tint
  rim: number; // bright rim stroke
  value: number; // base points (rarer = worth more)
  weight: number; // spawn rarity weight (higher = more common)
  dropChance: number; // chance to drop its ingredient token on pop
}

// The four ivan.bar flavors, ordered common -> rare.
export const FLAVORS: Flavor[] = [
  { key: 'almond', name: 'almond', color: 0xf0dcb0, rim: 0xe7cf99, value: 10, weight: 0.45, dropChance: 0.15 },
  { key: 'peanut', name: 'peanut butter', color: 0xe8a44d, rim: 0xd8923a, value: 20, weight: 0.28, dropChance: 0.3 },
  { key: 'chocolate', name: 'dark chocolate', color: 0xb5763f, rim: 0xa8682f, value: 35, weight: 0.18, dropChance: 0.55 },
  { key: 'cherry', name: 'tart cherry', color: 0xff4d63, rim: 0xe23044, value: 60, weight: 0.09, dropChance: 0.85 },
];

export const MAGIC_COLOR = 0xffcf4d;
export const MAGIC_RIM = 0xfff3c4;

// Global feel constants. Times are in seconds, radii in CSS pixels.
export const TUNING = {
  magicGrowSeconds: 10, // magic bubble expands over this long, then vanishes
  taggedGrowSeconds: 10, // a touched bubble grows this long, then pops
  magicStartRadius: 8,
  magicMaxRadiusFactor: 2.2, // magic reach = this x maxGrownRadius ...
  magicMaxRadiusCap: 0.42, // ... capped at this x min(W, H)

  // "Sooner = more points": multiplier on a bubble's base value, lerped from
  // MAX (touched the instant the magic bubble drops) to MIN (touched at the end).
  timingMultMax: 2.5,
  timingMultMin: 1.0,

  restitution: 0.98, // bubble-bubble bounciness
  wallRestitution: 0.98,

  idleRadiusFactor: 0.3, // starting bubble size = this x maxGrownRadius ...
  idleRadiusMin: 9, // ... but never smaller than this
  maxGrownCap: 0.22, // grown bubble radius capped at this x min(W, H)

  tokenLifetime: 6, // seconds an ingredient token stays catchable
  tokenBonus: 25, // points per ingredient caught
  tokenRadius: 16,

  efficiencyBonus: 250, // points per unused magic bubble at level end
  barRewardBonus: 1000, // points for completing a build-a-bar set
  promoCode: 'BUBBLES10', // revealed when a bar is built
};

export interface LevelConfig {
  level: number;
  bubbleCount: number;
  targetFill: number; // fraction of play area covered if all bubbles fully grew
  baseSpeed: number; // px/sec
  quota: number; // bubbles to pop to clear the level
  magicBudget: number; // "par" — beat it for an efficiency bonus
  featureFlavor: FlavorKey;
}

// Derive a level from its number. This is the difficulty curve: more bubbles,
// tighter fill (so each grows smaller -> more "will they collide?" tension),
// and faster drift as levels climb.
export function makeLevel(n: number): LevelConfig {
  const bubbleCount = 6 + (n - 1) * 3;
  const targetFill = Math.max(0.22, 0.42 - (n - 1) * 0.02);
  const baseSpeed = 60 + (n - 1) * 12;
  const quota = Math.ceil(bubbleCount * 0.7);
  const magicBudget = Math.max(2, Math.ceil(bubbleCount / 4));
  const feats: FlavorKey[] = ['almond', 'peanut', 'chocolate', 'cherry'];
  const featureFlavor = feats[(n - 1) % feats.length];
  return { level: n, bubbleCount, targetFill, baseSpeed, quota, magicBudget, featureFlavor };
}

export function pickFlavor(): Flavor {
  const total = FLAVORS.reduce((s, f) => s + f.weight, 0);
  let r = Math.random() * total;
  for (const f of FLAVORS) {
    if ((r -= f.weight) <= 0) return f;
  }
  return FLAVORS[0];
}

export function flavorByKey(k: FlavorKey): Flavor {
  return FLAVORS.find((f) => f.key === k)!;
}
