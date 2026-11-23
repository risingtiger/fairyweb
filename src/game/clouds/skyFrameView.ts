// Port of FairyWings/Game/Clouds/SkyDepth.swift (SkyFrameView)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import { notPorted } from '../notPorted'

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
export function create(_x: number, _depth: number, _screenWidth: number, _lift = 0, _rise = 0): SkyFrameView {
  return notPorted('SkyFrameView.create')
}

/** Copies every field of `from` into `into` (Swift's struct assignment). Frame path. */
export function copy(_from: SkyFrameView, _into: SkyFrameView): SkyFrameView {
  return notPorted('SkyFrameView.copy')
}

/** The horizon's height on the screen now (screen units). */
export function horizonY(_v: SkyFrameView): number {
  return notPorted('SkyFrameView.horizonY')
}

/** The eye's height now, in every row's own units. */
export function eyeY(_v: SkyFrameView): number {
  return notPorted('SkyFrameView.eyeY')
}

/** Size factor for something at depth `d`. */
export function scale(_v: SkyFrameView, _d: number): number {
  return notPorted('SkyFrameView.scale')
}

/** Where a row's point (px, py) at depth `d` lands on the screen (screen units), into `out`. Frame path. */
export function screen(_v: SkyFrameView, _px: number, _py: number, _d: number, _out: Vec2): Vec2 {
  return notPorted('SkyFrameView.screen')
}

/** The row point at depth `d` that lands on screen point (px, py) (`screen`'s inverse), into `out`. Frame path. */
export function row(_v: SkyFrameView, _px: number, _py: number, _d: number, _out: Vec2): Vec2 {
  return notPorted('SkyFrameView.row')
}

/** The world view that draws the row at depth `d` (its own units) in the right place and size, into `out`. Frame path. */
export function view(_v: SkyFrameView, _d: number, _out: Camera.CameraView): Camera.CameraView {
  return notPorted('SkyFrameView.view')
}
