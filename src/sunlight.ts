import { world } from "./config";
import { type Vec2, Rng, TAU, clamp } from "./math";

interface Patch {
  x: number;
  y: number;
  radius: number;
  driftX: number;
  driftY: number;
  rateX: number;
  rateY: number;
  phase: number;
}

/**
 * Dappled sunlight falling through a canopy. Each patch of light drifts slowly
 * as the leaves above sway. Geckos read this field to find a warm place to
 * bask; the renderer draws it as light and shade on the rock.
 */
export class Sunlight {
  readonly patches: Patch[];

  constructor(seed: number, count = 8) {
    const rng = new Rng(seed);
    // A 4 × 2 grid on a wide rock, 2 × 4 on a tall one.
    const cols = world.w >= world.h ? 4 : 2;
    const rows = Math.ceil(count / cols);
    this.patches = Array.from({ length: count }, (_, i) => {
      // Spread patches roughly evenly across the rock, then jitter.
      const col = i % cols;
      const row = Math.floor(i / cols) % rows;
      return {
        x: ((col + 0.5) / cols) * world.w + rng.range(-30, 30),
        y: ((row + 0.5) / rows) * world.h + rng.range(-30, 30),
        radius: rng.range(34, 62),
        driftX: rng.range(10, 26),
        driftY: rng.range(8, 20),
        rateX: rng.range(0.025, 0.06),
        rateY: rng.range(0.02, 0.05),
        phase: rng.range(0, TAU),
      };
    });
  }

  /** Centre of patch `p` at time `t`, in world pixels. */
  centre(p: Patch, t: number): Vec2 {
    return {
      x: p.x + Math.sin(t * p.rateX * TAU + p.phase) * p.driftX,
      y: p.y + Math.cos(t * p.rateY * TAU + p.phase * 1.3) * p.driftY,
    };
  }

  /** Light intensity at a point: 0 = deep shade, 1 = full sun. */
  at(point: Vec2, t: number): number {
    let light = 0;
    for (const p of this.patches) {
      const c = this.centre(p, t);
      const d2 = (point.x - c.x) ** 2 + (point.y - c.y) ** 2;
      light += Math.exp(-d2 / (p.radius * p.radius * 0.5));
    }
    return clamp(light, 0, 1);
  }
}
