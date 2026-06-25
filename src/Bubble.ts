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

    this.container = new Container();

    this.glow = new Sprite(params.glowTex);
    this.glow.anchor.set(0.5);
    this.glow.width = this.glow.height = BR * GLOW_FACTOR * 2;
    this.glow.tint = color;
    this.glow.alpha = this.kind === 'magic' ? 0.7 : 0.55;
    this.glow.blendMode = 'add';
    this.container.addChild(this.glow);

    this.body = new Graphics();
    this.drawBody(color, rim);
    this.container.addChild(this.body);

    // White pulse ring shown while a bubble is tagged and growing.
    this.ring = new Graphics();
    this.ring.circle(0, 0, BR + 6).stroke({ width: 2, color: 0xffffff, alpha: 0.8 });
    this.ring.visible = false;
    this.container.addChild(this.ring);

    this.syncTransform();
  }

  private drawBody(color: number, rim: number): void {
    const b = this.body;
    b.clear();
    b.circle(0, 0, BR).fill({ color, alpha: 0.22 });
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
      this.syncTransform();
      if (this.age >= TUNING.magicGrowSeconds) this.dead = true;
      return false;
    }

    if (this.state === 'tagged') {
      this.growProgress = Math.min(1, this.growProgress + dt / TUNING.taggedGrowSeconds);
      this.r = this.growStartR + (this.maxGrownR - this.growStartR) * this.growProgress;
      const pulse = 0.5 + 0.5 * Math.sin(this.growProgress * Math.PI * 6);
      this.ring.alpha = 0.35 + 0.45 * pulse;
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

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
