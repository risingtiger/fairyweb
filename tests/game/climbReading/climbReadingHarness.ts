// FairyWingsTests/ClimbReadingTests.swift's stand-ins (`FakeCandidate`, `FakeStage`,
// `FakeReadingEvents`) and `ClimbReadingHarness`: the climb's reading on a fake clock with a fake
// stage (no art, no audio): Crystal stands on a stop perch at (−200, −600), Twinkle beside her, the
// camera still above.
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { lerp } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import type * as PerchLook from '../../../src/game/climb/perchLook'
import * as ClimbReading from '../../../src/game/climbReading/climbReading'
import type * as ClimbSentence from '../../../src/game/climbReading/climbSentence'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import type * as ClimbStop from '../../../src/game/climbReading/climbStop'
import * as ClueChallenge from '../../../src/game/climbReading/clueChallenge'
import type * as ClueProtocols from '../../../src/game/climbReading/clueProtocols'
import * as ReadingCast from '../../../src/game/climbReading/readingCast'
import * as Controls from '../../../src/game/config/controls'
import type * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Effects from '../../../src/game/fx/effects'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import type * as SkySight from '../../../src/game/pool/skySight'
import type * as Story from '../../../src/game/quest/story'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import { recordingSound } from '../quest/harness'
import type { RecordingSound } from '../quest/harness'

/**
 * A perch a clue can point at, with no art: it arrives when the test says so and remembers the
 * confirmation wash it was given (the brightest it got, and how many times it rose past 0.9).
 */
export type FakeCandidate = ClueProtocols.ClueCandidate & {
  readonly lookValue: PerchLook.PerchLook
  x: number
  y: number
  isArrived: boolean
  isGone: boolean
  glowValue: number
  brightest: number
  washes: number
}

export function fakeCandidate(look: PerchLook.PerchLook, x: number, y: number): FakeCandidate {
  const c: FakeCandidate = {
    lookValue: look, x, y, isArrived: false, isGone: false, glowValue: 0, brightest: 0, washes: 0,
    look: () => c.lookValue,
    surfaceX: () => c.x,
    surfaceY: () => c.y,
    arrived: () => c.isArrived,
    gone: () => c.isGone,
    glow: () => c.glowValue,
    setGlow: (g) => {
      const old = c.glowValue
      c.glowValue = g
      c.brightest = Math.max(c.brightest, g)
      if (g > 0.9 && old <= 0.9) c.washes += 1
    },
  }
  return c
}

export type Brought = { stop: number; looks: readonly PerchLook.PerchLook[]; target: number; pictures: readonly SkySight.SkySight[] }

/** The level, as far as a reading stop can tell: it records what it was asked and lays the candidates out in a row above the stop. */
export type FakeStage = {
  stage: ClueProtocols.ClueStage
  brought: Brought[]
  candidates: FakeCandidate[]
  dismissed: number[]
  lookUps: number[]
  holds: boolean[]
}

/** Where the row of candidates sits, world units. */
export const ROW_Y = -1300
export const SPREAD = 600

export function fakeStage(): FakeStage {
  const f: FakeStage = {
    brought: [], candidates: [], dismissed: [], lookUps: [], holds: [],
    stage: {
      bringCandidates: (stop, looks, target, pictures) => {
        f.brought.push({ stop, looks, target, pictures })
        const middle = (looks.length - 1) / 2
        f.candidates = looks.map((look, i) => fakeCandidate(look, (i - middle) * SPREAD * (looks.length === 2 ? 2.2 : 1), ROW_Y))
        return f.candidates
      },
      dismissDecoys: (stop) => {
        f.dismissed.push(stop)
        for (const c of decoys(f)) c.isGone = true
      },
      lookUp: (amount) => void f.lookUps.push(amount),
      holdForReading: (on) => void f.holds.push(on),
    },
  }
  return f
}

/** She's held for reading now. */
export const held = (f: FakeStage): boolean => f.holds.at(-1) ?? false
/** The right one of the latest stop. */
export function target(f: FakeStage): FakeCandidate | null {
  const b = f.brought.at(-1)
  return b === undefined ? null : f.candidates[b.target]
}
/** The wrong ones of the latest stop. */
export function decoys(f: FakeStage): FakeCandidate[] {
  const b = f.brought.at(-1)
  return b === undefined ? [] : f.candidates.filter((_, i) => i !== b.target)
}
export function arriveAll(f: FakeStage): void {
  for (const c of f.candidates) c.isArrived = true
}

/** Records what the reading tells the story. */
export type FakeReadingEvents = {
  events: ClueProtocols.ClimbReadingEvents
  stars: { count: number; goal: number }[]
  sentences: { id: string; locked: boolean }[]
  finished: number[]
}

export function fakeReadingEvents(): FakeReadingEvents {
  const f: FakeReadingEvents = {
    stars: [], sentences: [], finished: [],
    events: {
      readingStars: (count, goal) => void f.stars.push({ count, goal }),
      readingSentence: (id, locked) => void f.sentences.push({ id, locked }),
      readingFinished: (stop) => void f.finished.push(stop),
    },
  }
  return f
}

export type ClimbReadingHarness = {
  player: Player.Player
  star: Sidekick.Sidekick
  effects: Effects.Effects
  sound: RecordingSound
  input: InputState.InputState
  stage: FakeStage
  events: FakeReadingEvents
  reading: ClimbReading.ClimbReading
  /** The camera's view (still: the stage's framing isn't simulated). */
  view: Story.QuestView
  now: number
  pressClock: number
  /** The grown-up's say over the reading pool (seeded, so a harness's climb is always the same). */
  pool: PhraseSettings.PhraseSettings
}

/**
 * `only` (phrase ids): every other phrase of the pool is switched off, so the forks read these
 * (repeating them when there are fewer than forks).
 */
export function climbReadingHarness(
  options: { stops?: readonly ClimbStop.ClimbStop[]; seed?: number; only?: string[]; mode?: PhonicsSettings.ReadingMode } = {},
): ClimbReadingHarness {
  const player = Player.create()
  Player.reset(player, -200, -600, 1)
  const star = Sidekick.create(null)
  Sidekick.reset(star, player)
  const pool = PhraseSettings.create(false, options.seed ?? 1)
  const only = options.only
  if (only !== undefined) for (const p of Phrases.all) if (!only.includes(p.id)) PhraseSettings.setUsed(pool, false, p.id)
  const effects = Effects.create()
  const sound = recordingSound()
  const reading = ClimbReading.create(ReadingCast.create(player, star, effects, sound), options.stops ?? ClimbSentences.stops)
  const stage = fakeStage()
  const events = fakeReadingEvents()
  ClimbReading.setStage(reading, stage.stage)
  ClimbReading.setEvents(reading, events.events)
  const mode = options.mode ?? 'wholeSentence'
  ClimbReading.start(reading, pool, () => mode)
  return {
    player, star, effects, sound, input: InputState.create(Controls.ACTION_COUNT), stage, events, reading,
    view: { x: 0, y: -900, width: 1440, height: 1080 }, now: 1000, pressClock: 500, pool,
  }
}

/** The sentence stop `n` reads. */
export const sentence = (h: ClimbReadingHarness, n: number): ClimbSentence.ClimbSentence => ClimbReading.sentence(h.reading, n)
export const stop = (h: ClimbReadingHarness, n: number): ClueChallenge.ClueChallenge => h.reading.challenges[n]

export function step(h: ClimbReadingHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Sidekick.update(h.star, GameLoop.dt, h.player)
    ClimbReading.update(h.reading, GameLoop.dt, h.now, h.view, aim, h.input)
    Effects.update(h.effects, GameLoop.dt)
  }
}

export function run(h: ClimbReadingHarness, seconds: number, aim: Pointer.PointerAim | null = null): void {
  step(h, Math.round(seconds / GameLoop.dt), aim)
}

/** Steps until `condition` holds (true) or `seconds` pass (false). */
export function until(h: ClimbReadingHarness, seconds: number, condition: () => boolean): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    step(h)
    left -= 1
  }
  return condition()
}

/** A press on letter `n` held for one step (a tap). */
export function tapAim(h: ClimbReadingHarness, n: number): Pointer.PointerAim {
  h.pressClock += 1
  const sign = h.reading.sign
  const p = SentenceSign.slot(sign, n, { x: 0, y: 0 })
  const y = p.y + 0.15 * sign.letterHeight
  return { x: p.x, y, pressX: p.x, pressY: y, pressed: true, pressedAt: h.pressClock }
}

/** Taps letter `n` (a few steps down, then up). */
export function tap(h: ClimbReadingHarness, n: number): void {
  const a = tapAim(h, n)
  step(h, 6, a)
  step(h, 2)
}

/** Swipes word `w` from its first letter to its last. */
export function swipe(h: ClimbReadingHarness, w: number): void {
  const sign = h.reading.sign
  const first = SentenceSign.firstLetter(sign, w)
  const last = first + SentenceSign.letterCountOfWord(sign, w) - 1
  h.pressClock += 1
  const down = 0.15 * sign.letterHeight
  const s = SentenceSign.slot(sign, first, { x: 0, y: 0 })
  const e = SentenceSign.slot(sign, last, { x: 0, y: 0 })
  for (let k = 0; k <= 20; k++) {
    const x = lerp(s.x, e.x, k / 20)
    const y = lerp(s.y, e.y, k / 20) + down
    step(h, 1, { x, y, pressX: s.x, pressY: s.y + down, pressed: true, pressedAt: h.pressClock })
  }
  step(h, 2)
}

/** Reads the current word: every sound (tap + ok), then the swipe + ok. */
export function readCurrentWord(h: ClimbReadingHarness): void {
  const sign = h.reading.sign
  const w = h.reading.reader.word
  const first = SentenceSign.firstLetter(sign, w)
  for (let k = 0; k < SentenceSign.letterCountOfWord(sign, w); k++) {
    tap(h, first + k)
    ClimbReading.grownUpOk(h.reading)
    step(h)
  }
  if (ClimbReading.phase(h.reading) === 'read') {
    swipe(h, w)
    ClimbReading.grownUpOk(h.reading)
    step(h)
  }
}

/** Reads every word of the running stop, until the all-read cheer. */
export function readEverything(h: ClimbReadingHarness): void {
  for (;;) {
    const p = ClimbReading.phase(h.reading)
    if (p !== 'read' && p !== 'wordCheer' && p !== 'toss') return
    if (p === 'read') readCurrentWord(h)
    else step(h)
  }
}

/**
 * Plays stop `n` the quick way: lands, the grown-up skips the reading, every candidate arrives and
 * she lands on the right one.
 */
export function playQuickly(h: ClimbReadingHarness, n: number): void {
  ClimbReading.landedOnStop(h.reading, n)
  ClimbReading.skipReading(h.reading)
  const c = stop(h, n)
  if (ClueChallenge.isFinal(c)) {
    until(h, 10, () => ClueChallenge.isDone(c))
    return
  }
  until(h, 10, () => c.phase === 'arrivals')
  arriveAll(h.stage)
  until(h, 5, () => c.phase === 'choose')
  const t = target(h.stage)
  if (t !== null) ClimbReading.landed(h.reading, t)
  until(h, 5, () => ClueChallenge.isDone(c))
}
