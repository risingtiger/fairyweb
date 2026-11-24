// Port of FairyWings/Game/World/ObstacleCourse.swift (FloatingIsland)
import { f32, f32Add, lerp, smooth } from '../../engine/core/math'
import type * as Span from '../../engine/core/span'

/** Spec 2.5 "Floating islands". */
export const Tuning = {
  /** Drawn size, world units. */
  width: 420,
  height: 280,
  /** Standable half width either side of the centre, world units. */
  reach: 185,
  /** Walking surface height (she jumps up to it), world y. */
  surfaceY: -160,
  /** How far its standable top overlaps the ground at each end of its run, world units. */
  overlap: 70,
  /** Average glide speed, units/s (eased in and out). */
  speed: 230,
  /** Rest at each end, seconds. */
  rest: 1.2,
  /** Each island starts at a random point this far into its cycle, seconds. */
  maxPhase: 6,
  /** The island quad's centre sits this far below the walking surface (0.19 × height). */
  centreBelowSurface: 0.19 * 280,
} as const

/**
 * A floating meadow island that glides to and fro across a gap too wide to jump (spec 2.5): a
 * one-way platform she can hop onto from below and ride; whoever stands on it is carried. It
 * satisfies `Terrain.Platform`: Swift's computed `left`/`right`/`y` are fields here, refreshed as
 * it moves. Fields the Swift marks `private(set)` are read only outside this module.
 */
export type FloatingIsland = {
  /** The near and far ends of its glide (centre x). */
  readonly from: number
  readonly to: number
  /** Which gap it belongs to (its index in the course), also its procedural look seed. */
  readonly seed: number
  /** Glide time one way, seconds. */
  readonly run: number
  /** One round trip, seconds. */
  readonly period: number
  /** Centre x now and one step ago. */
  x: number
  prevX: number
  /** Seconds into its cycle. */
  time: number
  // Terrain.Platform
  /** x ∓ `Tuning.reach`; the walking surface `Tuning.surfaceY`. */
  left: number
  right: number
  y: number
  /** How far it moved this step (sideways only: `movedY` stays 0). */
  moved: number
  movedY: number
}

/**
 * An island for `gap` (absolute), starting `phase` seconds into its cycle. Load or event time.
 *
 * Fields: from = gap.left − overlap + reach, to = gap.right + overlap − reach, run = |to − from| /
 * speed, period = 2 (rest + run), time = phase, x = prevX = `position(from, to, run, phase)`; moved,
 * movedY 0.
 */
export function create(gap: Span.Span, seed: number, phase: number): FloatingIsland {
  const from = gap.left - Tuning.overlap + Tuning.reach
  const to = gap.right + Tuning.overlap - Tuning.reach
  // Its schedule is a timer (docs/PORTING.md §5): the run, the round trip and the clock are Swift
  // `Float`s, so it switches between resting and gliding on the step iOS does.
  const run = f32(Math.abs(to - from) / Tuning.speed)
  const time = f32(phase)
  const start = position(from, to, run, time)
  return {
    from, to, seed, run, period: roundTrip(run), x: start, prevX: start, time,
    left: start - Tuning.reach, right: start + Tuning.reach, y: Tuning.surfaceY, moved: 0, movedY: 0,
  }
}

/** Where the centre is `t` seconds into the cycle (spec 2.5). */
export function position(from: number, to: number, run: number, t: number): number {
  // A timer's arithmetic in 32 bits, as Swift's `Float`s (each step of the schedule compared with
  // its limits); the eased glide itself stays in doubles.
  const period = roundTrip(run)
  const rest = f32(Tuning.rest)
  let u = f32(t % period)
  if (u < 0) u = f32(u + period)
  if (u < rest) return from
  u = f32(u - rest)
  if (u < run) return lerp(from, to, smooth(u / run))
  u = f32(u - run)
  if (u < rest) return to
  u = f32(u - rest)
  return lerp(from, to, 1 - smooth(Math.min(1, u / run)))
}

/** One round trip, 2 (rest + run), in Swift's `Float`s. */
function roundTrip(run: number): number {
  return f32(2 * f32(Tuning.rest + run))
}

/** True while it waits at the near end (`from`). */
export function isRestingAtStart(island: FloatingIsland): boolean {
  return phaseTime(island) < f32(Tuning.rest)
}

/** True while it waits at the far end (`to`). */
export function isRestingAtEnd(island: FloatingIsland): boolean {
  const t = phaseTime(island)
  return t >= f32(Tuning.rest + island.run) && t < f32(f32(2 * Tuning.rest) + island.run)
}

/** Seconds into the current round trip. */
export function phaseTime(island: FloatingIsland): number {
  const u = f32(island.time % island.period)
  return u < 0 ? f32(u + island.period) : u
}

/** One step: glide, and remember how far it moved (to carry whoever stands on it). */
export function update(island: FloatingIsland, dt: number): void {
  island.prevX = island.x
  island.time = f32Add(island.time, dt)
  island.x = position(island.from, island.to, island.run, island.time)
  island.moved = island.x - island.prevX
  // Swift's computed `left`/`right` (the platform's edges follow the centre).
  island.left = island.x - Tuning.reach
  island.right = island.x + Tuning.reach
}

/** The centre x to draw at. */
export function drawX(island: FloatingIsland, alpha: number): number {
  return lerp(island.prevX, island.x, alpha)
}
