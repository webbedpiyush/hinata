import { RENDER_SCALE, WORLD_H, WORLD_SEED, WORLD_W } from "./config";
import { Rng, TAU, clamp } from "./math";
import { fbm } from "./noise";
import type { Sunlight } from "./sunlight";

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * Paint the sandstone once into an offscreen canvas: grainy noise, wavy
 * sediment layers, cracks, lichen and loose pebbles. It never changes, so the
 * per-frame cost is a single drawImage.
 */
export function bakeRock(seed = WORLD_SEED): HTMLCanvasElement {
  const w = WORLD_W * RENDER_SCALE;
  const h = WORLD_H * RENDER_SCALE;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const deep = [168, 108, 62];
  const mid = [204, 145, 88];
  const pale = [228, 184, 128];

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = px / RENDER_SCALE;
      const y = py / RENDER_SCALE;
      const broad = fbm(x / 90, y / 90, seed, 4);
      const warp = fbm(x / 60, y / 60, seed + 7, 3);
      // Sediment strata: gently waving horizontal layers.
      const strata = 0.5 + 0.5 * Math.sin(y * 0.11 + warp * 7 + x * 0.012);
      const grain = fbm(x / 2.2, y / 2.2, seed + 13, 2);
      let t = clamp(broad * 0.9 + strata * 0.22 - 0.2, 0, 1);
      let c = t < 0.5 ? mix(deep, mid, t * 2) : mix(mid, pale, (t - 0.5) * 2);
      const g = (grain - 0.5) * 26;
      c = c.map((v) => v + g);
      // Speckles of darker mineral.
      if (grain > 0.82) c = c.map((v) => v * 0.86);
      const i = (py * w + px) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.scale(RENDER_SCALE, RENDER_SCALE);

  const rng = new Rng(seed ^ 0xc0ffee);
  drawCracks(ctx, rng);
  drawLichen(ctx, rng);
  drawPebbles(ctx, rng);
  return canvas;
}

function drawCracks(ctx: CanvasRenderingContext2D, rng: Rng): void {
  const crack = (x: number, y: number, angle: number, len: number, width: number, depth: number) => {
    const pts: [number, number][] = [[x, y]];
    for (let s = 0; s < len; s += 3) {
      angle += rng.range(-0.45, 0.45);
      x += Math.cos(angle) * 3;
      y += Math.sin(angle) * 3;
      pts.push([x, y]);
      if (depth < 2 && rng.chance(0.05)) crack(x, y, angle + rng.sign() * rng.range(0.5, 1.2), len * 0.4, width * 0.6, depth + 1);
    }
    // Light lip on one side, dark gap on the other: reads as a groove.
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [color, off, lw] of [
      ["rgba(250, 214, 160, 0.45)", 0.6, width + 0.5],
      ["rgba(74, 42, 20, 0.75)", 0, width],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach(([px, py], k) => (k ? ctx.lineTo(px + off, py + off) : ctx.moveTo(px + off, py + off)));
      ctx.stroke();
    }
  };
  for (let i = 0; i < 7; i++) crack(rng.range(0, WORLD_W), rng.range(0, WORLD_H), rng.range(0, TAU), rng.range(40, 140), rng.range(0.6, 1.3), 0);
}

function drawLichen(ctx: CanvasRenderingContext2D, rng: Rng): void {
  const colors = ["rgba(196, 204, 150, 0.8)", "rgba(222, 160, 70, 0.75)", "rgba(170, 186, 160, 0.7)"];
  for (let i = 0; i < 14; i++) {
    const cx = rng.range(0, WORLD_W);
    const cy = rng.range(0, WORLD_H);
    const color = colors[rng.int(0, colors.length)];
    const size = rng.range(3, 11);
    for (let k = 0; k < 26; k++) {
      const a = rng.range(0, TAU);
      const r = Math.sqrt(rng.next()) * size;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rng.range(0.6, 1.9), 0, TAU);
      ctx.fill();
    }
  }
}

function drawPebbles(ctx: CanvasRenderingContext2D, rng: Rng): void {
  for (let i = 0; i < 40; i++) {
    const x = rng.range(0, WORLD_W);
    const y = rng.range(0, WORLD_H);
    const r = rng.range(0.8, 2.8);
    const tone = rng.range(0.7, 1.15);
    ctx.fillStyle = "rgba(70, 40, 18, 0.35)";
    ctx.beginPath();
    ctx.ellipse(x + 0.7, y + 0.9, r, r * 0.8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgb(${190 * tone}, ${140 * tone}, ${96 * tone})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.8, rng.range(0, TAU), 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 236, 200, 0.5)";
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, TAU);
    ctx.fill();
  }
}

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
    this.canvas.width = WORLD_W;
    this.canvas.height = WORLD_H;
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
    c.clearRect(0, 0, WORLD_W, WORLD_H);
    c.fillStyle = `rgba(54, 32, 42, ${shade})`;
    c.fillRect(0, 0, WORLD_W, WORLD_H);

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
    target.drawImage(this.canvas, 0, 0, WORLD_W, WORLD_H);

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
