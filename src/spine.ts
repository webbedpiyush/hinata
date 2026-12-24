import { type Vec2, angleDelta, fromAngle, lerp, vec } from "./math";

export interface SpineOptions {
  /** Number of nodes from the snout (0) to the tail tip (count - 1). */
  count: number;
  /** Distance from snout to tail tip, in world pixels. */
  length: number;
  /**
   * How strongly node i snaps to its constrained position each update (0..1).
   * 1 = rigid; lower values let the node lag behind and give follow-through.
   */
  stiffness: (i: number) => number;
  /** Largest allowed bend at node i, in radians, relative to the segment in front. */
  maxBend: (i: number) => number;
}

/**
 * A chain of points that follows its first node. Each node keeps a fixed
 * distance from the node in front of it (a distance constraint) and may not
 * fold more sharply than `maxBend` (an angle constraint). Together these make
 * a body that bends smoothly through turns instead of pivoting like a stick.
 */
export class Spine {
  readonly nodes: Vec2[];
  readonly spacing: number;

  constructor(
    head: Vec2,
    heading: number,
    readonly options: SpineOptions,
  ) {
    this.spacing = options.length / (options.count - 1);
    const back = fromAngle(heading + Math.PI, this.spacing);
    this.nodes = Array.from({ length: options.count }, (_, i) => vec(head.x + back.x * i, head.y + back.y * i));
  }

  get head(): Vec2 {
    return this.nodes[0];
  }

  /** Move the snout to `head` and drag the rest of the body after it. */
  update(head: Vec2, heading: number): void {
    const n = this.nodes;
    n[0].x = head.x;
    n[0].y = head.y;

    // Direction of the previous segment, pointing toward the tail.
    let prevAngle = heading + Math.PI;

    for (let i = 1; i < n.length; i++) {
      const a = n[i - 1];
      const b = n[i];
      let angle = Math.atan2(b.y - a.y, b.x - a.x);
      if (!Number.isFinite(angle) || (b.x === a.x && b.y === a.y)) angle = prevAngle;

      const bend = angleDelta(prevAngle, angle);
      const limit = this.options.maxBend(i);
      if (bend > limit) angle = prevAngle + limit;
      else if (bend < -limit) angle = prevAngle - limit;

      const tx = a.x + Math.cos(angle) * this.spacing;
      const ty = a.y + Math.sin(angle) * this.spacing;
      const k = this.options.stiffness(i);
      b.x = lerp(b.x, tx, k);
      b.y = lerp(b.y, ty, k);

      prevAngle = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }

  /** Unit direction of the body at node i, pointing toward the snout. */
  forwardAt(i: number): Vec2 {
    const n = this.nodes;
    const a = n[Math.max(0, i - 1)];
    const b = n[Math.min(n.length - 1, i + 1)];
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const len = Math.hypot(dx, dy) || 1;
    return vec(dx / len, dy / len);
  }

  /** Heading angle of the body at node i. */
  angleAt(i: number): number {
    const f = this.forwardAt(i);
    return Math.atan2(f.y, f.x);
  }

  /** Move every node (used to place a gecko without dragging its body). */
  teleport(head: Vec2, heading: number): void {
    const back = fromAngle(heading + Math.PI, this.spacing);
    this.nodes.forEach((p, i) => {
      p.x = head.x + back.x * i;
      p.y = head.y + back.y * i;
    });
  }
}
