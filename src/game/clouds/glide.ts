// Port of FairyWings/Game/Clouds/TwinkleFairy.swift (Glide)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import { notPorted } from '../notPorted'

/**
 * A scripted flight from one point to another (the castle scene's moves): eased, with an arc,
 * `time` seconds long. Feet points, world units. A Swift value type: its owner steps it in place
 * (`step`); make a new one with `create` where Swift assigned a new `Glide`.
 */
export type Glide = {
  from: Vec2
  to: Vec2
  /** Seconds (at least 0.001). */
  time: number
  /** How high the path bows above the straight line at its middle (negative: below). */
  arc: number
  /** Eases in only (it speeds up all the way, for flying off), instead of in and out. */
  launch: boolean
  /** Seconds flown. Read only. */
  t: number
}

/** Swift's `init(from:to:time:arc:launch:)` (`time` is kept at least 0.001). Event time. */
export function create(
  _fromX: number, _fromY: number, _toX: number, _toY: number, _time: number, _arc = 0, _launch = false,
): Glide {
  return notPorted('Glide.create')
}

/** 0…1 through it. */
export function u(_g: Glide): number {
  return notPorted('Glide.u')
}

export function done(_g: Glide): boolean {
  return notPorted('Glide.done')
}

/** Where it is now, into `out`. Frame path. */
export function point(_g: Glide, _out: Vec2): Vec2 {
  return notPorted('Glide.point')
}

/** Moves on `dt` and returns where it is now, in `out`. Frame path. */
export function step(_g: Glide, _dt: number, _out: Vec2): Vec2 {
  return notPorted('Glide.step')
}
