// Port of FairyWings/Game/Climb/Perch.swift (PerchMetrics)
// SKELETON: signatures only
import type * as PerchKind from './perchKind'
import { notPorted } from '../notPorted'

/** A perch kind's size and drift (DESIGN §4.2), already scaled for its size. */
export type PerchMetrics = {
  /** Walkable width of a floating perch, world units (a branch's comes from its reach). */
  walkWidth: number
  /** The drawn body (leaf, puff ball, open bloom, bark), world units. */
  bodyWidth: number
  bodyHeight: number
  /** How far the body pokes up above the walking surface, world units (the rest hangs below). */
  bodyAbove: number
  /** The stem hanging below the body (puffs and flowers), world units. */
  stem: number
  /**
   * Sideways sway (± world units) and its period (s); up-and-down bob (± world units) and its
   * period (s); tilt (± radians, the look only).
   */
  sway: number
  swayPeriod: number
  bob: number
  bobPeriod: number
  tilt: number
}

/** The body's bottom below the walking surface, world units. */
export function bodyBelow(_m: PerchMetrics): number {
  return notPorted('PerchMetrics.bodyBelow')
}

/**
 * A kind's metrics at a scale (1 normal, 1.3 big, 1.6 the exit leaf). Sizes scale; drift doesn't.
 * A new record: load and event time. (Ported: a table the level data reads at load.)
 */
export function of(kind: PerchKind.PerchKind, s = 1): PerchMetrics {
  switch (kind) {
    case 'leaf':
      return { walkWidth: 340 * s, bodyWidth: 480 * s, bodyHeight: 220 * s, bodyAbove: 44 * s, stem: 0,
        sway: 40, swayPeriod: 7, bob: 16, bobPeriod: 4.2, tilt: 3 * Math.PI / 180 }
    case 'puff':
      return { walkWidth: 260 * s, bodyWidth: 340 * s, bodyHeight: 340 * s, bodyAbove: 60 * s, stem: 320 * s,
        sway: 60, swayPeriod: 9, bob: 22, bobPeriod: 5, tilt: 0 }
    case 'flower':
      return { walkWidth: 280 * s, bodyWidth: 360 * s, bodyHeight: 200 * s, bodyAbove: 40 * s, stem: 380 * s,
        sway: 30, swayPeriod: 6, bob: 14, bobPeriod: 3.6, tilt: 0 }
    case 'branch':
      return { walkWidth: 0, bodyWidth: 0, bodyHeight: 110 * s, bodyAbove: 20 * s, stem: 0,
        sway: 0, swayPeriod: 1, bob: 0, bobPeriod: 1, tilt: 0 }
  }
}
