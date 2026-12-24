import { type Gecko, type GeckoState } from "./gecko";
import { type Vec2, Rng } from "./math";

interface StateSpec {
  duration: [number, number];
  /** Response rate (1/s) used to approach the target speed. */
  speedRate: number;
  /** Does the gecko steer and move in this state? */
  moving: boolean;
  turnMultiplier: number;
  damping: number;
  maxTurnRate: number;
}

export const STATES: Record<GeckoState, StateSpec> = {
  bask: { duration: [3.5, 10], speedRate: 4, moving: false, turnMultiplier: 0, damping: 8, maxTurnRate: 0 },
  look: { duration: [1, 2.8], speedRate: 6, moving: false, turnMultiplier: 0, damping: 8, maxTurnRate: 0 },
  freeze: { duration: [0.35, 1.6], speedRate: 22, moving: false, turnMultiplier: 0, damping: 14, maxTurnRate: 0 },
  stroll: { duration: [1.6, 4.5], speedRate: 3.2, moving: true, turnMultiplier: 1, damping: 6, maxTurnRate: 3 },
  dart: { duration: [0.22, 0.55], speedRate: 14, moving: true, turnMultiplier: 2.4, damping: 5, maxTurnRate: 6.5 },
  flee: { duration: [0.45, 0.9], speedRate: 16, moving: true, turnMultiplier: 3, damping: 4, maxTurnRate: 8 },
  stalk: { duration: [0.8, 2.2], speedRate: 3, moving: true, turnMultiplier: 0.9, damping: 6, maxTurnRate: 1.8 },
  lunge: { duration: [0.18, 0.28], speedRate: 26, moving: true, turnMultiplier: 3, damping: 4, maxTurnRate: 7 },
};

/** Relative odds of each natural (unprompted) transition. */
const NATURAL_NEXT: Partial<Record<GeckoState, Partial<Record<GeckoState, number>>>> = {
  bask: { stroll: 55, look: 35, dart: 10 },
  look: { stroll: 50, bask: 30, dart: 20 },
  freeze: { look: 40, stroll: 40, dart: 20 },
  stroll: { freeze: 30, dart: 20, look: 20, bask: 20, stroll: 10 },
  dart: { freeze: 100 },
  flee: { freeze: 100 },
  stalk: { stalk: 100 },
  lunge: { freeze: 100 },
};

export function enterState(g: Gecko, state: GeckoState): void {
  const spec = STATES[state];
  g.state = state;
  g.stateTime = 0;
  g.stateDuration = g.rng.range(spec.duration[0], spec.duration[1]);
  if (state === "dart") {
    // A dart is a quick dash in a new-ish direction.
    g.heading += g.rng.sign() * g.rng.range(0.15, 0.9);
  }
  if (state === "bask" || state === "look") {
    g.tailCurlTarget = g.rng.range(-0.7, 0.7);
  }
}

/** Pick the next state when the current one runs out. `sun` is the light at the gecko. */
export function chooseNextState(g: Gecko, sun: number, night = 0): GeckoState {
  const table = { ...(NATURAL_NEXT[g.state] ?? { stroll: 1 }) } as Record<GeckoState, number>;
  // Geckos are ectotherms: in warm light they bask much more, in shade they move on.
  // Most geckos are nocturnal, so after dark they rest less and roam more.
  const warmth = sun * (1 - night);
  if (table.bask !== undefined) table.bask *= (0.3 + warmth * 2.4) * (1 - night * 0.6);
  if (table.stroll !== undefined) table.stroll *= (1.6 - warmth) * (1 + night * 0.8);
  if (table.dart !== undefined) table.dart *= 1 + night * 0.5;
  return g.rng.weighted(table);
}

/** Look around a little and return the warmest of a handful of nearby points. */
export function findSunnySpot(
  rng: Rng,
  from: Vec2,
  sunAt: (p: Vec2) => number,
  bounds: { x0: number; y0: number; x1: number; y1: number },
  crowding: (p: Vec2) => number = () => 0,
  radius = 110,
  samples = 14,
): Vec2 {
  // A sunny spot that another gecko already occupies is worth much less.
  const score = (p: Vec2) => sunAt(p) - crowding(p) * 1.2;
  let best = from;
  let bestLight = score(from);
  const pad = 30;
  for (let i = 0; i < samples; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(radius * 0.3, radius);
    const p = {
      x: Math.min(Math.max(from.x + Math.cos(a) * r, bounds.x0 + pad), bounds.x1 - pad),
      y: Math.min(Math.max(from.y + Math.sin(a) * r, bounds.y0 + pad), bounds.y1 - pad),
    };
    const light = score(p);
    if (light > bestLight) {
      best = p;
      bestLight = light;
    }
  }
  return best;
}
