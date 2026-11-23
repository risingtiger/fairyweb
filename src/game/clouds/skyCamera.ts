// Port of FairyWings/Game/Clouds/SkyDepth.swift (SkyCamera)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import { notPorted } from '../notPorted'
import type * as SkyFrameView from './skyFrameView'

/** Tunables. */
export const Tuning = {
  /** She's followed sideways with this smoothing, seconds, and a lead of this many seconds of her speed. */
  panSmoothing: 0.55,
  lead: 0.25,
  /**
   * The camera's x stays within this either side of the middle, row units (the playfield is two
   * screens wide one row ahead).
   */
  panLimit: 760,
  /** The picture lowers or rises to `liftTarget` with this smoothing, seconds. */
  liftSmoothing: 0.6,
  /** The eye rises or sinks to `riseTarget` with this smoothing, seconds (a slow drift). */
  riseSmoothing: 1.6,
} as const

/**
 * The cloud level's camera (`LevelCamera`): it glides forward at the story's pace (`speed`, rows
 * per second; 0 holds it), pans sideways after her (eased, kept inside the playfield) and frames
 * the game's world at **her** depth (`focus`), so everything the game draws in the world — her,
 * the star, the effects — is drawn in her row's units at her row's size.
 */
export type SkyCamera = {
  /** Depth (rows) and x now and a step ago. Read only. */
  depth: number
  prevDepth: number
  x: number
  prevX: number
  /** Her depth now and a step ago (the world view's depth). Read only. */
  focus: number
  prevFocus: number
  /** Rows per second it glides forward. Starts 0. */
  speed: number
  /**
   * The camera's x stays within this either side of the middle (the story widens it to frame the
   * ending up close). Starts `Tuning.panLimit`.
   */
  panLimit: number
  /**
   * How far the picture should be lowered on the screen (`SkyFrameView.lift`); the camera eases
   * there over `liftSmoothing` seconds. Starts 0.
   */
  liftTarget: number
  /** Read only. Starts 0. */
  lift: number
  /** How far the eye should rise (`SkyFrameView.rise`); it eases there over `riseSmoothing` seconds. Starts 0. */
  riseTarget: number
  /** Read only. Starts 0. */
  rise: number
  /** What the story wants framed at her depth this step (set before `update`). Starts at `focus`. */
  focusTarget: number
  /**
   * The castle scene's stage (DESIGN §10): while set, the world view is centred here and
   * `stageHeight` tall (its width follows the aspect) instead of the sky's projection. The story
   * moves it before `update`: write `stageTarget.x`/`.y` and set `hasStageTarget` (Swift
   * `stageTarget: Vec2?`; unset at the start), never assign another record. `stageHeight` starts
   * 1080.
   */
  readonly stageTarget: Vec2
  hasStageTarget: boolean
  stageHeight: number
  /** Where the stage view is now, valid while `hasStage` (Swift `stage: Vec2?`, unset at the start). Read only. */
  readonly stage: Vec2
  hasStage: boolean
  // + private state (prevLift, liftDamped, prevRise, riseDamped, pan, prevStage)
}

/** Swift's `init(depth:x:focus:)`. */
export function create(_depth: number, _x: number, _focus: number): SkyCamera {
  return notPorted('SkyCamera.create')
}

/** The current centre (after the latest step), into `out` (`LevelCamera.centre`). */
export function centre(_cam: SkyCamera, _out: Vec2): Vec2 {
  return notPorted('SkyCamera.centre')
}

/** One step of following `target` (`LevelCamera.update`). */
export function update(_cam: SkyCamera, _dt: number, _target: Camera.CameraTarget): void {
  return notPorted('SkyCamera.update')
}

/** Puts it at depth `d` and x `px` at once (no glide: skipping ahead). */
export function place(_cam: SkyCamera, _d: number, _px: number): void {
  return notPorted('SkyCamera.place')
}

/** The frame's projection (interpolated), into `out`. Frame path. */
export function sky(_cam: SkyCamera, _alpha: number, _aspect: number, _out: SkyFrameView.SkyFrameView): SkyFrameView.SkyFrameView {
  return notPorted('SkyCamera.sky')
}

/** The projection on the latest step, into `out`. Frame path. */
export function skyNow(_cam: SkyCamera, _aspect: number, _out: SkyFrameView.SkyFrameView): SkyFrameView.SkyFrameView {
  return notPorted('SkyCamera.skyNow')
}

/** The view to draw with (the stage's while it's set, else the sky's at her depth), into `out` (`LevelCamera.frame`). */
export function frame(_cam: SkyCamera, _alpha: number, _aspect: number, _out: Camera.CameraView): Camera.CameraView {
  return notPorted('SkyCamera.frame')
}

/** Jumps straight to x (y is ignored), with nothing left to ease (`LevelCamera.reset`). */
export function reset(_cam: SkyCamera, _x: number, _y: number): void {
  return notPorted('SkyCamera.reset')
}

/** The camera as the game's `LevelCamera` record (made once, when the story is asked for its camera). */
export function levelCamera(_cam: SkyCamera): Camera.LevelCamera {
  return notPorted('SkyCamera.levelCamera')
}
