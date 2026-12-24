import { HIP_NODE, SHOULDER_NODE, type Gecko } from "./gecko";
import { clampReach, solveTwoBone } from "./ik";
import { type Vec2, add, clamp, distance, lerpVec, normalize, perp, scale, vec } from "./math";

export interface Leg {
  /** +1 = left side of the body, -1 = right side. */
  side: 1 | -1;
  front: boolean;
  node: number;
  upper: number;
  lower: number;

  /** Where the foot is in the world. Planted feet do not move. */
  foot: Vec2;
  stepping: boolean;
  stepFrom: Vec2;
  stepT: number;
  stepDuration: number;
  /** 0 on the ground, 1 at the top of a step. Used for drawing. */
  lift: number;

  // Updated each frame for the renderer.
  root: Vec2;
  knee: Vec2;
  /** Direction the toes fan around. */
  toeAngle: number;
}

/** Legs in order: front-left, front-right, hind-left, hind-right. */
const LAYOUT: { side: 1 | -1; front: boolean }[] = [
  { side: 1, front: true },
  { side: -1, front: true },
  { side: 1, front: false },
  { side: -1, front: false },
];

/** Legs that must be on the ground before leg i may lift (same girdle + same side). */
const BLOCKERS = [
  [1, 2],
  [0, 3],
  [3, 0],
  [2, 1],
];

export function createLegs(g: Gecko): Leg[] {
  const bone = g.length * 0.088;
  return LAYOUT.map(({ side, front }) => {
    const leg: Leg = {
      side,
      front,
      node: front ? SHOULDER_NODE : HIP_NODE,
      upper: bone * (front ? 0.95 : 1.1),
      lower: bone * (front ? 0.95 : 1.05),
      foot: vec(),
      stepping: false,
      stepFrom: vec(),
      stepT: 0,
      stepDuration: 0.1,
      lift: 0,
      root: vec(),
      knee: vec(),
      toeAngle: 0,
    };
    const rest = restPosition(g, leg);
    leg.foot = rest;
    leg.root = attachPoint(g, leg);
    leg.knee = rest;
    return leg;
  });
}

function bodyFrame(g: Gecko, node: number): { fwd: Vec2; left: Vec2 } {
  const fwd = g.spine.forwardAt(node);
  return { fwd, left: perp(fwd) };
}

/** Where the leg joins the body. */
export function attachPoint(g: Gecko, leg: Leg): Vec2 {
  const { left } = bodyFrame(g, leg.node);
  const p = g.spine.nodes[leg.node];
  return add(p, scale(left, leg.side * g.width * 0.75));
}

/** Where the foot would sit if the gecko stood still: out to the side, sprawled. */
export function restPosition(g: Gecko, leg: Leg): Vec2 {
  const { fwd, left } = bodyFrame(g, leg.node);
  const reach = leg.upper + leg.lower;
  const forward = leg.front ? 0.45 : -0.2;
  const outward = leg.front ? 0.78 : 0.82;
  return add(attachPoint(g, leg), add(scale(fwd, forward * reach), scale(left, leg.side * outward * reach)));
}

const easeInOut = (t: number) => t * t * (3 - 2 * t);

export function updateLegs(g: Gecko, dt: number): void {
  const legs = g.legs;
  const velocity = scale(g.spine.forwardAt(1), g.speed);
  const moving = g.speed > 2;

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const rest = restPosition(g, leg);
    const reach = leg.upper + leg.lower;

    if (leg.stepping) {
      leg.stepT = Math.min(1, leg.stepT + dt / leg.stepDuration);
      // Aim ahead of the rest pose so the foot lands where the body is going.
      const lead = moving ? scale(velocity, leg.stepDuration * 0.6) : vec();
      const target = add(rest, lead);
      leg.foot = lerpVec(leg.stepFrom, target, easeInOut(leg.stepT));
      leg.lift = Math.sin(Math.PI * leg.stepT);
      if (leg.stepT >= 1) {
        leg.stepping = false;
        leg.lift = 0;
      }
    } else {
      const error = distance(leg.foot, rest);
      const threshold = moving ? reach * 0.55 : reach * 0.22;
      const blocked = BLOCKERS[i].some((j) => legs[j].stepping);
      const desperate = error > reach * 1.1;
      if (error > threshold && (!blocked || desperate)) {
        leg.stepping = true;
        leg.stepT = 0;
        leg.stepFrom = vec(leg.foot.x, leg.foot.y);
        leg.stepDuration = clamp((reach * 0.9) / Math.max(g.speed, 1), 0.035, 0.13);
      }
    }

    leg.root = attachPoint(g, leg);
    leg.foot = clampReach(leg.root, leg.foot, reach * 1.02);
    const { fwd, left } = bodyFrame(g, leg.node);
    // Lizard elbows point backward and knees point forward, both splayed outward.
    const bend = normalize(add(scale(fwd, leg.front ? -1 : 1), scale(left, leg.side * 0.5)));
    leg.knee = solveTwoBone(leg.root, leg.foot, leg.upper, leg.lower, bend);
    leg.toeAngle = Math.atan2(leg.foot.y - leg.knee.y, leg.foot.x - leg.knee.x);
  }
}
