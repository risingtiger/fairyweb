// Port of FairyWings/Game/Clouds/TwinkleFairy.swift (Glide)
import { f32, f32Add, lerp, sat, smooth, type Vec2 } from '../../engine/core/math'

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
  fromX: number, fromY: number, toX: number, toY: number, time: number, arc = 0, launch = false,
): Glide {
  return { from: { x: fromX, y: fromY }, to: { x: toX, y: toY }, time: f32(Math.max(time, 0.001)), arc, launch, t: 0 }
}

/** 0…1 through it. */
export function u(g: Glide): number {
  return sat(g.t / g.time)
}

export function done(g: Glide): boolean {
  return g.t >= g.time
}

/** Where it is now, into `out`. Frame path. */
export function point(g: Glide, out: Vec2): Vec2 {
  const k = u(g)
  const e = g.launch ? k * k : smooth(k)
  out.x = lerp(g.from.x, g.to.x, e)
  out.y = lerp(g.from.y, g.to.y, e) - g.arc * Math.sin(Math.PI * k)
  return out
}

/** Moves on `dt` and returns where it is now, in `out`. Frame path. */
export function step(g: Glide, dt: number, out: Vec2): Vec2 {
  g.t = f32Add(g.t, dt)
  return point(g, out)
}
