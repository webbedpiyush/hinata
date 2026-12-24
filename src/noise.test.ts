import { describe, expect, it } from "vitest";
import { fbm, valueNoise } from "./noise";

describe("noise", () => {
  it("is deterministic and bounded", () => {
    for (let i = 0; i < 500; i++) {
      const x = i * 0.37;
      const y = i * 0.11;
      const v = fbm(x, y, 3);
      expect(v).toBe(fbm(x, y, 3));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("is continuous", () => {
    expect(Math.abs(valueNoise(1.5, 2.5, 1) - valueNoise(1.501, 2.5, 1))).toBeLessThan(0.01);
  });
});
