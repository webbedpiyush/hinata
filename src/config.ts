/** Logical world size. All simulation positions use these units ("world pixels"). */
export const WORLD_W = 480;
export const WORLD_H = 270;

/**
 * The scene is drawn into an offscreen buffer this many times larger than the
 * world, then scaled to the window with nearest-neighbour filtering so it keeps
 * a crisp pixel look.
 */
export const RENDER_SCALE = 2;

/** Fixed simulation step: 120 updates per second. */
export const FIXED_DT = 1 / 120;

/** Longest frame interval we will try to catch up on (prevents a spiral after a tab sleep). */
export const MAX_FRAME_TIME = 0.1;

export const INITIAL_GECKOS = 6;
export const MIN_GECKOS = 1;
export const MAX_GECKOS = 16;

/** Root seed for the whole scene. Reset reproduces the same rock and the same geckos. */
export const WORLD_SEED = 0x6ec0;
