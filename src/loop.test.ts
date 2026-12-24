import { describe, expect, it } from "vitest";
import { planSteps } from "./loop";

describe("planSteps", () => {
  const dt = 1 / 120;

  it("runs two steps for a 60 Hz frame", () => {
    const p = planSteps(0, 1 / 60 + 1e-9, dt);
    expect(p.steps).toBe(2);
  });

  it("carries leftover time to the next frame", () => {
    const p = planSteps(0, dt * 1.5, dt);
    expect(p.steps).toBe(1);
    expect(p.accumulator).toBeCloseTo(dt * 0.5);
    expect(p.alpha).toBeCloseTo(0.5);
  });

  it("caps very long frames", () => {
    const p = planSteps(0, 5, dt, 0.1);
    expect(p.steps).toBe(12);
  });

  it("ignores negative frame times", () => {
    expect(planSteps(0, -1, dt).steps).toBe(0);
  });
});
