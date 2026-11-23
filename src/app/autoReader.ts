// Port of FairyWings/App/AutoReader.swift
// SKELETON: signatures only
import type * as Pointer from '../engine/input/pointer'
import type * as WandStream from '../game/fx/wandStream'
import { notPorted } from '../game/notPorted'
import type * as ReadAlong from '../game/reading/readAlong'
import type * as SentenceSign from '../game/reading/sentenceSign'

/** Tunables. */
export const Tuning = {
  /** Wait before a tap, hold the tap, wait before the ok; a swipe's length; the ok after it. */
  tapAfter: 0.25,
  tapHold: 0.55,
  okAfter: 0.15,
  swipeAfter: 0.35,
  swipeFor: 0.5,
  wordOkAfter: 0.5,
  /** Retry if an ok didn't move the reading on within this long, seconds. */
  retryAfter: 1.2,
} as const

/**
 * The autopilots' reading finger (`?autopilot`): reads a sentence the way a child and a grown-up
 * would, through the real reading rules — tap each letter, wait for the grown-up's "ok", swipe
 * each word, "ok" again — retrying if an "ok" didn't move the reading on. The meadow's
 * `StoryAutopilot` and the tall tree's `ClimbAutopilot` share it.
 *
 * Every step while a sentence is being read: `read(…)`, which fills the finger's aim and calls
 * `ok` when the grown-up confirms and `beat` at the moments worth a log line ("letterLit",
 * "wordSwiped"). Allocates nothing: pass callbacks made once, not per step.
 */
export type AutoReader = {
  // + private state (the finger's move, its clock, the reading step it is on, the press time)
}

export function create(): AutoReader {
  return notPorted('AutoReader.init')
}

/**
 * One step of reading `sign` with `reader` (the wand stream says when a lit letter is reached).
 * Fills `out` with the finger's aim on screen and returns true, or returns false while it's
 * lifted. Frame path.
 */
export function read(
  auto: AutoReader, reader: ReadAlong.ReadAlong, sign: SentenceSign.SentenceSign, stream: WandStream.WandStream, dt: number,
  now: number, ok: () => void, beat: (name: string) => void, out: Pointer.PointerAim,
): boolean {
  void [auto, reader, sign, stream, dt, now, ok, beat, out]
  return notPorted('AutoReader.read')
}
