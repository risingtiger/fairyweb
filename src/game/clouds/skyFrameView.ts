// Port of FairyWings/Game/Clouds/SkyDepth.swift (SkyFrameView)
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as SkyDepth from './skyDepth'

/**
 * The camera's state for one drawn frame (interpolated), with the projection (`SkyDepth`).
 * A Swift value type: the camera fills one kept record per caller (`SkyCamera.sky(…, out)`);
 * copy it with `copy`, never by assigning the record.
 */
export type SkyFrameView = {
  /** The camera's x (in every row's units) and depth. */
  x: number
  depth: number
  /** The screen's width, screen units. */
  screenWidth: number
  /**
   * How far the whole picture is lowered on the screen (screen units; the camera tilting up, so
   * the reading challenges frame Crystal and Pip low on the screen).
   */
  lift: number
  /**
   * How far the eye has risen above `SkyDepth.Tuning.eyeY` (row units; the camera craning up, so
   * near rows sink down the screen while the horizon stays put).
   */
  rise: number
}

/** Swift's memberwise `SkyFrameView(x:depth:screenWidth:lift:rise:)`. Load time (keep the record). */
export function create(x: number, depth: number, screenWidth: number, lift = 0, rise = 0): SkyFrameView {
  return { x, depth, screenWidth, lift, rise }
}

/** Copies every field of `from` into `into` (Swift's struct assignment). Frame path. */
export function copy(from: SkyFrameView, into: SkyFrameView): SkyFrameView {
  into.x = from.x
  into.depth = from.depth
  into.screenWidth = from.screenWidth
  into.lift = from.lift
  into.rise = from.rise
  return into
}

/** The horizon's height on the screen now (screen units). */
export function horizonY(v: SkyFrameView): number {
  return SkyDepth.Tuning.horizonY + v.lift
}

/** The eye's height now, in every row's own units. */
export function eyeY(v: SkyFrameView): number {
  return SkyDepth.Tuning.eyeY - v.rise
}

/** Size factor for something at depth `d`. */
export function scale(v: SkyFrameView, d: number): number {
  return SkyDepth.scale(d - v.depth)
}

/** Where a row's point (px, py) at depth `d` lands on the screen (screen units), into `out`. Frame path. */
export function screen(v: SkyFrameView, px: number, py: number, d: number, out: Vec2): Vec2 {
  const s = scale(v, d)
  out.x = (px - v.x) * s
  out.y = horizonY(v) + (py - eyeY(v)) * s
  return out
}

/** The row point at depth `d` that lands on screen point (px, py) (`screen`'s inverse), into `out`. Frame path. */
export function row(v: SkyFrameView, px: number, py: number, d: number, out: Vec2): Vec2 {
  const s = scale(v, d)
  out.x = v.x + px / s
  out.y = eyeY(v) + (py - horizonY(v)) / s
  return out
}

/** The world view that draws the row at depth `d` (its own units) in the right place and size, into `out`. Frame path. */
export function view(v: SkyFrameView, d: number, out: Camera.CameraView): Camera.CameraView {
  const s = scale(v, d)
  out.x = v.x
  out.y = eyeY(v) - horizonY(v) / s
  out.width = v.screenWidth / s
  out.height = 1080 / s
  return out
}
