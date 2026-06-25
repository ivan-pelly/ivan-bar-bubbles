import type { Bubble } from './Bubble';

// Uniform spatial hash grid so collision checks stay ~O(n) instead of O(n^2)
// even when a level is packed with bubbles.
export class SpatialGrid {
  private cell: number;
  private map = new Map<number, Bubble[]>();

  constructor(cell: number) {
    this.cell = Math.max(8, cell);
  }

  private hash(cx: number, cy: number): number {
    return (cx * 73856093) ^ (cy * 19349663);
  }

  insert(b: Bubble): void {
    const c = this.cell;
    const minx = Math.floor((b.x - b.r) / c);
    const maxx = Math.floor((b.x + b.r) / c);
    const miny = Math.floor((b.y - b.r) / c);
    const maxy = Math.floor((b.y + b.r) / c);
    for (let cx = minx; cx <= maxx; cx++) {
      for (let cy = miny; cy <= maxy; cy++) {
        const k = this.hash(cx, cy);
        let arr = this.map.get(k);
        if (!arr) {
          arr = [];
          this.map.set(k, arr);
        }
        arr.push(b);
      }
    }
  }

  // Unique candidate pairs that share at least one cell.
  pairs(): [Bubble, Bubble][] {
    const seen = new Set<number>();
    const out: [Bubble, Bubble][] = [];
    for (const arr of this.map.values()) {
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const a = arr[i];
          const b = arr[j];
          const pk = a.id < b.id ? a.id * 1000003 + b.id : b.id * 1000003 + a.id;
          if (seen.has(pk)) continue;
          seen.add(pk);
          out.push([a, b]);
        }
      }
    }
    return out;
  }
}
