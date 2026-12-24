import "./styles.css";
import { Colony } from "./colony";
import { WORLD_H, WORLD_W } from "./config";
import { drawGecko, drawGeckoShadow } from "./gecko-renderer";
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
    for (const g of colony.geckos) drawGeckoShadow(ctx, g, colony.time);
    for (const g of colony.geckos) drawGecko(ctx, g, colony.time);
    view.present();
  },
);
