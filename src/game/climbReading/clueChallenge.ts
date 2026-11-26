// Port of FairyWings/Game/ClimbReading/ClueChallenge.swift
import { f32, f32Add } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import type * as Story from '../quest/story'
import * as ReadingTurn from '../reading/readingTurn'
import type * as ClimbSentence from './climbSentence'
import * as ClimbSentences from './climbSentences'
import * as ClimbStop from './climbStop'
import type * as ClueProtocols from './clueProtocols'
import * as ConfirmPulse from './confirmPulse'
import * as GuideOrb from './guideOrb'
import type * as ReadingCast from './readingCast'

/**
 * Where the stop is.
 * - `waiting`: not begun.
 * - `arrive`: she's landed: held still, the camera eases to the reading framing, Twinkle gets ready.
 * - `toss`: the sentence is flying up.
 * - `read`: reading a word (or, the gaps way, catching the letters and filling them in).
 * - `wordCheer`: a word was read (its star orb waits, then joins Twinkle).
 * - `allRead`: every word read: a short cheer.
 * - `dissolve`: the words swirl apart.
 * - `arrivals`: the candidates are on their way in; she can move again.
 * - `choose`: every candidate is in: she picks one, from what she read.
 * - `resolve`: she landed on the right one: the confirmation plays.
 * - `done`: over.
 */
export type Phase =
  | 'waiting'
  | 'arrive'
  | 'toss'
  | 'read'
  | 'wordCheer'
  | 'allRead'
  | 'dissolve'
  | 'arrivals'
  | 'choose'
  | 'resolve'
  | 'done'

/** Every phase, in order (`Phase.allCases`). */
export const allPhases: readonly Phase[] = [
  'waiting',
  'arrive',
  'toss',
  'read',
  'wordCheer',
  'allRead',
  'dissolve',
  'arrivals',
  'choose',
  'resolve',
  'done',
]

const ORB_HOVERS_FOR = 0.5

/** Tunables (DESIGN §6.2; starting values). */
export const Tuning = {
  /**
   * She's held this long after landing before Twinkle tosses the sentence, seconds (the camera
   * eases to the reading framing meanwhile).
   */
  arriveFor: 0.7,
  /** The view looks up this far while the candidates arrive, world units (~+180). */
  lookUp: 180,
  /** She may choose this long after the last candidate has arrived, seconds. */
  chooseAfter: 0.2,
  /** On the right one the orb hovers over it this long after it pops, then dives in, seconds. */
  orbHoversFor: ORB_HOVERS_FOR,
  /**
   * The confirmation's length before the stop counts as done, seconds (the orb has dived in by then
   * too): max(ConfirmPulse duration, GuideOrb gatherFor + orbHoversFor + GuideOrb diveFor) + 0.2.
   */
  resolveFor: Math.max(ConfirmPulse.Tuning.duration, GuideOrb.Tuning.gatherFor + ORB_HOVERS_FOR + GuideOrb.Tuning.diveFor) + 0.2,
  /** Twinkle's puzzled look after a wrong pick, seconds. */
  curiousFor: 0.9,
} as const

/** `Tuning.resolveFor` as the Swift's `Float` (the stop's clock is compared with it). */
const RESOLVE_FOR = f32(f32(Math.max(f32(ConfirmPulse.Tuning.duration),
  f32(f32(f32(GuideOrb.Tuning.gatherFor) + f32(ORB_HOVERS_FOR)) + f32(GuideOrb.Tuning.diveFor)))) + f32(0.2))

/**
 * One reading stop on the climb, start to finish (DESIGN §6.2): she lands on the stop's perch and is
 * held for reading, Twinkle tosses the sentence up, she reads it (`ReadingTurn`, whichever way the
 * grown-up picks: the whole sentence, or its missing letters first; a star per word), a short cheer
 * and the words dissolve. Then the candidate perches arrive (the stage brings them in and the view
 * looks up) and she's let go. Nothing shows her the way: she has to remember what she read. Landing
 * on the right one plays the confirmation pulse, the color orb appears over it and dives in (her
 * prize), the decoys go away and the view comes back down: the stop is done. Landing on a wrong one:
 * the world breaks it and drops her back (it tells the challenge) and Twinkle looks puzzled.
 *
 * The final stop has no candidates: it is done as soon as its words have dissolved (no orb).
 *
 * Phases: waiting → arrive → toss → read ⇄ wordCheer → allRead → dissolve → arrivals → choose →
 * resolve → done (the final stop: … → dissolve → done).
 *
 * The reading parts (`ReadingTurn`, `GuideOrb`, `ConfirmPulse`) are shared between the climb's
 * stops; only one challenge runs at a time. Call `begin` when she lands on the stop's perch, `update`
 * every step, and tell it `landed` / `candidateBroke` as they happen.
 */
export type ClueChallenge = {
  /** Which stop this is (0…4; DESIGN's stop 1 is 0). */
  readonly stop: number
  /** The stop's perches. */
  readonly data: ClimbStop.ClimbStop
  /** The shared reading parts. */
  readonly turn: ReadingTurn.ReadingTurn
  readonly orb: GuideOrb.GuideOrb
  readonly pulse: ConfirmPulse.ConfirmPulse
  readonly cast: ReadingCast.ReadingCast
  /** The level it asks for candidates, the look-up and the hold (the climb story; Swift `weak`). */
  stage: ClueProtocols.ClueStage | null
  /** Where it reports the sentence, the stars and the end of the stop (Swift `weak`, with a `didSet`): `setEvents`. */
  readonly events: ClueProtocols.ClimbReadingEvents | null
  /** Where the stop is, and for how long, seconds. */
  phase: Phase
  phaseTime: number
  /** The sentence read here (set by `begin`). */
  sentence: ClimbSentence.ClimbSentence
  /** The candidates the stage brought in, in slot order (empty before the arrivals). Read only. */
  readonly candidates: readonly ClueProtocols.ClueCandidate[]
  /** Wrong perches she has landed on (each counted once). */
  wrongPicks: number
  /** True once every candidate has arrived (or gone) — she may choose. */
  allArrived: boolean
  // Private state (this module only).
  skipPending: boolean
  /** Slots already reacted to as wrong picks (bit per slot). */
  wrongSlots: number
  arrivedFor: number
}

/** `ClueChallenge` with the fields only this module writes made writable. */
type Writable = { -readonly [K in keyof ClueChallenge]: ClueChallenge[K] }

/** Load time (`sentence` starts as `ClimbSentences.finals[0]`). */
export function create(
  stop: number,
  data: ClimbStop.ClimbStop,
  turn: ReadingTurn.ReadingTurn,
  orb: GuideOrb.GuideOrb,
  pulse: ConfirmPulse.ConfirmPulse,
): ClueChallenge {
  return {
    stop, data, turn, orb, pulse, cast: turn.cast, stage: null, events: null, phase: 'waiting', phaseTime: 0,
    sentence: ClimbSentences.finals[0], candidates: [], wrongPicks: 0, allArrived: false, skipPending: false, wrongSlots: 0,
    arrivedFor: 0,
  }
}

/** Swift's `events` setter: also hands `events` to the turn (`turn.events`). */
export function setEvents(challenge: ClueChallenge, events: ClueProtocols.ClimbReadingEvents | null): void {
  const w: Writable = challenge
  w.events = events
  challenge.turn.events = events
}

// MARK: Read-only views for the story and the HUD

/** Nobody talks at a reading stop (yet): the HUD's Skip button stays hidden. */
export function talking(_challenge: ClueChallenge): boolean {
  return false
}

/** The grown-up may still skip the reading (from landing until every word is read). */
export function canSkipReading(challenge: ClueChallenge): boolean {
  switch (challenge.phase) {
    case 'arrive':
      return true
    case 'toss':
    case 'read':
    case 'wordCheer':
      return ReadingTurn.canSkipReading(challenge.turn)
    default:
      return false
  }
}

/** True once the stop is over. */
export function isDone(challenge: ClueChallenge): boolean {
  return challenge.phase === 'done'
}

/** True while it runs (begun, not done). */
export function isActive(challenge: ClueChallenge): boolean {
  return challenge.phase !== 'waiting' && challenge.phase !== 'done'
}

/** The last stop: no candidates, no orb. */
export function isFinal(challenge: ClueChallenge): boolean {
  return ClimbStop.isFinal(challenge.data)
}

/**
 * She's being held for reading (from landing until the candidates are called, or the end of the
 * final stop).
 */
export function holding(challenge: ClueChallenge): boolean {
  switch (challenge.phase) {
    case 'arrive':
    case 'toss':
    case 'read':
    case 'wordCheer':
    case 'allRead':
    case 'dissolve':
      return true
    case 'waiting':
    case 'arrivals':
    case 'choose':
    case 'resolve':
    case 'done':
      return false
  }
}

/** Stars earned at this stop, of one per word. */
export function stars(challenge: ClueChallenge): number {
  return challenge.turn.stars
}

export function starGoal(challenge: ClueChallenge): number {
  return ReadingTurn.starGoal(challenge.turn)
}

/** The right candidate (null before the arrivals, and at the final stop). */
export function targetCandidate(challenge: ClueChallenge): ClueProtocols.ClueCandidate | null {
  const t = challenge.sentence.target
  if (t === null || !(t >= 0 && t < challenge.candidates.length)) return null
  return challenge.candidates[t]
}

// MARK: Driving

/**
 * She landed on the stop's perch: she's held for reading and `reading` is put up, ready for Twinkle
 * to toss. Ignored once begun. Event time.
 */
export function begin(challenge: ClueChallenge, reading: ClimbSentence.ClimbSentence): void {
  if (challenge.phase !== 'waiting') return
  const w: Writable = challenge
  challenge.sentence = reading
  w.candidates = []
  challenge.wrongPicks = 0
  challenge.wrongSlots = 0
  challenge.allArrived = false
  challenge.arrivedFor = 0
  challenge.skipPending = false
  challenge.turn.events = challenge.events
  ReadingTurn.prepare(challenge.turn, reading.id, reading.words, reading.pieces)
  challenge.stage?.holdForReading(true)
  Sidekick.react(challenge.cast.star, StarFace.StarFace.dash, 0.4, StarFace.StarFace.happy, 0.5)
  enter(challenge, 'arrive')
}

/** A grown-up confirmed what she read (the HUD ✓); counts only while she reads a word. */
export function grownUpOk(challenge: ClueChallenge): void {
  if (!isActive(challenge)) return
  ReadingTurn.grownUpOk(challenge.turn)
}

/**
 * A grown-up confirmed from afar the letters, the word or the sentence she's reading
 * (`ReadingTurn.confirm`); counts only while the stop runs.
 */
export function confirm(challenge: ClueChallenge, what: ReadingTurn.ReadingConfirm): void {
  if (!isActive(challenge)) return
  ReadingTurn.confirm(challenge.turn, what)
}

/** A grown-up skipped the reading: every word counts as read (the sentence goes up first if it isn't yet). */
export function skipReading(challenge: ClueChallenge): void {
  if (!canSkipReading(challenge)) return
  challenge.skipPending = true
}

/** Nothing to skip (nobody talks at a reading stop). */
export function skipTalk(_challenge: ClueChallenge): void {}

/**
 * She landed on `candidate`. The right one resolves the stop; a wrong one (the world breaks it)
 * makes Twinkle puzzled. Others are ignored. (Swift `landed(on:)`.)
 */
export function landed(challenge: ClueChallenge, candidate: ClueProtocols.ClueCandidate): void {
  if (challenge.phase !== 'arrivals' && challenge.phase !== 'choose') return
  const slot = slotOf(challenge, candidate)
  if (slot === null) return
  if (slot === challenge.sentence.target) resolve(challenge, candidate)
  else wrong(challenge, slot)
}

/**
 * A candidate broke (the world handles the breaking and her fall-back). A wrong one counts as a
 * wrong pick if `landed` didn't already say so.
 */
export function candidateBroke(challenge: ClueChallenge, candidate: ClueProtocols.ClueCandidate): void {
  if (challenge.phase !== 'arrivals' && challenge.phase !== 'choose') return
  const slot = slotOf(challenge, candidate)
  if (slot === null || slot === challenge.sentence.target) return
  wrong(challenge, slot)
}

/**
 * One step. `view` is the camera's view (world units), `aim` the reading finger on screen (null when
 * nothing points), `input` for the grown-up's typed "ok". Steps the shared reading parts too. Frame
 * path.
 */
export function update(
  challenge: ClueChallenge,
  dt: number,
  now: number,
  view: Story.QuestView,
  aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  challenge.phaseTime = f32Add(challenge.phaseTime, dt)

  // A skip asked for before the toss: the sentence goes up now, read.
  if (challenge.skipPending) {
    challenge.skipPending = false
    if (challenge.phase === 'arrive') toss(challenge, view)
    ReadingTurn.skipReading(challenge.turn)
  }
  if (challenge.phase === 'arrive' && challenge.phaseTime >= f32(Tuning.arriveFor)) toss(challenge, view)

  ReadingTurn.update(challenge.turn, dt, now, view, aim, input)

  switch (challenge.phase) {
    case 'waiting':
    case 'done':
    case 'arrive':
    case 'choose':
      break
    case 'toss':
    case 'read':
    case 'wordCheer':
    case 'allRead':
      followTurn(challenge)
      break
    case 'dissolve':
      if (ReadingTurn.finished(challenge.turn)) dissolved(challenge)
      break
    case 'arrivals':
      challenge.allArrived = everyCandidateIn(challenge)
      challenge.arrivedFor = challenge.allArrived ? f32Add(challenge.arrivedFor, dt) : 0
      if (challenge.allArrived && challenge.arrivedFor >= f32(Tuning.chooseAfter)) enter(challenge, 'choose')
      break
    case 'resolve':
      updateResolve(challenge)
      break
  }

  GuideOrb.update(challenge.orb, dt, view)
  ConfirmPulse.update(challenge.pulse, dt)
}

/** The orb hovers, then dives into the right one; the stop is done once the confirmation has played. */
function updateResolve(challenge: ClueChallenge): void {
  const orb = challenge.orb
  const t = targetCandidate(challenge)
  if (orb.mode === 'beckoning' && orb.modeTime >= f32(Tuning.orbHoversFor) && t !== null) GuideOrb.dive(orb, t)
  if (challenge.phaseTime >= RESOLVE_FOR) finish(challenge)
}

// MARK: Drawing

/** The orb and the confirmation's rings, in the world camera view (the story's world slot). Frame path. */
export function drawWorld(challenge: ClueChallenge, r: Quads.Quads, alpha: number): void {
  GuideOrb.draw(challenge.orb, r, alpha)
  ConfirmPulse.draw(challenge.pulse, r, alpha)
}

/** The sentence's backdrop, the wand stream and the sentence, in the screen view. Frame path. */
export function drawScreen(challenge: ClueChallenge, r: Quads.Quads, alpha: number): void {
  ReadingTurn.drawScreen(challenge.turn, r, alpha)
}

// MARK: Beats

function enter(challenge: ClueChallenge, p: Phase): void {
  challenge.phase = p
  challenge.phaseTime = 0
}

/** Twinkle tosses the sentence up. */
function toss(challenge: ClueChallenge, view: Story.QuestView): void {
  ReadingTurn.toss(challenge.turn, view)
  enter(challenge, 'toss')
}

/** While reading, the stop's phase follows the turn's. */
function followTurn(challenge: ClueChallenge): void {
  const next = phaseOfTurn(challenge.turn.phase)
  if (next === challenge.phase) return
  enter(challenge, next)
  if (next === 'dissolve' && ReadingTurn.finished(challenge.turn)) dissolved(challenge)
}

function phaseOfTurn(p: ReadingTurn.Phase): Phase {
  switch (p) {
    case 'idle':
    case 'toss':
      return 'toss'
    case 'read':
    case 'fly':
    case 'rise':
    case 'fill':
    case 'readAll':
      return 'read'
    case 'wordCheer':
      return 'wordCheer'
    case 'allRead':
      return 'allRead'
    case 'dissolve':
    case 'done':
      return 'dissolve'
  }
}

/** The words are gone: the final stop is over; at a clue stop the candidates come in. */
function dissolved(challenge: ClueChallenge): void {
  if (isFinal(challenge)) {
    challenge.stage?.holdForReading(false)
    finish(challenge)
    return
  }
  callCandidates(challenge)
}

/** The candidates come in, the view looks up and she's free to fly to them. */
function callCandidates(challenge: ClueChallenge): void {
  const stage = challenge.stage
  const t = challenge.sentence.target
  if (stage !== null && t !== null) {
    const w: Writable = challenge
    w.candidates = stage.bringCandidates(challenge.stop, challenge.sentence.looks, t, challenge.sentence.pictures)
    stage.lookUp(Tuning.lookUp)
    stage.holdForReading(false)
  }
  Sidekick.react(challenge.cast.star, StarFace.StarFace.curious, 0.8)
  challenge.arrivedFor = 0
  enter(challenge, 'arrivals')
}

/** True when every candidate has arrived or is gone (broken / dismissed) — and there is one. */
function everyCandidateIn(challenge: ClueChallenge): boolean {
  if (challenge.candidates.length === 0) return false
  for (const c of challenge.candidates) if (!c.arrived() && !c.gone()) return false
  return true
}

/** The slot `candidate` is in, or null if it isn't one of this stop's. */
function slotOf(challenge: ClueChallenge, candidate: ClueProtocols.ClueCandidate): number | null {
  const i = challenge.candidates.indexOf(candidate)
  return i < 0 ? null : i
}

/**
 * The right one: the confirmation, the orb appears over it (then dives in), the decoys go, the view
 * comes down.
 */
function resolve(challenge: ClueChallenge, candidate: ClueProtocols.ClueCandidate): void {
  ConfirmPulse.start(challenge.pulse, candidate)
  GuideOrb.appear(challenge.orb, candidate, challenge.sentence.namedColor)
  challenge.stage?.dismissDecoys(challenge.stop)
  challenge.stage?.lookUp(0)
  enter(challenge, 'resolve')
}

/** A wrong one (once per slot): Twinkle's puzzled. */
function wrong(challenge: ClueChallenge, slot: number): void {
  const bit = 1 << Math.min(slot, 31)
  if ((challenge.wrongSlots & bit) !== 0) return
  challenge.wrongSlots |= bit
  challenge.wrongPicks += 1
  Sidekick.react(challenge.cast.star, StarFace.StarFace.curious, Tuning.curiousFor)
}

function finish(challenge: ClueChallenge): void {
  enter(challenge, 'done')
  challenge.events?.readingFinished(challenge.stop)
}
