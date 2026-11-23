// Port of FairyWings/Engine/Physics/Terrain.swift
// `AABB` and `Reach` have methods, so they are their own modules beside this one (`aabb.ts`,
// `reach.ts`); the data-only `Platform`, `Support` and `Reachable` stay here.
import type { Vec2 } from '../core/math'
import * as Span from '../core/span'

/**
 * A one-way platform (a floating island, a perch on the tall tree): you can land on it from above
 * and walk off its ends. Any record with these fields: stored fields the platform refreshes each
 * step, or getters. Found by identity (`remove`, `contains`).
 */
export type Platform = {
  /** Walkable extent, world units. */
  readonly left: number
  readonly right: number
  /** The walking surface's y (world units, y down). */
  readonly y: number
  /** How far it moved horizontally in the last step (carries whoever stands on it). */
  readonly moved: number
  /**
   * How far it moved vertically in the last step (y down; carries whoever stands on it up and
   * down). Platforms that only glide sideways set it to 0 (Swift's protocol default).
   */
  readonly movedY: number
}

/** What she landed on or stands on. */
export type Support = {
  /** The surface y. */
  y: number
  /** The platform's index in `Terrain.platforms`, or null for the ground. */
  platform: number | null
}

/** Something that can be reached (spec 4.9): a centre, a half width and whether it counts now. */
export type Reachable = {
  readonly x: number
  readonly centreY: number
  readonly halfWidth: number
  readonly isActive: boolean
}

/**
 * The ground and everything she can stand on (spec 4.4): flat ground at `groundY` (0) except in
 * gaps, plus one-way platforms, which may glide sideways (the meadow's islands) and up and down
 * (the tall tree's perches).
 */
export type Terrain = {
  /** The grass line, world y. */
  groundY: number
  /** Holes in the ground (sorted by `left` makes `gapAt` faster but isn't required). */
  gaps: Span.Span[]
  /** One-way platforms. */
  platforms: Platform[]
}

/** Tunables. */
export const Tuning = {
  /** Feet up to this far below the grass still scramble up onto it (the "lip"), world units. */
  lip: 40,
  /** Standing tolerance, world units. */
  standEpsilon: 0.5,
} as const

/** The gaps are copied (Swift's arrays and `Span`s are values); the platforms are shared references, as in Swift. */
export function create(groundY = 0, gaps: readonly Span.Span[] = [], platforms: readonly Platform[] = []): Terrain {
  return {
    groundY,
    gaps: gaps.map((g) => Span.create(g.left, g.right)),
    platforms: platforms.slice(),
  }
}

/** A `Support` to fill (`{ y: 0, platform: null }`). Load time: keep one per caller. */
export function makeSupport(): Support {
  return { y: 0, platform: null }
}

/**
 * Takes a platform out (found by identity); whoever stood on it drops on her next step. Returns
 * true if it was there. Event time (it shifts the array).
 */
export function remove(t: Terrain, platform: Platform): boolean {
  for (let i = 0; i < t.platforms.length; i++) {
    if (t.platforms[i] !== platform) continue
    t.platforms.splice(i, 1)
    return true
  }
  return false
}

/** True if the platform is in (found by identity). */
export function contains(t: Terrain, platform: Platform): boolean {
  for (let i = 0; i < t.platforms.length; i++) {
    if (t.platforms[i] === platform) return true
  }
  return false
}

/** The index of the gap strictly containing x, or null if the ground is solid there. */
export function gapAt(t: Terrain, x: number): number | null {
  for (let i = 0; i < t.gaps.length; i++) {
    if (Span.containsStrictly(t.gaps[i], x)) return i
  }
  return null
}

/** True if x is not strictly inside any gap. */
export function isSolid(t: Terrain, x: number): boolean {
  return gapAt(t, x) === null
}

/**
 * Landing this step, moving from `previousY` to `newY` at x: the highest surface crossed, written
 * into `out`; false (and `out` untouched) if none. Ground: newY ≥ ground, previousY ≤ ground + lip,
 * and solid at x. Platforms: x within [left, right] and previousY ≤ (where the surface was a step
 * ago) and platform y ≤ newY, so a perch bobbing up into her feet still catches her.
 * `usePlatforms` false lands on the ground only (the climb's fall-back tumbles her through every
 * perch). Swift's default `true` is spelt out because `out` comes last.
 */
export function landing(t: Terrain, x: number, previousY: number, newY: number, usePlatforms: boolean, out: Support): boolean {
  let found = false
  let bestY = 0
  let bestPlatform: number | null = null
  if (newY >= t.groundY && previousY <= t.groundY + Tuning.lip && isSolid(t, x)) {
    found = true
    bestY = t.groundY
  }
  if (usePlatforms) {
    const platforms = t.platforms
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i]
      const was = p.y - p.movedY
      if (!(x >= p.left && x <= p.right && previousY <= was && p.y <= newY)) continue
      if (found && bestY <= p.y) continue
      found = true
      bestY = p.y
      bestPlatform = i
    }
  }
  if (!found) return false
  out.y = bestY
  out.platform = bestPlatform
  return true
}

/**
 * What supports her standing at (x, y), written into `out`; false (and `out` untouched) if nothing
 * does. Moving up (vy < 0) is never supported, so one-way platforms let her jump through from
 * below. `usePlatforms` false asks about the ground only. Swift's defaults (vy 0, platforms true)
 * are spelt out because `out` comes last.
 */
export function supportAt(t: Terrain, x: number, y: number, vy: number, usePlatforms: boolean, out: Support): boolean {
  if (!(vy >= 0)) return false
  if (Math.abs(y - t.groundY) < Tuning.standEpsilon && isSolid(t, x)) {
    out.y = t.groundY
    out.platform = null
    return true
  }
  if (!usePlatforms) return false
  const platforms = t.platforms
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i]
    if (!(x >= p.left && x <= p.right && Math.abs(y - p.y) < Tuning.standEpsilon)) continue
    out.y = p.y
    out.platform = i
    return true
  }
  return false
}

/**
 * How far a platform she stands on carried her this step, both ways ((0, 0) if none), written into
 * `out`: tests her feet against where the platform was before it moved, x within
 * [left − moved, right − moved] and y at (y − movedY). Swift's default `true` for `usePlatforms`
 * is spelt out because `out` comes last.
 */
export function ride(t: Terrain, x: number, y: number, usePlatforms: boolean, out: Vec2): Vec2 {
  out.x = 0
  out.y = 0
  if (!usePlatforms) return out
  const platforms = t.platforms
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i]
    const dy = p.movedY
    if (Math.abs(y - (p.y - dy)) < Tuning.standEpsilon && x >= p.left - p.moved && x <= p.right - p.moved) {
      out.x = p.moved
      out.y = dy
      return out
    }
  }
  return out
}

const carried: Vec2 = { x: 0, y: 0 }

/** How far a platform she stands on carried her sideways this step (0 if none); see `ride`. */
export function carry(t: Terrain, x: number, y: number): number {
  return ride(t, x, y, true, carried).x
}

/** The highest surface at or below the feet (for her shadow), or null over an empty gap. */
export function shadowFloor(t: Terrain, x: number, y: number): number | null {
  let best: number | null = null
  if (y <= t.groundY + Tuning.standEpsilon && isSolid(t, x)) best = t.groundY
  const platforms = t.platforms
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i]
    if (!(x >= p.left && x <= p.right && p.y >= y - Tuning.standEpsilon)) continue
    if (best !== null && best <= p.y) continue
    best = p.y
  }
  return best
}
