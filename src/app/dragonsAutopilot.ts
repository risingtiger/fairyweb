// Port of FairyWings/App/DragonsAutopilot.swift
// SKELETON: signatures only
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Game from '../game/game'
import { notPorted } from '../game/notPorted'
import type * as StoryAutopilot from './storyAutopilot'

/**
 * Plays Level 4's dragon fights by itself (`?level=dragons&autopilot`, or on from the castle), so
 * they can be watched and screenshotted: it steers her with the stick and presses the wand like a
 * child would. In the fight she slips up or down out of the fire's line while the dragon breathes
 * in, and on her turn flies into reach and zaps; it skips the talking, flies her up to the gems and
 * catches them with the hand button, lets the reading show a moment and then skips it (as the
 * grown-ups' button does), flies once to a wrong thing and then to the right one. In the final
 * dragon it draws each letter as a little circle, the grown-up saying no to the very first and yes
 * to the rest.
 *
 * It prints a `[beat] <name>` line at each story beat; with `beatPause` the game holds still a
 * moment there so a screenshot catches it.
 *
 * NOTE: written (iOS HEAD) before `BossFinale`: in the finale it never strikes, so the finale's
 * count repeats until a grown-up helps (port as written; see the skeleton report).
 */
export type DragonsAutopilot = {
  // + private state (beatPause, pauseLeft, beats, wrongTried, zapClock, dodgeTo, letterClock, said):
  //   nothing here is read from outside
}

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `beatPause`, seconds. */
  beatHold: 1.4,
  /** The stick is pushed fully when she's this far from where she's going (less nearer). */
  fullStick: 220,
  /** She's out of the fire's way this far from its line. */
  clear: 520,
  /** The reading shows this long before it's skipped, seconds. */
  readFor: 3,
  /** Her turn: she zaps no sooner than this, seconds. */
  zapAfter: 2,
  /** A letter of the final dragon's spell: its wait before starting, how long drawing takes, and
   *  the grown-up looking at it. */
  drawDelay: 0.8,
  drawFor: 1.3,
  judgeAfter: 0.9,
} as const

/** Swift `init(beatPause:)`: logs `[autopilot] on (the dragon fights)…`. Load time. */
export function create(_beatPause: boolean): DragonsAutopilot {
  return notPorted('DragonsAutopilot.create')
}

/** The beats seen so far (each printed once as `[beat] <name>`). */
export function beatsSeen(_p: DragonsAutopilot): ReadonlySet<string> {
  return notPorted('DragonsAutopilot.beatsSeen')
}

/** The script has played to its end (the `done` beat). */
export function finished(_p: DragonsAutopilot): boolean {
  return notPorted('DragonsAutopilot.finished')
}

/** True while the game should hold still (a beat pause); counts it down. */
export function holding(_p: DragonsAutopilot, _dt: number): boolean {
  return notPorted('DragonsAutopilot.holding')
}

/** One step: holds this step's actions on `input` (source `script`) and fills `out` with the
 *  reading finger, returning true; false (`out` untouched): the finger is up. Frame path. */
export function drive(
  _p: DragonsAutopilot, _game: Game.Game, _input: InputState.InputState, _dt: number, _now: number,
  _out: Pointer.PointerAim,
): boolean {
  return notPorted('DragonsAutopilot.drive')
}

/** This autopilot as a `LevelAutopilot` (Swift's protocol conformance). Load time: it makes closures. */
export function levelAutopilot(_p: DragonsAutopilot): StoryAutopilot.LevelAutopilot {
  return notPorted('DragonsAutopilot.levelAutopilot')
}
