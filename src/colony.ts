import { STATES, chooseNextState, enterState, findSunnySpot } from "./behavior";
import { INITIAL_GECKOS, MAX_GECKOS, MIN_GECKOS, world, WORLD_SEED } from "./config";
import { type Gecko, PIVOT_NODE, createGecko } from "./gecko";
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
import { resolveCollisions } from "./collision";
import { type Fly, MAX_FLIES, createFly, scareFly, updateFly } from "./flies";
import { updateLegs } from "./legs";
import { Sunlight } from "./sunlight";

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type ColonyEvent = { kind: "catch" | "miss"; at: Vec2 };

const EDGE_MARGIN = 30;
/** How far a gecko can spot a fly. */
const SIGHT = 120;
/** Spine nodes that feel for neighbours: a point ahead of the snout (-1), snout, shoulders, hips. */
const SENSE_NODES = [-1, 0, 4, 9];

/** All geckos on the rock, plus the shared world they live in. */
export class Colony {
  geckos: Gecko[] = [];
  flies: Fly[] = [];
  /** Things that happened this step, for the renderer's effects. Cleared by the caller. */
  events: ColonyEvent[] = [];
  private flyId = 0;
  sunlight = new Sunlight(WORLD_SEED ^ 0x5a5a);
  time = 0;
  /** 0 = midday, 1 = night. Eases toward `nightTarget`. */
  night = 0;
  nightTarget = 0;
  /** The part of the world the visitor can actually see. */
  bounds: Bounds = { x0: 0, y0: 0, x1: world.w, y1: world.h };
  private spawnRng = new Rng(WORLD_SEED);
  private nextId = 0;

  constructor(count = INITIAL_GECKOS) {
    this.reset(count);
  }

  reset(count = this.geckos.length || INITIAL_GECKOS): void {
    this.spawnRng = new Rng(WORLD_SEED);
    this.geckos = [];
    this.flies = [];
    this.events = [];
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
    const padX = Math.min(60, (b.x1 - b.x0) / 4);
    const padY = Math.min(45, (b.y1 - b.y0) / 4);
    for (let attempt = 0; attempt < 12; attempt++) {
      const p = vec(r.range(b.x0 + padX, b.x1 - padX), r.range(b.y0 + padY, b.y1 - padY));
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

  /** How occupied a spot is by geckos other than `self`: 0 = free, 1+ = taken. */
  crowding(p: Vec2, self: Gecko): number {
    let c = 0;
    for (const o of this.geckos) {
      if (o === self) continue;
      const d = distance(p, o.spine.nodes[PIVOT_NODE]);
      c += Math.max(0, 1 - d / (o.length * 1.1));
    }
    return c;
  }

  /** Release a fly at a point. The oldest fly leaves if there are too many. */
  addFly(at: Vec2): Fly {
    if (this.flies.length >= MAX_FLIES) this.flies.shift();
    const f = createFly(this.flyId++, Math.floor(this.spawnRng.range(1, 2 ** 31)), at);
    this.flies.push(f);
    return f;
  }

  private fly(id: number | null): Fly | undefined {
    return id === null ? undefined : this.flies.find((f) => f.id === id && !f.eaten && !f.leaving);
  }

  /**
   * The world changed shape (window resized or phone rotated). Move every
   * gecko and fly to the same relative place on the new rock, keeping bodies
   * intact, and lay the sunlight out again.
   */
  relayout(oldW: number, oldH: number): void {
    const sx = world.w / oldW;
    const sy = world.h / oldH;
    for (const g of this.geckos) {
      const c = g.spine.nodes[PIVOT_NODE];
      const dx = c.x * sx - c.x;
      const dy = c.y * sy - c.y;
      g.pos.x += dx;
      g.pos.y += dy;
      for (const n of g.spine.nodes) {
        n.x += dx;
        n.y += dy;
      }
      for (const leg of g.legs) {
        leg.foot.x += dx;
        leg.foot.y += dy;
      }
      g.goal = null;
    }
    for (const f of this.flies) {
      f.pos = vec(f.pos.x * sx, f.pos.y * sy);
      f.home = vec(f.home.x * sx, f.home.y * sy);
    }
    this.sunlight = new Sunlight(WORLD_SEED ^ 0x5a5a);
    this.bounds = { x0: 0, y0: 0, x1: world.w, y1: world.h };
  }

  /** The gecko whose body is under `point`, if any. */
  geckoAt(point: Vec2, slop = 0): Gecko | undefined {
    for (const g of [...this.geckos].reverse()) {
      for (let i = 0; i < 16; i++) if (distance(g.spine.nodes[i], point) < g.width * 1.8 + slop) return g;
    }
    return undefined;
  }

  /** Poke one gecko: it bolts away from the finger immediately. */
  poke(g: Gecko, from: Vec2): void {
    g.threat = vec(from.x, from.y);
    g.prey = null;
    g.reactDelay = 0;
  }

  /** Startle every gecko away from `point`. Closer geckos react sooner. */
  startle(point: Vec2): void {
    for (const g of this.geckos) {
      const d = distance(g.pos, point);
      g.threat = vec(point.x, point.y);
      g.prey = null;
      g.reactDelay = g.rng.range(0, 0.12) + (d / 400) * (1.3 - g.reactivity);
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.night = approach(this.night, this.nightTarget, 0.7, dt);
    this.flies = this.flies.filter((f) => !f.eaten && updateFly(f, dt));
    for (const g of this.geckos) this.think(g, dt);
    for (const g of this.geckos) this.move(g, dt);
    // Bodies are solid: undo any overlap the steering could not prevent.
    resolveCollisions(this.geckos);
    for (const g of this.geckos) updateLegs(g, dt);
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

    if (g.state !== "flee") this.hunt(g, dt);

    if (g.stateTime >= g.stateDuration) {
      if (g.state === "flee") g.threat = null;
      if (g.prey !== null && this.fly(g.prey)) {
        // Hunting rhythm: creep, freeze, creep, freeze...
        enterState(g, g.state === "stalk" ? "freeze" : "stalk");
        if (g.state === "freeze") g.stateDuration = g.rng.range(0.25, 0.8);
        this.animateIdle(g, dt);
        return;
      }
      const next = chooseNextState(g, this.sunAt(g.pos), this.night);
      enterState(g, next);
      if (next === "stroll") {
        // In shade, walk toward somewhere warmer; in sun (or at night), just wander.
        const cold = this.sunAt(g.pos) < 0.55 && this.night < 0.5;
        g.goal = cold ? findSunnySpot(g.rng, g.pos, this.sunAt, this.bounds, (p) => this.crowding(p, g)) : null;
      }
    }

    this.animateIdle(g, dt);
  }

  /** Notice flies, stalk them, and strike when close enough. */
  private hunt(g: Gecko, dt: number): void {
    g.fullness = Math.max(0, g.fullness - dt);
    let prey = this.fly(g.prey);
    if (g.prey !== null && !prey) {
      g.prey = null;
      if (g.state === "stalk" || g.state === "lunge") enterState(g, "freeze");
    }

    if (!prey && g.fullness <= 0) {
      // Look for the closest fly in sight.
      let best: Fly | undefined;
      let bestD = SIGHT;
      for (const f of this.flies) {
        if (f.eaten || f.leaving) continue;
        const d = distance(f.pos, g.pos);
        if (d < bestD) {
          best = f;
          bestD = d;
        }
      }
      if (!best) {
        g.noticeTimer = -1;
        return;
      }
      if (g.noticeTimer < 0) g.noticeTimer = g.rng.range(0.15, 0.9) * (1.3 - g.reactivity);
      g.noticeTimer -= dt;
      if (g.noticeTimer > 0) return;
      g.noticeTimer = -1;
      g.prey = best.id;
      prey = best;
      g.goal = null;
      enterState(g, "freeze");
      g.stateDuration = g.rng.range(0.2, 0.5);
    }
    if (!prey) return;

    // Lock the head on target.
    const toPrey = Math.atan2(prey.pos.y - g.pos.y, prey.pos.x - g.pos.x);
    g.headYawTarget = clamp(angleDelta(g.heading, toPrey), -0.7, 0.7);
    const d = distance(g.pos, prey.pos);
    const strike = g.length * (prey.landed ? 0.42 : 0.3);
    const facing = Math.abs(angleDelta(g.heading, toPrey)) < 0.5;

    if (g.state !== "lunge" && d < strike && facing) {
      enterState(g, "lunge");
      g.tongue = 1e-3;
    }

    if (g.state === "lunge" && d < g.length * 0.16) {
      const caught = g.rng.chance(prey.landed ? 0.9 : 0.55);
      if (caught) {
        prey.eaten = true;
        g.fullness = g.rng.range(6, 12);
        this.events.push({ kind: "catch", at: vec(prey.pos.x, prey.pos.y) });
        g.tongueTimer = 0.35;
      } else {
        scareFly(prey, g.pos);
        this.events.push({ kind: "miss", at: vec(prey.pos.x, prey.pos.y) });
      }
      g.prey = null;
      enterState(g, "freeze");
      g.stateDuration = g.rng.range(0.6, 1.4);
    }
  }

  /** Head turns, blinks, tongue flicks and the lazy tail curl. */
  private animateIdle(g: Gecko, dt: number): void {
    const still = !STATES[g.state].moving;

    const hunting = g.prey !== null;
    g.tailTwitch = approach(g.tailTwitch, hunting ? 1 : 0, hunting ? 3 : 1.5, dt);
    if (hunting) {
      // Head target is set by hunt().
    } else if (g.state === "look" || (g.state === "bask" && g.rng.chance(dt * 0.25))) {
      if (g.rng.chance(dt * (g.state === "look" ? 1.6 : 1))) g.headYawTarget = g.rng.range(-0.65, 0.65);
    } else if (!still) {
      g.headYawTarget = 0;
    }
    // Geckos move their heads in small snaps rather than slow pans.
    g.headYaw = approach(g.headYaw, g.headYawTarget, g.state === "look" || hunting ? 16 : 7, dt);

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
    if (g.tongueTimer <= 0 && (still || hunting)) {
      g.tongue = 1e-3;
      g.tongueTimer = g.rng.range(3, 9);
    }
  }

  // --- Locomotion -------------------------------------------------------

  private targetSpeed(g: Gecko): number {
    switch (g.state) {
      case "stroll":
        return g.strollSpeed * (1 + this.night * 0.25);
      case "dart":
        return g.dartSpeed;
      case "flee":
        return g.dartSpeed * 1.12;
      case "stalk": {
        // Creep closer, slowing right down near striking distance.
        const prey = this.fly(g.prey);
        const near = prey ? clamp(distance(prey.pos, g.pos) / (g.length * 1.5), 0.25, 1) : 1;
        return g.strollSpeed * 0.55 * near;
      }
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

    // Personal space: keep head, shoulders and hips off other geckos' bodies,
    // and feel ahead of the snout so a gecko turns before it bumps into one.
    const radius = g.width * 4.2;
    const ahead = add(g.pos, scale(fwd, g.width * 4));
    let push = vec();
    for (const o of this.geckos) {
      if (o === g) continue;
      if (distance(o.pos, g.pos) > o.length + g.length + radius) continue;
      for (const mine of SENSE_NODES) {
        const me = mine < 0 ? ahead : g.spine.nodes[mine];
        const weight = mine <= 0 ? 1 : 0.6;
        for (let i = 0; i < o.spine.nodes.length; i += 2) {
          const d = distance(me, o.spine.nodes[i]);
          if (d > 0 && d < radius) push = add(push, scale(normalize(sub(me, o.spine.nodes[i])), weight * ((radius - d) / radius)));
        }
      }
    }
    s = add(s, scale(push, 3.6));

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

    const prey = this.fly(g.prey);
    if (prey && (g.state === "stalk" || g.state === "lunge")) {
      s = add(s, scale(normalize(sub(prey.pos, g.pos)), g.state === "lunge" ? 8 : 3));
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
    const turn = g.angularVelocity * dt;
    g.heading += turn;
    // At low speed a lizard turns by shuffling its feet, rotating its whole
    // body about the torso. Swing the snout around that pivot so the spine
    // does not fold back on itself.
    const shuffle = 1 - clamp(g.speed / g.strollSpeed, 0, 1);
    if (shuffle > 0 && turn !== 0) {
      const c = g.spine.nodes[PIVOT_NODE];
      const a = turn * shuffle;
      const dx = g.pos.x - c.x;
      const dy = g.pos.y - c.y;
      g.pos.x = c.x + dx * Math.cos(a) - dy * Math.sin(a);
      g.pos.y = c.y + dx * Math.sin(a) + dy * Math.cos(a);
    }

    g.speed = approach(g.speed, target, spec.speedRate, dt);

    // The walking gait swings the body from side to side. The snout follows a
    // gentle S-curve and the spine turns that into a travelling body wave.
    const stride = g.length * 0.42;
    g.gaitPhase = (g.gaitPhase + ((g.speed * dt) / stride) * TAU) % TAU;
    const sway = Math.sin(g.gaitPhase) * clamp(g.speed / g.strollSpeed, 0, 1) * 0.24;
    const dir = g.heading + sway;

    g.pos.x += Math.cos(dir) * g.speed * dt;
    g.pos.y += Math.sin(dir) * g.speed * dt;
    g.pos.x = clamp(g.pos.x, 2, world.w - 2);
    g.pos.y = clamp(g.pos.y, 2, world.h - 2);

    g.spine.update(g.pos, dir);
  }
}
