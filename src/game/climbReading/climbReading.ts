// Port of FairyWings/Game/ClimbReading/ClimbReading.swift
// SKELETON: signatures only
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import type * as PhonicsSettings from '../config/phonicsSettings'
import type * as StarOrbs from '../fx/starOrbs'
import type * as WandStream from '../fx/wandStream'
import type * as PhraseChoice from '../pool/phraseChoice'
import type * as PhraseSettings from '../pool/phraseSettings'
import type * as Story from '../quest/story'
import type * as ReadAlong from '../reading/readAlong'
import type * as ReadingTurn from '../reading/readingTurn'
import type * as SentenceSign from '../reading/sentenceSign'
import type * as ClimbSentence from './climbSentence'
import * as ClimbSentences from './climbSentences'
import type * as ClimbStop from './climbStop'
import type * as ClueChallenge from './clueChallenge'
import type * as ClueProtocols from './clueProtocols'
import type * as ConfirmPulse from './confirmPulse'
import type * as GuideOrb from './guideOrb'
import type * as ReadingCast from './readingCast'
import { notPorted } from '../notPorted'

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
  // + private state
}

/** Makes the shared parts and one challenge per stop (load time). */
export function create(
  _cast: ReadingCast.ReadingCast,
  _stops: readonly ClimbStop.ClimbStop[] = ClimbSentences.stops,
): ClimbReading {
  return notPorted('ClimbReading.create')
}

/** Swift's `stage` setter: also hands it to every challenge. */
export function setStage(_reading: ClimbReading, _stage: ClueProtocols.ClueStage | null): void {
  return notPorted('ClimbReading.setStage')
}

/** Swift's `events` setter: also hands it to the turn and every challenge. */
export function setEvents(_reading: ClimbReading, _events: ClueProtocols.ClimbReadingEvents | null): void {
  return notPorted('ClimbReading.setEvents')
}

/**
 * The climb starts: its phrases picked again with the grown-up's say over the pool (null: keep the
 * current settings), read `mode`'s way (the story's: the grown-up's pick, else the tree's own).
 * Event time; `mode` is kept and asked again at each stop.
 */
export function start(
  _reading: ClimbReading,
  _pool: PhraseSettings.PhraseSettings | null,
  _mode: () => PhonicsSettings.ReadingMode,
): void {
  return notPorted('ClimbReading.start')
}

// MARK: Read-only views for the story and the HUD

/** The challenge running now. */
export function active(_reading: ClimbReading): ClueChallenge.ClueChallenge | null {
  return notPorted('ClimbReading.active')
}

/** The next stop to run (the first not done), or null when every stop is done. */
export function nextStop(_reading: ClimbReading): number | null {
  return notPorted('ClimbReading.nextStop')
}

/** The sentence stop `n` reads. Event time (a fork's is made from its pick: allocates). (Swift `sentence(at:)`.) */
export function sentence(_reading: ClimbReading, _n: number): ClimbSentence.ClimbSentence {
  return notPorted('ClimbReading.sentence')
}

/** Every stop is done (the last one's words have dissolved). */
export function allDone(_reading: ClimbReading): boolean {
  return notPorted('ClimbReading.allDone')
}

/** Nobody talks at the reading stops (yet). */
export function talking(_reading: ClimbReading): boolean {
  return notPorted('ClimbReading.talking')
}

/** The grown-up may skip the reading now. */
export function canSkipReading(_reading: ClimbReading): boolean {
  return notPorted('ClimbReading.canSkipReading')
}

/** She's held for reading now. */
export function holding(_reading: ClimbReading): boolean {
  return notPorted('ClimbReading.holding')
}

/** The active stop's phase (null between stops). */
export function phase(_reading: ClimbReading): ClueChallenge.Phase | null {
  return notPorted('ClimbReading.phase')
}

// MARK: Driving

/**
 * She landed on reading stop `n`'s perch: if it is the next stop and none is running, it begins.
 * Returns true if it began (landing there again later does nothing). Event time.
 */
export function landedOnStop(_reading: ClimbReading, _n: number): boolean {
  return notPorted('ClimbReading.landedOnStop')
}

/** She landed on a candidate perch (passed on to the running stop). (Swift `landed(on:)`.) */
export function landed(_reading: ClimbReading, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('ClimbReading.landed')
}

/** A candidate perch broke (passed on to the running stop). */
export function candidateBroke(_reading: ClimbReading, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('ClimbReading.candidateBroke')
}

/** A grown-up confirmed what she read (the HUD ✓). */
export function grownUpOk(_reading: ClimbReading): void {
  return notPorted('ClimbReading.grownUpOk')
}

/** A grown-up skipped the reading. */
export function skipReading(_reading: ClimbReading): void {
  return notPorted('ClimbReading.skipReading')
}

/** A grown-up confirmed from afar the letters, the word or the sentence (passed on to the running stop). */
export function confirm(_reading: ClimbReading, _what: ReadingTurn.ReadingConfirm): void {
  return notPorted('ClimbReading.confirm')
}

/** Nothing to skip (nobody talks at the reading stops). */
export function skipTalk(_reading: ClimbReading): void {
  return notPorted('ClimbReading.skipTalk')
}

/**
 * One step: the running stop (which steps the shared parts), or, between stops, the shared parts
 * alone so they settle (the sign fades, sparkles finish, the stars keep swirling). Frame path.
 */
export function update(
  _reading: ClimbReading,
  _dt: number,
  _now: number,
  _view: Story.QuestView,
  _aim: Pointer.PointerAim | null,
  _input: InputState.InputState | null,
): void {
  return notPorted('ClimbReading.update')
}

// MARK: Drawing

/** The color orb and the confirmation's rings, in the world camera view. Frame path. */
export function drawWorld(_reading: ClimbReading, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ClimbReading.drawWorld')
}

/** The sentence's backdrop, the wand stream and the sentence, in the screen view. Frame path. */
export function drawScreen(_reading: ClimbReading, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ClimbReading.drawScreen')
}
