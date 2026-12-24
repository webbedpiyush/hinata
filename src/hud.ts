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
      <div class="hud-title">hinata <span class="hud-sub">陽向 · a sunny spot</span></div>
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
    `;
    this.count = this.root.querySelector(".hud-count")!;
    this.root.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.root.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest("button")?.dataset.a as keyof HudActions | undefined;
      if (a) actions[a]();
    });
    document.body.appendChild(this.root);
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

  toggle(): void {
    this.hidden = !this.hidden;
    this.root.classList.toggle("hud-hidden", this.hidden);
  }
}
