import { FIXED_DT, MAX_FRAME_TIME } from "./config";

export interface StepPlan {
  steps: number;
  accumulator: number;
  /** Fraction of a step left over, useful for interpolation. */
  alpha: number;
}

/**
 * Pure accumulator maths for a fixed-timestep loop. Given the leftover time and
 * the real time since the last frame, returns how many fixed steps to run.
 */
export function planSteps(
  accumulator: number,
  frameTime: number,
  dt = FIXED_DT,
  maxFrame = MAX_FRAME_TIME,
): StepPlan {
  let acc = accumulator + Math.min(Math.max(frameTime, 0), maxFrame);
  let steps = 0;
  while (acc >= dt) {
    acc -= dt;
    steps++;
  }
  return { steps, accumulator: acc, alpha: acc / dt };
}

export interface LoopHandle {
  stop(): void;
}

export function startLoop(update: (dt: number) => void, render: (alpha: number) => void): LoopHandle {
  let acc = 0;
  let last = performance.now();
  let raf = 0;

  const frame = (now: number) => {
    const plan = planSteps(acc, (now - last) / 1000);
    last = now;
    acc = plan.accumulator;
    for (let i = 0; i < plan.steps; i++) update(FIXED_DT);
    render(plan.alpha);
    raf = requestAnimationFrame(frame);
  };

  raf = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(raf) };
}
