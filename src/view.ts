import { RENDER_SCALE, fitWorld, world } from "./config";
import type { Vec2 } from "./math";

/**
 * Owns the visible canvas and a small offscreen buffer. Everything is drawn in
 * world units into the buffer; `present` scales it to the window with
 * nearest-neighbour filtering. The world is sized to the screen's shape
 * (see `fitWorld`), so the scale fills the window with nothing cropped.
 */
export class View {
  readonly buffer: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private readonly screenCtx: CanvasRenderingContext2D;
  private box = { x: 0, y: 0, w: 1, h: 1 };

  constructor(readonly screen: HTMLCanvasElement) {
    this.buffer = document.createElement("canvas");
    this.ctx = this.buffer.getContext("2d")!;
    this.screenCtx = screen.getContext("2d")!;
    Object.assign(world, fitWorld(window.innerWidth, window.innerHeight));
    this.resize();
  }

  /** Size the world (and buffer) for the current window. Returns true if the world changed shape. */
  fitWorld(): boolean {
    const next = fitWorld(window.innerWidth, window.innerHeight);
    if (next.w === world.w && next.h === world.h) return false;
    Object.assign(world, next);
    return true;
  }

  /** Match the screen canvas to the window and the buffer to the world. */
  resize(): void {
    const bw = world.w * RENDER_SCALE;
    const bh = world.h * RENDER_SCALE;
    if (this.buffer.width !== bw || this.buffer.height !== bh) {
      this.buffer.width = bw;
      this.buffer.height = bh;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    this.screen.width = Math.round(cw * dpr);
    this.screen.height = Math.round(ch * dpr);
    this.screen.style.width = `${cw}px`;
    this.screen.style.height = `${ch}px`;

    // Cover the window. The world already has (almost) the window's aspect,
    // so at most a sliver is cropped on unusually wide or tall screens.
    const s = Math.max(this.screen.width / world.w, this.screen.height / world.h);
    const w = world.w * s;
    const h = world.h * s;
    this.box = { x: (this.screen.width - w) / 2, y: (this.screen.height - h) / 2, w, h };
  }

  /** Start a frame: reset the transform so drawing uses world units. */
  begin(): CanvasRenderingContext2D {
    this.ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    return this.ctx;
  }

  present(): void {
    const c = this.screenCtx;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.buffer, this.box.x, this.box.y, this.box.w, this.box.h);
  }

  /** Convert a client (CSS pixel) position into world coordinates. */
  toWorld(clientX: number, clientY: number): Vec2 {
    const dpr = this.screen.width / Math.max(window.innerWidth, 1);
    return {
      x: ((clientX * dpr - this.box.x) / this.box.w) * world.w,
      y: ((clientY * dpr - this.box.y) / this.box.h) * world.h,
    };
  }

  /** World units per CSS pixel: how big a finger is in the world. */
  unitsPerCssPixel(): number {
    return (world.w / this.box.w) * (this.screen.width / Math.max(window.innerWidth, 1));
  }

  /** The part of the world currently visible on screen. */
  visibleWorld(): { x0: number; y0: number; x1: number; y1: number } {
    const a = this.toWorld(0, 0);
    const b = this.toWorld(window.innerWidth, window.innerHeight);
    return { x0: Math.max(0, a.x), y0: Math.max(0, a.y), x1: Math.min(world.w, b.x), y1: Math.min(world.h, b.y) };
  }
}
