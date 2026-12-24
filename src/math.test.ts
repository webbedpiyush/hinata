import { describe, expect, it } from "vitest";
import { Rng, angleDelta, approach, clamp, normalize, perp, vec } from "./math";

describe("angleDelta", () => {
  it("takes the short way around the circle", () => {
    expect(angleDelta(3.0, -3.0)).toBeCloseTo(2 * Math.PI - 6, 6);
    expect(angleDelta(-3.0, 3.0)).toBeCloseTo(6 - 2 * Math.PI, 6);
    expect(angleDelta(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 6);
  });
});

describe("approach", () => {
  it("is frame-rate independent", () => {
    let a = 0;
    for (let i = 0; i < 120; i++) a = approach(a, 10, 2, 1 / 120);
    let b = 0;
    for (let i = 0; i < 30; i++) b = approach(b, 10, 2, 1 / 30);
    expect(a).toBeCloseTo(b, 6);
    expect(a).toBeCloseTo(10 * (1 - Math.exp(-2)), 6);
  });
});

describe("vectors", () => {
  it("normalizes and handles zero", () => {
    const n = normalize(vec(3, 4));
    expect(n.x).toBeCloseTo(0.6);
    expect(n.y).toBeCloseTo(0.8);
    expect(normalize(vec(0, 0))).toEqual({ x: 0, y: 0 });
  });

  it("perp rotates by 90 degrees", () => {
    expect(perp(vec(1, 0))).toEqual({ x: -0, y: 1 });
  });

  it("clamps", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
  });
});

describe("Rng", () => {
  it("is deterministic per seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it("stays inside [0, 1)", () => {
    const r = new Rng(7);
    for (let i = 0; i < 10_000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("respects weights roughly", () => {
    const r = new Rng(99);
    let hits = 0;
    for (let i = 0; i < 10_000; i++) if (r.weighted({ a: 3, b: 1 }) === "a") hits++;
    expect(hits / 10_000).toBeGreaterThan(0.7);
    expect(hits / 10_000).toBeLessThan(0.8);
  });
});
