import { world } from "./config";
import { Rng, TAU } from "./math";

interface Firefly {
  x: number;
  y: number;
  seed: number;
  rate: number;
}

/** Moonlit tint, a soft moon glow and drifting fireflies. Everything scales with `night`. */
export class Night {
  private fireflies: Firefly[];

  constructor(seed = 0xf1ef1e) {
    const rng = new Rng(seed);
    this.fireflies = Array.from({ length: 16 }, () => ({ x: rng.range(0, world.w), y: rng.range(0, world.h), seed: rng.range(0, 100), rate: rng.range(0.6, 1.4) }));
  }

  /** Darken and cool the scene. Draw after the geckos and canopy shade. */
  drawTint(ctx: CanvasRenderingContext2D, night: number, time: number): void {
    if (night <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = `rgba(${255 - 215 * night}, ${255 - 190 * night}, ${255 - 120 * night}, 1)`;
    ctx.fillRect(0, 0, world.w, world.h);

    // Moonlight pooling across the upper right of the rock, slowly breathing.
    ctx.globalCompositeOperation = "screen";
    const mx = world.w * 0.72 + Math.sin(time * 0.05) * 20;
    const my = world.h * 0.2;
    const g = ctx.createRadialGradient(mx, my, 0, mx, my, world.w * 0.6);
    g.addColorStop(0, `rgba(70, 90, 140, ${0.45 * night})`);
    g.addColorStop(1, "rgba(70, 90, 140, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, world.w, world.h);
    ctx.restore();
  }

  drawFireflies(ctx: CanvasRenderingContext2D, night: number, time: number): void {
    if (night <= 0.05) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const f of this.fireflies) {
      const t = time * f.rate * 0.25 + f.seed;
      const x = (f.x + Math.sin(t) * 40 + Math.sin(t * 2.7) * 9 + world.w) % world.w;
      const y = (f.y + Math.cos(t * 0.8) * 30 + Math.sin(t * 3.1) * 6 + world.h) % world.h;
      // Fireflies blink in slow, uneven pulses.
      const pulse = Math.max(0, Math.sin(time * f.rate * 1.3 + f.seed * 7)) ** 3;
      const a = pulse * night;
      if (a < 0.02) continue;
      const r = 7;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(220, 255, 140, ${0.9 * a})`);
      g.addColorStop(0.25, `rgba(180, 240, 90, ${0.35 * a})`);
      g.addColorStop(1, "rgba(180, 240, 90, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
