import { Graphics } from 'pixi.js';
import type { Flavor } from './config';

// Simple, recognizable token shapes for the bonus ingredients that pop out of
// bubbles. (Detailed token art lives in the mockups; these are the in-engine
// stand-ins, easy to swap for sprites later.)
export function drawIngredient(g: Graphics, flavor: Flavor, r: number): void {
  g.clear();
  switch (flavor.key) {
    case 'cherry': {
      g.moveTo(-r * 0.25, -r * 0.4).lineTo(0, -r).stroke({ width: 2, color: 0x7fa03a });
      g.moveTo(r * 0.3, -r * 0.3).lineTo(0, -r).stroke({ width: 2, color: 0x7fa03a });
      g.circle(-r * 0.25, r * 0.15, r * 0.5).fill({ color: 0xff4d63 }).stroke({ width: 1.5, color: 0xc23048 });
      g.circle(r * 0.32, r * 0.25, r * 0.5).fill({ color: 0xff4d63 }).stroke({ width: 1.5, color: 0xc23048 });
      break;
    }
    case 'chocolate': {
      g.roundRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 3).fill({ color: 0x553420 }).stroke({ width: 1.5, color: 0x3a2413 });
      g.roundRect(-r * 0.4, -r * 0.4, r * 0.8, r * 0.8, 2).stroke({ width: 1, color: 0x7a5236 });
      break;
    }
    case 'almond': {
      // asymmetric teardrop: pointed top, rounded base
      g.moveTo(0, -r)
        .bezierCurveTo(r * 0.62, -r * 0.45, r * 0.66, r * 0.5, 0, r)
        .bezierCurveTo(-r * 0.66, r * 0.5, -r * 0.62, -r * 0.45, 0, -r)
        .fill({ color: 0xc9854a })
        .stroke({ width: 1.5, color: 0x8f5a2c });
      break;
    }
    case 'peanut':
    default: {
      // figure-8 pod: smaller top lobe, larger bottom lobe
      g.ellipse(0, -r * 0.42, r * 0.55, r * 0.5).fill({ color: 0xd8a45a }).stroke({ width: 1.5, color: 0x9c6526 });
      g.ellipse(0, r * 0.42, r * 0.7, r * 0.58).fill({ color: 0xd8a45a }).stroke({ width: 1.5, color: 0x9c6526 });
      break;
    }
  }
}
