import "./styles.css";
import { Colony } from "./colony";
import { WORLD_H, WORLD_W } from "./config";
import { Effects } from "./effects";
import { drawFly, drawFlyShadow } from "./flies";
import { drawGecko, drawGeckoShadow } from "./gecko-renderer";
import { startLoop } from "./loop";
import { Dapple, bakeRock } from "./scene";
import { View } from "./view";

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const view = new View(canvas);
const colony = new Colony();
const rock = bakeRock();
const dapple = new Dapple(colony.sunlight);
const effects = new Effects();

canvas.addEventListener("pointerdown", (e) => {
  const p = view.toWorld(e.clientX, e.clientY);
  colony.addFly(p);
  effects.ring(p, 8);
});

startLoop(
  (dt) => {
    colony.bounds = view.visibleWorld();
    colony.update(dt);
    for (const ev of colony.events) {
      if (ev.kind === "catch") effects.sparkle(ev.at);
      else effects.dust(ev.at, 5);
    }
    colony.events.length = 0;
    effects.update(dt);
  },
  () => {
    const ctx = view.begin();
    const t = colony.time;
    ctx.drawImage(rock, 0, 0, WORLD_W, WORLD_H);
    for (const g of colony.geckos) drawGeckoShadow(ctx, g, t);
    for (const f of colony.flies) if (f.altitude < 0.5) drawFly(ctx, f);
    for (const g of colony.geckos) drawGecko(ctx, g, t);
    dapple.draw(ctx, t);
    // Flying insects are above the canopy shade's plane on the rock.
    for (const f of colony.flies) drawFlyShadow(ctx, f);
    for (const f of colony.flies) if (f.altitude >= 0.5) drawFly(ctx, f);
    effects.draw(ctx);
    view.present();
  },
);
