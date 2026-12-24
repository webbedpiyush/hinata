import "./styles.css";
import { Colony } from "./colony";
import { INITIAL_GECKOS, WORLD_H, WORLD_W } from "./config";
import { Effects } from "./effects";
import { drawFly, drawFlyShadow } from "./flies";
import { drawEyeShine, drawGecko, drawGeckoDebug, drawGeckoShadow } from "./gecko-renderer";
import { Hud } from "./hud";
import { startLoop } from "./loop";
import { type Vec2, vec } from "./math";
import { Night } from "./night";
import { Dapple, bakeRock } from "./scene";
import { View } from "./view";

function startingCount(): number {
  const b = view.visibleWorld();
  const share = ((b.x1 - b.x0) * (b.y1 - b.y0)) / (WORLD_W * WORLD_H);
  return Math.max(3, Math.min(INITIAL_GECKOS, Math.round(INITIAL_GECKOS * share * 2.2)));
}

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const view = new View(canvas);
const colony = new Colony(0);
// Spawn inside what is actually on screen, and fewer geckos on small screens.
colony.bounds = view.visibleWorld();
colony.reset(startingCount());
const rock = bakeRock();
const dapple = new Dapple(colony.sunlight);
const effects = new Effects();
const night = new Night();
let debug = false;
let pointer: Vec2 = vec(WORLD_W / 2, WORLD_H / 2);

const actions = {
  more: () => {
    colony.addGecko();
    hud.setCount(colony.geckos.length);
  },
  fewer: () => {
    colony.removeGecko();
    hud.setCount(colony.geckos.length);
  },
  startle: () => {
    colony.startle(pointer);
    effects.ring(pointer, 26);
    effects.dust(pointer, 10);
  },
  reset: () => {
    colony.bounds = view.visibleWorld();
    colony.reset();
    hud.setCount(colony.geckos.length);
  },
  toggleDebug: () => {
    debug = !debug;
  },
  toggleNight: () => {
    colony.nightTarget = colony.nightTarget > 0.5 ? 0 : 1;
    hud.setNight(colony.nightTarget > 0.5);
  },
};
const hud = new Hud(actions);
hud.setCount(colony.geckos.length);

canvas.addEventListener("pointermove", (e) => {
  pointer = view.toWorld(e.clientX, e.clientY);
});

canvas.addEventListener("pointerdown", (e) => {
  const p = view.toWorld(e.clientX, e.clientY);
  pointer = p;
  const g = colony.geckoAt(p);
  if (g) {
    colony.poke(g, p);
    effects.dust(p, 6);
  } else {
    colony.addFly(p);
    effects.ring(p, 8);
  }
});

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  switch (e.key) {
    case " ":
      e.preventDefault();
      actions.startle();
      break;
    case "[":
      actions.fewer();
      break;
    case "]":
      actions.more();
      break;
    case "d":
    case "D":
      actions.toggleDebug();
      break;
    case "h":
    case "H":
      hud.toggle();
      break;
    case "r":
    case "R":
      actions.reset();
      break;
    case "n":
    case "N":
      actions.toggleNight();
      break;
  }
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
    const n = colony.night;
    for (const f of colony.flies) if (f.altitude < 0.5) drawFly(ctx, f, n);
    for (const g of colony.geckos) drawGecko(ctx, g, t);
    dapple.draw(ctx, t, 0.38 * (1 - n));
    for (const f of colony.flies) drawFlyShadow(ctx, f);
    night.drawTint(ctx, n, t);
    for (const g of colony.geckos) drawEyeShine(ctx, g, n);
    for (const f of colony.flies) if (f.altitude >= 0.5) drawFly(ctx, f, n);
    night.drawFireflies(ctx, n, t);
    effects.draw(ctx);
    if (debug) for (const g of colony.geckos) drawGeckoDebug(ctx, g);
    view.present();
  },
);
