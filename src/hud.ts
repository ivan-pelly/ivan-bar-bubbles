import { FLAVORS, type FlavorKey } from './config';

export interface HudState {
  score: number;
  level: number;
  flavor: string;
  popped: number;
  quota: number;
  magicUsed: number;
  magicBudget: number;
  magicCap: number;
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
    const magicInfo = this.el('magic-info');
    magicInfo.textContent = `magic ${s.magicUsed} / ${s.magicCap} · par ${s.magicBudget}`;
    // warn as the hard cap approaches
    magicInfo.style.color = s.magicUsed >= s.magicCap - 1 ? 'var(--cherry)' : '';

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

  showLevelComplete(d: {
    level: number;
    stars: number;
    roundPoints: number;
    bonus: number;
    startTotal: number;
    total: number;
    nextFlavor: string;
    nextCount: number;
    onNext: () => void;
  }): void {
    const o = this.el('overlay');
    o.className = 'modal';
    const stars = '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars);
    o.innerHTML = `
      <div class="card">
        <h2>level ${d.level} cleared</h2>
        <div class="stars">${stars}</div>
        <div class="ledger">
          <div><span>round</span><span>+${d.roundPoints.toLocaleString()}</span></div>
          <div><span>efficiency</span><span>+${d.bonus.toLocaleString()}</span></div>
        </div>
        <div class="score-final" id="lc-total">${d.startTotal.toLocaleString()}</div>
        <p class="muted">total score</p>
        <p class="teaser">next: ${d.nextFlavor} &middot; ${d.nextCount} bubbles</p>
        <button id="next-btn">next level</button>
      </div>`;
    this.countUp(this.el('lc-total'), d.startTotal, d.total, 700);
    this.el('next-btn').onclick = () => {
      o.className = 'hidden';
      d.onNext();
    };
  }

  private countUp(el: HTMLElement, from: number, to: number, ms: number): void {
    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) * (1 - t);
      el.textContent = Math.round(from + (to - from) * eased).toLocaleString();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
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

  showStart(onPlay: () => void): void {
    const o = this.el('overlay');
    o.className = 'modal';
    o.innerHTML = `
      <div class="card">
        <h2>bubbles</h2>
        <p>tap to drop a magic bubble. it grows and tags nearby bubbles — touch them
        early for more points, and let the chain spread. clear each level, catch
        flavors to build a bar.</p>
        <button id="play-btn">play</button>
        <p class="muted">an ivan.bar game</p>
      </div>`;
    this.el('play-btn').onclick = () => {
      o.className = 'hidden';
      onPlay();
    };
  }

  showGameOver(score: number, level: number, onReplay: () => void): void {
    const o = this.el('overlay');
    o.className = 'modal';
    o.innerHTML = `
      <div class="card">
        <h2>out of magic</h2>
        <p>reached level ${level}</p>
        <div class="score-final">${score.toLocaleString()}</div>
        <p class="muted">final score</p>
        <div class="btn-row">
          <button id="share-btn">share</button>
          <button id="replay-btn">play again</button>
        </div>
      </div>`;
    const shareBtn = this.el('share-btn') as HTMLButtonElement;
    shareBtn.onclick = async () => {
      const text = `I scored ${score.toLocaleString()} on ivan.bar bubbles (reached level ${level})! Play at https://www.ivan.bar`;
      try {
        if (navigator.share) {
          await navigator.share({ title: 'ivan.bar bubbles', text, url: 'https://www.ivan.bar' });
        } else {
          await navigator.clipboard.writeText(text);
          shareBtn.textContent = 'copied!';
          window.setTimeout(() => (shareBtn.textContent = 'share'), 1500);
        }
      } catch {
        // user dismissed the share sheet — nothing to do
      }
    };
    this.el('replay-btn').onclick = () => {
      o.className = 'hidden';
      onReplay();
    };
  }
}
