import { FLAVORS, type FlavorKey } from './config';

export interface HudState {
  score: number;
  level: number;
  flavor: string;
  popped: number;
  quota: number;
  magicUsed: number;
  magicBudget: number;
  collected: Set<FlavorKey>;
}

// Thin wrapper over the DOM HUD. Keeping the HUD as HTML (rather than drawing it
// in Pixi) makes it crisp on mobile and trivial to restyle.
export class Hud {
  private trayBuilt = false;

  private el(id: string): HTMLElement {
    return document.getElementById(id)!;
  }

  private buildTray(): void {
    const tray = this.el('tray');
    tray.innerHTML = '';
    for (const f of FLAVORS) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.key = f.key;
      slot.style.setProperty('--c', '#' + f.color.toString(16).padStart(6, '0'));
      slot.title = f.name;
      tray.appendChild(slot);
    }
    this.trayBuilt = true;
  }

  update(s: HudState): void {
    if (!this.trayBuilt) this.buildTray();
    this.el('score').textContent = s.score.toLocaleString();
    this.el('level').textContent = String(s.level);
    this.el('level-flavor').textContent = s.flavor;
    this.el('quota').textContent = `${s.popped} / ${s.quota}`;
    const pct = s.quota > 0 ? Math.min(100, (s.popped / s.quota) * 100) : 0;
    (this.el('quota-fill') as HTMLElement).style.width = pct + '%';
    this.el('magic-info').textContent = `magic used ${s.magicUsed} / ${s.magicBudget}`;

    const tray = this.el('tray');
    for (const slot of Array.from(tray.children) as HTMLElement[]) {
      const key = slot.dataset.key as FlavorKey;
      slot.classList.toggle('filled', s.collected.has(key));
    }
  }

  showBanner(text: string, ms: number): void {
    const o = this.el('overlay');
    o.className = 'banner';
    o.innerHTML = `<div class="banner-text">${text}</div>`;
    window.setTimeout(() => {
      if (o.className === 'banner') o.className = 'hidden';
    }, ms);
  }

  showLevelComplete(level: number, unused: number, bonus: number, next: () => void): void {
    const o = this.el('overlay');
    o.className = 'modal';
    o.innerHTML = `
      <div class="card">
        <h2>level ${level} cleared</h2>
        <p>${unused} magic ${unused === 1 ? 'bubble' : 'bubbles'} to spare &middot; +${bonus.toLocaleString()} bonus</p>
        <button id="next-btn">next level</button>
      </div>`;
    this.el('next-btn').onclick = () => {
      o.className = 'hidden';
      next();
    };
  }

  showPromo(code: string, bonus: number): void {
    const o = this.el('overlay');
    o.className = 'modal';
    o.innerHTML = `
      <div class="card">
        <h2>you built a bar!</h2>
        <p>+${bonus.toLocaleString()} bonus</p>
        <div class="code">${code}</div>
        <p class="muted">use it at ivan.bar</p>
        <button id="promo-btn">sweet</button>
      </div>`;
    this.el('promo-btn').onclick = () => {
      o.className = 'hidden';
    };
  }
}
