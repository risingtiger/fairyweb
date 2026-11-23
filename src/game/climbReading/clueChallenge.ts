// Port of FairyWings/Game/ClimbReading/ClueChallenge.swift
// SKELETON: signatures only
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import type * as Story from '../quest/story'
import type * as ReadingTurn from '../reading/readingTurn'
import type * as ClimbSentence from './climbSentence'
import type * as ClimbStop from './climbStop'
import type * as ClueProtocols from './clueProtocols'
import * as ConfirmPulse from './confirmPulse'
import * as GuideOrb from './guideOrb'
import type * as ReadingCast from './readingCast'
import { notPorted } from '../notPorted'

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
  // + private state
}

/** Load time (`sentence` starts as `ClimbSentences.finals[0]`). */
export function create(
  _stop: number,
  _data: ClimbStop.ClimbStop,
  _turn: ReadingTurn.ReadingTurn,
  _orb: GuideOrb.GuideOrb,
  _pulse: ConfirmPulse.ConfirmPulse,
): ClueChallenge {
  return notPorted('ClueChallenge.create')
}

/** Swift's `events` setter: also hands `events` to the turn (`turn.events`). */
export function setEvents(_challenge: ClueChallenge, _events: ClueProtocols.ClimbReadingEvents | null): void {
  return notPorted('ClueChallenge.setEvents')
}

// MARK: Read-only views for the story and the HUD

/** Nobody talks at a reading stop (yet): the HUD's Skip button stays hidden. */
export function talking(_challenge: ClueChallenge): boolean {
  return notPorted('ClueChallenge.talking')
}

/** The grown-up may still skip the reading (from landing until every word is read). */
export function canSkipReading(_challenge: ClueChallenge): boolean {
  return notPorted('ClueChallenge.canSkipReading')
}

/** True once the stop is over. */
export function isDone(_challenge: ClueChallenge): boolean {
  return notPorted('ClueChallenge.isDone')
}

/** True while it runs (begun, not done). */
export function isActive(_challenge: ClueChallenge): boolean {
  return notPorted('ClueChallenge.isActive')
}

/** The last stop: no candidates, no orb. */
export function isFinal(_challenge: ClueChallenge): boolean {
  return notPorted('ClueChallenge.isFinal')
}

/**
 * She's being held for reading (from landing until the candidates are called, or the end of the
 * final stop).
 */
export function holding(_challenge: ClueChallenge): boolean {
  return notPorted('ClueChallenge.holding')
}

/** Stars earned at this stop, of one per word. */
export function stars(_challenge: ClueChallenge): number {
  return notPorted('ClueChallenge.stars')
}

export function starGoal(_challenge: ClueChallenge): number {
  return notPorted('ClueChallenge.starGoal')
}

/** The right candidate (null before the arrivals, and at the final stop). */
export function targetCandidate(_challenge: ClueChallenge): ClueProtocols.ClueCandidate | null {
  return notPorted('ClueChallenge.targetCandidate')
}

// MARK: Driving

/**
 * She landed on the stop's perch: she's held for reading and `reading` is put up, ready for Twinkle
 * to toss. Ignored once begun. Event time.
 */
export function begin(_challenge: ClueChallenge, _reading: ClimbSentence.ClimbSentence): void {
  return notPorted('ClueChallenge.begin')
}

/** A grown-up confirmed what she read (the HUD ✓); counts only while she reads a word. */
export function grownUpOk(_challenge: ClueChallenge): void {
  return notPorted('ClueChallenge.grownUpOk')
}

/**
 * A grown-up confirmed from afar the letters, the word or the sentence she's reading
 * (`ReadingTurn.confirm`); counts only while the stop runs.
 */
export function confirm(_challenge: ClueChallenge, _what: ReadingTurn.ReadingConfirm): void {
  return notPorted('ClueChallenge.confirm')
}

/** A grown-up skipped the reading: every word counts as read (the sentence goes up first if it isn't yet). */
export function skipReading(_challenge: ClueChallenge): void {
  return notPorted('ClueChallenge.skipReading')
}

/** Nothing to skip (nobody talks at a reading stop). */
export function skipTalk(_challenge: ClueChallenge): void {
  return notPorted('ClueChallenge.skipTalk')
}

/**
 * She landed on `candidate`. The right one resolves the stop; a wrong one (the world breaks it)
 * makes Twinkle puzzled. Others are ignored. (Swift `landed(on:)`.)
 */
export function landed(_challenge: ClueChallenge, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('ClueChallenge.landed')
}

/**
 * A candidate broke (the world handles the breaking and her fall-back). A wrong one counts as a
 * wrong pick if `landed` didn't already say so.
 */
export function candidateBroke(_challenge: ClueChallenge, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('ClueChallenge.candidateBroke')
}

/**
 * One step. `view` is the camera's view (world units), `aim` the reading finger on screen (null when
 * nothing points), `input` for the grown-up's typed "ok". Steps the shared reading parts too. Frame
 * path.
 */
export function update(
  _challenge: ClueChallenge,
  _dt: number,
  _now: number,
  _view: Story.QuestView,
  _aim: Pointer.PointerAim | null,
  _input: InputState.InputState | null,
): void {
  return notPorted('ClueChallenge.update')
}

// MARK: Drawing

/** The orb and the confirmation's rings, in the world camera view (the story's world slot). Frame path. */
export function drawWorld(_challenge: ClueChallenge, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ClueChallenge.drawWorld')
}

/** The sentence's backdrop, the wand stream and the sentence, in the screen view. Frame path. */
export function drawScreen(_challenge: ClueChallenge, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ClueChallenge.drawScreen')
}
