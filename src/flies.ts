import { WORLD_H, WORLD_W } from "./config";
import { type Vec2, Rng, TAU, approach, clamp, vec } from "./math";

export const MAX_FLIES = 6;

export interface Fly {
  id: number;
  rng: Rng;
  pos: Vec2;
  /** Centre of the loop the fly buzzes around. */
  home: Vec2;
  /** 1 = cruising height, 0 = landed on the rock. */
  altitude: number;
  landed: boolean;
  /** Time until the fly changes its mind (take off / land / move home). */
  timer: number;
  age: number;
  life: number;
  leaving: boolean;
  phase: number;
  wing: number;
  /** Set when a gecko eats it. */
  eaten: boolean;
}

export function createFly(id: number, seed: number, at: Vec2): Fly {
  const rng = new Rng(seed);
  return {
    id,
    rng,
    pos: vec(at.x, at.y),
    home: vec(at.x, at.y),
    altitude: 1,
    landed: false,
    timer: rng.range(1.2, 3),
    age: 0,
    life: rng.range(16, 26),
    leaving: false,
    phase: rng.range(0, TAU),
    wing: 0,
    eaten: false,
  };
}

/** Move one fly. Returns false when it has left the scene. */
export function updateFly(f: Fly, dt: number): boolean {
  f.age += dt;
  f.timer -= dt;
  f.wing += dt * 90;
  if (f.age > f.life && !f.leaving) {
    f.leaving = true;
    f.landed = false;
    const a = f.rng.range(0, TAU);
    f.home = vec(WORLD_W / 2 + Math.cos(a) * WORLD_W, WORLD_H / 2 + Math.sin(a) * WORLD_W);
  }

  if (!f.leaving && f.timer <= 0) {
    if (f.landed || f.rng.chance(0.45)) {
      // Take off and drift to a new spot nearby.
      f.landed = false;
      f.home = vec(clamp(f.home.x + f.rng.range(-50, 50), 20, WORLD_W - 20), clamp(f.home.y + f.rng.range(-40, 40), 20, WORLD_H - 20));
      f.timer = f.rng.range(1.5, 3.5);
    } else {
      f.landed = true;
      f.timer = f.rng.range(1.2, 3.2);
    }
  }

  f.altitude = approach(f.altitude, f.landed ? 0 : 1, f.landed ? 5 : 9, dt);

  if (f.landed) {
    // Walk a tiny bit and rub its legs.
    f.pos.x += Math.sin(f.age * 3 + f.phase) * 0.6 * dt;
    return true;
  }

  // Buzzing: two loops at odd frequencies plus jitter around a home point.
  const t = f.age;
  const target = vec(
    f.home.x + Math.sin(t * 2.3 + f.phase) * 16 + Math.sin(t * 7.1) * 4,
    f.home.y + Math.sin(t * 3.1 + f.phase * 1.7) * 11 + Math.cos(t * 6.3) * 3,
  );
  const rate = f.leaving ? 1.2 : 6;
  f.pos.x = approach(f.pos.x, target.x, rate, dt) + f.rng.range(-0.25, 0.25);
  f.pos.y = approach(f.pos.y, target.y, rate, dt) + f.rng.range(-0.25, 0.25);

  const out = f.pos.x < -30 || f.pos.x > WORLD_W + 30 || f.pos.y < -30 || f.pos.y > WORLD_H + 30;
  return !(f.leaving && out);
}

/** Startle a fly: it takes off and jumps its home point away from `from`. */
export function scareFly(f: Fly, from: Vec2): void {
  const a = Math.atan2(f.pos.y - from.y, f.pos.x - from.x) + f.rng.range(-0.6, 0.6);
  f.landed = false;
  f.home = vec(clamp(f.pos.x + Math.cos(a) * 60, 15, WORLD_W - 15), clamp(f.pos.y + Math.sin(a) * 60, 15, WORLD_H - 15));
  f.timer = f.rng.range(2, 4);
}

export function drawFlyShadow(ctx: CanvasRenderingContext2D, f: Fly): void {
  const lift = 1 + f.altitude * 9;
  ctx.fillStyle = `rgba(52, 28, 10, ${0.35 - f.altitude * 0.18})`;
  ctx.beginPath();
  ctx.ellipse(f.pos.x + lift * 0.7, f.pos.y + lift, 2.2, 1.6, 0, 0, TAU);
  ctx.fill();
}

export function drawFly(ctx: CanvasRenderingContext2D, f: Fly, night = 0): void {
  if (night > 0.5) return drawMoth(ctx, f);
  const { x, y } = f.pos;
  // Wings: blurred when flying, folded when landed.
  const spread = f.landed ? 0.25 : 0.6 + Math.sin(f.wing) * 0.5;
  ctx.fillStyle = f.landed ? "rgba(220, 235, 245, 0.55)" : "rgba(230, 240, 250, 0.35)";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + s * 1.7 * spread, y - 0.5, 2.6, 1.4, s * spread, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#1d1a22";
  ctx.beginPath();
  ctx.ellipse(x, y, 1.4, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#3d5a46";
  ctx.beginPath();
  ctx.ellipse(x, y + 0.6, 0.8, 1.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#b0352f";
  ctx.fillRect(x - 1.3, y - 2.3, 1, 1);
  ctx.fillRect(x + 0.3, y - 2.3, 1, 1);
}

/** After dark the insects are moths: pale, soft, slower wingbeats. */
function drawMoth(ctx: CanvasRenderingContext2D, f: Fly): void {
  const { x, y } = f.pos;
  const flap = f.landed ? 1 : 0.55 + Math.abs(Math.sin(f.wing * 0.35)) * 0.6;
  ctx.fillStyle = "rgba(236, 226, 205, 0.9)";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + s * 2.1 * flap, y - 0.2, 2.4 * flap + 0.4, 1.9, s * 0.35, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#6e5e4c";
  ctx.beginPath();
  ctx.ellipse(x, y, 0.9, 2.1, 0, 0, TAU);
  ctx.fill();
}
