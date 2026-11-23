// Port of FairyWings/Game/Climb/PerchPainter.swift (PerchDebris)
// SKELETON: signatures only
import type * as Color from '../../engine/render/color'
import type * as DebrisPiece from './debrisPiece'
import type * as Perch from './perch'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /** Pieces alive at once. */
  capacity: 160,
  /** How many bits each break throws, by kind. */
  seeds: 22,
  petals: 14,
  leafBits: 9,
  barkChips: 9,
  regrowSparkles: 14,
  /** Gravity on falling bits, units/s²; petals and leaf bits fall at most this fast, units/s. */
  gravity: 1500,
  flutterFall: 170,
  /** Seeds rise this fast at most, units/s, and slow down by this share per second. */
  seedRise: 70,
  drag: 0.8,
} as const

/**
 * A small fixed pool of loose bits from breaking perches (seeds, petals, leaf bits, bark chips) and
 * regrow sparkles. Made once; nothing allocates afterwards. When it's full the oldest bit makes way.
 */
export type PerchDebris = {
  /** `Tuning.capacity` pieces, made once and reused in place (read `alive` before drawing one). */
  readonly pieces: readonly DebrisPiece.DebrisPiece[]
  // + private state
}

/** The pool, every piece dead. Load time. */
export function create(): PerchDebris {
  return notPorted('PerchDebris.create')
}

/** How many bits are alive now. */
export function liveCount(_debris: PerchDebris): number {
  return notPorted('PerchDebris.liveCount')
}

/** Forgets every bit. */
export function clear(_debris: PerchDebris): void {
  return notPorted('PerchDebris.clear')
}

/**
 * The bits a perch throws when it breaks (by its kind, tinted by its colour; `accent` tints a
 * branch's bark chips). Frame path (the course calls it from its step).
 */
export function burst(_debris: PerchDebris, _perch: Perch.Perch, _color: Color.Color, _accent: Color.Color): void {
  return notPorted('PerchDebris.burst')
}

/** A ring of twinkles round a point (a trap growing back sturdy). Frame path. */
export function sparkle(_debris: PerchDebris, _x: number, _y: number, _width: number): void {
  return notPorted('PerchDebris.sparkle')
}

/** One step: the bits flutter, float and fall. Frame path. */
export function update(_debris: PerchDebris, _dt: number): void {
  return notPorted('PerchDebris.update')
}
