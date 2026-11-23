// Port of FloatingIsland in FairyWings/Game/World/ObstacleCourse.swift
// SKELETON: signatures only
import type * as Span from '../../engine/core/span'
import { notPorted } from '../notPorted'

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
  void [gap, seed, phase]
  return notPorted('FloatingIsland.init')
}

/** Where the centre is `t` seconds into the cycle (spec 2.5). */
export function position(from: number, to: number, run: number, t: number): number {
  void [from, to, run, t]
  return notPorted('FloatingIsland.position')
}

/** True while it waits at the near end (`from`). */
export function isRestingAtStart(island: FloatingIsland): boolean {
  void island
  return notPorted('FloatingIsland.isRestingAtStart')
}

/** True while it waits at the far end (`to`). */
export function isRestingAtEnd(island: FloatingIsland): boolean {
  void island
  return notPorted('FloatingIsland.isRestingAtEnd')
}

/** Seconds into the current round trip. */
export function phaseTime(island: FloatingIsland): number {
  void island
  return notPorted('FloatingIsland.phaseTime')
}

/** One step: glide, and remember how far it moved (to carry whoever stands on it). */
export function update(island: FloatingIsland, dt: number): void {
  void [island, dt]
  return notPorted('FloatingIsland.update')
}

/** The centre x to draw at. */
export function drawX(island: FloatingIsland, alpha: number): number {
  void [island, alpha]
  return notPorted('FloatingIsland.drawX')
}
