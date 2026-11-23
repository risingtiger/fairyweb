// Port of FairyWings/Game/Climb/ReachModel.swift
// SKELETON: signatures only
// How far Crystal can hop on the tall tree (DESIGN §3): runs the real `Player` physics headless,
// with `ClimbPilot` at the controls (jump, take off at the top of the jump, climb with the stick
// full toward the target, drop on), to find for each sideways distance the highest rise she can
// land on before her flight runs out, and how much flight time a hop takes.
//
// The layout keeps every hop inside 75 % of this envelope, in height and in flight time, at
// walking-fly speed (no "run"), so a child who never holds run can still make every hop. Load time
// and tests only: it allocates.
import type * as FlightAbility from '../prizes/flightAbility'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /**
   * The landing strip the model aims at is this wide either side of the target point, world units
   * (a point with a little give).
   */
  stripHalfWidth: 50,
  /** A hop that hasn't landed after this long has failed, seconds. */
  maxTime: 5,
  /** The envelope is sampled every this many units sideways, out to this far, world units. */
  dxStep: 50,
  maxDx: 1400,
  /** The share of the envelope (height and flight time) every hop must stay inside. */
  share: 0.75,
} as const

/** How one simulated hop went. */
export type Hop = {
  /** She landed on the target strip. */
  landed: boolean
  /** Flight time spent (seconds; the whole tank if it ran dry). */
  flightUsed: number
  /** Seconds from the first press to touching down (or giving up). */
  time: number
}

/** The highest rise she can land on at each sideways distance. */
export type Envelope = {
  /** The flight it was measured for. */
  flight: FlightAbility.FlightAbility
  /** Hold "run" while measuring. */
  runs: boolean
  /** The sample spacing, world units. */
  dxStep: number
  /** The highest rise she landed on at dx = i × dxStep, world units (0 where she can't make it). */
  rise: number[]
}

/** The highest rise at a sideways distance (interpolated; 0 beyond the table). (`Envelope.maxRise(dx:)`.) */
export function maxRise(_envelope: Envelope, _dx: number): number {
  return notPorted('ReachModel.maxRise')
}

/** The furthest sideways distance she can still land at `rise` above, world units (−1: nowhere). (`Envelope.maxDx(rise:)`.) */
export function maxDx(_envelope: Envelope, _rise: number): number {
  return notPorted('ReachModel.maxDx')
}

/**
 * Simulates one hop from standing still at x = 0 on a perch just wide enough to take off from
 * there, to a strip `dx` across and `dy` up (her feet must come down on it). There's no ground to
 * catch her: a miss falls until it gives up.
 */
export function hop(
  _dx: number,
  _dy: number,
  _flight: FlightAbility.FlightAbility,
  _runs = false,
  _halfWidth: number = Tuning.stripHalfWidth,
): Hop {
  return notPorted('ReachModel.hop')
}

/** The flight time a hop of (dx, dy) takes, or null if she can't make it. */
export function flightTime(_dx: number, _dy: number, _flight: FlightAbility.FlightAbility, _runs = false): number | null {
  return notPorted('ReachModel.flightTime')
}

/** Measures the envelope: for each sideways distance, the highest rise she lands on. */
export function measure(
  _flight: FlightAbility.FlightAbility,
  _runs = false,
  _dxStep: number = Tuning.dxStep,
  _maxDx: number = Tuning.maxDx,
): Envelope {
  return notPorted('ReachModel.measure')
}

/**
 * True if a hop of (dx, dy) sits inside `share` of the envelope in height (dy ≤ share × the highest
 * rise at dx) and in flight time (the hop takes ≤ share × the flight time).
 */
export function allows(_dx: number, _dy: number, _envelope: Envelope, _share: number = Tuning.share): boolean {
  return notPorted('ReachModel.allows')
}
