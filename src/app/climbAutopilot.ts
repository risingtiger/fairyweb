// Port of FairyWings/App/ClimbAutopilot.swift
// SKELETON: signatures only
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Game from '../game/game'
import type * as StoryAutopilot from './storyAutopilot'
import { notPorted } from '../game/notPorted'

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `beatPause`, seconds. */
  beatHold: 1.4,
  /** Stops it reads by hand (from the first); the grown-up skips the rest's reading. */
  readStops: 1,
  /** At a skipped stop the grown-up skips this long after the sentence starts going up, seconds. */
  skipAfter: 0.9,
  /** The fork (stop number, 1…4) where it lands on a wrong candidate once. */
  wrongPickStop: 1,
  /** Close enough to Pip's wings or the door to catch, sideways, world units. */
  catchNear: 60,
  /** The catch is tapped on and off this often, seconds. */
  catchEvery: 0.2,
  /** A beat for mid-climb once she stands on this placement (of section 1's path). */
  midClimbPerch: 3,
} as const

/**
 * Plays the whole tall tree by itself (launch with `?level=tree&autopilot`), with synthetic input
 * through the real controls, so it can be watched, screenshotted and measured:
 *
 * Pip's intro (or `skipTalk`) → hop up the tree with `ClimbPilot` (walking-fly speed, as a child who
 * doesn't hold "run") → at the first reading stop read the sentence by hand (tap each letter, "ok",
 * swipe each word, "ok"; `AutoReader`, or `AutoFiller` when the reading isn't the whole-sentence
 * way), at the others let the grown-up skip the reading → fly to the right candidate (once, at the
 * first fork, deliberately to a wrong one first: it crumbles and the fall-back floats her down) →
 * onto the golden flower, catch Pip's wings → the ceremony → onto the door's leaf, catch to open →
 * through, into the space between worlds.
 *
 * It logs a `[beat] <name>` line at each story beat; with `beatPause` the game holds still a moment
 * there so a screenshot catches it.
 */
export type ClimbAutopilot = {
  // + private state (the beats seen, the pilot, the reader and filler, the goal perch, …)
}

/** Logs `[autopilot] on (the tall tree)` (with ` (pausing at beats)` when `beatPause`). Load time. */
export function create(_beatPause: boolean): ClimbAutopilot {
  return notPorted('ClimbAutopilot.create')
}

/** This autopilot as a `LevelAutopilot` (Swift's protocol conformance). Load time: it makes closures. */
export function levelAutopilot(_autopilot: ClimbAutopilot): StoryAutopilot.LevelAutopilot {
  return notPorted('ClimbAutopilot.levelAutopilot')
}

/** The beats seen so far. Read only (the autopilot's own set). */
export function beatsSeen(_autopilot: ClimbAutopilot): ReadonlySet<string> {
  return notPorted('ClimbAutopilot.beatsSeen')
}

/** The script has played to its end (the `done` beat). */
export function finished(_autopilot: ClimbAutopilot): boolean {
  return notPorted('ClimbAutopilot.finished')
}

/** True (and counts down) while the game should hold still at a beat. (Swift `holding(dt:)`.) */
export function holding(_autopilot: ClimbAutopilot, _dt: number): boolean {
  return notPorted('ClimbAutopilot.holding')
}

/**
 * One step of driving: notes the beats, then holds the controls for this step through `input`
 * (scripted presses at `now`). Returns true and fills `out` when the reading finger points (reading
 * by hand), false when nothing points (Swift returns `PointerAim?`). Frame path.
 */
export function drive(
  _autopilot: ClimbAutopilot,
  _game: Game.Game,
  _input: InputState.InputState,
  _dt: number,
  _now: number,
  _out: Pointer.PointerAim,
): boolean {
  return notPorted('ClimbAutopilot.drive')
}
