import { Rng } from "./math";

export type Morph = "leopard" | "day" | "tokay" | "crested" | "sand";

export interface Palette {
  base: string;
  light: string;
  outline: string;
  mark: string;
  eye: string;
  toe: string;
}

export const PALETTES: Record<Morph, Palette> = {
  leopard: { base: "#e6b44c", light: "#f6d27a", outline: "#3a2712", mark: "#3b2a1a", eye: "#a7a39a", toe: "#f1c56b" },
  day: { base: "#46b83a", light: "#8fe05a", outline: "#163313", mark: "#d9442c", eye: "#6b3b24", toe: "#62c84a" },
  tokay: { base: "#7f97b3", light: "#aec1d6", outline: "#232c3a", mark: "#ec8a3a", eye: "#d7a53d", toe: "#94abc4" },
  crested: { base: "#b37d48", light: "#d8a86b", outline: "#331f0e", mark: "#f0dba8", eye: "#c49a54", toe: "#c48f58" },
  sand: { base: "#dcc394", light: "#efdcb6", outline: "#4a3720", mark: "#8a6238", eye: "#8c7a5e", toe: "#e6d0a6" },
};

/** A single mark placed in body space: u along the body (0 snout → 1 tail tip), v across (-1..1). */
export interface Mark {
  u: number;
  v: number;
  r: number;
}

export interface Appearance {
  morph: Morph;
  palette: Palette;
  spots: Mark[];
  /** Positions (u) of dark tail bands. */
  bands: number[];
  /** Long stripes along the body edges (crested geckos). */
  crests: boolean;
}

const MORPH_ORDER: Morph[] = ["leopard", "day", "tokay", "crested", "leopard", "sand"];

export function createAppearance(seed: number, id: number): Appearance {
  const rng = new Rng(seed ^ 0xa11ce);
  // Cycle through morphs so even a small colony shows variety.
  const morph = MORPH_ORDER[id % MORPH_ORDER.length];
  const spots: Mark[] = [];
  const bands: number[] = [];

  const scatter = (count: number, u0: number, u1: number, vSpread: number, r0: number, r1: number) => {
    for (let i = 0; i < count; i++) spots.push({ u: rng.range(u0, u1), v: rng.range(-vSpread, vSpread), r: rng.range(r0, r1) });
  };

  switch (morph) {
    case "leopard":
      scatter(rng.int(22, 34), 0.04, 0.62, 0.8, 0.14, 0.26);
      for (let u = 0.52; u < 0.95; u += rng.range(0.07, 0.1)) bands.push(u);
      break;
    case "day":
      // A few red dashes down the middle of the back.
      for (let u = 0.16; u < 0.48; u += rng.range(0.03, 0.05)) spots.push({ u, v: rng.range(-0.25, 0.25), r: rng.range(0.16, 0.28) });
      break;
    case "tokay":
      for (let u = 0.1; u < 0.85; u += rng.range(0.04, 0.06)) {
        spots.push({ u, v: rng.range(0.35, 0.65), r: rng.range(0.14, 0.22) });
        spots.push({ u: u + rng.range(-0.01, 0.01), v: -rng.range(0.35, 0.65), r: rng.range(0.14, 0.22) });
      }
      break;
    case "crested":
      scatter(rng.int(6, 12), 0.12, 0.5, 0.3, 0.1, 0.18);
      break;
    case "sand":
      for (let u = 0.14; u < 0.9; u += rng.range(0.08, 0.12)) bands.push(u);
      break;
  }

  return { morph, palette: PALETTES[morph], spots, bands, crests: morph === "crested" };
}
