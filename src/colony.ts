import { STATES, chooseNextState, enterState, findSunnySpot } from "./behavior";
import { INITIAL_GECKOS, MAX_GECKOS, MIN_GECKOS, WORLD_H, WORLD_SEED, WORLD_W } from "./config";
import { type Gecko, createGecko } from "./gecko";
import {
  type Vec2,
  Rng,
  TAU,
  add,
  angleDelta,
  approach,
  clamp,
  distance,
  fromAngle,
  normalize,
  scale,
  sub,
  vec,
} from "./math";
import { updateLegs } from "./legs";
import { Sunlight } from "./sunlight";

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const EDGE_MARGIN = 30;
/** Spine nodes that feel for neighbours: snout, shoulders, hips. */
const SENSE_NODES = [0, 4, 9];

/** All geckos on the rock, plus the shared world they live in. */
export class Colony {
  geckos: Gecko[] = [];
  readonly sunlight = new Sunlight(WORLD_SEED ^ 0x5a5a);
  time = 0;
  /** The part of the world the visitor can actually see. */
  bounds: Bounds = { x0: 0, y0: 0, x1: WORLD_W, y1: WORLD_H };
  private spawnRng = new Rng(WORLD_SEED);
  private nextId = 0;

  constructor(count = INITIAL_GECKOS) {
    this.reset(count);
  }

  reset(count = this.geckos.length || INITIAL_GECKOS): void {
    this.spawnRng = new Rng(WORLD_SEED);
    this.geckos = [];
    this.nextId = 0;
    this.time = 0;
    for (let i = 0; i < count; i++) this.addGecko();
  }

  addGecko(): Gecko | null {
    if (this.geckos.length >= MAX_GECKOS) return null;
    const r = this.spawnRng;
    const b = this.bounds;
    // Try a few spots and keep the one farthest from everyone else.
    let pos = vec();
    let best = -1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const p = vec(r.range(b.x0 + 60, b.x1 - 60), r.range(b.y0 + 45, b.y1 - 45));
      const room = Math.min(Infinity, ...this.geckos.map((o) => distance(o.spine.nodes[6], p)));
      if (room > best) {
        best = room;
        pos = p;
      }
      if (room > 80) break;
    }
    const g = createGecko(this.nextId++, Math.floor(r.range(1, 2 ** 31)), pos, r.range(0, TAU));
    this.geckos.push(g);
    return g;
  }

  removeGecko(): void {
    if (this.geckos.length > MIN_GECKOS) this.geckos.pop();
  }

  sunAt = (p: Vec2): number => this.sunlight.at(p, this.time);

  /** Startle every gecko away from `point`. Closer geckos react sooner. */
  startle(point: Vec2): void {
    for (const g of this.geckos) {
      const d = distance(g.pos, point);
      g.threat = vec(point.x, point.y);
      g.reactDelay = g.rng.range(0, 0.12) + (d / 400) * (1.3 - g.reactivity);
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (const g of this.geckos) this.think(g, dt);
    for (const g of this.geckos) this.move(g, dt);
  }

  // --- Behaviour --------------------------------------------------------

  private think(g: Gecko, dt: number): void {
    g.stateTime += dt;

    if (g.threat) {
      g.reactDelay -= dt;
      if (g.reactDelay <= 0) {
        const away = Math.atan2(g.pos.y - g.threat.y, g.pos.x - g.threat.x);
        g.heading += angleDelta(g.heading, away) * 0.6;
        g.goal = null;
        enterState(g, "flee");
        g.threat = g.state === "flee" ? g.threat : null;
        g.reactDelay = Infinity;
      }
    }

    if (g.stateTime >= g.stateDuration) {
      if (g.state === "flee") g.threat = null;
      const next = chooseNextState(g, this.sunAt(g.pos));
      enterState(g, next);
      if (next === "stroll") {
        // In shade, walk toward somewhere warmer; in sun, just wander.
        g.goal = this.sunAt(g.pos) < 0.55 ? findSunnySpot(g.rng, g.pos, this.sunAt, this.bounds) : null;
      }
    }

    this.animateIdle(g, dt);
  }

  /** Head turns, blinks, tongue flicks and the lazy tail curl. */
  private animateIdle(g: Gecko, dt: number): void {
    const still = !STATES[g.state].moving;

    if (g.state === "look" || (g.state === "bask" && g.rng.chance(dt * 0.25))) {
      if (g.rng.chance(dt * (g.state === "look" ? 1.6 : 1))) g.headYawTarget = g.rng.range(-0.65, 0.65);
    } else if (!still) {
      g.headYawTarget = 0;
    }
    // Geckos move their heads in small snaps rather than slow pans.
    g.headYaw = approach(g.headYaw, g.headYawTarget, g.state === "look" ? 16 : 7, dt);

    g.tailCurl = approach(g.tailCurl, still ? g.tailCurlTarget : 0, still ? 0.7 : 4, dt);

    g.blinkTimer -= dt;
    if (g.blink > 0) g.blink = Math.min(1, g.blink + dt / 0.18);
    if (g.blink >= 1) g.blink = 0;
    if (g.blinkTimer <= 0) {
      g.blink = 1e-3;
      g.blinkTimer = g.rng.range(2.5, 7);
    }

    g.tongueTimer -= dt;
    if (g.tongue > 0) g.tongue = Math.min(1, g.tongue + dt / 0.28);
    if (g.tongue >= 1) g.tongue = 0;
    if (g.tongueTimer <= 0 && still) {
      g.tongue = 1e-3;
      g.tongueTimer = g.rng.range(3, 9);
    }
  }

  // --- Locomotion -------------------------------------------------------

  private targetSpeed(g: Gecko): number {
    switch (g.state) {
      case "stroll":
        return g.strollSpeed;
      case "dart":
        return g.dartSpeed;
      case "flee":
        return g.dartSpeed * 1.12;
      case "stalk":
        return g.strollSpeed * 0.45;
      case "lunge":
        return g.dartSpeed * 1.2;
      default:
        return 0;
    }
  }

  private steering(g: Gecko): Vec2 {
    const fwd = fromAngle(g.heading);
    const t = this.time;
    const wanderTurn = 0.7 * Math.sin(0.31 * t + g.wanderSeed) + 0.45 * Math.sin(0.127 * t + 1.7 * g.wanderSeed);
    let s = add(scale(fwd, 1), scale(fromAngle(g.heading + wanderTurn), 0.7));

    // Personal space: keep head, shoulders and hips off other geckos' bodies.
    const radius = g.width * 3.6;
    let push = vec();
    for (const o of this.geckos) {
      if (o === g) continue;
      if (distance(o.pos, g.pos) > o.length + g.length + radius) continue;
      for (const mine of SENSE_NODES) {
        const me = g.spine.nodes[mine];
        const weight = mine === 0 ? 1 : 0.6;
        for (let i = 0; i < o.spine.nodes.length; i += 2) {
          const d = distance(me, o.spine.nodes[i]);
          if (d > 0 && d < radius) push = add(push, scale(normalize(sub(me, o.spine.nodes[i])), weight * ((radius - d) / radius)));
        }
      }
    }
    s = add(s, scale(push, 2.6));

    // Turn back before reaching the edge of the visible rock.
    const b = this.bounds;
    const edge = vec(
      g.pos.x < b.x0 + EDGE_MARGIN ? (b.x0 + EDGE_MARGIN - g.pos.x) / EDGE_MARGIN : g.pos.x > b.x1 - EDGE_MARGIN ? -(g.pos.x - (b.x1 - EDGE_MARGIN)) / EDGE_MARGIN : 0,
      g.pos.y < b.y0 + EDGE_MARGIN ? (b.y0 + EDGE_MARGIN - g.pos.y) / EDGE_MARGIN : g.pos.y > b.y1 - EDGE_MARGIN ? -(g.pos.y - (b.y1 - EDGE_MARGIN)) / EDGE_MARGIN : 0,
    );
    s = add(s, scale(edge, 4.5));

    if (g.goal) {
      const toGoal = sub(g.goal, g.pos);
      const d = Math.hypot(toGoal.x, toGoal.y);
      if (d < 8) g.goal = null;
      else s = add(s, scale(normalize(toGoal), 1.8));
    }

    if (g.state === "flee" && g.threat) {
      s = add(s, scale(normalize(sub(g.pos, g.threat)), 3));
    }

    return normalize(s);
  }

  private move(g: Gecko, dt: number): void {
    const spec = STATES[g.state];
    let target = this.targetSpeed(g);

    if (spec.moving) {
      const s = this.steering(g);
      const desired = Math.atan2(s.y, s.x);
      const err = angleDelta(g.heading, desired);
      // Lizards slow down to make a sharp turn instead of drifting wide.
      target *= clamp(1 - Math.abs(err) / 1.7, 0.3, 1);
      const accel = err * g.turnStrength * spec.turnMultiplier - g.angularVelocity * spec.damping;
      g.angularVelocity = clamp(g.angularVelocity + accel * dt, -spec.maxTurnRate, spec.maxTurnRate);
    } else {
      g.angularVelocity = approach(g.angularVelocity, 0, spec.damping, dt);
    }
    g.heading += g.angularVelocity * dt;

    g.speed = approach(g.speed, target, spec.speedRate, dt);

    // The walking gait swings the body from side to side. The snout follows a
    // gentle S-curve and the spine turns that into a travelling body wave.
    const stride = g.length * 0.42;
    g.gaitPhase = (g.gaitPhase + ((g.speed * dt) / stride) * TAU) % TAU;
    const sway = Math.sin(g.gaitPhase) * clamp(g.speed / g.strollSpeed, 0, 1) * 0.24;
    const dir = g.heading + sway;

    g.pos.x += Math.cos(dir) * g.speed * dt;
    g.pos.y += Math.sin(dir) * g.speed * dt;
    g.pos.x = clamp(g.pos.x, 2, WORLD_W - 2);
    g.pos.y = clamp(g.pos.y, 2, WORLD_H - 2);

    g.spine.update(g.pos, dir);
    updateLegs(g, dt);
  }
}
