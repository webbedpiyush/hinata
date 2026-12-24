import { RENDER_SCALE, WORLD_H, WORLD_W } from "./config";
import type { Vec2 } from "./math";

/**
 * Owns the visible canvas and a small offscreen buffer. Everything is drawn in
 * world units into the buffer; `present` scales it to the window, letterboxed
 * at 16:9 with nearest-neighbour filtering.
 */
export class View {
  readonly buffer: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private readonly screenCtx: CanvasRenderingContext2D;
  private box = { x: 0, y: 0, w: 1, h: 1 };

  constructor(readonly screen: HTMLCanvasElement) {
    this.buffer = document.createElement("canvas");
    this.buffer.width = WORLD_W * RENDER_SCALE;
    this.buffer.height = WORLD_H * RENDER_SCALE;
    this.ctx = this.buffer.getContext("2d")!;
    this.screenCtx = screen.getContext("2d")!;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    this.screen.width = Math.round(cw * dpr);
    this.screen.height = Math.round(ch * dpr);
    this.screen.style.width = `${cw}px`;
    this.screen.style.height = `${ch}px`;

    // Cover the window (crop the overflow) so there are no letterbox bars on
    // phones, but never crop more than the world can afford.
    const s = Math.max(this.screen.width / WORLD_W, this.screen.height / WORLD_H);
    const w = WORLD_W * s;
    const h = WORLD_H * s;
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
    c.fillStyle = "#000";
    c.fillRect(0, 0, this.screen.width, this.screen.height);
    c.drawImage(this.buffer, this.box.x, this.box.y, this.box.w, this.box.h);
  }

  /** Convert a client (CSS pixel) position into world coordinates. */
  toWorld(clientX: number, clientY: number): Vec2 {
    const dpr = window.devicePixelRatio || 1;
    return {
      x: ((clientX * dpr - this.box.x) / this.box.w) * WORLD_W,
      y: ((clientY * dpr - this.box.y) / this.box.h) * WORLD_H,
    };
  }

  /** The part of the world currently visible on screen (the rest is cropped). */
  visibleWorld(): { x0: number; y0: number; x1: number; y1: number } {
    const a = this.toWorld(0, 0);
    const b = this.toWorld(window.innerWidth, window.innerHeight);
    return { x0: Math.max(0, a.x), y0: Math.max(0, a.y), x1: Math.min(WORLD_W, b.x), y1: Math.min(WORLD_H, b.y) };
  }
}
