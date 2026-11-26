// Port of FairyWings/Game/Climb/ReachModel.swift
// How far Crystal can hop on the tall tree (DESIGN §3): runs the real `Player` physics headless,
// with `ClimbPilot` at the controls (jump, take off at the top of the jump, climb with the stick
// full toward the target, drop on), to find for each sideways distance the highest rise she can
// land on before her flight runs out, and how much flight time a hop takes.
//
// The layout keeps every hop inside 75 % of this envelope, in height and in flight time, at
// walking-fly speed (no "run"), so a child who never holds run can still make every hop. Load time
// and tests only: it allocates.
//
// Timers count in 32 bits (docs/PORTING.md §5): a hop's clock `t` (it gives up at `maxTime`), and
// the flight it used (Swift's `Float` difference of two timers). The player's own step is the
// actors' port.
import * as GameLoop from '../../engine/core/gameLoop'
import { f32, f32Add, lerp } from '../../engine/core/math'
import * as InputState from '../../engine/input/inputState'
import * as Terrain from '../../engine/physics/terrain'
import * as Player from '../actors/player'
import * as Controls from '../config/controls'
import type * as FlightAbility from '../prizes/flightAbility'
import * as ClimbPilot from './climbPilot'
import * as PilotTarget from './pilotTarget'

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
export function maxRise(envelope: Envelope, dx: number): number {
  const rise = envelope.rise
  const u = Math.abs(dx) / envelope.dxStep
  const i = Math.floor(u)
  if (!(i + 1 < rise.length)) return i < rise.length ? rise[i] : 0
  return lerp(rise[i], rise[i + 1], u - i)
}

/** The furthest sideways distance she can still land at `rise` above, world units (−1: nowhere). (`Envelope.maxDx(rise:)`.) */
export function maxDx(envelope: Envelope, rise: number): number {
  let best = -1
  envelope.rise.forEach((r, i) => {
    if (r >= rise) best = i * envelope.dxStep
  })
  return best
}

/**
 * Simulates one hop from standing still at x = 0 on a perch just wide enough to take off from
 * there, to a strip `dx` across and `dy` up (her feet must come down on it). There's no ground to
 * catch her: a miss falls until it gives up.
 */
export function hop(
  dx: number,
  dy: number,
  flight: FlightAbility.FlightAbility,
  runs = false,
  halfWidth: number = Tuning.stripHalfWidth,
): Hop {
  // Two one-way strips: the one to land on, and one just wide enough to take off from x = 0.
  const strip: Terrain.Platform = { left: dx - halfWidth, right: dx + halfWidth, y: -dy, moved: 0, movedY: 0 }
  const inset = ClimbPilot.Tuning.takeoffInset
  const source: Terrain.Platform = { left: -inset, right: inset, y: 0, moved: 0, movedY: 0 }
  const terrain = Terrain.create(100_000, [], [strip, source])
  const player = Player.create()
  Player.reset(player, 0, 0, dx >= 0 ? 1 : -1)
  player.ceilingY = Math.min(player.ceilingY, flight.ceiling)
  Player.setFlight(player, flight)
  const input = InputState.create(Controls.ACTION_COUNT)
  const pilot = ClimbPilot.create()
  pilot.runs = runs
  const target = PilotTarget.create(strip.left, strip.right, strip.y)
  const held = ClimbPilot.createPilotHold()
  const dt = GameLoop.dt
  let now = 1000
  let t = 0
  let left = false
  while (t < f32(Tuning.maxTime)) {
    now += f32(dt)
    t = f32Add(t, dt)
    ClimbPilot.apply(pilot, ClimbPilot.hold(pilot, player, target, terrain, held), input, now)
    Player.step(player, dt, now, input, terrain)
    InputState.clearEdges(input)
    if (!player.grounded) left = true
    if (left && player.grounded) {
      const used = flight.duration !== null ? f32(f32(flight.duration) - player.flightLeft) : 0
      return { landed: player.supportPlatform === 0, flightUsed: used, time: t }
    }
  }
  return { landed: false, flightUsed: flight.duration !== null ? f32(flight.duration) : 0, time: t }
}

/** The flight time a hop of (dx, dy) takes, or null if she can't make it. */
export function flightTime(dx: number, dy: number, flight: FlightAbility.FlightAbility, runs = false): number | null {
  const h = hop(dx, dy, flight, runs)
  return h.landed ? h.flightUsed : null
}

/** Measures the envelope: for each sideways distance, the highest rise she lands on. */
export function measure(
  flight: FlightAbility.FlightAbility,
  runs = false,
  dxStep: number = Tuning.dxStep,
  maxDx: number = Tuning.maxDx,
): Envelope {
  const top = f32((flight.climb ?? -flight.ceiling) + 60)
  const rise: number[] = []
  for (let dx = 0; dx <= maxDx + 0.5; dx = f32(dx + dxStep)) rise.push(highestRise(dx, top, flight, runs))
  return { flight, runs, dxStep, rise }
}

/** The highest rise she lands on `dx` across (a binary search below `top`), or 0 if not even 20. */
function highestRise(dx: number, top: number, flight: FlightAbility.FlightAbility, runs: boolean): number {
  if (!hop(dx, 20, flight, runs).landed) return 0
  let lo = 0
  let hi = top
  for (let k = 0; k < 10; k++) {
    const mid = f32(lo + hi) / 2
    if (hop(dx, mid, flight, runs).landed) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return lo
}

/**
 * True if a hop of (dx, dy) sits inside `share` of the envelope in height (dy ≤ share × the highest
 * rise at dx) and in flight time (the hop takes ≤ share × the flight time).
 */
export function allows(dx: number, dy: number, envelope: Envelope, share: number = Tuning.share): boolean {
  if (!(dy <= share * maxRise(envelope, dx))) return false
  const d = envelope.flight.duration
  if (d === null) return true
  const used = flightTime(dx, Math.max(dy, 1), envelope.flight, envelope.runs)
  if (used === null) return false
  return used <= share * d
}
