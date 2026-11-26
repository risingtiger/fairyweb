// Port of FairyWings/Game/Climb/ClimbPilot.swift
// `PilotTarget` has methods, so it is its own module beside this one (`pilotTarget.ts`); the
// data-only `PilotHold` stays here.
import { clamp } from '../../engine/core/math'
import * as InputState from '../../engine/input/inputState'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Player from '../actors/player'
import * as Controls from '../config/controls'
import type * as PilotTarget from './pilotTarget'

/** What the pilot holds this step: a stick axis (−1 left … +1 right, partial = slower), and the buttons. */
export type PilotHold = {
  axis: number
  jump: boolean
  down: boolean
  run: boolean
}

/** Swift's `PilotHold()`: nothing held. Load time (a new record). */
export function createPilotHold(): PilotHold {
  return { axis: 0, jump: false, down: false, run: false }
}

/** Back to `PilotHold()` in place (axis 0, nothing pressed). Frame path. */
export function resetPilotHold(hold: PilotHold): PilotHold {
  hold.axis = 0
  hold.jump = false
  hold.down = false
  hold.run = false
  return hold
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
  /** The press last step (a take-off needs jump let go for a step, then pressed again). Private. */
  jumpWas: boolean
}

/** A pilot that doesn't run. Load time. */
export function create(): ClimbPilot {
  return { runs: false, jumpWas: false }
}

/** Forget the last press (a new hop). */
export function reset(pilot: ClimbPilot): void {
  pilot.jumpWas = false
}

/** What to hold this step to get her onto `target`, into `out`. Frame path. */
export function hold(
  pilot: ClimbPilot,
  player: Player.Player,
  target: Readonly<PilotTarget.PilotTarget>,
  terrain: Terrain.Terrain,
  out: PilotHold,
): PilotHold {
  const h = resetPilotHold(out)
  h.run = pilot.runs
  const width = Math.max(0, target.right - target.left)
  const inset = Math.min(Tuning.landInset, width / 2)
  // Aim for the nearest point well inside the perch.
  const aimX = clamp(player.x, target.left + inset, target.right - inset)
  const edge = Math.min(inset, 30)
  const over = player.x >= target.left + edge && player.x <= target.right - edge
  if (player.levitating || player.ignoresControls) {
    pilot.jumpWas = false
    return h
  }
  if (player.grounded) return holdGrounded(pilot, player, target, terrain, aimX, over, h)
  if (!player.flying) return holdJumping(pilot, player, target, aimX, over, h)
  // Flying (only while jump is held): climb, steer, and once over it, above it and slowed down,
  // let go and drop on.
  h.axis = clamp((aimX - player.x) / Tuning.flyEase, -1, 1)
  h.jump = !(over && player.y < target.y - 1 && Math.abs(player.vx) < Tuning.dropSpeed)
  pilot.jumpWas = h.jump
  return h
}

/** Swift's `Float.greatestFiniteMagnitude`. */
const FLOAT_MAX = 3.4028234663852886e38

/** On her feet: there already, walk off to a lower perch, or walk to the take-off spot and jump. */
function holdGrounded(
  pilot: ClimbPilot, p: Player.Player, t: Readonly<PilotTarget.PilotTarget>, terrain: Terrain.Terrain, aimX: number,
  over: boolean, h: PilotHold,
): PilotHold {
  if (over && Math.abs(p.y - t.y) < 1) { // there
    pilot.jumpWas = false
    return h
  }
  // Walk to the take-off spot: as close to the aim as this footing allows.
  let lo = -FLOAT_MAX
  let hi = FLOAT_MAX
  const i = p.supportPlatform
  if (i !== null && i < terrain.platforms.length) {
    const s = terrain.platforms[i]
    const si = Math.min(Tuning.takeoffInset, Math.max(0, s.right - s.left) / 2)
    lo = s.left + si
    hi = s.right - si
  }
  const d = clamp(aimX, lo, hi) - p.x
  if (t.y >= p.y - 1) {
    h.axis = clamp((aimX - p.x) / Tuning.walkEase, -1, 1) // it's lower: walk off to it
  } else if (Math.abs(d) <= Tuning.takeoffNear) {
    h.axis = clamp((aimX - p.x) / Tuning.walkEase, -1, 1)
    h.jump = !pilot.jumpWas // a fresh press
  } else {
    h.axis = clamp(d / Tuning.walkEase, -1, 1) // to the take-off spot
  }
  pilot.jumpWas = h.jump
  return h
}

/** In the air, not flying yet: the full jump, then (let go, press) take off at its top. */
function holdJumping(
  pilot: ClimbPilot, p: Player.Player, t: Readonly<PilotTarget.PilotTarget>, aimX: number, over: boolean, h: PilotHold,
): PilotHold {
  const dxLeft = over ? 0 : Math.abs(aimX - p.x)
  const wantAbove = Tuning.clearance + Math.min(Tuning.farCap, dxLeft * Tuning.farShare)
  h.axis = clamp((aimX - p.x) / Tuning.flyEase, -1, 1)
  if (p.vy < -Tuning.apexSpeed) {
    h.jump = true // the full jump
  } else if (p.flightLeft > 0 && p.flight !== null && p.y > t.y - wantAbove + 1) {
    h.jump = !pilot.jumpWas // let go, then press: take off
  }
  pilot.jumpWas = h.jump
  return h
}

/** Feeds a hold into the input as scripted presses (`InputSource.script`) at time `now`. Frame path. */
export function apply(_pilot: ClimbPilot, hold: Readonly<PilotHold>, input: InputState.InputState, now: number): void {
  const script = InputState.InputSource.script
  InputState.set(input, Controls.Action.right, hold.axis > 0.001, script, Math.max(0, hold.axis), now)
  InputState.set(input, Controls.Action.left, hold.axis < -0.001, script, Math.max(0, -hold.axis), now)
  InputState.set(input, Controls.Action.jump, hold.jump, script, 1, now)
  InputState.set(input, Controls.Action.down, hold.down, script, 1, now)
  InputState.set(input, Controls.Action.run, hold.run, script, 1, now)
}
