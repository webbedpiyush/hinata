import { type Vec2, Rng, TAU, clamp, lerp, vec } from "./math";
import { type Appearance, createAppearance } from "./appearance";
import { type Leg, createLegs } from "./legs";
import { Spine } from "./spine";

/** Behaviour states. See docs/how-it-works.md for the transition table. */
export type GeckoState = "bask" | "stroll" | "dart" | "freeze" | "look" | "stalk" | "lunge" | "flee";

export const SPINE_NODES = 24;
/** Spine indices where the front and back legs attach. */
export const SHOULDER_NODE = 4;
export const HIP_NODE = 10;
/** Nodes 0..HEAD_END are the head. */
export const HEAD_END = 3;
/** Lizards turn on the spot around the middle of the torso, not the snout. */
export const PIVOT_NODE = 7;

/**
 * Half-width of the body at each spine node, as a multiple of `gecko.width`.
 * Wide rounded head, a short neck, a plump torso and a long tapering tail.
 */
const PROFILE_KEYS: [number, number][] = [
  [0, 0.62],
  [1, 0.98],
  [2, 1.08],
  [3, 0.96],
  [4, 0.7],
  [5, 0.86],
  [7, 1.08],
  [9, 1.0],
  [10, 0.82],
  [11, 0.8],
  [14, 0.66],
  [18, 0.44],
  [21, 0.24],
  [SPINE_NODES - 1, 0.1],
];

export const PROFILE: number[] = Array.from({ length: SPINE_NODES }, (_, i) => {
  for (let k = 1; k < PROFILE_KEYS.length; k++) {
    const [i0, w0] = PROFILE_KEYS[k - 1];
    const [i1, w1] = PROFILE_KEYS[k];
    if (i <= i1) return lerp(w0, w1, (i - i0) / (i1 - i0));
  }
  return PROFILE_KEYS[PROFILE_KEYS.length - 1][1];
});

/** Half-width of gecko `g`'s body at spine node `i`, in world units. */
export const bodyRadius = (g: { width: number }, i: number): number => g.width * PROFILE[i];

export interface Gecko {
  id: number;
  rng: Rng;
  spine: Spine;
  legs: Leg[];
  look: Appearance;

  /** Snout position and heading drive the whole body. */
  pos: Vec2;
  heading: number;
  angularVelocity: number;
  speed: number;

  state: GeckoState;
  stateTime: number;
  stateDuration: number;

  // Personality, fixed at birth.
  length: number;
  width: number;
  strollSpeed: number;
  dartSpeed: number;
  turnStrength: number;
  /** 0 = sleepy, 1 = twitchy. Shortens reaction times. */
  reactivity: number;
  wanderSeed: number;

  // Animation channels.
  gaitPhase: number;
  /** Head yaw relative to the neck, radians. */
  headYaw: number;
  headYawTarget: number;
  /** 0 = tongue in, 1 = fully out. */
  tongue: number;
  tongueTimer: number;
  blink: number;
  blinkTimer: number;
  /** Slow curl of the tail while resting (-1..1). */
  tailCurl: number;
  tailCurlTarget: number;
  /** Fast twitch of the tail tip while stalking. */
  tailTwitch: number;

  /** Where the gecko is heading, if anywhere in particular. */
  goal: Vec2 | null;
  /** Point the gecko is running from. */
  threat: Vec2 | null;
  /** Delay before the gecko reacts to a new event. */
  reactDelay: number;

  /** Id of the fly this gecko is hunting, if any. */
  prey: number | null;
  /** Time left before the gecko notices a fly it can see. */
  noticeTimer: number;
  /** Cool-down after eating, so a full gecko relaxes for a while. */
  fullness: number;
}

export function createGecko(id: number, seed: number, pos: Vec2, heading: number): Gecko {
  const rng = new Rng(seed);
  const length = rng.range(40, 58);
  const spine = new Spine(pos, heading, {
    count: SPINE_NODES,
    length,
    // Head and torso are rigid-ish; the tail softens toward the tip.
    stiffness: (i) => (i <= HIP_NODE ? 1 : 1 - 0.55 * ((i - HIP_NODE) / (SPINE_NODES - 1 - HIP_NODE))),
    maxBend: (i) => (i <= HEAD_END ? 0.22 : i <= HIP_NODE ? 0.15 : 0.24),
  });

  const g: Gecko = {
    id,
    rng,
    spine,
    legs: [],
    look: createAppearance(seed, id),
    pos: vec(pos.x, pos.y),
    heading,
    angularVelocity: 0,
    speed: 0,
    state: "bask",
    stateTime: 0,
    stateDuration: rng.range(1, 4),
    length,
    width: length * rng.range(0.095, 0.11),
    strollSpeed: rng.range(14, 22),
    dartSpeed: rng.range(95, 130),
    turnStrength: rng.range(9, 14),
    reactivity: rng.range(0.3, 1),
    wanderSeed: rng.range(0, 1000),
    gaitPhase: rng.range(0, TAU),
    headYaw: 0,
    headYawTarget: 0,
    tongue: 0,
    tongueTimer: rng.range(2, 8),
    blink: 0,
    blinkTimer: rng.range(2, 6),
    tailCurl: 0,
    tailCurlTarget: rng.range(-0.6, 0.6),
    tailTwitch: 0,
    goal: null,
    threat: null,
    reactDelay: 0,
    prey: null,
    noticeTimer: -1,
    fullness: 0,
  };
  g.legs = createLegs(g);
  return g;
}

/** Speed as a fraction of the fastest this gecko can run. */
export const speedFraction = (g: Gecko): number => clamp(g.speed / g.dartSpeed, 0, 1);
