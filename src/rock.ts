import { RENDER_SCALE, WORLD_SEED, world } from "./config";
import { type Vec2, Rng, TAU, clamp, smoothstep } from "./math";
import { fbm } from "./noise";

/**
 * The sandstone the geckos live on, painted once into an offscreen canvas.
 *
 * 1. A height map (three octave bands of noise plus soft ledges) is lit from
 *    the top-left, so bumps and hollows read as relief.
 * 2. Colour comes from the same height: wind-blown sand settles in the low
 *    spots, iron streaks the strata red, and weathering darkens patches.
 * 3. Detail is drawn on top: cracks with moss and grass, lichen rosettes,
 *    stones, fallen leaves and twigs, and a soft vignette.
 *
 * Nothing here changes per frame, so drawing the rock costs one drawImage.
 */
export function bakeRock(seed = WORLD_SEED): HTMLCanvasElement {
  const w = world.w * RENDER_SCALE;
  const h = world.h * RENDER_SCALE;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  paintStone(ctx, w, h, seed);

  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  const rng = new Rng(seed ^ 0xc0ffee);
  // Keep the same density of detail whatever the size of the rock.
  const area = (world.w * world.h) / (480 * 270);
  const cracks = drawCracks(ctx, rng, Math.round(6 * area));
  drawCrackLife(ctx, rng, cracks);
  drawLichen(ctx, rng, Math.round(11 * area));
  drawStones(ctx, rng, Math.round(26 * area), Math.round(5 * area));
  drawTwigs(ctx, rng, Math.round(4 * area));
  drawLeaves(ctx, rng, Math.round(13 * area));
  drawVignette(ctx);
  return canvas;
}

// --- Stone ------------------------------------------------------------------

type RGB = [number, number, number];

const SAND: RGB = [234, 192, 138];
const STONE_DEEP: RGB = [176, 112, 66];
const STONE_MID: RGB = [205, 142, 86];
const STONE_PALE: RGB = [226, 176, 118];
const IRON: RGB = [170, 84, 48];
const VARNISH: RGB = [120, 78, 50];

const mixRGB = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function paintStone(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  // Height map at buffer resolution.
  const height = new Float32Array(w * h);
  const sand = new Float32Array(w * h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = px / RENDER_SCALE;
      const y = py / RENDER_SCALE;
      const broad = fbm(x / 85, y / 85, seed, 4);
      const bumps = fbm(x / 16, y / 16, seed + 31, 3);
      const grain = fbm(x / 2.4, y / 2.4, seed + 13, 2);
      const v = broad * 0.7 + bumps * 0.25 + grain * 0.05;
      height[py * w + px] = v;
      // Wind-blown sand collects in the deepest hollows.
      sand[py * w + px] = smoothstep(0.36, 0.3, broad * 0.8 + bumps * 0.25);
    }
  }

  const img = ctx.createImageData(w, h);
  const data = img.data;
  // Light from the top-left, a little above the surface.
  const lx = -0.55;
  const ly = -0.65;
  const lz = 0.52;
  const relief = 20 * RENDER_SCALE;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = py * w + px;
      const x = px / RENDER_SCALE;
      const y = py / RENDER_SCALE;
      const hL = height[i - (px > 0 ? 1 : 0)];
      const hR = height[i + (px < w - 1 ? 1 : 0)];
      const hU = height[i - (py > 0 ? w : 0)];
      const hD = height[i + (py < h - 1 ? w : 0)];
      // Surface normal from the height slope; Lambert shading against the light.
      let nx = (hL - hR) * relief;
      let ny = (hU - hD) * relief;
      const inv = 1 / Math.hypot(nx, ny, 1);
      nx *= inv;
      ny *= inv;
      const nz = inv;
      const lambert = clamp(nx * lx + ny * ly + nz * lz, 0, 1);
      // Keep the relief gentle: the geckos, not the rock, are the subject.
      const shade = 0.84 + lambert * 0.3;

      const hv = height[i];
      let c = hv < 0.5 ? mixRGB(STONE_DEEP, STONE_MID, clamp(hv * 2, 0, 1)) : mixRGB(STONE_MID, STONE_PALE, clamp((hv - 0.5) * 2.4, 0, 1));
      // Iron-rich layers streak the stone red.
      const streak = Math.sin(y * 0.09 + fbm(x / 50, y / 50, seed + 3, 2) * 9);
      c = mixRGB(c, IRON, smoothstep(0.75, 0.98, streak) * 0.16);
      // Dark weathering ("desert varnish") on exposed high ground.
      c = mixRGB(c, VARNISH, smoothstep(0.64, 0.8, fbm(x / 30, y / 30, seed + 19, 3)) * 0.22);
      // Sand in the hollows: paler, flatter, finely speckled.
      const s = sand[i];
      if (s > 0) {
        const speck = fbm(x * 1.6, y * 1.6, seed + 41, 1);
        c = mixRGB(c, mixRGB(SAND, STONE_PALE, speck * 0.6), s * 0.6);
      }
      // Fine grain and the odd dark mineral fleck.
      const g = fbm(x / 1.3, y / 1.3, seed + 57, 1);
      const grain = (g - 0.5) * 14 * (1 - s * 0.5);
      const fleck = g > 0.9 ? 0.86 : 1;
      const k = (s > 0 ? shade * (1 - s) + (0.94 + lambert * 0.12) * s : shade) * fleck;

      const o = i * 4;
      data[o] = c[0] * k + grain;
      data[o + 1] = c[1] * k + grain;
      data[o + 2] = c[2] * k + grain;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// --- Cracks -----------------------------------------------------------------

function drawCracks(ctx: CanvasRenderingContext2D, rng: Rng, count: number): Vec2[][] {
  const all: Vec2[][] = [];
  const crack = (x: number, y: number, angle: number, len: number, width: number, depth: number) => {
    const pts: Vec2[] = [{ x, y }];
    for (let s = 0; s < len; s += 2.5) {
      angle += rng.range(-0.38, 0.38);
      x += Math.cos(angle) * 2.5;
      y += Math.sin(angle) * 2.5;
      pts.push({ x, y });
      if (depth < 2 && rng.chance(0.045)) crack(x, y, angle + rng.sign() * rng.range(0.5, 1.2), len * 0.4, width * 0.6, depth + 1);
    }
    all.push(pts);
    const path = (dx: number, dy: number) => {
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x + dx, p.y + dy) : ctx.moveTo(p.x + dx, p.y + dy)));
    };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // A groove: a soft shadowed trough, a lit lower-right lip, then the dark gap.
    ctx.strokeStyle = "rgba(60, 30, 14, 0.18)";
    ctx.lineWidth = width + 2.4;
    path(0, 0);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 226, 178, 0.5)";
    ctx.lineWidth = width * 0.7 + 0.5;
    path(0.55, 0.65);
    ctx.stroke();
    ctx.strokeStyle = "rgba(58, 28, 12, 0.85)";
    ctx.lineWidth = width;
    path(0, 0);
    ctx.stroke();
  };
  for (let i = 0; i < count; i++) crack(rng.range(0, world.w), rng.range(0, world.h), rng.range(0, TAU), rng.range(50, 150), rng.range(0.7, 1.5), 0);
  return all;
}

/** Moss and little grass tufts take hold where cracks hold moisture. */
function drawCrackLife(ctx: CanvasRenderingContext2D, rng: Rng, cracks: Vec2[][]): void {
  const moss = ["#5f7a2e", "#718c36", "#4e6a28", "#87a045"];
  for (const pts of cracks) {
    if (pts.length < 8) continue;
    // A couple of mossy stretches per crack.
    for (let m = 0; m < 2; m++) {
      if (!rng.chance(0.45)) continue;
      const start = rng.int(0, pts.length - 6);
      const len = rng.int(2, 6);
      for (let k = start; k < Math.min(pts.length, start + len); k++) {
        for (let d = 0; d < 4; d++) {
          const p = pts[k];
          const x = p.x + rng.range(-1.6, 1.6);
          const y = p.y + rng.range(-1.6, 1.6);
          ctx.fillStyle = "rgba(40, 30, 10, 0.25)";
          ctx.beginPath();
          ctx.arc(x + 0.4, y + 0.5, rng.range(0.6, 1.2), 0, TAU);
          ctx.fill();
          ctx.fillStyle = moss[rng.int(0, moss.length)];
          ctx.beginPath();
          ctx.arc(x, y, rng.range(0.5, 1.1), 0, TAU);
          ctx.fill();
        }
      }
    }
    // A grass tuft now and then.
    if (rng.chance(0.4)) {
      const p = pts[rng.int(2, pts.length - 2)];
      drawTuft(ctx, rng, p.x, p.y);
    }
  }
}

function drawTuft(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number): void {
  const blades = rng.int(6, 11);
  const greens = ["#6f8f34", "#86a33e", "#5b7a2b", "#9bb04f", "#a7a157"];
  ctx.lineCap = "round";
  for (let pass = 0; pass < 2; pass++) {
    const r = new Rng(Math.floor(x * 131 + y * 71));
    for (let b = 0; b < blades; b++) {
      const a = -Math.PI / 2 + r.range(-1.2, 1.2);
      const len = r.range(5, 11);
      const bend = r.range(-2.5, 2.5);
      const tx = x + Math.cos(a) * len;
      const ty = y + Math.sin(a) * len;
      const off = pass === 0 ? 1.4 : 0;
      ctx.strokeStyle = pass === 0 ? "rgba(50, 28, 10, 0.25)" : greens[r.int(0, greens.length)];
      ctx.lineWidth = r.range(0.6, 1);
      ctx.beginPath();
      ctx.moveTo(x + off, y + off);
      ctx.quadraticCurveTo(x + (tx - x) / 2 + bend + off, y + (ty - y) / 2 + off, tx + off, ty + off * 1.3);
      ctx.stroke();
    }
  }
}

// --- Lichen -----------------------------------------------------------------

/** Crustose lichen: flat rosettes with lobed edges, a paler rim and tiny fruiting dots. */
function drawLichen(ctx: CanvasRenderingContext2D, rng: Rng, count: number): void {
  const kinds = [
    { body: "rgba(196, 204, 168, 0.6)", rim: "rgba(226, 230, 204, 0.65)", dot: "rgba(110, 106, 74, 0.7)" },
    { body: "rgba(222, 150, 58, 0.6)", rim: "rgba(240, 186, 92, 0.65)", dot: "rgba(176, 86, 31, 0.7)" },
    { body: "rgba(204, 196, 92, 0.55)", rim: "rgba(226, 220, 130, 0.6)", dot: "rgba(124, 110, 42, 0.7)" },
  ];
  for (let i = 0; i < count; i++) {
    const kind = kinds[rng.int(0, kinds.length)];
    const cx = rng.range(0, world.w);
    const cy = rng.range(0, world.h);
    // Lichen spreads in clusters of a few rosettes.
    const n = rng.int(1, 4);
    for (let k = 0; k < n; k++) {
      const x = cx + rng.range(-8, 8);
      const y = cy + rng.range(-8, 8);
      const r = rng.range(2.5, 7.5);
      const lobes = rng.int(7, 13);
      const phase = rng.range(0, TAU);
      const outline = (scale: number) => {
        ctx.beginPath();
        for (let s = 0; s <= 48; s++) {
          const a = (s / 48) * TAU;
          const rr = r * scale * (1 + 0.13 * Math.sin(a * lobes + phase) + 0.06 * Math.sin(a * 3 + phase * 2));
          const px = x + Math.cos(a) * rr;
          const py = y + Math.sin(a) * rr;
          if (s) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        ctx.closePath();
      };
      ctx.fillStyle = kind.rim;
      outline(1);
      ctx.fill();
      ctx.fillStyle = kind.body;
      outline(0.78);
      ctx.fill();
      ctx.fillStyle = kind.dot;
      for (let d = 0; d < r * 1.4; d++) {
        const a = rng.range(0, TAU);
        const rr = Math.sqrt(rng.next()) * r * 0.6;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, rng.range(0.25, 0.5), 0, TAU);
        ctx.fill();
      }
    }
  }
}

// --- Stones -----------------------------------------------------------------

function drawStones(ctx: CanvasRenderingContext2D, rng: Rng, pebbles: number, stones: number): void {
  const one = (x: number, y: number, r: number) => {
    const rot = rng.range(0, TAU);
    const squash = rng.range(0.65, 0.95);
    const tone = rng.range(0.75, 1.1);
    const warm = rng.chance(0.3);
    const base = warm ? [196, 128, 82] : [178, 150, 120];
    // Cast shadow down and to the right, away from the light.
    ctx.fillStyle = "rgba(64, 32, 12, 0.35)";
    ctx.beginPath();
    ctx.ellipse(x + r * 0.35, y + r * 0.45, r * 1.05, r * squash * 1.05, rot, 0, TAU);
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, `rgb(${Math.min(255, base[0] * tone * 1.25)}, ${Math.min(255, base[1] * tone * 1.25)}, ${Math.min(255, base[2] * tone * 1.25)})`);
    g.addColorStop(1, `rgb(${base[0] * tone * 0.62}, ${base[1] * tone * 0.62}, ${base[2] * tone * 0.62})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * squash, rot, 0, TAU);
    ctx.fill();
  };
  for (let i = 0; i < pebbles; i++) one(rng.range(0, world.w), rng.range(0, world.h), rng.range(0.7, 2.2));
  for (let i = 0; i < stones; i++) {
    // Bigger stones come with a little scatter of grit around them.
    const x = rng.range(0, world.w);
    const y = rng.range(0, world.h);
    for (let k = 0; k < 5; k++) one(x + rng.range(-9, 9), y + rng.range(-7, 7), rng.range(0.5, 1.2));
    one(x, y, rng.range(3.2, 6));
  }
}

// --- Leaves and twigs ---------------------------------------------------------

function drawLeaves(ctx: CanvasRenderingContext2D, rng: Rng, count: number): void {
  const colors = ["#b7762f", "#9a5b27", "#c9973f", "#8d7d38", "#a8452a", "#d0a656"];
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, world.w);
    const y = rng.range(0, world.h);
    const len = rng.range(9, 15);
    const wid = len * rng.range(0.28, 0.45);
    const rot = rng.range(0, TAU);
    const curl = rng.range(-0.35, 0.35);
    const color = colors[rng.int(0, colors.length)];
    const shape = (dx: number, dy: number) => {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.quadraticCurveTo(-len * 0.05, -wid * (1 + curl), len / 2, 0);
      ctx.quadraticCurveTo(-len * 0.05, wid * (1 - curl), -len / 2, 0);
      ctx.closePath();
    };
    // Dry leaves curl, so they sit a little above the rock: offset shadow.
    shape(1.2, 1.5);
    ctx.fillStyle = "rgba(60, 30, 12, 0.3)";
    ctx.fill();
    ctx.restore();

    shape(0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(70, 36, 14, 0.55)";
    ctx.lineWidth = 0.35;
    ctx.stroke();
    // Midrib, veins and the stalk.
    ctx.beginPath();
    ctx.moveTo(-len / 2 - 1.6, 0.3);
    ctx.lineTo(len / 2 - 0.6, 0);
    for (let v = -0.25; v <= 0.25; v += 0.125) {
      const vx = v * len;
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + len * 0.12, -wid * 0.55);
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + len * 0.12, wid * 0.55);
    }
    ctx.strokeStyle = "rgba(80, 42, 16, 0.5)";
    ctx.lineWidth = 0.3;
    ctx.stroke();
    // A dry, light edge on the sunward side.
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.quadraticCurveTo(-len * 0.05, -wid * (1 + curl), len / 2, 0);
    ctx.strokeStyle = "rgba(255, 228, 170, 0.35)";
    ctx.lineWidth = 0.4;
    ctx.stroke();
    ctx.restore();
  }
}

function drawTwigs(ctx: CanvasRenderingContext2D, rng: Rng, count: number): void {
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    let x = rng.range(0, world.w);
    let y = rng.range(0, world.h);
    let a = rng.range(0, TAU);
    const segs: [number, number, number, number, number][] = [];
    const len = rng.range(18, 34);
    let width = rng.range(0.9, 1.3);
    for (let s = 0; s < len; s += 3) {
      const nx = x + Math.cos(a) * 3;
      const ny = y + Math.sin(a) * 3;
      segs.push([x, y, nx, ny, width]);
      if (rng.chance(0.18)) {
        const b = a + rng.sign() * rng.range(0.5, 0.9);
        segs.push([nx, ny, nx + Math.cos(b) * rng.range(3, 6), ny + Math.sin(b) * rng.range(3, 6), width * 0.6]);
      }
      x = nx;
      y = ny;
      a += rng.range(-0.18, 0.18);
      width *= 0.96;
    }
    for (const [pass, color, off] of [
      [0, "rgba(50, 26, 10, 0.3)", 1.2],
      [1, "#6b4426", 0],
      [2, "rgba(214, 170, 120, 0.45)", -0.25],
    ] as const) {
      ctx.strokeStyle = color;
      for (const [x0, y0, x1, y1, wd] of segs) {
        ctx.lineWidth = pass === 2 ? wd * 0.35 : wd;
        ctx.beginPath();
        ctx.moveTo(x0 + off, y0 + off);
        ctx.lineTo(x1 + off, y1 + off);
        ctx.stroke();
      }
    }
  }
}

function drawVignette(ctx: CanvasRenderingContext2D): void {
  const cx = world.w / 2;
  const cy = world.h / 2;
  const r = Math.hypot(cx, cy);
  const g = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r * 1.05);
  g.addColorStop(0, "rgba(40, 18, 6, 0)");
  g.addColorStop(1, "rgba(40, 18, 6, 0.38)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, world.w, world.h);
}
