import { describe, expect, it } from "vitest";
import { angleDelta, distance, vec } from "./math";
import { Spine } from "./spine";

const rigid = () =>
  new Spine(vec(100, 100), 0, {
    count: 12,
    length: 22,
    stiffness: () => 1,
    maxBend: () => 0.3,
  });

describe("Spine", () => {
  it("lays out a straight body behind the head", () => {
    const s = rigid();
    expect(s.nodes[0]).toEqual({ x: 100, y: 100 });
    expect(s.nodes[11].x).toBeCloseTo(78);
    expect(s.nodes[11].y).toBeCloseTo(100);
  });

  it("keeps segment lengths when rigid", () => {
    const s = rigid();
    for (let t = 0; t < 200; t++) {
      const h = t * 0.05;
      s.update(vec(100 + Math.cos(h) * 40, 100 + Math.sin(h) * 40), h + Math.PI / 2);
    }
    for (let i = 1; i < s.nodes.length; i++) {
      expect(distance(s.nodes[i], s.nodes[i - 1])).toBeCloseTo(s.spacing, 5);
    }
  });

  it("never bends a joint past its limit", () => {
    const s = rigid();
    // Yank the head sideways hard.
    s.update(vec(90, 120), Math.PI / 2);
    s.update(vec(70, 130), Math.PI);
    for (let i = 2; i < s.nodes.length; i++) {
      const a0 = Math.atan2(s.nodes[i - 1].y - s.nodes[i - 2].y, s.nodes[i - 1].x - s.nodes[i - 2].x);
      const a1 = Math.atan2(s.nodes[i].y - s.nodes[i - 1].y, s.nodes[i].x - s.nodes[i - 1].x);
      expect(Math.abs(angleDelta(a0, a1))).toBeLessThanOrEqual(0.3 + 1e-6);
    }
  });

  it("lets soft nodes lag behind", () => {
    const soft = new Spine(vec(0, 0), 0, { count: 5, length: 8, stiffness: () => 0.2, maxBend: () => 1 });
    soft.update(vec(10, 0), 0);
    // The soft tail has not caught up to its rest distance yet.
    expect(distance(soft.nodes[4], soft.nodes[0])).toBeGreaterThan(8);
  });
});
