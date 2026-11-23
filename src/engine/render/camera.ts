// Port of FairyWings/Engine/Render/Camera.swift
// `FixedCamera` has methods of its own, so it is its own module (`fixedCamera.ts`).
import * as Damped from '../core/damped'
import { clamp, lerp, type Vec2 } from '../core/math'

/** What the camera shows this displayed frame: a centre and a size in world units. */
export type CameraView = { x: number; y: number; width: number; height: number }

export function left(v: CameraView): number {
  return v.x - v.width / 2
}

export function right(v: CameraView): number {
  return v.x + v.width / 2
}

export function top(v: CameraView): number {
  return v.y - v.height / 2
}

export function bottom(v: CameraView): number {
  return v.y + v.height / 2
}

/** What the camera follows each step (spec 2.4 inputs). */
export type CameraTarget = {
  /** Her feet, world units. */
  x: number
  y: number
  /** Her horizontal velocity, units/s. */
  vx: number
  /** +1 facing right, −1 facing left. */
  facing: number
  /** Frozen reading: the lead is held so turning to point at letters doesn't pan. */
  frozen: boolean
  /** Flying: the vertical follow is slower (0.32 s instead of 0.22 s). */
  flying: boolean
  /** The ceremony's framing height (awaken and descend phases only), or null. */
  ceremonyY: number | null
}

/**
 * What the game asks of a level's camera, so each level can bring its own (the meadow's
 * side-scrolling `Camera`; Level 2's climbing camera): follow a target every simulation step, and
 * give the view to draw with every displayed frame, interpolated between the last two steps.
 * A record of functions bound to one camera, made once at load (`levelCamera`).
 */
export type LevelCamera = {
  /** The current centre (after the latest step), world units, written into `out`. */
  centre: (out: Vec2) => Vec2
  /** One simulation step of following `target`. */
  update: (dt: number, target: CameraTarget) => void
  /** The view to draw with: centre interpolated by `alpha`, 1080 tall, `aspect` × 1080 wide. */
  frame: (alpha: number, aspect: number, out: CameraView) => CameraView
  /** Jumps straight to (x, y), with nothing left to ease. */
  reset: (x: number, y: number) => void
}

/** Tunables (spec 2.4). */
export const Tuning = {
  /** Camera centre y at rest (puts the ground 81 % down the screen), world units. */
  restY: -335,
  /** Lead per unit of facing, world units. */
  leadFacing: 150,
  /** Lead per unit of horizontal velocity, seconds. */
  leadVelocity: 0.22,
  /** Largest lead either way, world units. */
  maxLead: 320,
  /** How deep below the ground the camera follows her into a gap, world units. */
  maxFeetY: 150,
  /** Share of her height above ground the camera follows for small hops. */
  hopFollow: 0.32,
  /** Keeps her a little above centre when really high, world units. */
  highOffset: 60,
  /** The highest the camera centre goes unless the level says otherwise (world ceiling − 260),
   *  world units. */
  topLimit: -2420,
  /** Smoothing times, seconds. */
  leadSmoothing: 0.7,
  xSmoothing: 0.16,
  ySmoothing: 0.22,
  ySmoothingFlying: 0.32,
  /** Hard limits relative to her feet: centre y within [feetY − 420, feetY + 130]. */
  aboveFeet: 420,
  belowFeet: 130,
  /** View height, world units. */
  viewHeight: 1080,
} as const

/**
 * The side-scrolling camera from spec 2.4: looks ahead in the direction she faces and moves,
 * follows only a third of small hops but all of real flight, never lets her leave the screen, and
 * interpolates between steps for smooth rendering.
 */
export type Camera = {
  x: Damped.Damped
  y: Damped.Damped
  lead: Damped.Damped
  prevX: number
  prevY: number
  /** The highest this camera's centre ever goes, world y (`Tuning.topLimit` unless the level sets
   *  its own). */
  readonly topLimit: number
}

export function create(x = 0, y: number = Tuning.restY, topLimit: number = Tuning.topLimit): Camera {
  const camera: Camera = {
    x: Damped.create(0), y: Damped.create(Tuning.restY), lead: Damped.create(0), prevX: 0, prevY: Tuning.restY, topLimit,
  }
  reset(camera, x, y)
  return camera
}

/** The current centre (after the latest step), written into `out`. */
export function centre(c: Camera, out: Vec2): Vec2 {
  out.x = c.x.value
  out.y = c.y.value
  return out
}

/** Jumps straight to (x, y) at rest, with no lead. */
export function reset(c: Camera, x: number, y: number = Tuning.restY): void {
  Damped.reset(c.x, x)
  Damped.reset(c.y, y)
  Damped.reset(c.lead, 0)
  c.prevX = x
  c.prevY = y
}

/** One simulation step of following `t`. */
export function update(c: Camera, dt: number, t: CameraTarget): void {
  c.prevX = c.x.value
  c.prevY = c.y.value
  // 1. Lead (held while frozen reading).
  const wantedLead = clamp(t.facing * Tuning.leadFacing + t.vx * Tuning.leadVelocity, -Tuning.maxLead, Tuning.maxLead)
  if (!t.frozen) Damped.follow(c.lead, wantedLead, Tuning.leadSmoothing, dt)
  // 2. Feet height for framing.
  const feetY = Math.min(t.y, Tuning.maxFeetY)
  // 3. Vertical target.
  let targetY = Math.min(Tuning.restY + Math.min(0, feetY) * Tuning.hopFollow, feetY + Tuning.highOffset)
  if (t.ceremonyY !== null) targetY = Math.min(targetY, t.ceremonyY)
  targetY = Math.max(c.topLimit, targetY)
  // 4. Follow.
  Damped.follow(c.x, t.x + c.lead.value, Tuning.xSmoothing, dt)
  Damped.follow(c.y, targetY, t.flying ? Tuning.ySmoothingFlying : Tuning.ySmoothing, dt)
  // 5. Hard limits.
  clampY(c, feetY)
}

/** Keeps the centre within [feetY − 420, feetY + 130] so she can never leave the screen, and kills
 *  any velocity pushing further out. */
export function clampY(c: Camera, feetY: number): void {
  const lo = feetY - Tuning.aboveFeet
  const hi = feetY + Tuning.belowFeet
  if (c.y.value < lo) {
    c.y.value = lo
    if (c.y.velocity < 0) c.y.velocity = 0
    return
  }
  if (c.y.value > hi) {
    c.y.value = hi
    if (c.y.velocity > 0) c.y.velocity = 0
  }
}

/** The view to draw with: centre interpolated between the last two steps by `alpha`, 1080 tall
 *  and `aspect` × 1080 wide. */
export function frame(c: Camera, alpha: number, aspect: number, out: CameraView): CameraView {
  out.x = lerp(c.prevX, c.x.value, alpha)
  out.y = lerp(c.prevY, c.y.value, alpha)
  out.width = Tuning.viewHeight * aspect
  out.height = Tuning.viewHeight
  return out
}

/** This camera as a `LevelCamera` (Swift's protocol conformance). Load time: it makes closures. */
export function levelCamera(c: Camera): LevelCamera {
  return {
    centre: (out) => centre(c, out),
    update: (dt, target) => update(c, dt, target),
    frame: (alpha, aspect, out) => frame(c, alpha, aspect, out),
    reset: (x, y) => reset(c, x, y),
  }
}
