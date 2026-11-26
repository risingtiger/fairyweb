// Port of FairyWings/Game/Battle/BattleCamera.swift
import { lerp } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'

/**
 * The dragon fights' camera: a fixed stage (`height` tall, its width following the screen's
 * shape) that the story pans sideways (between fights the scene moves on to the right).
 */
export type BattleCamera = {
  readonly height: number
  /** Where the story wants it (set before the game steps the camera): write `target.x`/`target.y`, never assign another record. */
  readonly target: Vec2
  /** The centre after the latest step, world units. Read only (Swift `private(set)`). */
  readonly centre: Vec2
  /** Private: the centre a step ago. */
  readonly prev: Vec2
}

export function create(height: number, x = 0): BattleCamera {
  return { height, target: { x, y: 0 }, centre: { x, y: 0 }, prev: { x, y: 0 } }
}

/** LevelCamera's `centre`: the current centre into `out`. Frame path. */
export function centre(cam: BattleCamera, out: Vec2): Vec2 {
  out.x = cam.centre.x
  out.y = cam.centre.y
  return out
}

/** One step: it goes straight to `target` (the game's target is ignored). */
export function update(cam: BattleCamera, _dt: number, _target: Camera.CameraTarget): void {
  cam.prev.x = cam.centre.x
  cam.prev.y = cam.centre.y
  cam.centre.x = cam.target.x
  cam.centre.y = cam.target.y
}

/** The view, interpolated between the last two steps, `height` tall and `height × aspect` wide. Frame path. */
export function frame(cam: BattleCamera, alpha: number, aspect: number, out: Camera.CameraView): Camera.CameraView {
  out.x = lerp(cam.prev.x, cam.centre.x, alpha)
  out.y = lerp(cam.prev.y, cam.centre.y, alpha)
  out.width = cam.height * aspect
  out.height = cam.height
  return out
}

/** Jumps straight to (x, y). */
export function reset(cam: BattleCamera, x: number, y: number): void {
  cam.target.x = x
  cam.target.y = y
  cam.centre.x = x
  cam.centre.y = y
  cam.prev.x = x
  cam.prev.y = y
}

/** This camera as a `LevelCamera` (Swift's protocol conformance). Load time: it makes closures. */
export function levelCamera(cam: BattleCamera): Camera.LevelCamera {
  return {
    centre: (out) => centre(cam, out),
    update: (dt, target) => update(cam, dt, target),
    frame: (alpha, aspect, out) => frame(cam, alpha, aspect, out),
    reset: (x, y) => reset(cam, x, y),
  }
}
