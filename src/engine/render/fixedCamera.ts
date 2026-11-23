// Port of FairyWings/Engine/Render/Camera.swift (FixedCamera)
import type { Vec2 } from '../core/math'
import type { CameraTarget, CameraView, LevelCamera } from './camera'

/** A camera that holds still on one spot (a scene framed once, like the finale at the foot of the
 *  tree): it ignores what it is asked to follow. */
export type FixedCamera = {
  /** Where it looks, world units. */
  centre: Vec2
}

export function create(x: number, y: number): FixedCamera {
  return { centre: { x, y } }
}

/** Where it looks, written into `out` (LevelCamera's `centre`). */
export function centre(c: FixedCamera, out: Vec2): Vec2 {
  out.x = c.centre.x
  out.y = c.centre.y
  return out
}

export function update(_c: FixedCamera, _dt: number, _target: CameraTarget): void {}

export function frame(c: FixedCamera, _alpha: number, aspect: number, out: CameraView): CameraView {
  out.x = c.centre.x
  out.y = c.centre.y
  out.width = 1080 * aspect
  out.height = 1080
  return out
}

export function reset(c: FixedCamera, x: number, y: number): void {
  c.centre.x = x
  c.centre.y = y
}

/** This camera as a `LevelCamera`. Load time: it makes closures. */
export function levelCamera(c: FixedCamera): LevelCamera {
  return {
    centre: (out) => centre(c, out),
    update: (dt, target) => update(c, dt, target),
    frame: (alpha, aspect, out) => frame(c, alpha, aspect, out),
    reset: (x, y) => reset(c, x, y),
  }
}
