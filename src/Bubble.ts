import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { type Flavor, MAGIC_COLOR, MAGIC_RIM, TUNING } from './config';

// Bubbles are drawn once at this base radius and then scaled, so growth is just
// a transform change (cheap) rather than a redraw every frame.
const BR = 60;
const GLOW_FACTOR = 1.95;

export type BubbleKind = 'regular' | 'magic';
export type RegularState = 'idle' | 'tagged';

export class Bubble {
  static nextId = 1;
  id = Bubble.nextId++;

  kind: BubbleKind;
  flavor?: Flavor;

  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;

  // magic-only
  age = 0;
  magicMaxR = 0;

  // regular-only
  state: RegularState = 'idle';
  growStartR = 0;
  growProgress = 0;
  lockedPoints = 0;
  maxGrownR = 0;

  dead = false;

  container: Container;
  private glow: Sprite;
  private body: Graphics;
  private ring: Graphics;

  constructor(params: {
    kind: BubbleKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    glowTex: Texture;
    flavor?: Flavor;
    magicMaxR?: number;
  }) {
    this.kind = params.kind;
    this.flavor = params.flavor;
    this.x = params.x;
    this.y = params.y;
    this.vx = params.vx;
    this.vy = params.vy;
    this.r = params.r;
    this.magicMaxR = params.magicMaxR ?? 0;

    const color = this.kind === 'magic' ? MAGIC_COLOR : this.flavor!.color;
    const rim = this.kind === 'magic' ? MAGIC_RIM : this.flavor!.rim;
    const bodyAlpha = this.kind === 'magic' ? 0.3 : this.flavor!.bodyAlpha ?? 0.22;
    const glowAlpha = this.kind === 'magic' ? 0.7 : this.flavor!.glowAlpha ?? 0.55;

    this.container = new Container();

    this.glow = new Sprite(params.glowTex);
    this.glow.anchor.set(0.5);
    this.glow.width = this.glow.height = BR * GLOW_FACTOR * 2;
    this.glow.tint = color;
    this.glow.alpha = glowAlpha;
    this.glow.blendMode = 'add';
    this.container.addChild(this.glow);

    this.body = new Graphics();
    this.drawBody(color, rim, bodyAlpha);
    this.container.addChild(this.body);

    // Radial countdown ring, drawn while a bubble is "on the clock" (tagged and
    // growing, or the magic bubble expiring). Redrawn each frame in update().
    this.ring = new Graphics();
    this.ring.visible = false;
    this.container.addChild(this.ring);

    this.syncTransform();
  }

  private drawBody(color: number, rim: number, bodyAlpha: number): void {
    const b = this.body;
    b.clear();
    b.circle(0, 0, BR).fill({ color, alpha: bodyAlpha });
    b.circle(0, 0, BR * 0.6).fill({ color: 0xffffff, alpha: 0.05 });
    b.circle(0, 0, BR).stroke({ width: 2.5, color: rim, alpha: 0.9 });
    // top-left specular highlight -> reads as a round glass ball
    b.ellipse(-BR * 0.32, -BR * 0.34, BR * 0.22, BR * 0.15).fill({ color: 0xffffff, alpha: 0.5 });
  }

  get mass(): number {
    return this.r * this.r;
  }

  syncTransform(): void {
    this.container.position.set(this.x, this.y);
    this.container.scale.set(this.r / BR);
  }

  tag(lockedPoints: number, maxGrownR: number): void {
    this.state = 'tagged';
    this.lockedPoints = lockedPoints;
    this.growStartR = this.r;
    this.maxGrownR = maxGrownR;
    this.growProgress = 0;
    this.ring.visible = true;
  }

  // Advance one frame. Returns true if this bubble popped (regular only).
  update(dt: number): boolean {
    if (this.kind === 'magic') {
      this.age += dt;
      const f = Math.min(1, this.age / TUNING.magicGrowSeconds);
      this.r = TUNING.magicStartRadius + (this.magicMaxR - TUNING.magicStartRadius) * f;
      this.ring.visible = true;
      this.drawLifeRing(1 - f);
      this.syncTransform();
      if (this.age >= TUNING.magicGrowSeconds) this.dead = true;
      return false;
    }

    if (this.state === 'tagged') {
      this.growProgress = Math.min(1, this.growProgress + dt / TUNING.taggedGrowSeconds);
      this.r = this.growStartR + (this.maxGrownR - this.growStartR) * this.growProgress;
      this.ring.visible = true;
      this.drawLifeRing(1 - this.growProgress);
      this.syncTransform();
      if (this.growProgress >= 1) {
        this.dead = true;
        return true;
      }
    } else {
      this.syncTransform();
    }
    return false;
  }

  // The countdown ring: a full circle at remaining = 1 that shrinks to nothing
  // as the bubble nears its end, shifting white -> amber -> red for urgency.
  // Stroke width is divided by the container scale so it stays a constant
  // thickness on screen as the bubble grows.
  private drawLifeRing(remaining: number): void {
    const g = this.ring;
    g.clear();
    if (remaining <= 0.005) return;
    const start = -Math.PI / 2;
    const sweep = remaining * Math.PI * 2;
    const color = remaining > 0.5 ? 0xffffff : remaining > 0.25 ? 0xffd24d : 0xff5066;
    const width = (3 * BR) / this.r;
    // internal gauge: halfway between center and rim
    g.arc(0, 0, BR * 0.5, start, start + sweep);
    g.stroke({ width, color, alpha: 0.95, cap: 'round' });
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
