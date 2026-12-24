import { describe, expect, it } from "vitest";
import { Colony } from "./colony";
import { WORLD_H, WORLD_W } from "./config";

const run = (c: Colony, seconds: number) => {
  for (let i = 0; i < seconds * 120; i++) c.update(1 / 120);
};

describe("Colony", () => {
  it("is deterministic", () => {
    const a = new Colony(5);
    const b = new Colony(5);
    run(a, 20);
    run(b, 20);
    expect(a.geckos.map((g) => g.pos)).toEqual(b.geckos.map((g) => g.pos));
  });

  it("keeps geckos on the rock", () => {
    const c = new Colony(8);
    run(c, 90);
    for (const g of c.geckos) {
      expect(g.pos.x).toBeGreaterThanOrEqual(0);
      expect(g.pos.x).toBeLessThanOrEqual(WORLD_W);
      expect(g.pos.y).toBeGreaterThanOrEqual(0);
      expect(g.pos.y).toBeLessThanOrEqual(WORLD_H);
    }
  });

  it("visits several behaviour states", () => {
    const c = new Colony(6);
    const seen = new Set<string>();
    for (let i = 0; i < 120 * 60; i++) {
      c.update(1 / 120);
      for (const g of c.geckos) seen.add(g.state);
    }
    for (const s of ["bask", "stroll", "dart", "freeze", "look"]) expect(seen).toContain(s);
  });

  it("makes geckos flee when startled", () => {
    const c = new Colony(4);
    run(c, 1);
    c.startle({ x: WORLD_W / 2, y: WORLD_H / 2 });
    run(c, 0.6);
    expect(c.geckos.some((g) => g.state === "flee" || g.state === "freeze")).toBe(true);
  });
});

describe("hunting", () => {
  it("geckos notice, stalk and eventually eat a fly that lands nearby", () => {
    const c = new Colony(4);
    run(c, 1);
    const g = c.geckos[0];
    let caught = false;
    for (let attempt = 0; attempt < 6 && !caught; attempt++) {
      const f = c.addFly({ x: g.pos.x + Math.cos(g.heading) * 30, y: g.pos.y + Math.sin(g.heading) * 30 });
      f.landed = true;
      f.timer = 1e9;
      for (let i = 0; i < 120 * 12 && !caught; i++) {
        c.update(1 / 120);
        caught = c.events.some((e) => e.kind === "catch");
        c.events.length = 0;
      }
    }
    expect(caught).toBe(true);
  });
});

describe("night", () => {
  it("geckos are more active after dark", () => {
    const moving = (night: number) => {
      const c = new Colony(8);
      c.nightTarget = c.night = night;
      let movingFrames = 0;
      for (let i = 0; i < 120 * 60; i++) {
        c.update(1 / 120);
        for (const g of c.geckos) if (g.speed > 3) movingFrames++;
      }
      return movingFrames;
    };
    expect(moving(1)).toBeGreaterThan(moving(0));
  });
});

describe("bodies are solid", () => {
  it("geckos never end a step lying on top of each other", async () => {
    const { deepestBodyOverlap } = await import("./collision");
    const c = new Colony(16);
    let worst = 0;
    for (let i = 0; i < 120 * 90; i++) {
      c.update(1 / 120);
      if (i % 2400 === 0) c.addFly({ x: WORLD_W / 2, y: WORLD_H / 2 });
      if (i > 120 && i % 10 === 0) worst = Math.max(worst, deepestBodyOverlap(c.geckos));
    }
    // Allow a sliver for the soft, lagging tail tip.
    expect(worst).toBeLessThan(0.5);
  }, 30_000);

  it("pushes apart two geckos spawned on the same spot", async () => {
    const { deepestBodyOverlap } = await import("./collision");
    const c = new Colony(2);
    const [a, b] = c.geckos;
    b.spine.teleport(a.pos, a.heading);
    b.pos = { ...a.pos };
    b.heading = a.heading;
    run(c, 1);
    expect(deepestBodyOverlap(c.geckos)).toBeLessThan(0.5);
  });
});
