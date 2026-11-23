// Port of FairyWings/Game/Climb/PerchPainter.swift
// SKELETON: signatures only
// `DebrisPiece` and `PerchDebris` have methods, so they are their own modules beside this one
// (`debrisPiece.ts`, `perchDebris.ts`).
import type * as Quads from '../../engine/render/quads'
import type * as Perch from './perch'
import type * as PerchDebris from './perchDebris'

/**
 * Draws perches (DESIGN §4.3, §9.2). The climb draws every perch through one of these, so the
 * course never knows how a perch is painted (on the web there is one painter: `AtlasPerchPainter`,
 * the real art; iOS's procedural `PlaceholderPerchPainter` is not ported).
 *
 * A painter draws a perch in whatever state it is in: arriving (`appear`, a branch's `grown`),
 * shaking (`shakeOffset`), breaking (its halves, from `brokeX`/`brokeY` and `stateTime`),
 * regrowing, leaving, plus its extra (bug, nest, bird) and the `glow` wash. Loose bits from a break
 * (seeds, petals, leaf bits, bark chips) live in the course's `PerchDebris`; the painter only draws
 * them. Nothing here may allocate.
 *
 * A record of functions bound to one painter, made once at load (`AtlasPerchPainter.perchPainter`).
 */
export type PerchPainter = {
  /**
   * One perch at the frame's interpolation `alpha` (called back to front: higher perches first, so
   * stems hang behind the perches below). Swift `draw(_ perch:in:alpha:)`.
   */
  draw: (perch: Perch.Perch, r: Quads.Quads, alpha: number) => void
  /** The loose bits from breaks and the regrow sparkles. Swift `draw(_ debris:in:alpha:)`. */
  drawDebris: (debris: PerchDebris.PerchDebris, r: Quads.Quads, alpha: number) => void
}
