// The render-scale governor (ARCHITECTURE "Rendering"). No Swift counterpart: iOS took the scale
// as a launch argument (`-renderScale`); on the web, older iPads find out for themselves.
//
// It watches the displayed frame time. When the smoothed time stays over budget for `holdSeconds`
// it tries the next scale down (1 → 0.85 → 0.75 → 0.6). Every step down is a probe: if the frame
// time has not improved by `minImprovement` once `settleSeconds` have passed, the slowness was not
// fill rate (Low Power Mode caps requestAnimationFrame at 30 Hz, vsync, the CPU), so the step is
// undone and the governor stops (latched) until `reset`. A step that helped is kept; it never steps
// back up within a level. Pause it while a level loads; reset it when one starts. A pinned value
// (`?renderScale=`) is kept as is.

/** Tunables. */
export const Tuning = {
  /** The scales tried, largest first. */
  steps: [1, 0.85, 0.75, 0.6],
  /** A displayed frame (60 Hz) slower than this is over budget, milliseconds. */
  budgetMs: 18,
  /** How long the smoothed frame time must stay over budget before trying a smaller scale, seconds. */
  holdSeconds: 2,
  /** How long after a step down the frame time is judged, seconds. */
  settleSeconds: 1,
  /** The share by which a step down must cut the frame time to be kept. */
  minImprovement: 0.15,
  /** Weight of the newest frame in the smoothed frame time. */
  smoothing: 0.1,
  /** Longer gaps (a hidden tab, a debugger) are not frames; they are ignored, seconds. */
  maxFrameSeconds: 0.25,
} as const

export type RenderScale = {
  /** The scale to render at now. */
  readonly scale: number
  /** Index into `Tuning.steps` (unused when pinned). */
  readonly step: number
  readonly pinned: number | null
  /** Not sampling (a level is loading). */
  readonly paused: boolean
  /** A step down did not help: governing stopped until `reset`. */
  readonly latched: boolean
  /** Smoothed displayed-frame time, milliseconds. */
  readonly averageMs: number
  /** How long the smoothed time has been over budget, seconds. */
  readonly overSeconds: number
  /** Seconds since the last step down while it is being judged, or −1. */
  readonly probeSeconds: number
  /** The smoothed time just before that step down, milliseconds. */
  readonly probeBaselineMs: number
}

type Mutable = { -readonly [K in keyof RenderScale]: RenderScale[K] }

const FRAME_MS = 1000 / 60

/** `pinned`: a fixed scale (null lets the governor decide, starting at 1). */
export function create(pinned: number | null = null): RenderScale {
  const rs: Mutable = {
    scale: 1, step: 0, pinned, paused: false, latched: false, averageMs: FRAME_MS, overSeconds: 0, probeSeconds: -1,
    probeBaselineMs: 0,
  }
  reset(rs)
  return rs
}

/** Back to full scale (or the pinned one), governing again: at each level start. */
export function reset(rs: RenderScale): void {
  const w: Mutable = rs
  w.scale = rs.pinned ?? Tuning.steps[0]!
  w.step = 0
  w.latched = false
  w.probeSeconds = -1
  restartWatch(w)
}

/** No sampling while `paused` (level loads hitch); the watch starts afresh on resuming. */
export function setPaused(rs: RenderScale, paused: boolean): void {
  const w: Mutable = rs
  w.paused = paused
  restartWatch(w)
}

function restartWatch(w: Mutable): void {
  w.averageMs = FRAME_MS
  w.overSeconds = 0
  if (w.probeSeconds >= 0) w.probeSeconds = 0
}

/** Feeds one displayed frame's duration (seconds); returns the scale to use. */
export function update(rs: RenderScale, frameSeconds: number): number {
  if (rs.pinned !== null || rs.paused || rs.latched) return rs.scale
  if (frameSeconds <= 0 || frameSeconds > Tuning.maxFrameSeconds) return rs.scale
  const w: Mutable = rs
  w.averageMs += (frameSeconds * 1000 - rs.averageMs) * Tuning.smoothing
  if (rs.probeSeconds >= 0) {
    judgeProbe(w, frameSeconds)
    return rs.scale
  }
  if (rs.averageMs <= Tuning.budgetMs) {
    w.overSeconds = 0
    return rs.scale
  }
  w.overSeconds += frameSeconds
  if (rs.overSeconds >= Tuning.holdSeconds && rs.step < Tuning.steps.length - 1) stepDown(w)
  return rs.scale
}

function stepDown(w: Mutable): void {
  w.probeBaselineMs = w.averageMs
  w.step += 1
  w.scale = Tuning.steps[w.step]!
  w.probeSeconds = 0
  w.overSeconds = 0
}

/** After `settleSeconds`: keep the step if it cut the frame time enough, else undo it and latch. */
function judgeProbe(w: Mutable, frameSeconds: number): void {
  w.probeSeconds += frameSeconds
  if (w.probeSeconds < Tuning.settleSeconds) return
  w.probeSeconds = -1
  if (w.averageMs <= w.probeBaselineMs * (1 - Tuning.minImprovement)) return
  w.step -= 1
  w.scale = Tuning.steps[w.step]!
  w.latched = true
}
