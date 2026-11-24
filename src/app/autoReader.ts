// Port of FairyWings/App/AutoReader.swift
import { f32, f32Add, lerp, sat } from '../engine/core/math'
import type { Vec2 } from '../engine/core/math'
import type * as Pointer from '../engine/input/pointer'
import type * as WandStream from '../game/fx/wandStream'
import * as ReadAlong from '../game/reading/readAlong'
import * as SentenceSign from '../game/reading/sentenceSign'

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
  // Private.
  move: Move
  clock: number
  step: ReadAlong.Step
  word: number
  letter: number
  pressAt: number
}

/** What the finger is doing. */
type Move = 'wait' | 'press' | 'release' | 'okSent' | 'swipe'

export function create(): AutoReader {
  return { move: 'wait', clock: 0, step: 'off', word: -1, letter: -1, pressAt: 0 }
}

const slotA: Vec2 = { x: 0, y: 0 }
const slotB: Vec2 = { x: 0, y: 0 }

/**
 * One step of reading `sign` with `reader` (the wand stream says when a lit letter is reached).
 * Fills `out` with the finger's aim on screen and returns true, or returns false while it's
 * lifted. Frame path.
 */
export function read(
  auto: AutoReader, reader: ReadAlong.ReadAlong, sign: SentenceSign.SentenceSign, stream: WandStream.WandStream, dt: number,
  now: number, ok: () => void, beat: (name: string) => void, out: Pointer.PointerAim,
): boolean {
  const r = reader
  if (r.step !== auto.step || r.word !== auto.word || r.letter !== auto.letter) {
    auto.step = r.step
    auto.word = r.word
    auto.letter = r.letter
    auto.move = 'wait'
    auto.clock = 0
  }
  auto.clock = f32Add(auto.clock, dt)
  if (r.step === 'off') return false
  if (r.step === 'sounds') return sounds(auto, r, sign, stream, now, ok, beat, out)
  return swipeWord(auto, r, sign, now, ok, beat, out)
}

/** Tap the current letter, hold, let go, the grown-up's ok (retried if it didn't count). */
function sounds(
  auto: AutoReader, r: ReadAlong.ReadAlong, sign: SentenceSign.SentenceSign, stream: WandStream.WandStream, now: number,
  ok: () => void, beat: (name: string) => void, out: Pointer.PointerAim,
): boolean {
  const n = ReadAlong.currentLetter(r)
  switch (auto.move) {
    case 'wait':
      if (auto.clock <= f32(Tuning.tapAfter)) return false
      auto.move = 'press'
      auto.clock = 0
      auto.pressAt = now
      return at(auto, sign, n, -1, 0, n, out)
    case 'press':
      if (r.lit >= 0 && stream.reach >= 1) beat('letterLit')
      if (auto.clock > f32(Tuning.tapHold)) {
        auto.move = 'release'
        auto.clock = 0
        return false
      }
      return at(auto, sign, n, -1, 0, n, out)
    case 'release':
      if (auto.clock > f32(Tuning.okAfter)) {
        ok()
        auto.move = 'okSent'
        auto.clock = 0
      }
      return false
    case 'okSent':
    case 'swipe':
      if (auto.clock > f32(Tuning.retryAfter)) {
        auto.move = 'wait'
        auto.clock = 0
      }
      return false
  }
}

/** Swipe the word from its first letter to its last, let go, the grown-up's ok. */
function swipeWord(
  auto: AutoReader, r: ReadAlong.ReadAlong, sign: SentenceSign.SentenceSign, now: number, ok: () => void,
  beat: (name: string) => void, out: Pointer.PointerAim,
): boolean {
  const first = SentenceSign.firstLetter(sign, r.word)
  const last = first + SentenceSign.letterCountOfWord(sign, r.word) - 1
  switch (auto.move) {
    case 'wait':
      if (auto.clock <= f32(Tuning.swipeAfter)) return false
      auto.move = 'swipe'
      auto.clock = 0
      auto.pressAt = now
      return at(auto, sign, first, -1, 0, first, out)
    case 'swipe':
      if (auto.clock > f32Add(f32(Tuning.swipeFor), 0.1)) {
        auto.move = 'release'
        auto.clock = 0
        return false
      }
      return at(auto, sign, first, last, sat(auto.clock / Tuning.swipeFor), first, out)
    case 'release':
      if (r.swipes > 0) beat('wordSwiped')
      if (auto.clock > f32(Tuning.wordOkAfter)) {
        ok()
        auto.move = 'okSent'
        auto.clock = 0
      }
      return false
    case 'okSent':
    case 'press':
      if (auto.clock > f32(Tuning.retryAfter)) {
        auto.move = 'wait'
        auto.clock = 0
      }
      return false
  }
}

/**
 * The finger on letter `n` (or `u` of the way from it toward letter `m`, when `m` ≥ 0), a little
 * below the letters' middle, pressed since `pressAt` at letter `f`. Swift's nested `at(_:toward:u:from:)`.
 */
function at(
  auto: AutoReader, sign: SentenceSign.SentenceSign, n: number, m: number, u: number, f: number, out: Pointer.PointerAim,
): boolean {
  const p = SentenceSign.slot(sign, n, slotA)
  let x = p.x
  let y = p.y
  if (m >= 0) {
    const q = SentenceSign.slot(sign, m, slotB)
    x = lerp(x, q.x, u)
    y = lerp(y, q.y, u)
  }
  const down = 0.15 * sign.letterHeight
  const s = SentenceSign.slot(sign, f, slotB)
  out.x = x
  out.y = y + down
  out.pressX = s.x
  out.pressY = s.y + down
  out.pressed = true
  out.pressedAt = auto.pressAt
  return true
}
