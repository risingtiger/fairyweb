// Port of FairyWings/Game/Clouds/Dragon.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /** Its whole frame is this wide at full size, world units (the trio stand about 320 tall). */
  width: 1300,
  /** Wingbeats per second (big and slow), and how far it rises and sinks with each. */
  flapRate: 1.1,
  heave: 26,
  /** It sways gently while it hovers, this far at this rate (rad/s). */
  sway: 30,
  swayRate: 0.7,
  /** A roar lasts this long, seconds. */
  roarFor: 1.6,
  /** The throat's glow: size (world units at full size) and its pulse (rad/s). */
  throatGlow: 200,
  throatPulse: 3.4,
  /**
   * The sockets when the sheet has none: fractions of the cell from the pivot (its middle), where
   * the brief puts them.
   */
  throatFallback: { x: -0.23, y: -0.05 },
  eyeFallback: { x: -0.33, y: -0.21 },
} as const

/**
 * The red dragon (docs/level3/DESIGN.md §10.2): it flies in slowly from the right, from far off
 * (small) to hovering not far from the balcony (big), wings beating slowly, its throat glowing
 * and its eyes gleaming; once it lifts its head and roars (no fire). The art faces left (head on
 * the left, coming toward us); `sprites/dragon` has the flap frames `fly-1` (wings up), `fly-2`,
 * `fly-3` (wings down) and `roar`, all one cell, the pivot on its body, with `throat` and `eye`
 * sockets.
 */
export type Dragon = {
  /** Its body (the pivot), world units, and how big it's drawn (1: full size, close by). Read only. Start 0, 0, 0.2. */
  x: number
  y: number
  size: number
  /** −1 faces left (the art's way). Starts −1. */
  facing: number
  /** Shown at all (from `approach` on). Read only. Starts false. */
  visible: boolean
  /** Wingbeats so far (a downstroke whooshes). Read only. Starts 0. */
  strokes: number
  // + private state (sheet, frames, sockets, prev x/y/size, from, to, farDistance, approach timing, time, flap, roarLeft)
}

/** A null sheet is not drawn (the Swift's red stand-in is not ported: the art exists). Load time. */
export function create(_sheet: SpriteSheet.SpriteSheet | null): Dragon {
  return notPorted('Dragon.create')
}

/**
 * Flies in from (fromX, fromY) (drawn `fromSize` big: far away) to hover at (toX, toY) (full
 * size), taking `time` seconds: it comes on like something nearing, slowly at first.
 */
export function approach(
  _d: Dragon, _fromX: number, _fromY: number, _fromSize: number, _toX: number, _toY: number, _time: number,
): void {
  return notPorted('Dragon.approach')
}

/** Has reached where it hovers. */
export function arrived(_d: Dragon): boolean {
  return notPorted('Dragon.arrived')
}

export function roaring(_d: Dragon): boolean {
  return notPorted('Dragon.roaring')
}

export function roar(_d: Dragon): void {
  return notPorted('Dragon.roar')
}

export function update(_d: Dragon, _dt: number): void {
  return notPorted('Dragon.update')
}

/** Its frame, then the glowing throat and the gleam in its eye. Frame path. */
export function draw(_d: Dragon, _r: Quads.Quads, _alpha: number): void {
  return notPorted('Dragon.draw')
}
