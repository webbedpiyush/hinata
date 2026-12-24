import { describe, expect, it } from "vitest";
import { Colony } from "./colony";
import { distance } from "./math";

describe("legs", () => {
  it("never lifts both legs of a girdle at once (except to recover)", () => {
    const c = new Colony(3);
    let violations = 0;
    let frames = 0;
    for (let i = 0; i < 120 * 30; i++) {
      c.update(1 / 120);
      for (const g of c.geckos) {
        frames++;
        if (g.legs[0].stepping && g.legs[1].stepping) violations++;
        if (g.legs[2].stepping && g.legs[3].stepping) violations++;
      }
    }
    expect(violations / frames).toBeLessThan(0.02);
  });

  it("keeps feet within reach of their shoulders and hips", () => {
    const c = new Colony(4);
    for (let i = 0; i < 120 * 30; i++) {
      c.update(1 / 120);
      for (const g of c.geckos)
        for (const leg of g.legs) expect(distance(leg.root, leg.foot)).toBeLessThanOrEqual((leg.upper + leg.lower) * 1.03);
    }
  });

  it("plants feet when standing still", () => {
    const c = new Colony(1);
    const g = c.geckos[0];
    // First state is bask (still). Let feet settle, then they must not move.
    for (let i = 0; i < 60; i++) c.update(1 / 120);
    const before = g.legs.map((l) => ({ ...l.foot }));
    for (let i = 0; i < 30; i++) c.update(1 / 120);
    if (g.state === "bask") g.legs.forEach((l, i) => expect(distance(l.foot, before[i])).toBeLessThan(0.5));
  });
});
