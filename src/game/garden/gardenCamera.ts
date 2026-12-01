// Level 5 (The Castle Gardens): calm, playfield-clamped camera with zero facing-flip whip.
// Unlike the meadow camera's ±150 facing lead, turning left/right in place does not pan the
// camera or shift parallax layers; horizontal lookahead responds only gently to actual movement
// velocity and clamps cleanly inside the garden walls (matching Level 2's ClimbCamera clamping).
import * as Damped from '../../engine/core/damped'
import { clamp, lerp, type Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as GardenCourse from './gardenCourse'

export const Tuning = {
  /** View height, world units (matches Camera & ClimbCamera). */
  viewHeight: 1080,
  /** Camera centre y at rest (puts the cobblestone ground 81 % down the screen), world units. */
  restY: -335,
  /** Gentle velocity-only horizontal lead (seconds) and clamp (world units); 0 facing flip! */
  leadVelocity: 0.12,
  maxLead: 110,
  /** Share of her height above ground the camera follows for small hops. */
  hopFollow: 0.32,
  /** Keeps her comfortably framed when flying high, world units. */
  highOffset: 60,
  /** Smoothing times, seconds. */
  leadSmoothing: 0.65,
  xSmoothing: 0.22,
  ySmoothing: 0.24,
  ySmoothingFlying: 0.30,
  /** Hard vertical limits relative to her feet so she never leaves the screen, world units. */
  aboveFeet: 420,
  belowFeet: 130,
} as const

export type GardenCamera = {
  readonly x: Damped.Damped
  readonly y: Damped.Damped
  readonly lead: Damped.Damped
  readonly topLimit: number
  readonly leftWall: number
  readonly rightWall: number
  aspect: number
  prevX: number
  prevY: number
}

export function create(
  x = 0,
  y: number = Tuning.restY,
  topLimit = -780,
  leftWall: number = GardenCourse.Tuning.leftWall,
  rightWall: number = GardenCourse.Tuning.rightWall,
): GardenCamera {
  const camera: GardenCamera = {
    x: Damped.create(0),
    y: Damped.create(Tuning.restY),
    lead: Damped.create(0),
    topLimit,
    leftWall,
    rightWall,
    aspect: 4 / 3,
    prevX: 0,
    prevY: Tuning.restY,
  }
  reset(camera, x, y)
  return camera
}

export function clampX(camera: GardenCamera, cx: number, viewWidth: number): number {
  const lo = camera.leftWall + viewWidth * 0.5
  const hi = camera.rightWall - viewWidth * 0.5
  return lo > hi ? (camera.leftWall + camera.rightWall) * 0.5 : clamp(cx, lo, hi)
}

export function centre(camera: GardenCamera, out: Vec2): Vec2 {
  out.x = camera.x.value
  out.y = camera.y.value
  return out
}

export function reset(camera: GardenCamera, x: number, y: number = Tuning.restY): void {
  const viewWidth = Tuning.viewHeight * camera.aspect
  const cx = clampX(camera, x, viewWidth)
  const cy = clamp(y, camera.topLimit, Tuning.restY)
  Damped.reset(camera.x, cx)
  Damped.reset(camera.y, cy)
  Damped.reset(camera.lead, 0)
  camera.prevX = cx
  camera.prevY = cy
}

export function update(camera: GardenCamera, dt: number, target: Camera.CameraTarget): void {
  camera.prevX = camera.x.value
  camera.prevY = camera.y.value

  // Velocity-only horizontal lead: turning around in place never whips the camera or parallax!
  const wantedLead = clamp(target.vx * Tuning.leadVelocity, -Tuning.maxLead, Tuning.maxLead)
  if (!target.frozen) Damped.follow(camera.lead, wantedLead, Tuning.leadSmoothing, dt)

  const viewWidth = Tuning.viewHeight * camera.aspect
  const wantedX = clampX(camera, target.x + camera.lead.value, viewWidth)
  Damped.follow(camera.x, wantedX, Tuning.xSmoothing, dt)
  camera.x.value = clampX(camera, camera.x.value, viewWidth)

  // Vertical follow: anchored at restY on the ground, smoothly tracking jumps and high flight.
  const feetY = Math.min(target.y, 0)
  let targetY = Math.min(Tuning.restY + feetY * Tuning.hopFollow, feetY + Tuning.highOffset)
  if (target.ceremonyY !== null) targetY = Math.min(targetY, target.ceremonyY)
  targetY = clamp(targetY, camera.topLimit, Tuning.restY)
  Damped.follow(camera.y, targetY, target.flying ? Tuning.ySmoothingFlying : Tuning.ySmoothing, dt)
  clampY(camera, feetY)
}

function clampY(camera: GardenCamera, feetY: number): void {
  const lo = Math.max(camera.topLimit, feetY - Tuning.aboveFeet)
  const hi = Math.min(Tuning.restY, feetY + Tuning.belowFeet)
  if (camera.y.value < lo) {
    camera.y.value = lo
    if (camera.y.velocity < 0) camera.y.velocity = 0
    return
  }
  if (camera.y.value > hi) {
    camera.y.value = hi
    if (camera.y.velocity > 0) camera.y.velocity = 0
  }
}

export function frame(camera: GardenCamera, alpha: number, aspect: number, out: Camera.CameraView): Camera.CameraView {
  camera.aspect = aspect
  const w = Tuning.viewHeight * aspect
  out.x = clampX(camera, lerp(camera.prevX, camera.x.value, alpha), w)
  out.y = lerp(camera.prevY, camera.y.value, alpha)
  out.width = w
  out.height = Tuning.viewHeight
  return out
}

export function levelCamera(camera: GardenCamera): Camera.LevelCamera {
  return {
    centre: (out) => centre(camera, out),
    update: (dt, target) => update(camera, dt, target),
    frame: (alpha, aspect, out) => frame(camera, alpha, aspect, out),
    reset: (x, y) => reset(camera, x, y),
  }
}
