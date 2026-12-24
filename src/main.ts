import "./styles.css";
import { Colony } from "./colony";
import { INITIAL_GECKOS, world } from "./config";
import { Effects } from "./effects";
import { drawFly, drawFlyShadow } from "./flies";
import { drawEyeShine, drawGecko, drawGeckoDebug, drawGeckoShadow } from "./gecko-renderer";
import { Hud } from "./hud";
import { startLoop } from "./loop";
import { type Vec2, vec } from "./math";
import { Night } from "./night";
import { bakeRock } from "./rock";
import { Dapple } from "./scene";
import { View } from "./view";

/** Keep roughly the same density of geckos whatever the size of the rock. */
function startingCount(): number {
  const share = (world.w * world.h) / (480 * 270);
  return Math.max(3, Math.min(INITIAL_GECKOS, Math.round(INITIAL_GECKOS * share)));
}

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const view = new View(canvas);
const colony = new Colony(0);
// The view has already sized the world to the screen; rebuild the light for it.
colony.relayout(world.w, world.h);
colony.reset(startingCount());
let rock = bakeRock();
let dapple = new Dapple(colony.sunlight);
const effects = new Effects();
let night = new Night();

// Resizing or rotating the phone reshapes the world. Re-baking the rock takes
// a moment, so wait until the resize settles.
let resizeTimer = 0;
window.addEventListener("resize", () => {
  view.resize();
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const old = { w: world.w, h: world.h };
    if (view.fitWorld()) {
      colony.relayout(old.w, old.h);
      rock = bakeRock();
      dapple = new Dapple(colony.sunlight);
      night = new Night();
    }
    view.resize();
  }, 180);
});
let debug = false;
let pointer: Vec2 = vec(world.w / 2, world.h / 2);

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
  // Fingers are blunt: give touches a more forgiving hit area on geckos.
  const slop = e.pointerType === "touch" ? 12 * view.unitsPerCssPixel() : 0;
  const g = colony.geckoAt(p, slop);
  if (g) {
    colony.poke(g, p);
    effects.dust(p, 6);
  } else {
    colony.addFly(p);
    effects.ring(p, 8);
    hud.dismissHint();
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
    ctx.drawImage(rock, 0, 0, world.w, world.h);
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
