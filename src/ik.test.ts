import { describe, expect, it } from "vitest";
import { clampReach, solveTwoBone } from "./ik";
import { distance, vec } from "./math";

describe("solveTwoBone", () => {
  it("keeps both bone lengths", () => {
    const root = vec(0, 0);
    const foot = vec(6, 2);
    const knee = solveTwoBone(root, foot, 4, 4, vec(0, 1));
    expect(distance(root, knee)).toBeCloseTo(4, 4);
    expect(distance(knee, foot)).toBeCloseTo(4, 4);
  });

  it("bends toward the requested side", () => {
    const up = solveTwoBone(vec(0, 0), vec(6, 0), 4, 4, vec(0, -1));
    const down = solveTwoBone(vec(0, 0), vec(6, 0), 4, 4, vec(0, 1));
    expect(up.y).toBeLessThan(0);
    expect(down.y).toBeGreaterThan(0);
  });

  it("straightens when the foot is out of reach", () => {
    const knee = solveTwoBone(vec(0, 0), vec(20, 0), 4, 4, vec(0, 1));
    expect(knee.x).toBeCloseTo(4, 2);
    expect(Math.abs(knee.y)).toBeLessThan(0.1);
  });
});

describe("clampReach", () => {
  it("pulls distant feet in", () => {
    const f = clampReach(vec(0, 0), vec(10, 0), 8);
    expect(f.x).toBeCloseTo(8);
  });
  it("leaves reachable feet alone", () => {
    expect(clampReach(vec(0, 0), vec(3, 4), 8)).toEqual({ x: 3, y: 4 });
  });
});
