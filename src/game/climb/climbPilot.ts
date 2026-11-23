// Port of FairyWings/Game/Climb/ClimbPilot.swift
// SKELETON: signatures only
// `PilotTarget` has methods, so it is its own module beside this one (`pilotTarget.ts`); the
// data-only `PilotHold` stays here.
import type * as InputState from '../../engine/input/inputState'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Player from '../actors/player'
import type * as PilotTarget from './pilotTarget'
import { notPorted } from '../notPorted'

/** What the pilot holds this step: a stick axis (−1 left … +1 right, partial = slower), and the buttons. */
export type PilotHold = {
  axis: number
  jump: boolean
  down: boolean
  run: boolean
}

/** Swift's `PilotHold()`: nothing held. Load time (a new record). */
export function createPilotHold(): PilotHold {
  return notPorted('ClimbPilot.createPilotHold')
}

/** Back to `PilotHold()` in place (axis 0, nothing pressed). Frame path. */
export function resetPilotHold(_hold: PilotHold): PilotHold {
  return notPorted('ClimbPilot.resetPilotHold')
}

/** Tunables. */
export const Tuning = {
  /** Take off and land this far inside a perch's ends (at most half its width), world units. */
  takeoffInset: 50,
  landInset: 80,
  /** Close enough to the take-off spot, world units. */
  takeoffNear: 22,
  /** The stick is fully over until this far from where it's going, then eases off (walking, flying), world units. */
  walkEase: 50,
  flyEase: 110,
  /**
   * Her feet aim to be this far above the perch before she stops climbing, plus this share of the
   * sideways distance still to go (capped), world units.
   */
  clearance: 26,
  farShare: 0.35,
  farCap: 130,
  /** She takes off once rising slower than this (the top of the jump), units/s. */
  apexSpeed: 30,
  /**
   * Flying over the perch, she lets go and drops onto it once slower than this sideways, units/s
   * (faster, she'd sail past it as she fell).
   */
  dropSpeed: 200,
} as const

/**
 * A little autopilot for the climb: given Crystal and the perch to reach, it says what to hold to
 * hop there, the way a child would: walk to a good take-off spot, jump, take off at the top of the
 * jump, climb toward the perch (staying a little higher while it's still far away, so she sails
 * over other perches), steer over it and drop onto it. Used by the reach model, the tests and
 * Level 2's autopilot.
 *
 * Per step, before the player steps: `hold`, then `apply`.
 */
export type ClimbPilot = {
  /** Hold "run" (fast walking and flying); off = walking-fly speed, as a child who doesn't run. */
  runs: boolean
  // + private state
}

/** A pilot that doesn't run. Load time. */
export function create(): ClimbPilot {
  return notPorted('ClimbPilot.create')
}

/** Forget the last press (a new hop). */
export function reset(_pilot: ClimbPilot): void {
  return notPorted('ClimbPilot.reset')
}

/** What to hold this step to get her onto `target`, into `out`. Frame path. */
export function hold(
  _pilot: ClimbPilot,
  _player: Player.Player,
  _target: Readonly<PilotTarget.PilotTarget>,
  _terrain: Terrain.Terrain,
  _out: PilotHold,
): PilotHold {
  return notPorted('ClimbPilot.hold')
}

/** Feeds a hold into the input as scripted presses (`InputSource.script`) at time `now`. Frame path. */
export function apply(_pilot: ClimbPilot, _hold: Readonly<PilotHold>, _input: InputState.InputState, _now: number): void {
  return notPorted('ClimbPilot.apply')
}
