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
 * A new record: load and event time.
 */
export function of(_kind: PerchKind.PerchKind, _scale = 1): PerchMetrics {
  return notPorted('PerchMetrics.of')
}
