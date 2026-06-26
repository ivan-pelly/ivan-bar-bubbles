import { Application } from 'pixi.js';
import { Game } from './Game';
import { Hud } from './hud';
import { audio } from './audio';

async function boot(): Promise<void> {
  const stageEl = document.getElementById('stage')!;

  const app = new Application();
  await app.init({
    background: '#14101f',
    antialias: true,
    resizeTo: stageEl, // canvas auto-fits the play area, above the HUD
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  stageEl.appendChild(app.canvas);
  (app.canvas as HTMLCanvasElement).style.touchAction = 'none';

  const hud = new Hud();
  const game = new Game(app, hud);

  // dev-only handle for tuning/inspection in the console (stripped from prod)
  if (import.meta.env.DEV) (window as { game?: Game }).game = game;

  const muteBtn = document.getElementById('mute-btn')!;
  const syncMute = () => (muteBtn.innerHTML = audio.isMuted ? '&#128263;' : '&#128266;');
  syncMute();
  muteBtn.addEventListener('click', () => {
    audio.resume();
    audio.toggleMuted();
    syncMute();
  });

  const start = () => {
    if (app.screen.width > 0 && app.screen.height > 0) game.showStart();
    else requestAnimationFrame(start);
  };
  start();
}

void boot();
