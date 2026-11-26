// Port of FairyWings/Game/Clouds/SkyDepth.swift (SkyCamera)
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as Damped from '../../engine/core/damped'
import { clamp, lerp } from '../../engine/core/math'
import * as SkyDepth from './skyDepth'
import * as SkyFrameView from './skyFrameView'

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
  prevLift: number
  liftDamped: Damped.Damped
  prevRise: number
  riseDamped: Damped.Damped
  pan: Damped.Damped
  /** Swift `prevStage: Vec2?`. */
  prevStage: Vec2
  hasPrevStage: boolean
  /** The `LevelCamera` record, made once. */
  levelCameraRecord: Camera.LevelCamera | null
}

/** Swift's `init(depth:x:focus:)`. */
export function create(depth: number, x: number, focus: number): SkyCamera {
  return {
    depth, prevDepth: depth, x, prevX: x, focus, prevFocus: focus,
    speed: 0, panLimit: Tuning.panLimit, liftTarget: 0, lift: 0, riseTarget: 0, rise: 0,
    focusTarget: focus,
    stageTarget: { x: 0, y: 0 }, hasStageTarget: false, stageHeight: 1080,
    stage: { x: 0, y: 0 }, hasStage: false,
    prevLift: 0, liftDamped: Damped.create(0), prevRise: 0, riseDamped: Damped.create(0), pan: Damped.create(x),
    prevStage: { x: 0, y: 0 }, hasPrevStage: false, levelCameraRecord: null,
  }
}

/** The current centre (after the latest step), into `out` (`LevelCamera.centre`). */
export function centre(cam: SkyCamera, out: Vec2): Vec2 {
  out.x = cam.x
  out.y = SkyDepth.Tuning.eyeY - cam.rise
  return out
}

/** One step of following `target` (`LevelCamera.update`). */
export function update(cam: SkyCamera, dt: number, target: Camera.CameraTarget): void {
  cam.prevDepth = cam.depth
  cam.prevX = cam.x
  cam.prevFocus = cam.focus
  cam.depth += cam.speed * dt
  const want = clamp(target.x + target.vx * Tuning.lead, -cam.panLimit, cam.panLimit)
  cam.x = Damped.follow(cam.pan, want, Tuning.panSmoothing, dt)
  cam.prevLift = cam.lift
  cam.lift = Damped.follow(cam.liftDamped, cam.liftTarget, Tuning.liftSmoothing, dt)
  cam.prevRise = cam.rise
  cam.rise = Damped.follow(cam.riseDamped, cam.riseTarget, Tuning.riseSmoothing, dt)
  cam.focus = cam.focusTarget
  // prevStage = stage ?? stageTarget
  if (cam.hasStage) {
    cam.prevStage.x = cam.stage.x
    cam.prevStage.y = cam.stage.y
    cam.hasPrevStage = true
  } else if (cam.hasStageTarget) {
    cam.prevStage.x = cam.stageTarget.x
    cam.prevStage.y = cam.stageTarget.y
    cam.hasPrevStage = true
  } else {
    cam.hasPrevStage = false
  }
  cam.hasStage = cam.hasStageTarget
  if (cam.hasStage) {
    cam.stage.x = cam.stageTarget.x
    cam.stage.y = cam.stageTarget.y
  }
}

/** Puts it at depth `d` and x `px` at once (no glide: skipping ahead). */
export function place(cam: SkyCamera, d: number, px: number): void {
  cam.depth = d
  cam.prevDepth = d
  reset(cam, px, 0)
}

/** The frame's projection (interpolated), into `out`. Frame path. */
export function sky(cam: SkyCamera, alpha: number, aspect: number, out: SkyFrameView.SkyFrameView): SkyFrameView.SkyFrameView {
  out.x = lerp(cam.prevX, cam.x, alpha)
  out.depth = lerp(cam.prevDepth, cam.depth, alpha)
  out.screenWidth = 1080 * aspect
  out.lift = lerp(cam.prevLift, cam.lift, alpha)
  out.rise = lerp(cam.prevRise, cam.rise, alpha)
  return out
}

/** The projection on the latest step, into `out`. Frame path. */
export function skyNow(cam: SkyCamera, aspect: number, out: SkyFrameView.SkyFrameView): SkyFrameView.SkyFrameView {
  return sky(cam, 1, aspect, out)
}

const scratchView = SkyFrameView.create(0, 0, 0)

/** The view to draw with (the stage's while it's set, else the sky's at her depth), into `out` (`LevelCamera.frame`). */
export function frame(cam: SkyCamera, alpha: number, aspect: number, out: Camera.CameraView): Camera.CameraView {
  if (cam.hasStage) {
    const px = cam.hasPrevStage ? cam.prevStage.x : cam.stage.x
    const py = cam.hasPrevStage ? cam.prevStage.y : cam.stage.y
    out.x = lerp(px, cam.stage.x, alpha)
    out.y = lerp(py, cam.stage.y, alpha)
    out.width = cam.stageHeight * aspect
    out.height = cam.stageHeight
    return out
  }
  sky(cam, alpha, aspect, scratchView)
  return SkyFrameView.view(scratchView, lerp(cam.prevFocus, cam.focus, alpha), out)
}

/** Jumps straight to x (y is ignored), with nothing left to ease (`LevelCamera.reset`). */
export function reset(cam: SkyCamera, x: number, _y: number): void {
  cam.x = x
  cam.prevX = x
  Damped.reset(cam.pan, x)
}

/** The camera as the game's `LevelCamera` record (made once, when the story is asked for its camera). */
export function levelCamera(cam: SkyCamera): Camera.LevelCamera {
  if (cam.levelCameraRecord !== null) return cam.levelCameraRecord
  cam.levelCameraRecord = {
    centre: (out) => centre(cam, out),
    update: (dt, target) => update(cam, dt, target),
    frame: (alpha, aspect, out) => frame(cam, alpha, aspect, out),
    reset: (x, y) => reset(cam, x, y),
  }
  return cam.levelCameraRecord
}
