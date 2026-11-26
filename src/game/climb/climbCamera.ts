// Port of FairyWings/Game/Climb/ClimbCamera.swift
import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import * as Damped from '../../engine/core/damped'
import { clamp, lerp } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as ClimbPlayfield from './climbPlayfield'

/** Tunables. */
export const Tuning = {
  /** View height, world units. */
  viewHeight: 1080,
  /** The ground's rest framing: the centre never goes lower than this (ground 81 % down), world y. */
  restY: -335,
  /** Her feet sit this far down the view while climbing, and while reading (fractions). */
  climbFeet: 0.72,
  readFeet: 0.82,
  /**
   * The highest the centre goes by default (well above any crown), world y; the story sets
   * `topLimit` from the layout.
   */
  topLimit: -19_000,
  /**
   * Lead per unit of facing (world units) and per unit of horizontal velocity (seconds); the
   * largest lead either way, world units.
   */
  leadFacing: 90,
  leadVelocity: 0.16,
  maxLead: 220,
  /**
   * Smoothing times, seconds: the lead, sideways, up and down normally, falling, and the framing /
   * look-up easing.
   */
  leadSmoothing: 0.8,
  xSmoothing: 0.22,
  ySmoothing: 0.38,
  ySmoothingFalling: 0.12,
  framingSmoothing: 0.6,
  lookUpSmoothing: 0.7,
  /** She counts as falling once she drops faster than this, units/s. */
  fallingSpeed: 500,
  /**
   * Hard limits that keep her on screen: her feet at least this far above the bottom edge and her
   * head (feet − `headHeight`) at least this far below the top edge, world units.
   */
  feetMargin: 70,
  headMargin: 40,
  headHeight: 380,
  /**
   * Showing a stretch (`show`): it eases out to fit it with this much room either side, never to
   * more than this many times the normal view, world units and a factor; zooming and centring on it
   * take about this long, seconds.
   */
  showMargin: 40,
  maxZoom: 1.5,
  zoomSmoothing: 0.7,
  showSmoothing: 0.5,
  /** Her middle stays at least this far inside the view's sides, world units. */
  sideMargin: 140,
} as const

/**
 * The tall tree's camera (DESIGN §2): follows her up the tree with her feet about 72 % down the
 * view (so she sees more above than below), or 82 % down while she reads (the sentence gets the top
 * half). Horizontally it follows with a little lead but never shows past the playfield's edges. It
 * never dips below the ground's rest framing nor rises past the top of the tree, can look up on
 * request (to show a reading stop's candidates), and follows faster when she falls. Asked to `show`
 * a stretch of the world (a fork's candidates while she picks), it centres on it and eases out until
 * all of it fits, up to `Tuning.maxZoom`; she always stays in view.
 *
 * Same call shape as the meadow's `Camera`, so the game drives either through `LevelCamera`
 * (`levelCamera`): `update` once per step, `frame` per displayed frame, `reset`, `centre`.
 */
export type ClimbCamera = {
  /**
   * The story's requests: the reading framing (feet ~82 % down instead of ~72 %), and how far to
   * raise the view above the normal framing (world units, eased; 0 = normal).
   */
  reading: boolean
  lookUp: number
  /** The highest the centre may go, world y (the crown tip plus a little sky, from the layout). */
  topLimit: number
  /**
   * The view's width over its height, kept from the last frame drawn (the horizontal clamp needs it
   * during steps).
   */
  aspect: number
  /**
   * A stretch of world x the story wants all in view (Level 2: the fork's candidates while she
   * picks) while `hasShow`; else it follows her as usual. Swift's `show: ClosedRange<Float>?`: this
   * record is the camera's own (never replace it); fill it with `ClosedRange.copy` /
   * `ClimbCourse.candidateSpan` and set `hasShow`.
   */
  readonly show: ClosedRange.ClosedRange
  hasShow: boolean
  /** The eased centre, lead, framing (feet fraction down the view), look-up and zoom (× the normal view). Read only. */
  readonly x: Damped.Damped
  readonly y: Damped.Damped
  readonly lead: Damped.Damped
  readonly feetShare: Damped.Damped
  readonly raise: Damped.Damped
  readonly zoom: Damped.Damped
  // Private state (this module only).
  prevX: number
  prevY: number
  prevZoom: number
  lastFeetY: number
  hasLast: boolean
}

/** A camera at (x, y), reset there. Load time. */
export function create(x = 0, y: number = Tuning.restY): ClimbCamera {
  const camera: ClimbCamera = {
    reading: false, lookUp: 0, topLimit: Tuning.topLimit, aspect: 4 / 3, show: closed(0, 0), hasShow: false,
    x: Damped.create(0), y: Damped.create(Tuning.restY), lead: Damped.create(0), feetShare: Damped.create(Tuning.climbFeet),
    raise: Damped.create(0), zoom: Damped.create(1),
    prevX: 0, prevY: Tuning.restY, prevZoom: 1, lastFeetY: 0, hasLast: false,
  }
  reset(camera, x, y)
  return camera
}

/** This camera as a `LevelCamera` (Swift's protocol conformance). Load time: it makes closures. */
export function levelCamera(camera: ClimbCamera): Camera.LevelCamera {
  return {
    centre: (out) => centre(camera, out),
    update: (dt, target) => update(camera, dt, target),
    frame: (alpha, aspect, out) => frame(camera, alpha, aspect, out),
    reset: (x, y) => reset(camera, x, y),
  }
}

/** The current centre (after the latest step), into `out`. */
export function centre(camera: ClimbCamera, out: Vec2): Vec2 {
  out.x = camera.x.value
  out.y = camera.y.value
  return out
}

/**
 * The centre x range for a view this wide: [left + w/2, right − w/2], or 0 when the view is wider
 * than the playfield. (Swift `clampX(_:viewWidth:)`.)
 */
export function clampX(cx: number, viewWidth: number): number {
  const lo = ClimbPlayfield.left + viewWidth / 2
  const hi = ClimbPlayfield.right - viewWidth / 2
  return lo > hi ? (ClimbPlayfield.left + ClimbPlayfield.right) / 2 : clamp(cx, lo, hi)
}

/** The size of the view now, world units. */
export function viewHeight(camera: ClimbCamera): number {
  return Tuning.viewHeight * camera.zoom.value
}

export function viewWidth(camera: ClimbCamera): number {
  return viewHeight(camera) * camera.aspect
}

/**
 * The zoom that fits `span` (with `Tuning.showMargin` either side) in a view of this aspect: 1 if it
 * already fits, never more than `Tuning.maxZoom`. (Swift's static `zoom(toShow:aspect:)`.)
 */
export function zoomToShow(span: ClosedRange.ClosedRange, aspect: number): number {
  const needed = span.upperBound - span.lowerBound + 2 * Tuning.showMargin
  return clamp(needed / (Tuning.viewHeight * aspect), 1, Tuning.maxZoom)
}

/**
 * Jumps straight to (x, y) (clamped to the playfield, the ground and the top), with no lead, no
 * look-up and no zoom.
 */
export function reset(camera: ClimbCamera, x: number, y: number = Tuning.restY): void {
  Damped.reset(camera.zoom, 1)
  camera.prevZoom = 1
  const cx = clampX(x, viewWidth(camera))
  const cy = clamp(y, camera.topLimit, Tuning.restY)
  Damped.reset(camera.x, cx)
  Damped.reset(camera.y, cy)
  Damped.reset(camera.lead, 0)
  Damped.reset(camera.feetShare, camera.reading ? Tuning.readFeet : Tuning.climbFeet)
  Damped.reset(camera.raise, camera.lookUp)
  camera.prevX = cx
  camera.prevY = cy
  camera.hasLast = false
}

/**
 * The centre y that frames feet at `feetY` with feet `share` of the way down a view `height` tall
 * and the view raised by `raise`.
 */
export function framing(feetY: number, share: number, raise: number, height: number = Tuning.viewHeight): number {
  return feetY - (share - 0.5) * height - raise
}

/** One simulation step of following `target` (her feet). Frame path. */
export function update(camera: ClimbCamera, dt: number, target: Camera.CameraTarget): void {
  camera.prevX = camera.x.value
  camera.prevY = camera.y.value
  camera.prevZoom = camera.zoom.value
  const feetY = target.y
  const fallSpeed = camera.hasLast ? (feetY - camera.lastFeetY) / Math.max(dt, 0.0001) : 0
  camera.lastFeetY = feetY
  camera.hasLast = true
  // 1. Ease out to fit what the story wants shown (or back in).
  const wantedZoom = camera.hasShow ? zoomToShow(camera.show, camera.aspect) : 1
  Damped.follow(camera.zoom, wantedZoom, Tuning.zoomSmoothing, dt)
  // 2. Lead (held while frozen reading), then follow sideways inside the playfield — or centre on
  // the stretch being shown — keeping her in view.
  followSideways(camera, dt, target)
  // 3. Framing and look-up ease toward what the story asked for.
  Damped.follow(camera.feetShare, camera.reading ? Tuning.readFeet : Tuning.climbFeet, Tuning.framingSmoothing, dt)
  Damped.follow(camera.raise, Math.max(0, camera.lookUp), Tuning.lookUpSmoothing, dt)
  // 4. Vertical target, followed faster while she falls.
  const height = viewHeight(camera)
  let targetY = framing(feetY, camera.feetShare.value, camera.raise.value, height)
  if (target.ceremonyY !== null) targetY = Math.min(targetY, target.ceremonyY)
  targetY = clamp(targetY, limitTop(camera), limitBottom(camera))
  const falling = fallSpeed > Tuning.fallingSpeed
  Damped.follow(camera.y, targetY, falling ? Tuning.ySmoothingFalling : Tuning.ySmoothing, dt)
  // 5. Hard limits: she never leaves the screen, it never shows below the ground or above the top.
  clampY(camera, feetY)
}

function followSideways(camera: ClimbCamera, dt: number, t: Camera.CameraTarget): void {
  const wantedLead = clamp(t.facing * Tuning.leadFacing + t.vx * Tuning.leadVelocity, -Tuning.maxLead, Tuning.maxLead)
  if (!t.frozen) Damped.follow(camera.lead, wantedLead, Tuning.leadSmoothing, dt)
  const w = viewWidth(camera)
  if (camera.hasShow) {
    const mid = (camera.show.lowerBound + camera.show.upperBound) / 2
    Damped.follow(camera.x, clampX(mid, w), Tuning.showSmoothing, dt)
  } else {
    Damped.follow(camera.x, clampX(t.x + camera.lead.value, w), Tuning.xSmoothing, dt)
  }
  const side = Math.max(0, w / 2 - Tuning.sideMargin)
  clampAxis(camera.x, t.x - side, t.x + side)
  camera.x.value = clampX(camera.x.value, w)
}

/**
 * The highest and lowest the centre may go for the view's height now (Swift's `centreLimits`
 * tuple): a taller view keeps its top edge below the top of the tree and its bottom edge above the
 * ground's rest framing.
 */
function limitTop(camera: ClimbCamera): number {
  return camera.topLimit + (viewHeight(camera) - Tuning.viewHeight) / 2
}

function limitBottom(camera: ClimbCamera): number {
  const extra = (viewHeight(camera) - Tuning.viewHeight) / 2
  return Math.max(camera.topLimit + extra, Tuning.restY - extra)
}

/**
 * Keeps her on screen (feet above the bottom edge, head below the top edge), then the centre within
 * the top and ground limits, killing any velocity pushing further out.
 */
export function clampY(camera: ClimbCamera, feetY: number): void {
  const half = viewHeight(camera) / 2
  const lo = feetY - half + Tuning.feetMargin // feet near the bottom edge
  const hi = feetY - Tuning.headHeight + half - Tuning.headMargin // head near the top edge
  clampAxis(camera.y, lo, hi)
  clampAxis(camera.y, limitTop(camera), limitBottom(camera))
}

function clampAxis(d: Damped.Damped, lo: number, hi: number): void {
  if (d.value < lo) {
    d.value = lo
    if (d.velocity < 0) d.velocity = 0
  } else if (d.value > hi) {
    d.value = hi
    if (d.velocity > 0) d.velocity = 0
  }
}

/**
 * The view to draw with: centre and zoom interpolated between the last two steps by `alpha`,
 * 1080 × zoom tall and `aspect` times that wide, kept inside the playfield, into `out`. Also keeps
 * `aspect`. Frame path.
 */
export function frame(camera: ClimbCamera, alpha: number, aspect: number, out: Camera.CameraView): Camera.CameraView {
  camera.aspect = aspect
  const h = Tuning.viewHeight * lerp(camera.prevZoom, camera.zoom.value, alpha)
  const w = h * aspect
  out.x = clampX(lerp(camera.prevX, camera.x.value, alpha), w)
  out.y = lerp(camera.prevY, camera.y.value, alpha)
  out.width = w
  out.height = h
  return out
}
