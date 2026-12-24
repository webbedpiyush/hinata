import "./styles.css";
import { WORLD_H, WORLD_W } from "./config";
import { startLoop } from "./loop";
import { View } from "./view";

const view = new View(document.querySelector<HTMLCanvasElement>("#scene")!);
let t = 0;

startLoop(
  (dt) => {
    t += dt;
  },
  () => {
    const ctx = view.begin();
    ctx.fillStyle = "#c9935a";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = "#3f5a2c";
    ctx.fillRect(WORLD_W / 2 + Math.cos(t) * 60 - 4, WORLD_H / 2 + Math.sin(t) * 40 - 4, 8, 8);
    view.present();
  },
);
