// Port of FairyWings/Engine/Core/FrameDriver.swift (PresentClock)
// The iOS clock collects drawable present times from Metal's presentation thread. The web has no
// present times and one thread, so the frame driver feeds it each frame's start time (what the iOS
// simulator build does) and no lock is needed.

/**
 * Frames since the last `take`: how many, the first and last time (seconds, the driver's clock),
 * the shortest and longest gap, and frames never shown (always 0 on the web).
 */
export type Window = {
  frames: number
  first: number
  last: number
  minGap: number
  maxGap: number
  dropped: number
}

/** Collects frame times for the frame driver's once-a-second `[fps]` line. */
export type PresentClock = { window: Window }

export function create(): PresentClock {
  return { window: makeWindow() }
}

/** An empty window. Load time only. */
export function makeWindow(): Window {
  return { frames: 0, first: 0, last: 0, minGap: Infinity, maxGap: 0, dropped: 0 }
}

/** A frame reached the screen at `time` (0: it never did). */
export function add(clock: PresentClock, time: number): void {
  const w = clock.window
  if (!(time > 0)) {
    w.dropped += 1
    return
  }
  if (w.frames > 0) {
    const gap = time - w.last
    w.minGap = Math.min(w.minGap, gap)
    w.maxGap = Math.max(w.maxGap, gap)
  } else {
    w.first = time
  }
  w.last = time
  w.frames += 1
}

/** The window so far, copied into `out`; starts a new one. */
export function take(clock: PresentClock, out: Window): Window {
  const w = clock.window
  out.frames = w.frames
  out.first = w.first
  out.last = w.last
  out.minGap = w.minGap
  out.maxGap = w.maxGap
  out.dropped = w.dropped
  w.frames = 0
  w.first = 0
  w.last = 0
  w.minGap = Infinity
  w.maxGap = 0
  w.dropped = 0
  return out
}
