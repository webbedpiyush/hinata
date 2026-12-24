/**
 * Logical world size. All simulation positions use these units ("world
 * pixels"). It is not fixed: the world takes the shape of the screen, so a
 * phone held upright gets a tall rock instead of a cropped strip of a wide one.
 * Read it at call time (`world.w`), never copy it into a module constant.
 */
export const world = { w: 480, h: 270 };

/**
 * World size for a viewport of `cssW × cssH` CSS pixels. The short side shows
 * 270 units on desktop and a little less on phones (so geckos stay a
 * comfortable size under a thumb); the long side follows the screen's aspect.
 */
export function fitWorld(cssW: number, cssH: number): { w: number; h: number } {
  const short = Math.min(cssW, cssH);
  const units = Math.round(Math.min(270, Math.max(210, short * 0.62)));
  const aspect = Math.min(Math.max(cssW, cssH) / Math.max(short, 1), 2.4);
  const long = Math.round(units * aspect);
  return cssW >= cssH ? { w: long, h: units } : { w: units, h: long };
}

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
