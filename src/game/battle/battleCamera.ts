// Port of FairyWings/Game/Battle/BattleCamera.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type { CameraTarget, CameraView, LevelCamera } from '../../engine/render/camera'
import { notPorted } from '../notPorted'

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
  // + private state (prev)
}

export function create(_height: number, _x = 0): BattleCamera {
  return notPorted('BattleCamera.create')
}

/** LevelCamera's `centre`: the current centre into `out`. Frame path. */
export function centre(_cam: BattleCamera, _out: Vec2): Vec2 {
  return notPorted('BattleCamera.centre')
}

/** One step: it goes straight to `target` (the game's target is ignored). */
export function update(_cam: BattleCamera, _dt: number, _target: CameraTarget): void {
  return notPorted('BattleCamera.update')
}

/** The view, interpolated between the last two steps, `height` tall and `height × aspect` wide. Frame path. */
export function frame(_cam: BattleCamera, _alpha: number, _aspect: number, _out: CameraView): CameraView {
  return notPorted('BattleCamera.frame')
}

/** Jumps straight to (x, y). */
export function reset(_cam: BattleCamera, _x: number, _y: number): void {
  return notPorted('BattleCamera.reset')
}

/** This camera as a `LevelCamera` (Swift's protocol conformance). Load time: it makes closures. */
export function levelCamera(_cam: BattleCamera): LevelCamera {
  return notPorted('BattleCamera.levelCamera')
}
