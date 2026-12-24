import { type Vec2, clamp, dot, vec } from "./math";

/**
 * Two-bone inverse kinematics. Given a hip (or shoulder) `root`, a foot
 * position and two bone lengths, returns the knee (or elbow) position.
 *
 * Two knee positions solve the triangle; `bendToward` picks the one that
 * points the joint the way the animal's limb actually folds.
 */
export function solveTwoBone(root: Vec2, foot: Vec2, upper: number, lower: number, bendToward: Vec2): Vec2 {
  const dx = foot.x - root.x;
  const dy = foot.y - root.y;
  const rawDist = Math.hypot(dx, dy);
  const reach = upper + lower;
  const d = clamp(rawDist, Math.abs(upper - lower) + 1e-4, reach - 1e-4);
  const ux = rawDist > 1e-6 ? dx / rawDist : 1;
  const uy = rawDist > 1e-6 ? dy / rawDist : 0;

  // Law of cosines gives the angle between the upper bone and the root→foot line.
  const cosA = clamp((upper * upper + d * d - lower * lower) / (2 * upper * d), -1, 1);
  const a = Math.acos(cosA);
  const c = Math.cos(a);
  const s = Math.sin(a);

  const k1 = vec(root.x + (ux * c - uy * s) * upper, root.y + (ux * s + uy * c) * upper);
  const k2 = vec(root.x + (ux * c + uy * s) * upper, root.y + (-ux * s + uy * c) * upper);
  const score = (k: Vec2) => dot(vec(k.x - root.x, k.y - root.y), bendToward);
  return score(k1) >= score(k2) ? k1 : k2;
}

/** Pull `foot` back toward `root` so it is never farther than `reach`. */
export function clampReach(root: Vec2, foot: Vec2, reach: number): Vec2 {
  const dx = foot.x - root.x;
  const dy = foot.y - root.y;
  const d = Math.hypot(dx, dy);
  if (d <= reach || d === 0) return foot;
  return vec(root.x + (dx / d) * reach, root.y + (dy / d) * reach);
}
