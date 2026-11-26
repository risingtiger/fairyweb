// Port of FairyWings/Game/ClimbReading/ClimbReading.swift
import * as Rng from '../../engine/core/rng'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import type * as PhonicsSettings from '../config/phonicsSettings'
import * as StarOrbs from '../fx/starOrbs'
import * as WandStream from '../fx/wandStream'
import type * as PhraseChoice from '../pool/phraseChoice'
import * as PhrasePool from '../pool/phrasePool'
import * as Phrases from '../pool/phrases'
import * as PhraseSettings from '../pool/phraseSettings'
import type * as Story from '../quest/story'
import * as OrbGlyphs from '../reading/orbGlyphs'
import * as ReadAlong from '../reading/readAlong'
import * as ReadingTurn from '../reading/readingTurn'
import * as SentenceSign from '../reading/sentenceSign'
import * as ClimbSentence from './climbSentence'
import * as ClimbSentences from './climbSentences'
import * as ClimbStop from './climbStop'
import * as ClueChallenge from './clueChallenge'
import type * as ClueProtocols from './clueProtocols'
import * as ConfirmPulse from './confirmPulse'
import * as GuideOrb from './guideOrb'
import type * as ReadingCast from './readingCast'

/**
 * The climb's five reading stops, in order (DESIGN §1 beat 5, §6): which one is running, starting
 * the next when the story says she has landed on its perch, and the reading parts they all share —
 * one sentence sign, read-along, wand stream and swirl of star orbs (made once, at load), one color
 * orb and one confirmation pulse.
 *
 * The climb story owns it, implements `ClueStage` (perches, the camera's look-up, holding her) and
 * `ClimbReadingEvents` (the HUD), and drives it:
 * - every step, after the actors: `update`;
 * - as things happen: `landedOnStop` (she landed on a reading stop's perch), `landed` and
 *   `candidateBroke` (candidates), `grownUpOk`, `skipReading`;
 * - drawing: `drawWorld` in the story's world slot, `starOrbs` (back before Twinkle, front after
 *   her, like Level 1), `drawScreen` in the screen view.
 *
 * Stops are numbered from 0 (DESIGN's stop 1 is stop 0). Nothing here allocates after `create`
 * (except beginning a stop, an event).
 */
export type ClimbReading = {
  /** Who the reading directs. */
  readonly cast: ReadingCast.ReadingCast
  /** The shared reading parts (one of each for the whole climb). */
  readonly sign: SentenceSign.SentenceSign
  readonly reader: ReadAlong.ReadAlong
  readonly stream: WandStream.WandStream
  readonly starOrbs: StarOrbs.StarOrbs
  readonly turn: ReadingTurn.ReadingTurn
  readonly orb: GuideOrb.GuideOrb
  readonly pulse: ConfirmPulse.ConfirmPulse
  /** The stops, in order. */
  readonly challenges: readonly ClueChallenge.ClueChallenge[]
  /** The level the stops ask for candidates, the look-up and the hold (Swift `weak`, with a `didSet`): `setStage`. */
  readonly stage: ClueProtocols.ClueStage | null
  /** Where the stops report the sentence, the stars and their ends (Swift `weak`, with a `didSet`): `setEvents`. */
  readonly events: ClueProtocols.ClimbReadingEvents | null
  /** The stop running now (null between stops). */
  activeStop: number | null
  /**
   * The phrases the forks read, in stop order: picked from the reading pool when the climb starts
   * (`start`), each looked at again as its stop begins; the slot each one's picture stands on; and
   * the line the last stop reads (Level 2's own, one at random). Read only.
   */
  readonly picks: readonly PhraseChoice.PhraseChoice[]
  readonly targets: readonly number[]
  finalLine: ClimbSentence.ClimbSentence
  // Private state (this module only).
  /** The grown-up's say over the pool and the way the challenges go now (the story's). */
  pool: PhraseSettings.PhraseSettings
  mode: () => PhonicsSettings.ReadingMode
  readonly stops: readonly ClimbStop.ClimbStop[]
}

/** `ClimbReading` with the fields only this module writes made writable. */
type Writable = { -readonly [K in keyof ClimbReading]: ClimbReading[K] }

const WHOLE_SENTENCE = (): PhonicsSettings.ReadingMode => 'wholeSentence'

/** Makes the shared parts and one challenge per stop (load time). */
export function create(
  cast: ReadingCast.ReadingCast,
  stops: readonly ClimbStop.ClimbStop[] = ClimbSentences.stops,
): ClimbReading {
  const sign = SentenceSign.create()
  const reader = ReadAlong.create(sign)
  const stream = WandStream.create()
  const starOrbs = StarOrbs.create()
  const turn = ReadingTurn.createWithParts(cast, sign, reader, stream, starOrbs)
  const orb = GuideOrb.create(cast.effects, cast.sound)
  const pulse = ConfirmPulse.create(cast)
  const reading: ClimbReading = {
    cast, sign, reader, stream, starOrbs, turn, orb, pulse,
    challenges: stops.map((data, n) => ClueChallenge.create(n, data, turn, orb, pulse)),
    stage: null, events: null, activeStop: null, picks: [], targets: [], finalLine: ClimbSentences.finals[0],
    pool: PhraseSettings.create(), mode: WHOLE_SENTENCE, stops,
  }
  pickPhrases(reading)
  // Lay out every letter the climb may show now, so putting a sentence up later is cheap.
  const texts = Phrases.all.flatMap((p) => p.variants).concat(ClimbSentences.finals.map((f) => f.text))
  for (const text of texts) for (const c of text) if (c !== ' ') OrbGlyphs.layout(c)
  return reading
}

/** Swift's `stage` setter: also hands it to every challenge. */
export function setStage(reading: ClimbReading, stage: ClueProtocols.ClueStage | null): void {
  const w: Writable = reading
  w.stage = stage
  for (const c of reading.challenges) c.stage = stage
}

/** Swift's `events` setter: also hands it to the turn and every challenge. */
export function setEvents(reading: ClimbReading, events: ClueProtocols.ClimbReadingEvents | null): void {
  const w: Writable = reading
  w.events = events
  reading.turn.events = events
  for (const c of reading.challenges) ClueChallenge.setEvents(c, events)
}

/**
 * The climb starts: its phrases picked again with the grown-up's say over the pool (null: keep the
 * current settings), read `mode`'s way (the story's: the grown-up's pick, else the tree's own).
 * Event time; `mode` is kept and asked again at each stop.
 */
export function start(
  reading: ClimbReading,
  pool: PhraseSettings.PhraseSettings | null,
  mode: () => PhonicsSettings.ReadingMode,
): void {
  if (pool !== null) reading.pool = pool
  reading.mode = mode
  pickPhrases(reading)
}

/** A phrase for every fork, a slot for each one's picture and a last line. */
function pickPhrases(reading: ClimbReading): void {
  const w: Writable = reading
  const forks = reading.stops.filter((s) => !ClimbStop.isFinal(s))
  const pool = reading.pool
  w.picks = PhrasePool.pick(forks.length, pool, reading.mode(), PhrasePool.fewGaps)
  w.targets = forks.map((f) => Rng.int(pool.rng, Math.max(1, f.looks.length)))
  reading.finalLine = ClimbSentences.finals[Rng.int(pool.rng, ClimbSentences.finals.length)]
}

// MARK: Read-only views for the story and the HUD

/** The challenge running now. */
export function active(reading: ClimbReading): ClueChallenge.ClueChallenge | null {
  return reading.activeStop === null ? null : reading.challenges[reading.activeStop]
}

/** The next stop to run (the first not done), or null when every stop is done. */
export function nextStop(reading: ClimbReading): number | null {
  for (const c of reading.challenges) if (!ClueChallenge.isDone(c)) return c.stop
  return null
}

/** The sentence stop `n` reads. Event time (a fork's is made from its pick: allocates). (Swift `sentence(at:)`.) */
export function sentence(reading: ClimbReading, n: number): ClimbSentence.ClimbSentence {
  const stop = n >= 0 && n < reading.stops.length ? reading.stops[n] : null
  if (stop === null || ClimbStop.isFinal(stop) || !(n < reading.picks.length)) return reading.finalLine
  return ClimbSentence.create(reading.picks[n], stop.looks, reading.targets[n])
}

/** Every stop is done (the last one's words have dissolved). */
export function allDone(reading: ClimbReading): boolean {
  return nextStop(reading) === null
}

/** Nobody talks at the reading stops (yet). */
export function talking(_reading: ClimbReading): boolean {
  return false
}

/** The grown-up may skip the reading now. */
export function canSkipReading(reading: ClimbReading): boolean {
  const c = active(reading)
  return c === null ? false : ClueChallenge.canSkipReading(c)
}

/** She's held for reading now. */
export function holding(reading: ClimbReading): boolean {
  const c = active(reading)
  return c === null ? false : ClueChallenge.holding(c)
}

/** The active stop's phase (null between stops). */
export function phase(reading: ClimbReading): ClueChallenge.Phase | null {
  const c = active(reading)
  return c === null ? null : c.phase
}

// MARK: Driving

/**
 * She landed on reading stop `n`'s perch: if it is the next stop and none is running, it begins.
 * Returns true if it began (landing there again later does nothing). Event time.
 */
export function landedOnStop(reading: ClimbReading, n: number): boolean {
  if (reading.activeStop !== null || n !== nextStop(reading)) return false
  reading.activeStop = n
  if (n >= 0 && n < reading.picks.length) {
    // As the grown-up has the pool now (a phrase since ruled out is swapped).
    const picks = reading.picks as PhraseChoice.PhraseChoice[]
    const avoiding = new Set(picks.map((p) => p.phrase.id))
    picks[n] = PhrasePool.refresh(picks[n], reading.pool, reading.mode(), PhrasePool.fewGaps, avoiding)
  }
  ClueChallenge.begin(reading.challenges[n], sentence(reading, n))
  return true
}

/** She landed on a candidate perch (passed on to the running stop). (Swift `landed(on:)`.) */
export function landed(reading: ClimbReading, candidate: ClueProtocols.ClueCandidate): void {
  const c = active(reading)
  if (c !== null) ClueChallenge.landed(c, candidate)
}

/** A candidate perch broke (passed on to the running stop). */
export function candidateBroke(reading: ClimbReading, candidate: ClueProtocols.ClueCandidate): void {
  const c = active(reading)
  if (c !== null) ClueChallenge.candidateBroke(c, candidate)
}

/** A grown-up confirmed what she read (the HUD ✓). */
export function grownUpOk(reading: ClimbReading): void {
  const c = active(reading)
  if (c !== null) ClueChallenge.grownUpOk(c)
}

/** A grown-up skipped the reading. */
export function skipReading(reading: ClimbReading): void {
  const c = active(reading)
  if (c !== null) ClueChallenge.skipReading(c)
}

/** A grown-up confirmed from afar the letters, the word or the sentence (passed on to the running stop). */
export function confirm(reading: ClimbReading, what: ReadingTurn.ReadingConfirm): void {
  const c = active(reading)
  if (c !== null) ClueChallenge.confirm(c, what)
}

/** Nothing to skip (nobody talks at the reading stops). */
export function skipTalk(_reading: ClimbReading): void {}

/**
 * One step: the running stop (which steps the shared parts), or, between stops, the shared parts
 * alone so they settle (the sign fades, sparkles finish, the stars keep swirling). Frame path.
 */
export function update(
  reading: ClimbReading,
  dt: number,
  now: number,
  view: Story.QuestView,
  aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  const c = active(reading)
  if (c !== null) {
    ClueChallenge.update(c, dt, now, view, aim, input)
    if (ClueChallenge.isDone(c)) reading.activeStop = null
    return
  }
  ReadingTurn.update(reading.turn, dt, now, view, aim, input)
  GuideOrb.update(reading.orb, dt, view)
  ConfirmPulse.update(reading.pulse, dt)
}

// MARK: Drawing

/** The color orb and the confirmation's rings, in the world camera view. Frame path. */
export function drawWorld(reading: ClimbReading, r: Quads.Quads, alpha: number): void {
  GuideOrb.draw(reading.orb, r, alpha)
  ConfirmPulse.draw(reading.pulse, r, alpha)
}

/** The sentence's backdrop, the wand stream and the sentence, in the screen view. Frame path. */
export function drawScreen(reading: ClimbReading, r: Quads.Quads, alpha: number): void {
  ReadingTurn.drawScreen(reading.turn, r, alpha)
}
