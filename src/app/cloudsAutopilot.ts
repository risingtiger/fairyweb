// Port of FairyWings/App/CloudsAutopilot.swift
// SKELETON: signatures only
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Game from '../game/game'
import { notPorted } from '../game/notPorted'
import type * as StoryAutopilot from './storyAutopilot'

/** Tunables. */
export const Tuning = {
  beatHold: 1.4,
  /** It waits this long on each cloud before jumping for the next, seconds. */
  waitOnCloud: 0.35,
  /** The grown-up confirms this long after a sound is picked, seconds. */
  okAfter: 0.7,
  /** A piece is dragged from the tray to its gap over this long, then let go this long later, seconds. */
  dragFor: 0.7,
  releaseAfter: 0.15,
  /** The cloud (path index) it pushes the wrong way from on purpose, once. */
  missOn: 2,
  /** Challenges read by hand (the rest the grown-up skips). */
  readByHand: 1,
} as const

/**
 * Plays the clouds by itself (`?level=clouds&autopilot`), and Twinkle's castle after them
 * (`?level=castle`), with synthetic input through the real controls, so it can be watched,
 * screenshotted and measured:
 *
 * they fly in → she and Pip say their lines → hop from stepping cloud to stepping cloud (the stick
 * pushed the way the next one lies — up, up-left or up-right — and jump) → once, deliberately push
 * the wrong way (she misses, and the dandelion carries her back) → at the first reading challenge
 * tap each piece as it comes and the grown-up says "ok" (letting every third go by, so it comes
 * round again), then fill the sentence in (dragging one wrong piece to the gap first, then the
 * right ones), the grown-up says "ok" to the whole sentence, and of the three clouds that drop in
 * fly first to a wrong one (it dissipates and the dandelion brings her back), then to the right
 * one; at the rest the grown-up skips the reading and it flies straight to the right one → the
 * wings fill, drift down and are given → the stick up sends them away to the castle and it all
 * fades out to white → done. At the castle (it leaves her where she starts): meet Twinkle, land on
 * her balcony, the dragon comes, they fly at it → done.
 *
 * It logs a `[beat] <name>` line at each story beat; with `beatPause` the game holds still a
 * moment there so a screenshot catches it.
 */
export type CloudsAutopilot = {
  // + private state (beatPause, pauseLeft, beats, time, jumpHeld, groundTime, pickedFor, tapCount,
  //   pressAt, missed, skippedRound, skippedFill, triedWrong, fillTapFor, drag, reader)
}

/** Logs `[autopilot] on (the clouds)`. Load time. */
export function create(_beatPause: boolean): CloudsAutopilot {
  return notPorted('CloudsAutopilot.create')
}

/** The beats seen so far (each logged once as `[beat] <name>`). */
export function beatsSeen(_ap: CloudsAutopilot): ReadonlySet<string> {
  return notPorted('CloudsAutopilot.beatsSeen')
}

/** The script has played to its end (`done` seen). */
export function finished(_ap: CloudsAutopilot): boolean {
  return notPorted('CloudsAutopilot.finished')
}

/** True while the game should hold still (a beat pause); counts it down. */
export function holding(_ap: CloudsAutopilot, _dt: number): boolean {
  return notPorted('CloudsAutopilot.holding')
}

/**
 * One step: holds this step's actions on `input` (source `script`) and fills `out` with the
 * reading aim, returning true (false: the finger is up). Swift's `drive(…) -> PointerAim?`. Frame path.
 */
export function drive(
  _ap: CloudsAutopilot, _game: Game.Game, _input: InputState.InputState, _dt: number, _now: number,
  _out: Pointer.PointerAim,
): boolean {
  return notPorted('CloudsAutopilot.drive')
}

/** The autopilot as the app's `LevelAutopilot` record. Load time. */
export function levelAutopilot(_ap: CloudsAutopilot): StoryAutopilot.LevelAutopilot {
  return notPorted('CloudsAutopilot.levelAutopilot')
}
