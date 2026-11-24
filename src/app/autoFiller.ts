// Port of FairyWings/App/AutoFiller.swift
import { f32, f32Add, lerp, sat, smooth } from '../engine/core/math'
import type { Vec2 } from '../engine/core/math'
import type * as Pointer from '../engine/input/pointer'
import * as GapSentence from '../game/reading/gapSentence'
import * as PhonicsChallenge from '../game/reading/phonicsChallenge'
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
  // Private.
  pickedFor: number
  waitFor: number
  readFor: number
  pressAt: number
  /** The drag in progress (Swift `drag: (from:to:time:)?`): from the tray to the gap, seconds in. */
  dragging: boolean
  readonly from: Vec2
  readonly to: Vec2
  dragTime: number
}

export function create(): AutoFiller {
  return {
    pickedFor: 0, waitFor: 0, readFor: 0, pressAt: 0, dragging: false, from: { x: 0, y: 0 }, to: { x: 0, y: 0 },
    dragTime: 0,
  }
}

const candidate: Vec2 = { x: 0, y: 0 }

/**
 * One step of `turn` read the gaps way. Fills `out` with the finger's aim on screen and returns
 * true, or returns false while it's lifted. Frame path.
 */
export function fill(
  auto: AutoFiller, turn: ReadingTurn.ReadingTurn, dt: number, now: number, ok: () => void, beat: (name: string) => void,
  out: Pointer.PointerAim,
): boolean {
  switch (turn.phase) {
    case 'fly':
      return catchFlying(auto, turn, dt, now, ok, beat, out)
    case 'fill':
      return dragIn(auto, turn, dt, now, beat, out)
    case 'readAll':
      auto.readFor = f32Add(auto.readFor, dt)
      if (auto.readFor >= f32(Tuning.okAfter)) {
        ok()
        auto.readFor = 0
        beat('sentenceRead')
      }
      return false
    default:
      auto.dragging = false
      auto.pickedFor = 0
      auto.waitFor = 0
      auto.readFor = 0
      return false
  }
}

/** Tap a flying letter as it comes near; once one is picked, the grown-up's ok. */
function catchFlying(
  auto: AutoFiller, turn: ReadingTurn.ReadingTurn, dt: number, now: number, ok: () => void, beat: (name: string) => void,
  out: Pointer.PointerAim,
): boolean {
  const ch = turn.flying
  if (PhonicsChallenge.hasPicked(ch)) {
    auto.pickedFor = f32Add(auto.pickedFor, dt)
    if (auto.pickedFor >= f32(Tuning.okAfter)) {
      ok()
      auto.pickedFor = 0
      beat('letterCaught')
    }
    return false
  }
  if (!PhonicsChallenge.tapCandidate(ch, candidate)) return false
  auto.pickedFor = 0
  return press(out, candidate.x, candidate.y, candidate.x, candidate.y, now)
}

/** Drag the right letter from the tray up to the underlined gap, wait a moment and let go. */
function dragIn(
  auto: AutoFiller, turn: ReadingTurn.ReadingTurn, dt: number, now: number, beat: (name: string) => void,
  out: Pointer.PointerAim,
): boolean {
  const gaps = turn.gaps
  if (auto.dragging) {
    // The finger glides up to the gap, waits a moment and lets go.
    const t = f32Add(auto.dragTime, dt)
    auto.dragTime = t
    if (t < f32Add(f32(Tuning.dragFor), Tuning.releaseAfter)) {
      const k = smooth(sat(t / Tuning.dragFor))
      return press(out, lerp(auto.from.x, auto.to.x, k), lerp(auto.from.y, auto.to.y, k), auto.from.x, auto.from.y, auto.pressAt)
    }
    auto.dragging = false
    auto.waitFor = 0
    beat('gapFilled')
    return false
  }
  auto.waitFor = f32Add(auto.waitFor, dt)
  if (auto.waitFor <= f32(Tuning.dragAfter) || !GapSentence.trayReady(gaps)) return false
  if (!GapSentence.dropPoint(gaps, auto.to) || !GapSentence.rightTile(gaps, auto.from)) return false
  auto.pressAt = now
  auto.dragging = true
  auto.dragTime = 0
  return press(out, auto.from.x, auto.from.y, auto.from.x, auto.from.y, now)
}

/** The finger down at (x, y), pressed since `pressedAt` at (pressX, pressY). */
function press(out: Pointer.PointerAim, x: number, y: number, pressX: number, pressY: number, pressedAt: number): boolean {
  out.x = x
  out.y = y
  out.pressX = pressX
  out.pressY = pressY
  out.pressed = true
  out.pressedAt = pressedAt
  return true
}
