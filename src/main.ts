import "./styles.css";
import { Colony } from "./colony";
import { WORLD_H, WORLD_W } from "./config";
import { startLoop } from "./loop";
import { View } from "./view";

const view = new View(document.querySelector<HTMLCanvasElement>("#scene")!);
const colony = new Colony();

startLoop(
  (dt) => {
    colony.bounds = view.visibleWorld();
    colony.update(dt);
  },
  () => {
    const ctx = view.begin();
    ctx.fillStyle = "#c9935a";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (const g of colony.geckos) {
      ctx.fillStyle = "#2b1d10";
      for (const p of g.spine.nodes) ctx.fillRect(p.x - 0.75, p.y - 0.75, 1.5, 1.5);
      ctx.strokeStyle = "#2b1d10";
      ctx.lineWidth = 1;
      for (const leg of g.legs) {
        ctx.beginPath();
        ctx.moveTo(leg.root.x, leg.root.y);
        ctx.lineTo(leg.knee.x, leg.knee.y);
        ctx.lineTo(leg.foot.x, leg.foot.y);
        ctx.stroke();
      }
      ctx.fillStyle = "#fff";
      ctx.fillText(g.state, g.pos.x + 4, g.pos.y - 4);
    }
    view.present();
  },
);
