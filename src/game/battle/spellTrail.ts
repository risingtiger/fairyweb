// Port of FairyWings/Game/Battle/SpellMagic.swift (SpellTrail)
import { f32, f32Add, fract, lerp, sat, smooth } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'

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
  // Private state.
  leaveTime: number
  readonly flyTo: Vec2
  readonly rng: Rng.Rng
  time: number
  /** Point records not in use (made once, `Tuning.capacity` of them). */
  readonly free: Point[]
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
  const free: Point[] = []
  for (let i = 0; i < Tuning.capacity; i++) free.push({ at: { x: 0, y: 0 }, starts: false, seed: 0 })
  return { points: [], leaving: 'stays', leaveTime: 0, flyTo: { x: 0, y: 0 }, rng: Rng.create(908), time: 0, free }
}

/** She hasn't anything on the screen yet. */
export function isEmpty(t: SpellTrail): boolean {
  return t.points.length === 0
}

/** It's on its way out: she can't add to it until it's gone. */
export function isLeaving(t: SpellTrail): boolean {
  return t.leaving !== 'stays'
}

/** Her finger came down at `p`. */
export function begin(t: SpellTrail, x: number, y: number): void {
  append(t, x, y, true)
}

/** Her finger moved to `p`: the line follows, a point every `spacing`. True if it grew. Frame path. */
export function move(t: SpellTrail, x: number, y: number): boolean {
  const n = t.points.length
  if (n === 0) {
    begin(t, x, y)
    return true
  }
  const lastX = t.points[n - 1].at.x
  const lastY = t.points[n - 1].at.y
  const dx = x - lastX
  const dy = y - lastY
  const len = Math.sqrt(dx * dx + dy * dy)
  if (!(len >= Tuning.spacing)) return false
  const steps = Math.trunc(len / Tuning.spacing)
  for (let i = 1; i <= steps; i++) append(t, lastX + dx * (i / steps), lastY + dy * (i / steps), false)
  return true
}

function append(t: SpellTrail, x: number, y: number, starts: boolean): void {
  // At capacity the oldest goes first, and its record is reused.
  const p = t.points.length >= Tuning.capacity ? (t.points.shift() as Point) : (t.free.pop() as Point)
  p.at.x = x
  p.at.y = y
  p.starts = starts
  p.seed = Rng.range(t.rng, 0, 1)
  t.points.push(p)
}

/** It was right: it flies up into the orb at `to`. */
export function flyAway(t: SpellTrail, toX: number, toY: number): void {
  if (t.points.length === 0) return
  t.flyTo.x = toX
  t.flyTo.y = toY
  t.leaving = 'flying'
  t.leaveTime = 0
}

/** It was wrong: it falls away, fizzling. */
export function fizzle(t: SpellTrail): void {
  if (t.points.length === 0) return
  t.leaving = 'falling'
  t.leaveTime = 0
}

export function clear(t: SpellTrail): void {
  while (t.points.length > 0) t.free.push(t.points.pop() as Point)
  t.leaving = 'stays'
}

export function update(t: SpellTrail, dt: number): void {
  t.time += dt
  if (t.leaving === 'stays') return
  t.leaveTime = f32Add(t.leaveTime, dt)
  if (t.leaveTime >= f32(f32(Tuning.leaveFor) + f32(Tuning.stagger))) clear(t)
}

/** How far a point has gone on its way out, 0 … 1. */
function gone(t: SpellTrail, i: number): number {
  if (t.leaving === 'stays') return 0
  const delay = (Tuning.stagger * i) / Math.max(t.points.length, 1)
  return sat((t.leaveTime - delay) / Tuning.leaveFor)
}

/** Point `i` where it is now (on its way out, maybe), into `placeX`, `placeY`. */
let placeX = 0
let placeY = 0

function place(t: SpellTrail, i: number): void {
  const p = t.points[i]
  const u = gone(t, i)
  switch (t.leaving) {
    case 'stays':
      placeX = p.at.x
      placeY = p.at.y
      return
    case 'flying': {
      const k = smooth(u) * smooth(u)
      placeX = lerp(p.at.x, t.flyTo.x, k)
      placeY = lerp(p.at.y, t.flyTo.y, k)
      return
    }
    case 'falling':
      placeX = p.at.x + (p.seed - 0.5) * 120 * u
      placeY = p.at.y + 420 * u * u
      return
  }
}

/** Screen view. `tint` is a constant (every third sparkle and the line's glow). Frame path. */
export function draw(t: SpellTrail, r: Quads.Quads, tint: Color.Color): void {
  const n = t.points.length
  if (n === 0) return
  place(t, 0)
  let prevX = placeX
  let prevY = placeY
  for (let i = 0; i < n; i++) {
    place(t, i)
    const atX = placeX
    const atY = placeY
    const a = t.leaving === 'falling' ? 1 - gone(t, i) : t.leaving === 'flying' ? 1 - 0.5 * gone(t, i) : 1
    if (!t.points[i].starts && t.leaving !== 'flying') drawSegment(r, prevX, prevY, atX, atY, tint, a)
    prevX = atX
    prevY = atY
    // Glitter: every point twinkles in its own time, scattered a little off the line.
    const seed = t.points[i].seed
    const tw = 0.3 + 0.7 * Math.abs(Math.sin(5 * t.time * (0.6 + seed) + 11 * seed))
    const s = Tuning.sparkle * (0.45 + 0.85 * seed) * tw
    Quads.shape(r, Shape.sparkle, atX + (seed - 0.5) * 34, atY + (fract(seed * 7) - 0.5) * 34, s, s,
      i % 3 === 0 ? tint : Color.WHITE, a, Blend.additive, 0, 1.5 * t.time + 6 * seed)
  }
}

/** The line from the point before to this one: its soft glow and its white core. */
function drawSegment(r: Quads.Quads, prevX: number, prevY: number, atX: number, atY: number, tint: Color.Color, a: number): void {
  const dx = atX - prevX
  const dy = atY - prevY
  const len = Math.sqrt(dx * dx + dy * dy)
  if (!(len > 0.5 && len < 200)) return
  const rot = Math.atan2(dy, dx)
  const midX = (atX + prevX) * 0.5
  const midY = (atY + prevY) * 0.5
  Quads.shape(r, Shape.box, midX, midY, len + Tuning.glow * 0.6, Tuning.glow, tint, 0.3 * a, Blend.alpha, 1, rot)
  Quads.shape(r, Shape.box, midX, midY, len + Tuning.core, Tuning.core, Color.WHITE, 0.85 * a, Blend.alpha, 1, rot)
}
