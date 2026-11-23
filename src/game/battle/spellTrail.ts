// Port of FairyWings/Game/Battle/SpellMagic.swift (SpellTrail)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

/**
 * The glitter her finger leaves (screen space): what she has drawn of this letter, a glittering
 * line that stays until the grown-up has judged it (it has to, or they couldn't see the shape),
 * however many strokes it took. Right, it flies up into the orb; wrong, it falls away and fizzles.
 */
export type SpellTrail = {
  /** Oldest first, at most `Tuning.capacity` (the oldest go first). Read only. */
  readonly points: Point[]
  /** Read only. */
  leaving: Leaving
  // + private state (leaveTime, flyTo, rng seeded 908, time)
}

export const Tuning = {
  /** A new point every this far, screen units; at most this many (the oldest go first). */
  spacing: 16,
  capacity: 420,
  /** Flying into the orb or falling away takes this long, seconds (each point a little later
   *  than the one before, up to `stagger`). */
  leaveFor: 0.8,
  stagger: 0.25,
  /** The line's thickness (its soft glow, its white core) and the sparkles along it. */
  glow: 24,
  core: 4,
  sparkle: 62,
} as const

/** One point of the line (a Swift struct). */
export type Point = {
  at: Vec2
  /** A new stroke starts here (no line back to the point before). */
  starts: boolean
  seed: number
}

export type Leaving = 'stays' | 'flying' | 'falling'

export function create(): SpellTrail {
  return notPorted('SpellTrail.create')
}

/** She hasn't anything on the screen yet. */
export function isEmpty(_t: SpellTrail): boolean {
  return notPorted('SpellTrail.isEmpty')
}

/** It's on its way out: she can't add to it until it's gone. */
export function isLeaving(_t: SpellTrail): boolean {
  return notPorted('SpellTrail.isLeaving')
}

/** Her finger came down at `p`. */
export function begin(_t: SpellTrail, _x: number, _y: number): void {
  return notPorted('SpellTrail.begin')
}

/** Her finger moved to `p`: the line follows, a point every `spacing`. True if it grew. Frame path. */
export function move(_t: SpellTrail, _x: number, _y: number): boolean {
  return notPorted('SpellTrail.move')
}

/** It was right: it flies up into the orb at `to`. */
export function flyAway(_t: SpellTrail, _toX: number, _toY: number): void {
  return notPorted('SpellTrail.flyAway')
}

/** It was wrong: it falls away, fizzling. */
export function fizzle(_t: SpellTrail): void {
  return notPorted('SpellTrail.fizzle')
}

export function clear(_t: SpellTrail): void {
  return notPorted('SpellTrail.clear')
}

export function update(_t: SpellTrail, _dt: number): void {
  return notPorted('SpellTrail.update')
}

/** Screen view. `tint` is a constant (every third sparkle and the line's glow). Frame path. */
export function draw(_t: SpellTrail, _r: Quads.Quads, _tint: Color.Color): void {
  return notPorted('SpellTrail.draw')
}
