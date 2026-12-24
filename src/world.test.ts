import { afterEach, describe, expect, it } from "vitest";
import { Colony } from "./colony";
import { fitWorld, world } from "./config";
import { distance } from "./math";

afterEach(() => Object.assign(world, { w: 480, h: 270 }));

describe("fitWorld", () => {
  it("keeps the classic 480 × 270 rock on a 16:9 desktop", () => {
    expect(fitWorld(1440, 810)).toEqual({ w: 480, h: 270 });
  });

  it("gives an upright phone a tall rock with the screen's shape", () => {
    const w = fitWorld(390, 844);
    expect(w.h).toBeGreaterThan(w.w);
    expect(w.h / w.w).toBeCloseTo(844 / 390, 1);
    expect(w.w).toBeGreaterThanOrEqual(210);
  });

  it("caps extreme aspect ratios", () => {
    const w = fitWorld(3000, 400);
    expect(w.w / w.h).toBeLessThanOrEqual(2.4 + 1e-9);
  });
});

describe("relayout", () => {
  it("moves geckos into the reshaped world without bending their bodies", () => {
    const c = new Colony(5);
    for (let i = 0; i < 240; i++) c.update(1 / 120);
    const spacings = c.geckos.map((g) => distance(g.spine.nodes[3], g.spine.nodes[4]));
    const old = { ...world };
    Object.assign(world, { w: 242, h: 523 });
    c.relayout(old.w, old.h);
    c.geckos.forEach((g, k) => {
      expect(g.pos.x).toBeLessThan(world.w + 40);
      expect(g.pos.y).toBeLessThan(world.h);
      expect(distance(g.spine.nodes[3], g.spine.nodes[4])).toBeCloseTo(spacings[k], 6);
    });
    for (let i = 0; i < 120 * 10; i++) c.update(1 / 120);
    for (const g of c.geckos) {
      expect(g.pos.x).toBeLessThanOrEqual(world.w);
      expect(g.pos.y).toBeLessThanOrEqual(world.h);
    }
  });
});
