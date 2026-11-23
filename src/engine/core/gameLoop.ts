// Port of FairyWings/Engine/Core/GameLoop.swift

/**
 * The fixed-step clock. Every displayed frame it turns real elapsed time into a whole number of
 * 1/120 s simulation steps (an accumulator carries the leftover), and hands the renderer `alpha`,
 * how far the display is between the last two steps.
 *
 * Typical use, once per displayed frame (the frame driver does this):
 *
 * ```ts
 * const steps = GameLoop.beginFrame(loop, performance.now() / 1000)
 * for (let i = 0; i < steps; i++) {
 *   game.step(GameLoop.dt, loop.now)
 *   GameLoop.endStep(loop)
 * }
 * game.render(r, loop.alpha)
 * ```
 */
export type GameLoop = {
  /**
   * Simulated time in seconds, in the same timebase as `performance.now() / 1000` and the input
   * timestamps (so they compare directly). Advances by exactly `dt` per step, so it is monotonic
   * and deterministic; it trails the wall clock by less than a step. Read only.
   */
  now: number
  /** How far the display is between the previous step (0) and the latest one (1). Read only. */
  alpha: number
  /** Steps run in the current frame so far. Read only. */
  stepsThisFrame: number
  /** Steps the last `beginFrame` asked for. Read only. */
  stepsRequested: number
  /** Total steps since the loop started. Read only. */
  stepCount: number
  /** Seconds of real time between the last two frames (after capping). Read only. */
  frameTime: number
  /** The wall-clock time of the current frame. Read only. */
  frameStart: number
  /** Private. */
  accumulator: number
  /** Private: the last frame's wall time, −1 before the first frame (and after `reset`). */
  lastFrame: number
}

/** Tunables. */
export const Tuning = {
  /** Simulation step, seconds (120 Hz). */
  dt: 1.0 / 120.0,
  /**
   * The most steps one displayed frame may run; extra time is dropped so a stall never causes a
   * burst of catch-up steps.
   */
  maxStepsPerFrame: 6,
  /** Real time added per frame is capped at this, seconds (spec 15.1). */
  maxFrameTime: 0.25,
} as const

/**
 * The step length for the simulation code (1/120 s). Swift's is `Float(Tuning.dt)`; here it is
 * the same double as `Tuning.dt` (PORTING §1: our numbers are doubles).
 */
export const dt: number = Tuning.dt

export function create(): GameLoop {
  return {
    now: 0, alpha: 1, stepsThisFrame: 0, stepsRequested: 0, stepCount: 0, frameTime: 0, frameStart: 0,
    accumulator: 0, lastFrame: -1,
  }
}

/**
 * Starts a displayed frame at wall time `time` (seconds, `performance.now() / 1000` timebase) and
 * returns how many simulation steps to run now. The very first frame runs exactly one.
 */
export function beginFrame(loop: GameLoop, time: number): number {
  loop.frameStart = time
  loop.stepsThisFrame = 0
  if (loop.lastFrame < 0) {
    loop.lastFrame = time
    loop.now = time - Tuning.dt
    loop.accumulator = Tuning.dt
    loop.frameTime = Tuning.dt
  } else {
    loop.frameTime = Math.min(Math.max(time - loop.lastFrame, 0), Tuning.maxFrameTime)
    loop.lastFrame = time
    loop.accumulator += loop.frameTime
  }
  // A hair of tolerance so exactly 1/60 s counts as two steps despite rounding.
  let steps = Math.trunc((loop.accumulator + 1e-9) / Tuning.dt)
  if (steps > Tuning.maxStepsPerFrame) {
    steps = Tuning.maxStepsPerFrame
    loop.accumulator = steps * Tuning.dt // drop the time we can't afford
  }
  loop.stepsRequested = steps
  updateAlpha(loop, steps)
  return steps
}

/** Call after each simulation step: advances `now` and the accumulator. */
export function endStep(loop: GameLoop): void {
  loop.now += Tuning.dt
  loop.accumulator -= Tuning.dt
  loop.stepsThisFrame += 1
  loop.stepCount += 1
  updateAlpha(loop, loop.stepsRequested - loop.stepsThisFrame)
}

/** Forgets the time history (call after a pause so the next frame doesn't try to catch up). */
export function reset(loop: GameLoop): void {
  loop.lastFrame = -1
  loop.accumulator = 0
}

function updateAlpha(loop: GameLoop, pendingSteps: number): void {
  const leftover = loop.accumulator - Math.max(pendingSteps, 0) * Tuning.dt
  loop.alpha = Math.min(Math.max(leftover / Tuning.dt, 0), 1)
}
