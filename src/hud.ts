import { MAX_GECKOS, MIN_GECKOS } from "./config";

export interface HudActions {
  more(): void;
  fewer(): void;
  startle(): void;
  reset(): void;
  toggleDebug(): void;
  toggleNight(): void;
}

/** A small, quiet overlay: title, controls, and buttons for touch screens. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly count: HTMLSpanElement;
  private hidden = false;

  constructor(actions: HudActions) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <div class="hud-head">
        <div class="hud-title">hinata <span class="hud-sub">陽向 · a sunny spot</span></div>
        <button class="hud-fold" data-a="fold" aria-expanded="true" aria-label="Collapse controls">
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="hud-body">
      <p class="hud-hint">Tap the rock to release a fly. Tap a gecko to spook it.</p>
      <div class="hud-row">
        <button data-a="fewer" aria-label="Fewer geckos">−</button>
        <span class="hud-count" aria-live="polite"></span>
        <button data-a="more" aria-label="More geckos">+</button>
        <button data-a="startle">startle</button>
        <button data-a="toggleNight" class="hud-night">night</button>
        <button data-a="reset">reset</button>
      </div>
      <p class="hud-keys"><kbd>space</kbd> startle <kbd>[</kbd><kbd>]</kbd> geckos <kbd>D</kbd> skeleton <kbd>N</kbd> day/night <kbd>H</kbd> hide <kbd>R</kbd> reset</p>
      </div>
    `;
    this.count = this.root.querySelector(".hud-count")!;
    this.root.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.root.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest("button")?.dataset.a;
      if (a === "fold") this.fold();
      else if (a) actions[a as keyof HudActions]();
    });
    document.body.appendChild(this.root);
    // Short landscape phones have little room to spare: start folded.
    if (window.matchMedia("(max-height: 480px)").matches) this.fold(true);
  }

  setCount(n: number): void {
    this.count.textContent = `${n} gecko${n === 1 ? "" : "s"}`;
    const [fewer, more] = this.root.querySelectorAll<HTMLButtonElement>("[data-a=fewer], [data-a=more]");
    fewer.disabled = n <= MIN_GECKOS;
    more.disabled = n >= MAX_GECKOS;
  }

  setNight(isNight: boolean): void {
    this.root.querySelector(".hud-night")!.textContent = isNight ? "day" : "night";
  }

  /** Collapse to just the title (or expand again). */
  fold(folded = !this.root.classList.contains("hud-folded")): void {
    this.root.classList.toggle("hud-folded", folded);
    const btn = this.root.querySelector<HTMLButtonElement>(".hud-fold")!;
    btn.setAttribute("aria-expanded", String(!folded));
    btn.setAttribute("aria-label", folded ? "Show controls" : "Collapse controls");
  }

  /** The visitor has found the rock; the hint has done its job. */
  dismissHint(): void {
    this.root.classList.add("hud-hinted");
  }

  toggle(): void {
    this.hidden = !this.hidden;
    this.root.classList.toggle("hud-hidden", this.hidden);
  }
}
