// Port of FairyWings/App/FinaleAutopilot.swift
// SKELETON: signatures only
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Game from '../game/game'
import { notPorted } from '../game/notPorted'
import type * as StoryAutopilot from './storyAutopilot'

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `?beatPause`, seconds. */
  beatHold: 1.4,
  /**
   * Once the answers are in place: tap "No" after this long, "Yes" this long after that,
   * each held this long, seconds.
   */
  noAfter: 0.8,
  yesAfter: 1.6,
  tapHold: 0.25,
} as const

/**
 * Plays the finale by itself (after the tall tree with `?autopilot`, or
 * `?level=treeFoot&autopilot`), so it can be watched and screenshotted: she floats down beside
 * Pip, his wings go on, he thanks her (or `?skipTalk`) → tap "No" (it lights), then "Yes" → her
 * answer → they fly off and the scene fades and blurs out.
 *
 * It logs a `[beat] <name>` line at each story beat; with `?beatPause` the game holds still a
 * moment there so a screenshot catches it.
 */
export type FinaleAutopilot = {
  // + private state (the beat pause, the beats, the taps)
}

/** Logs "[autopilot] on (the finale)" (with " (pausing at beats)"). */
export function create(beatPause: boolean): FinaleAutopilot {
  void beatPause
  return notPorted('FinaleAutopilot.init')
}

export function holding(pilot: FinaleAutopilot, dt: number): boolean {
  void [pilot, dt]
  return notPorted('FinaleAutopilot.holding')
}

/**
 * One step: the finale's beats, and the taps on "No" then "Yes" once the answers have settled
 * (into `out`; false while the finger is up). Nothing for any other story
 * (`FinaleStory.fromStory`). Frame path.
 */
export function drive(
  pilot: FinaleAutopilot, game: Game.Game, input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  void [pilot, game, input, dt, now, out]
  return notPorted('FinaleAutopilot.drive')
}

/** The beats seen so far. */
export function beatsSeen(pilot: FinaleAutopilot): ReadonlySet<string> {
  void pilot
  return notPorted('FinaleAutopilot.beatsSeen')
}

/** The script has played to its end (the scene has faded out: the "done" beat). */
export function finished(pilot: FinaleAutopilot): boolean {
  void pilot
  return notPorted('FinaleAutopilot.finished')
}

/** The script as a `LevelAutopilot` (the conformance). Load time. */
export function levelAutopilot(pilot: FinaleAutopilot): StoryAutopilot.LevelAutopilot {
  void pilot
  return notPorted('FinaleAutopilot.levelAutopilot')
}
