// Port of FairyWings/App/AutoFiller.swift
// SKELETON: signatures only
import type * as Pointer from '../engine/input/pointer'
import { notPorted } from '../game/notPorted'
import type * as ReadingTurn from '../game/reading/readingTurn'

/** Tunables. */
export const Tuning = {
  /** The grown-up's ok this long after a letter is tapped, or the sentence is whole, seconds. */
  okAfter: 0.5,
  /**
   * A letter waits this long in the tray before it's dragged, is dragged up to its gap over
   * this long, then let go this long later, seconds.
   */
  dragAfter: 0.5,
  dragFor: 0.6,
  releaseAfter: 0.15,
} as const

/**
 * The autopilots' finger for the fill-the-gaps way (`?autopilot` with the grown-ups' "Fill the
 * gaps"): through the real rules, the way a child and a grown-up would — tap each flying letter
 * as it comes near, the grown-up's "ok", then drag each letter from the tray up to its underlined
 * gap and, the sentence whole, "ok" again. The meadow's `StoryAutopilot` and the tall tree's
 * `ClimbAutopilot` share it (the clouds' autopilot plays its own way, with its beats).
 *
 * Every step while a `ReadingTurn` reads the gaps way: `fill(…)`, which fills the finger's aim and
 * calls `ok` when the grown-up confirms and `beat` at the moments worth a log line
 * ("letterCaught", "gapFilled", "sentenceRead"). Pass callbacks made once, not per step.
 */
export type AutoFiller = {
  // + private state (the clocks, the press time, the drag in progress)
}

export function create(): AutoFiller {
  return notPorted('AutoFiller.init')
}

/**
 * One step of `turn` read the gaps way. Fills `out` with the finger's aim on screen and returns
 * true, or returns false while it's lifted. Frame path.
 */
export function fill(
  auto: AutoFiller, turn: ReadingTurn.ReadingTurn, dt: number, now: number, ok: () => void, beat: (name: string) => void,
  out: Pointer.PointerAim,
): boolean {
  void [auto, turn, dt, now, ok, beat, out]
  return notPorted('AutoFiller.fill')
}
