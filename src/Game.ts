import { Application, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { Bubble } from './Bubble';
import { SpatialGrid } from './grid';
import { makeGlowTexture } from './glow';
import { drawIngredient } from './ingredients';
import { FLAVORS, type Flavor, type FlavorKey, type LevelConfig, TUNING, makeLevel, pickFlavor, flavorByKey } from './config';
import { audio } from './audio';
import type { Hud } from './hud';

interface Token {
  flavor: Flavor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  container: Container;
  dead: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  g: Graphics;
}

interface Floater {
  t: Text;
  vy: number;
  life: number;
}

export class Game {
  private app: Application;
  private hud: Hud;
  private glowTex: Texture;
  private world: Container; // holds bubbles, tokens, particles, floaters

  private bubbles: Bubble[] = [];
  private tokens: Token[] = [];
  private particles: Particle[] = [];
  private floaters: Floater[] = [];

  private level!: LevelConfig;
  private score = 0;
  private levelStartScore = 0; // score when the current level began (for round tally)
  private popped = 0;
  private magicUsed = 0;
  private magicActive = false;

  // rising-pitch pop chain
  private combo = 0;
  private lastPopAt = 0;

  // derived per-level sizes (depend on play-area dimensions)
  private maxGrownR = 20;
  private idleR = 12;
  private magicMaxR = 60;

  private collected = new Set<FlavorKey>();
  // start = attract/title (bubbles drift, no interaction); play = live;
  // paused = a modal is up (board frozen); over = game over.
  private mode: 'start' | 'play' | 'paused' | 'over' = 'start';

  constructor(app: Application, hud: Hud) {
    this.app = app;
    this.hud = hud;
    this.glowTex = makeGlowTexture();
    this.world = new Container();
    this.app.stage.addChild(this.world);

    this.app.canvas.addEventListener('pointerdown', (e) => this.onPointer(e));
    this.app.ticker.add((tk) => this.update(tk.deltaMS / 1000));
  }

  private get W(): number {
    return this.app.screen.width;
  }
  private get H(): number {
    return this.app.screen.height;
  }

  // Title / attract screen: set up level 1 so its bubbles drift behind the card,
  // but stay out of 'play' until the player hits start.
  showStart(): void {
    this.score = 0;
    this.collected.clear();
    this.setupLevel(1);
    this.mode = 'start';
    this.updateHud();
    this.hud.showStart(() => this.beginFromStart());
  }

  private beginFromStart(): void {
    audio.resume();
    audio.startAmbient();
    this.mode = 'play';
    this.hud.showBanner(`level 1 · ${flavorByKey(this.level.featureFlavor).name}`, 1600);
  }

  // Fresh run after a game over (straight into play, no title).
  private restart(): void {
    audio.resume();
    audio.startAmbient();
    this.score = 0;
    this.collected.clear();
    this.startLevel(1);
  }

  startLevel(n: number): void {
    this.setupLevel(n);
    this.mode = 'play';
    this.updateHud();
    this.hud.showBanner(`level ${n} · ${flavorByKey(this.level.featureFlavor).name}`, 1600);
  }

  // Spawn + size a level without changing mode (used by both play and attract).
  private setupLevel(n: number): void {
    for (const b of this.bubbles) b.destroy();
    this.bubbles = [];
    for (const t of this.tokens) t.container.destroy({ children: true });
    this.tokens = [];

    this.level = makeLevel(n);
    this.levelStartScore = this.score;
    this.popped = 0;
    this.magicUsed = 0;
    this.magicActive = false;

    // Fill-factor sizing: derive the max grown radius from a target coverage of
    // the play area. More bubbles -> each grows smaller -> tension preserved,
    // and it auto-scales to any screen size.
    const minDim = Math.min(this.W, this.H);
    const area = this.W * this.H;
    let mg = Math.sqrt((this.level.targetFill * area) / (this.level.bubbleCount * Math.PI));
    mg = Math.min(mg, minDim * TUNING.maxGrownCap);
    this.maxGrownR = mg;
    this.idleR = Math.max(TUNING.idleRadiusMin, mg * TUNING.idleRadiusFactor);
    this.magicMaxR = Math.min(mg * TUNING.magicMaxRadiusFactor, minDim * TUNING.magicMaxRadiusCap);

    for (let i = 0; i < this.level.bubbleCount; i++) this.spawnBubble();
  }

  private spawnBubble(): void {
    const r = this.idleR;
    const margin = r + 4;
    let x = margin;
    let y = margin;
    let ok = false;
    for (let tries = 0; tries < 30 && !ok; tries++) {
      x = margin + Math.random() * (this.W - margin * 2);
      y = margin + Math.random() * (this.H - margin * 2);
      ok = true;
      for (const b of this.bubbles) {
        const dx = b.x - x;
        const dy = b.y - y;
        if (dx * dx + dy * dy < (b.r + r + 6) ** 2) {
          ok = false;
          break;
        }
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const sp = this.level.baseSpeed * (0.7 + Math.random() * 0.6);
    const flavor = pickFlavor();
    const b = new Bubble({
      kind: 'regular',
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      r,
      flavor,
      glowTex: this.glowTex,
    });
    this.bubbles.push(b);
    this.world.addChild(b.container);
  }

  private onPointer(e: PointerEvent): void {
    if (this.mode !== 'play') return;
    const rect = this.app.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Catch an ingredient token if we tapped one.
    for (const t of this.tokens) {
      const dx = t.x - x;
      const dy = t.y - y;
      if (dx * dx + dy * dy < (TUNING.tokenRadius + 12) ** 2) {
        this.collect(t);
        return;
      }
    }

    // Otherwise drop a magic bubble (one active at a time).
    if (!this.magicActive) {
      const m = new Bubble({
        kind: 'magic',
        x,
        y,
        vx: 0,
        vy: 0,
        r: TUNING.magicStartRadius,
        glowTex: this.glowTex,
        magicMaxR: this.magicMaxR,
      });
      this.bubbles.push(m);
      this.world.addChild(m.container);
      this.magicActive = true;
      this.magicUsed++;
      audio.magic();
      this.updateHud();
    }
  }

  private collect(t: Token): void {
    t.dead = true;
    t.container.destroy({ children: true });
    this.tokens = this.tokens.filter((x) => x !== t);
    this.score += TUNING.tokenBonus;
    this.collected.add(t.flavor.key);
    audio.collect();
    this.spawnFloater(`+${TUNING.tokenBonus}`, t.x, t.y, t.flavor.color);

    if (this.collected.size >= FLAVORS.length) {
      this.score += TUNING.barRewardBonus;
      this.collected.clear();
      this.hud.showPromo(TUNING.promoCode, TUNING.barRewardBonus);
    }
    this.updateHud();
  }

  private update(dt: number): void {
    // Frozen while a modal is up or after game over.
    if (this.mode === 'paused' || this.mode === 'over') return;
    dt = Math.min(dt, 0.05); // clamp huge frames (tab refocus etc.)
    const playing = this.mode === 'play';

    const W = this.W;
    const H = this.H;

    // integrate motion + wall bounces (magic bubbles are stationary)
    for (const b of this.bubbles) {
      if (b.kind === 'magic') continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * TUNING.wallRestitution;
      } else if (b.x + b.r > W) {
        b.x = W - b.r;
        b.vx = -Math.abs(b.vx) * TUNING.wallRestitution;
      }
      if (b.y - b.r < 0) {
        b.y = b.r;
        b.vy = Math.abs(b.vy) * TUNING.wallRestitution;
      } else if (b.y + b.r > H) {
        b.y = H - b.r;
        b.vy = -Math.abs(b.vy) * TUNING.wallRestitution;
      }
    }

    // collisions (and tagging) via spatial grid
    const cell = Math.max(this.idleR * 2, this.maxGrownR);
    const grid = new SpatialGrid(cell);
    for (const b of this.bubbles) grid.insert(b);
    for (const [a, b] of grid.pairs()) this.resolvePair(a, b);

    // grow / expire
    const toPop: Bubble[] = [];
    for (const b of this.bubbles) {
      if (b.update(dt)) toPop.push(b);
    }
    // remove expired magic bubbles
    for (const b of this.bubbles.slice()) {
      if (b.kind === 'magic' && b.dead) {
        this.magicActive = false;
        this.removeBubble(b);
      }
    }
    for (const b of toPop) this.popBubble(b);

    this.updateTokens(dt);
    this.updateParticles(dt);
    this.updateFloaters(dt);

    if (playing) {
      // The board has "settled" when no magic is active and nothing is still
      // growing — i.e. no more pops can happen without spending more magic.
      const stalled = !this.magicActive && !this.bubbles.some((b) => b.kind === 'regular' && b.state === 'tagged');
      if (this.popped >= this.level.quota) this.completeLevel();
      else if (this.magicUsed >= this.level.magicCap && stalled) this.gameOver();
    }
  }

  private resolvePair(a: Bubble, b: Bubble): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist2 = dx * dx + dy * dy;
    const rsum = a.r + b.r;
    if (dist2 >= rsum * rsum || dist2 === 0) return;

    const dist = Math.sqrt(dist2);
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = rsum - dist;

    // Contact triggers growth (the magic bubble, or any growing bubble, tags
    // idle neighbors -> this is the chain reaction).
    this.tryTag(a, b);
    this.tryTag(b, a);

    const aStatic = a.kind === 'magic';
    const bStatic = b.kind === 'magic';
    if (aStatic && bStatic) return;

    // positional separation
    if (aStatic) {
      b.x += nx * overlap;
      b.y += ny * overlap;
    } else if (bStatic) {
      a.x -= nx * overlap;
      a.y -= ny * overlap;
    } else {
      const total = a.mass + b.mass;
      a.x -= nx * overlap * (b.mass / total);
      a.y -= ny * overlap * (b.mass / total);
      b.x += nx * overlap * (a.mass / total);
      b.y += ny * overlap * (a.mass / total);
    }

    // velocity response along the contact normal
    const relVel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (relVel > 0) return; // already separating
    const e = TUNING.restitution;
    if (aStatic) {
      const j = -(1 + e) * relVel;
      b.vx += j * nx;
      b.vy += j * ny;
    } else if (bStatic) {
      const j = -(1 + e) * relVel;
      a.vx -= j * nx;
      a.vy -= j * ny;
    } else {
      const j = (-(1 + e) * relVel) / (1 / a.mass + 1 / b.mass);
      a.vx -= (j * nx) / a.mass;
      a.vy -= (j * ny) / a.mass;
      b.vx += (j * nx) / b.mass;
      b.vy += (j * ny) / b.mass;
    }
  }

  private tryTag(src: Bubble, target: Bubble): void {
    if (target.kind !== 'regular' || target.state !== 'idle') return;

    let frac: number;
    if (src.kind === 'magic') {
      frac = Math.min(1, src.age / TUNING.magicGrowSeconds);
    } else if (src.kind === 'regular' && src.state === 'tagged') {
      frac = src.growProgress; // chained: earlier in the chainer's life = worth more
    } else {
      return; // idle regulars don't tag anything
    }

    const mult = TUNING.timingMultMax + (TUNING.timingMultMin - TUNING.timingMultMax) * frac;
    const locked = Math.round(target.flavor!.value * mult);
    target.tag(locked, this.maxGrownR);
    if (src.kind === 'magic') audio.tag(); // soft tick on direct magic contact only
    this.spawnFloater(`+${locked}`, target.x, target.y - target.r - 8, target.flavor!.color);
  }

  private popBubble(b: Bubble): void {
    if (b.kind !== 'regular') return;
    this.score += b.lockedPoints;
    this.popped++;
    // chained pops within a short window climb in pitch
    const now = performance.now() / 1000;
    this.combo = now - this.lastPopAt < 0.8 ? this.combo + 1 : 0;
    this.lastPopAt = now;
    audio.pop(Math.min(this.combo, 12));
    this.spawnBurst(b.x, b.y, b.flavor!.color);
    if (Math.random() < b.flavor!.dropChance) this.spawnToken(b.flavor!, b.x, b.y);
    this.removeBubble(b);
    this.updateHud();
  }

  private removeBubble(b: Bubble): void {
    b.destroy();
    this.bubbles = this.bubbles.filter((x) => x !== b);
  }

  private spawnToken(flavor: Flavor, x: number, y: number): void {
    const c = new Container();
    const glow = new Sprite(this.glowTex);
    glow.anchor.set(0.5);
    glow.width = glow.height = TUNING.tokenRadius * 3;
    glow.tint = flavor.color;
    glow.alpha = 0.5;
    glow.blendMode = 'add';
    c.addChild(glow);
    const g = new Graphics();
    drawIngredient(g, flavor, TUNING.tokenRadius);
    c.addChild(g);
    c.position.set(x, y);
    this.world.addChild(c);
    this.tokens.push({ flavor, x, y, vx: (Math.random() - 0.5) * 20, vy: -28, life: TUNING.tokenLifetime, container: c, dead: false });
  }

  private updateTokens(dt: number): void {
    for (const t of this.tokens) {
      t.life -= dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vx *= 0.99;
      t.container.position.set(t.x, t.y);
      t.container.alpha = t.life < 1 ? Math.max(0, t.life) : 1;
      if (t.life <= 0) t.dead = true;
    }
    for (const t of this.tokens) {
      if (t.dead) t.container.destroy({ children: true });
    }
    this.tokens = this.tokens.filter((t) => !t.dead);
  }

  private spawnBurst(x: number, y: number, color: number): void {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 80 + Math.random() * 120;
      const g = new Graphics();
      g.circle(0, 0, 2 + Math.random() * 2).fill({ color, alpha: 0.9 });
      g.position.set(x, y);
      this.world.addChild(g);
      this.particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.6, maxLife: 0.6, g });
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.g.position.set(p.x, p.y);
      p.g.alpha = Math.max(0, p.life / p.maxLife);
    }
    for (const p of this.particles) {
      if (p.life <= 0) p.g.destroy();
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private spawnFloater(text: string, x: number, y: number, color: number): void {
    const t = new Text({
      text,
      style: { fill: color, fontFamily: 'system-ui, sans-serif', fontSize: 20, fontWeight: '600' },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.world.addChild(t);
    this.floaters.push({ t, vy: -40, life: 0.9 });
  }

  private updateFloaters(dt: number): void {
    for (const f of this.floaters) {
      f.life -= dt;
      f.t.y += f.vy * dt;
      f.t.alpha = Math.min(1, f.life / 0.8);
    }
    for (const f of this.floaters) {
      if (f.life <= 0) f.t.destroy();
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private completeLevel(): void {
    this.mode = 'paused';
    const unused = Math.max(0, this.level.magicBudget - this.magicUsed);
    const bonus = unused * TUNING.efficiencyBonus;
    const roundPoints = this.score - this.levelStartScore; // pops + tokens this level
    const startTotal = this.score;
    this.score += bonus;
    // stars from magic efficiency: at/under par = 3, one over = 2, else 1
    const stars = this.magicUsed <= this.level.magicBudget ? 3 : this.magicUsed === this.level.magicBudget + 1 ? 2 : 1;
    const next = makeLevel(this.level.level + 1);
    audio.levelUp();
    this.updateHud();
    this.hud.showLevelComplete({
      level: this.level.level,
      stars,
      roundPoints,
      bonus,
      startTotal,
      total: this.score,
      nextFlavor: flavorByKey(next.featureFlavor).name,
      nextCount: next.bubbleCount,
      onNext: () => this.startLevel(this.level.level + 1),
    });
  }

  private gameOver(): void {
    this.mode = 'over';
    audio.gameOver();
    this.updateHud();
    this.hud.showGameOver(this.score, this.level.level, () => this.restart());
  }

  private updateHud(): void {
    this.hud.update({
      score: this.score,
      level: this.level.level,
      flavor: flavorByKey(this.level.featureFlavor).name,
      popped: this.popped,
      quota: this.level.quota,
      magicUsed: this.magicUsed,
      magicBudget: this.level.magicBudget,
      magicCap: this.level.magicCap,
      collected: this.collected,
    });
  }
}
