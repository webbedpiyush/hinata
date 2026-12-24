import { HEAD_END, SHOULDER_NODE, SPINE_NODES, type Gecko } from "./gecko";
import { type Vec2, clamp, lerp, vec } from "./math";

/**
 * Half-width of the body at each spine node, as a multiple of `gecko.width`.
 * Wide rounded head, a short neck, a plump torso and a long tapering tail.
 */
const PROFILE_KEYS: [number, number][] = [
  [0, 0.62],
  [1, 0.98],
  [2, 1.08],
  [3, 0.96],
  [4, 0.7],
  [5, 0.86],
  [7, 1.08],
  [9, 1.0],
  [10, 0.82],
  [11, 0.8],
  [14, 0.66],
  [18, 0.44],
  [21, 0.24],
  [SPINE_NODES - 1, 0.1],
];

export const PROFILE: number[] = Array.from({ length: SPINE_NODES }, (_, i) => {
  for (let k = 1; k < PROFILE_KEYS.length; k++) {
    const [i0, w0] = PROFILE_KEYS[k - 1];
    const [i1, w1] = PROFILE_KEYS[k];
    if (i <= i1) return lerp(w0, w1, (i - i0) / (i1 - i0));
  }
  return PROFILE_KEYS[PROFILE_KEYS.length - 1][1];
});

/** Scratch space reused every frame so drawing does not allocate per node. */
const display: Vec2[] = Array.from({ length: SPINE_NODES }, () => vec());
const left: Vec2[] = Array.from({ length: SPINE_NODES }, () => vec());
const right: Vec2[] = Array.from({ length: SPINE_NODES }, () => vec());

const rotateAround = (p: Vec2, c: Vec2, a: number, out: Vec2) => {
  const s = Math.sin(a);
  const co = Math.cos(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  out.x = c.x + dx * co - dy * s;
  out.y = c.y + dx * s + dy * co;
};

/**
 * Build the pose we draw: the simulated spine plus purely visual motion — the
 * head turning on the neck, the lazy curl of a resting tail and the twitch of
 * a hunting tail tip.
 */
function buildDisplaySpine(g: Gecko, time: number): void {
  const n = g.spine.nodes;
  for (let i = 0; i < SPINE_NODES; i++) {
    display[i].x = n[i].x;
    display[i].y = n[i].y;
  }
  // Head yaw: swing the head nodes around the neck.
  const neck = n[SHOULDER_NODE];
  for (let i = 0; i <= HEAD_END; i++) rotateAround(n[i], neck, g.headYaw, display[i]);

  // Tail curl/twitch: bend each tail joint a little, accumulating to the tip.
  const tailStart = 11;
  let bend = 0;
  for (let i = tailStart + 1; i < SPINE_NODES; i++) {
    const r = (i - tailStart) / (SPINE_NODES - 1 - tailStart);
    bend += g.tailCurl * 0.09 * r;
    bend += g.tailTwitch * Math.sin(time * 26 + i) * 0.12 * r * r;
    // Rotate the rest of the tail around the previous node.
    for (let j = i; j < SPINE_NODES; j++) rotateAround(display[j], display[i - 1], bend * 0.25, display[j]);
  }
}

function buildOutline(g: Gecko): void {
  for (let i = 0; i < SPINE_NODES; i++) {
    const a = display[Math.max(0, i - 1)];
    const b = display[Math.min(SPINE_NODES - 1, i + 1)];
    let fx = a.x - b.x;
    let fy = a.y - b.y;
    const len = Math.hypot(fx, fy) || 1;
    fx /= len;
    fy /= len;
    const w = g.width * PROFILE[i];
    // Left = perp(forward) = (-fy, fx).
    left[i].x = display[i].x - fy * w;
    left[i].y = display[i].y + fx * w;
    right[i].x = display[i].x + fy * w;
    right[i].y = display[i].y - fx * w;
  }
}

function traceBody(ctx: CanvasRenderingContext2D, g: Gecko, dx = 0, dy = 0): void {
  ctx.beginPath();
  // Rounded snout.
  const f = forward(0);
  const snout = display[0];
  const w0 = g.width * PROFILE[0];
  ctx.moveTo(right[0].x + dx, right[0].y + dy);
  ctx.quadraticCurveTo(snout.x + f.x * w0 * 1.6 + dx, snout.y + f.y * w0 * 1.6 + dy, left[0].x + dx, left[0].y + dy);
  smoothThrough(ctx, left, dx, dy);
  const tip = display[SPINE_NODES - 1];
  ctx.lineTo(tip.x + dx, tip.y + dy);
  smoothThrough(ctx, [...right].reverse(), dx, dy);
  ctx.closePath();
}

function smoothThrough(ctx: CanvasRenderingContext2D, pts: Vec2[], dx: number, dy: number): void {
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x + dx, pts[i].y + dy, mx + dx, my + dy);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x + dx, last.y + dy);
}

function forward(i: number): Vec2 {
  const a = display[Math.max(0, i - 1)];
  const b = display[Math.min(SPINE_NODES - 1, i + 1)];
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const len = Math.hypot(dx, dy) || 1;
  return vec(dx / len, dy / len);
}

/** Body-space (u along, v across) → world position on the drawn pose. */
function bodyPoint(g: Gecko, u: number, v: number): Vec2 {
  const fi = clamp(u, 0, 1) * (SPINE_NODES - 1);
  const i = Math.floor(fi);
  const j = Math.min(SPINE_NODES - 1, i + 1);
  const t = fi - i;
  const cx = lerp(display[i].x, display[j].x, t);
  const cy = lerp(display[i].y, display[j].y, t);
  const f = forward(i);
  const w = g.width * lerp(PROFILE[i], PROFILE[j], t);
  return vec(cx - f.y * w * v, cy + f.x * w * v);
}

function drawLegs(ctx: CanvasRenderingContext2D, g: Gecko, shadow: boolean): void {
  const p = g.look.palette;
  const thick = g.width * 0.55;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const leg of g.legs) {
    const sx = shadow ? 1.6 + leg.lift * 1.5 : 0;
    const sy = shadow ? 2.2 + leg.lift * 1.5 : 0;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(leg.root.x + sx, leg.root.y + sy);
      ctx.lineTo(leg.knee.x + sx, leg.knee.y + sy);
      ctx.lineTo(leg.foot.x + sx, leg.foot.y + sy);
    };
    const toes = (color: string, width: number, pad: boolean) => {
      const curl = 1 - leg.lift * 0.45;
      const len = g.width * 0.72 * curl;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      for (let k = 0; k < 5; k++) {
        const a = leg.toeAngle + (k - 2) * 0.42 * curl;
        const tx = leg.foot.x + sx + Math.cos(a) * len;
        const ty = leg.foot.y + sy + Math.sin(a) * len;
        ctx.beginPath();
        ctx.moveTo(leg.foot.x + sx, leg.foot.y + sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        if (pad) {
          // Gecko toe pads: little round discs at the tips.
          ctx.beginPath();
          ctx.arc(tx, ty, g.width * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    if (shadow) {
      ctx.strokeStyle = SHADOW;
      ctx.lineWidth = thick;
      path();
      ctx.stroke();
      toes(SHADOW, thick * 0.4, false);
      continue;
    }
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = thick + 1;
    path();
    ctx.stroke();
    toes(p.outline, thick * 0.4 + 0.9, true);
    ctx.strokeStyle = p.base;
    ctx.lineWidth = thick;
    path();
    ctx.stroke();
    toes(p.toe, thick * 0.4, false);
  }
}

const SHADOW = "rgba(52, 28, 10, 0.32)";

export function drawGeckoShadow(ctx: CanvasRenderingContext2D, g: Gecko, time: number): void {
  buildDisplaySpine(g, time);
  buildOutline(g);
  drawLegs(ctx, g, true);
  ctx.fillStyle = SHADOW;
  traceBody(ctx, g, 1.6, 2.2);
  ctx.fill();
}

export function drawGecko(ctx: CanvasRenderingContext2D, g: Gecko, time: number): void {
  const p = g.look.palette;
  buildDisplaySpine(g, time);
  buildOutline(g);

  drawLegs(ctx, g, false);

  // Body silhouette.
  traceBody(ctx, g);
  ctx.fillStyle = p.base;
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Rounded back: a lighter band down the spine, nudged toward the light.
  ctx.fillStyle = p.light;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  for (let i = 1; i < SPINE_NODES - 2; i++) {
    const q = bodyPoint(g, i / (SPINE_NODES - 1), 0.18);
    ctx.moveTo(q.x + g.width * 0.45 * PROFILE[i], q.y);
    ctx.arc(q.x, q.y, g.width * 0.45 * PROFILE[i], 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.globalAlpha = 1;

  // Markings ride along in body space, so they bend with the spine.
  ctx.fillStyle = p.mark;
  for (const s of g.look.spots) {
    const q = bodyPoint(g, s.u, s.v);
    ctx.beginPath();
    ctx.arc(q.x, q.y, s.r * g.width, 0, Math.PI * 2);
    ctx.fill();
  }
  if (g.look.bands.length) {
    ctx.strokeStyle = p.mark;
    for (const u of g.look.bands) {
      const a = bodyPoint(g, u, -1.3);
      const b = bodyPoint(g, u + 0.012, 0);
      const c = bodyPoint(g, u, 1.3);
      ctx.lineWidth = g.width * 0.42 * (1.1 - u * 0.6);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
      ctx.stroke();
    }
  }
  if (g.look.crests) {
    ctx.strokeStyle = p.mark;
    ctx.lineWidth = 0.7;
    ctx.setLineDash([1.6, 1.2]);
    for (const side of [-0.72, 0.72]) {
      ctx.beginPath();
      for (let u = 0.05; u < 0.5; u += 0.02) {
        const q = bodyPoint(g, u, side);
        if (u === 0.05) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.restore();

  traceBody(ctx, g);
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  drawFace(ctx, g);
}

function drawFace(ctx: CanvasRenderingContext2D, g: Gecko): void {
  const p = g.look.palette;
  const f = forward(1);

  // Tongue: a quick pink flick out of the snout.
  if (g.tongue > 0) {
    const out = Math.sin(Math.PI * g.tongue) * g.length * 0.11;
    const s = display[0];
    const base = vec(s.x + f.x * g.width * 0.7, s.y + f.y * g.width * 0.7);
    ctx.strokeStyle = "#e0697c";
    ctx.lineWidth = g.width * 0.32;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(base.x + f.x * out, base.y + f.y * out);
    ctx.stroke();
  }

  // Eyes bulge out on the sides of the head.
  const open = g.blink > 0 ? Math.abs(Math.cos(Math.PI * g.blink)) : 1;
  const r = g.width * 0.42;
  const eyes: Vec2[] = [];
  eyeCache.set(g, { eyes, open, r });
  for (const side of [-1, 1]) {
    const e = bodyPoint(g, 1.6 / (SPINE_NODES - 1), side * 0.78);
    eyes.push(e);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(Math.atan2(f.y, f.x));
    ctx.scale(1, Math.max(0.15, open));
    ctx.fillStyle = p.outline;
    ctx.beginPath();
    ctx.arc(0, 0, r + 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.eye;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    // Vertical slit pupil, across the head's long axis.
    ctx.fillStyle = "#120c08";
    ctx.fillRect(-r * 0.18, -r * 0.8, r * 0.36, r * 1.6);
    ctx.restore();
  }
}

const eyeCache = new WeakMap<Gecko, { eyes: Vec2[]; open: number; r: number }>();

/** Night-time eyeshine: gecko eyes catch the moonlight. Call after drawGecko. */
export function drawEyeShine(ctx: CanvasRenderingContext2D, g: Gecko, strength: number): void {
  const c = eyeCache.get(g);
  if (!c || strength <= 0.01) return;
  for (const e of c.eyes) {
    const rad = c.r * 1.9;
    const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, rad);
    grad.addColorStop(0, `rgba(255, 236, 150, ${0.75 * strength * c.open})`);
    grad.addColorStop(1, "rgba(255, 236, 150, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(e.x - rad, e.y - rad, rad * 2, rad * 2);
  }
}

export function drawGeckoDebug(ctx: CanvasRenderingContext2D, g: Gecko): void {
  ctx.fillStyle = "#ffffff";
  for (const n of g.spine.nodes) ctx.fillRect(n.x - 0.5, n.y - 0.5, 1, 1);
  for (const leg of g.legs) {
    ctx.fillStyle = leg.stepping ? "#ff4d4d" : "#4dff88";
    ctx.fillRect(leg.foot.x - 0.75, leg.foot.y - 0.75, 1.5, 1.5);
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "5px monospace";
  ctx.fillText(g.state, g.pos.x + 4, g.pos.y - 4);
}
