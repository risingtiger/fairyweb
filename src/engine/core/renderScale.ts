// The render-scale governor (ARCHITECTURE "Rendering"). No Swift counterpart: iOS took the scale
// as a launch argument (`-renderScale`); on the web, older iPads find out for themselves.
//
// It watches the displayed frame time. When it stays over budget for `holdSeconds`, the scale steps
// down (1 → 0.85 → 0.75 → 0.6) and the watch starts again. It never steps back up. A pinned value
// (`?renderScale=`) is kept as is.

/** Tunables. */
export const Tuning = {
  /** The scales tried, largest first. */
  steps: [1, 0.85, 0.75, 0.6],
  /** A displayed frame (60 Hz) slower than this is over budget, milliseconds. */
  budgetMs: 18,
  /** How long the smoothed frame time must stay over budget before stepping down, seconds. */
  holdSeconds: 2,
  /** Weight of the newest frame in the smoothed frame time. */
  smoothing: 0.1,
  /** Longer gaps (a hidden tab, a debugger) are not frames; they are ignored, seconds. */
  maxFrameSeconds: 0.25,
} as const

export type RenderScale = {
  /** The scale to render at now. */
  scale: number
  /** Index into `Tuning.steps` (unused when pinned). */
  step: number
  readonly pinned: boolean
  /** Smoothed displayed-frame time, milliseconds. */
  averageMs: number
  /** How long the smoothed time has been over budget, seconds. */
  overSeconds: number
}

/** `pinned`: a fixed scale (null lets the governor decide, starting at 1). */
export function create(pinned: number | null = null): RenderScale {
  return { scale: pinned ?? Tuning.steps[0]!, step: 0, pinned: pinned !== null, averageMs: 1000 / 60, overSeconds: 0 }
}

/** Feeds one displayed frame's duration (seconds); returns the scale to use. */
export function update(rs: RenderScale, frameSeconds: number): number {
  if (rs.pinned || frameSeconds <= 0 || frameSeconds > Tuning.maxFrameSeconds) return rs.scale
  rs.averageMs += (frameSeconds * 1000 - rs.averageMs) * Tuning.smoothing
  if (rs.averageMs <= Tuning.budgetMs) {
    rs.overSeconds = 0
    return rs.scale
  }
  rs.overSeconds += frameSeconds
  if (rs.overSeconds < Tuning.holdSeconds || rs.step >= Tuning.steps.length - 1) return rs.scale
  rs.step += 1
  rs.scale = Tuning.steps[rs.step]!
  rs.overSeconds = 0
  rs.averageMs = 1000 / 60
  return rs.scale
}
