// Port of FairyWings/Game/Reading/OrbLetter.swift (OrbGlyphs)

// The orb layouts of every letter, built on first use and kept.

import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as StrokeFont from '../../engine/text/strokeFont'
import type * as OrbLetter from './orbLetter'

/** Layout tunables. */
export const Tuning = {
  /** Distance between stroke points, letter heights (a little wider than the spec's 0.07). */
  spacing: 0.08,
  /** Chance that a stroke point gets a neighbour beside it (the spec's 0.55, lightened). */
  neighbourChance: 0.25,
  /** Neighbour offset across the stroke, letter heights (± this range): close to the line. */
  across: closed(0.012, 0.028),
  /** Neighbour offset along the stroke, letter heights (±). */
  along: 0.02,
  /** Never more orbs than this in one letter. */
  maxOrbs: 56,
} as const

const cache = new Map<string, OrbLetter.OrbGlyph>()

/** The layout for the one-character string `c`, or null for characters the font has no glyph for.
 *  Cached: the same record every time (load time on first use; a lookup after). */
export function layout(c: string): OrbLetter.OrbGlyph | null {
  const hit = cache.get(c) ?? null
  if (hit !== null) return hit
  const glyph = StrokeFont.glyph(StrokeFont.shared, c)
  if (glyph === null) return null
  const points = StrokeFont.points(StrokeFont.shared, c, Tuning.spacing)
  // The spec seeds each glyph's layout with charCode × 7919 so it never changes.
  const code = c.codePointAt(0) ?? 0
  const rng = Rng.create(Math.imul(code, 7919))
  const neighbours: Vec2[] = []
  for (const p of points) {
    if (!(Rng.next(rng) < Tuning.neighbourChance)) continue
    const normalX = -p.tangent.y
    const normalY = p.tangent.x
    const across = Rng.range(rng, Tuning.across.lowerBound, Tuning.across.upperBound) * Rng.sign(rng)
    const along = Rng.spread(rng, Tuning.along)
    neighbours.push({
      x: p.position.x + normalX * across + p.tangent.x * along,
      y: p.position.y + normalY * across + p.tangent.y * along,
    })
  }
  const slots: Readonly<Vec2>[] = []
  for (let i = 0; i < Math.min(points.length, Tuning.maxOrbs); i++) slots.push(points[i].position)
  addNeighbours(slots, neighbours, Tuning.maxOrbs - slots.length)
  const made: OrbLetter.OrbGlyph = { character: c, glyph, slots, strokePoints: Math.min(points.length, Tuning.maxOrbs) }
  cache.set(c, made)
  return made
}

/** Appends the neighbours that fit in `room`; too many: an even spread of them so no stroke goes
 *  thin. The step and its products are 32-bit, as Swift's `Float`s pick the same neighbours. */
function addNeighbours(slots: Readonly<Vec2>[], neighbours: readonly Vec2[], room: number): void {
  if (neighbours.length <= room) {
    for (const n of neighbours) slots.push(n)
    return
  }
  if (room <= 0) return
  const step = Math.fround(neighbours.length / room)
  for (let k = 0; k < room; k++) {
    slots.push(neighbours[Math.min(neighbours.length - 1, Math.trunc(Math.fround(k * step)))])
  }
}
