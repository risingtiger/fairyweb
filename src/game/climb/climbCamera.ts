// Port of FairyWings/Game/Climb/ClimbCamera.swift
// SKELETON: signatures only
import type * as ClosedRange from '../../engine/core/closedRange'
import type * as Damped from '../../engine/core/damped'
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import { notPorted } from '../notPorted'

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
  // + private state
}

/** A camera at (x, y), reset there. Load time. */
export function create(_x = 0, _y: number = Tuning.restY): ClimbCamera {
  return notPorted('ClimbCamera.create')
}

/** This camera as a `LevelCamera` (Swift's protocol conformance). Load time: it makes closures. */
export function levelCamera(_camera: ClimbCamera): Camera.LevelCamera {
  return notPorted('ClimbCamera.levelCamera')
}

/** The current centre (after the latest step), into `out`. */
export function centre(_camera: ClimbCamera, _out: Vec2): Vec2 {
  return notPorted('ClimbCamera.centre')
}

/**
 * The centre x range for a view this wide: [left + w/2, right − w/2], or 0 when the view is wider
 * than the playfield. (Swift `clampX(_:viewWidth:)`.)
 */
export function clampX(_cx: number, _viewWidth: number): number {
  return notPorted('ClimbCamera.clampX')
}

/** The size of the view now, world units. */
export function viewHeight(_camera: ClimbCamera): number {
  return notPorted('ClimbCamera.viewHeight')
}

export function viewWidth(_camera: ClimbCamera): number {
  return notPorted('ClimbCamera.viewWidth')
}

/**
 * The zoom that fits `span` (with `Tuning.showMargin` either side) in a view of this aspect: 1 if it
 * already fits, never more than `Tuning.maxZoom`. (Swift's static `zoom(toShow:aspect:)`.)
 */
export function zoomToShow(_span: ClosedRange.ClosedRange, _aspect: number): number {
  return notPorted('ClimbCamera.zoom')
}

/**
 * Jumps straight to (x, y) (clamped to the playfield, the ground and the top), with no lead, no
 * look-up and no zoom.
 */
export function reset(_camera: ClimbCamera, _x: number, _y: number = Tuning.restY): void {
  return notPorted('ClimbCamera.reset')
}

/**
 * The centre y that frames feet at `feetY` with feet `share` of the way down a view `height` tall
 * and the view raised by `raise`.
 */
export function framing(_feetY: number, _share: number, _raise: number, _height: number = Tuning.viewHeight): number {
  return notPorted('ClimbCamera.framing')
}

/** One simulation step of following `target` (her feet). Frame path. */
export function update(_camera: ClimbCamera, _dt: number, _target: Camera.CameraTarget): void {
  return notPorted('ClimbCamera.update')
}

/**
 * Keeps her on screen (feet above the bottom edge, head below the top edge), then the centre within
 * the top and ground limits, killing any velocity pushing further out.
 */
export function clampY(_camera: ClimbCamera, _feetY: number): void {
  return notPorted('ClimbCamera.clampY')
}

/**
 * The view to draw with: centre and zoom interpolated between the last two steps by `alpha`,
 * 1080 × zoom tall and `aspect` times that wide, kept inside the playfield, into `out`. Also keeps
 * `aspect`. Frame path.
 */
export function frame(_camera: ClimbCamera, _alpha: number, _aspect: number, _out: Camera.CameraView): Camera.CameraView {
  return notPorted('ClimbCamera.frame')
}
