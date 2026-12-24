import { world, WORLD_SEED } from "./config";
import { Rng, TAU } from "./math";
import type { Sunlight } from "./sunlight";

interface Fleck {
  patch: number;
  dx: number;
  dy: number;
  r: number;
  rate: number;
  phase: number;
}

/**
 * Canopy shade with holes where the sun gets through. Drawn after the geckos so
 * they darken as they walk into shade and glow when they step into the light.
 */
export class Dapple {
  private readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private readonly flecks: Fleck[] = [];

  constructor(
    private readonly sun: Sunlight,
    seed = WORLD_SEED,
  ) {
    this.canvas.width = world.w;
    this.canvas.height = world.h;
    this.ctx = this.canvas.getContext("2d")!;
    const rng = new Rng(seed ^ 0xd4991e);
    sun.patches.forEach((p, i) => {
      // Each light patch is a cluster of overlapping flecks, so its edge looks leafy.
      const n = rng.int(8, 13);
      for (let k = 0; k < n; k++) {
        const a = rng.range(0, TAU);
        const r = Math.sqrt(rng.next()) * p.radius * 0.7;
        this.flecks.push({ patch: i, dx: Math.cos(a) * r, dy: Math.sin(a) * r, r: rng.range(0.22, 0.5) * p.radius, rate: rng.range(0.4, 1.3), phase: rng.range(0, TAU) });
      }
    });
  }

  draw(target: CanvasRenderingContext2D, time: number, shade = 0.38): void {
    const c = this.ctx;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, world.w, world.h);
    c.fillStyle = `rgba(58, 34, 28, ${shade})`;
    c.fillRect(0, 0, world.w, world.h);

    c.globalCompositeOperation = "destination-out";
    for (const f of this.flecks) {
      const centre = this.sun.centre(this.sun.patches[f.patch], time);
      // Leaves rustle: flecks shimmer a little faster than the patches drift.
      const x = centre.x + f.dx + Math.sin(time * f.rate + f.phase) * 2.2;
      const y = centre.y + f.dy + Math.cos(time * f.rate * 0.8 + f.phase) * 1.8;
      const g = c.createRadialGradient(x, y, 0, x, y, f.r);
      g.addColorStop(0, "rgba(0,0,0,0.95)");
      g.addColorStop(0.55, "rgba(0,0,0,0.75)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, f.r, 0, TAU);
      c.fill();
    }

    target.save();
    target.imageSmoothingEnabled = true;
    target.drawImage(this.canvas, 0, 0, world.w, world.h);

    // A warm glow where the sun lands.
    target.globalCompositeOperation = "soft-light";
    for (const p of this.sun.patches) {
      const ctr = this.sun.centre(p, time);
      const g = target.createRadialGradient(ctr.x, ctr.y, 0, ctr.x, ctr.y, p.radius);
      g.addColorStop(0, "rgba(255, 226, 150, 0.55)");
      g.addColorStop(1, "rgba(255, 226, 150, 0)");
      target.fillStyle = g;
      target.fillRect(ctr.x - p.radius, ctr.y - p.radius, p.radius * 2, p.radius * 2);
    }
    target.restore();
  }
}
