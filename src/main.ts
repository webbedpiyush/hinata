import "./styles.css";
import { WORLD_H, WORLD_W } from "./config";
import { createGecko } from "./gecko";
import { startLoop } from "./loop";
import { vec } from "./math";
import { View } from "./view";

const view = new View(document.querySelector<HTMLCanvasElement>("#scene")!);
const gecko = createGecko(0, 1, vec(WORLD_W / 2, WORLD_H / 2), 0);
let t = 0;

startLoop(
  (dt) => {
    t += dt;
    // Temporary: steer the snout around a figure-eight to exercise the spine.
    const heading = Math.atan2(Math.cos(t * 1.2) * 50 * 1.2, -Math.sin(t * 0.6) * 140 * 0.6);
    gecko.pos = vec(WORLD_W / 2 + Math.cos(t * 0.6) * 140, WORLD_H / 2 + Math.sin(t * 1.2) * 50);
    gecko.spine.update(gecko.pos, heading);
  },
  () => {
    const ctx = view.begin();
    ctx.fillStyle = "#c9935a";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = "#2b1d10";
    for (const p of gecko.spine.nodes) ctx.fillRect(p.x - 0.75, p.y - 0.75, 1.5, 1.5);
    view.present();
  },
);
