// Port of FairyWings/Game/Climb/ClimbCourse.swift
// SKELETON: signatures only
// NOTE: iOS defaults the painter to `PlaceholderPerchPainter()` and tints break debris with
// `PlaceholderPerchPainter.color(for: look)` / `.Tuning.bark`. The placeholder is not ported, so
// `create` takes the painter without a default, and the body keeps that colour table privately:
// leaves green rgb(118, 201, 72) (the default), yellow rgb(246, 206, 70), red rgb(226, 86, 58);
// flowers red rgb(238, 64, 84), pink rgb(248, 140, 196), yellow rgb(255, 214, 58), blue
// rgb(86, 148, 248), purple rgb(168, 98, 232) (the default); puff rgb(252, 252, 255); branch and
// the bark accent rgb(128, 84, 50).
import type { ClosedRange } from '../../engine/core/closedRange'
import type { CameraView } from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Player from '../actors/player'
import type * as SkySightArt from '../pool/skySightArt'
import type * as ClimbEvents from './climbEvents'
import type * as ClimbLayout from './climbLayout'
import type * as Fallback from './fallback'
import type * as Perch from './perch'
import type * as PerchDebris from './perchDebris'
import type * as PerchLook from './perchLook'
import type * as PerchPainter from './perchPainter'
import { Tuning as LayoutTuning } from './climbLayout'
import { notPorted } from '../notPorted'
import type * as SkySight from '../pool/skySight'

/** Tunables. */
export const Tuning = {
  /** Room for perches brought in after the build (fork candidates, the wings and exit perches). */
  spareCapacity: 24,
  /** Perches further than this outside the view aren't drawn, world units. */
  viewMargin: 60,
} as const

/**
 * The tall tree at play time (DESIGN §4–§7): builds the layout's perches into the terrain, moves
 * them, notices her landings (shaking crumbly and trap perches, feeding the fall-back), regrows
 * broken traps once she's been floated back down, draws every perch through its painter, and does
 * the world-side jobs the story asks for: bringing a reading stop's candidates in at its fork slots,
 * sending the decoys away, and bringing in the wings perch and the exit perch.
 *
 * Per step: `update` **before** the player steps (perches report `moved` / `movedY` for her ride),
 * then `watch` after she has moved. Per frame: `draw` behind the player, and `Fallback.draw` after
 * her body. Nothing allocates per step or frame; bringing perches in allocates (it's an event, not a
 * frame).
 */
export type ClimbCourse = {
  readonly layout: ClimbLayout.ClimbLayout
  readonly terrain: Terrain.Terrain
  /** The landing history and the float back down. */
  readonly fallback: Fallback.Fallback
  /** Loose bits from breaks. */
  readonly debris: PerchDebris.PerchDebris
  /** Draws the perches and the debris. */
  painter: PerchPainter.PerchPainter
  /** Where the climb reports (Swift `weak`, with a `didSet` that hands it to the fall-back): `setEvents`. */
  readonly events: ClimbEvents.ClimbEvents | null
  /** Every perch: the layout's placements first (same order), then the ones brought in. Read only. */
  readonly perches: readonly Perch.Perch[]
  /** Per reading stop (index = stop number − 1): its candidates in slot order, and the right one. Read only. */
  readonly candidates: readonly (readonly Perch.Perch[])[]
  readonly targets: readonly (number | null)[]
  /** The wings perch and the exit perch, once brought in. */
  wingsPerch: Perch.Perch | null
  exitPerch: Perch.Perch | null
  /** The perch she stands on now (null in the air or on the ground). */
  standingOn: Perch.Perch | null
  /** The reading pool's art for the candidates' pictures (null: drawn from shapes). */
  sightArt: SkySightArt.SkySightArt | null
  // + private state
}

/** Builds a perch for every placement of `layout` and puts them in `terrain`. Load time. */
export function create(
  _layout: ClimbLayout.ClimbLayout,
  _terrain: Terrain.Terrain,
  _painter: PerchPainter.PerchPainter,
): ClimbCourse {
  return notPorted('ClimbCourse.create')
}

/** Swift's `events` setter: also hands `events` to the fall-back. */
export function setEvents(_course: ClimbCourse, _events: ClimbEvents.ClimbEvents | null): void {
  return notPorted('ClimbCourse.setEvents')
}

/** The perch for a layout placement (Swift `perch(placement:)`). */
export function perch(_course: ClimbCourse, _placement: number): Perch.Perch {
  return notPorted('ClimbCourse.perch')
}

/** A reading stop's perch (stop number 1…5). */
export function stopPerch(_course: ClimbCourse, _stop: number): Perch.Perch {
  return notPorted('ClimbCourse.stopPerch')
}

/**
 * The stretch of world x that shows every candidate of a reading stop still in play (stop number
 * 1…4; `Perch.showSpan`), into `out`; false (and `out` untouched) when none is. Frame path: the
 * story calls it every step while she picks and copies it into `ClimbCamera.show`.
 */
export function candidateSpan(_course: ClimbCourse, _stop: number, _out: ClosedRange): boolean {
  return notPorted('ClimbCourse.candidateSpan')
}

// MARK: Step

/**
 * One step: perches drift, arrive, shake, break (leaving the terrain at once), regrow; the debris
 * flutters. Call before the player steps. Frame path.
 */
export function update(_course: ClimbCourse, _dt: number): void {
  return notPorted('ClimbCourse.update')
}

/**
 * After she has moved: her landings (a puff dips, crumbly and trap perches start shaking, sturdy
 * ones join the landing history), the fall-back, and broken traps regrowing once she has been set
 * back down. Frame path.
 */
export function watch(_course: ClimbCourse, _player: Player.Player, _dt: number): void {
  return notPorted('ClimbCourse.watch')
}

/**
 * The perch she stands on, if it's one of ours. Frame path.
 * NOTE: Swift casts `terrain.platforms[i] as? Perch`; the body must recognise a perch among the
 * terrain's platforms without allocating (e.g. by identity against `perches`).
 */
export function perchUnder(_course: ClimbCourse, _player: Player.Player): Perch.Perch | null {
  return notPorted('ClimbCourse.perchUnder')
}

/** Every broken trap grows back sturdy, with a sparkle. */
export function regrowTraps(_course: ClimbCourse): void {
  return notPorted('ClimbCourse.regrowTraps')
}

// MARK: What the story asks for

/**
 * Brings a reading stop's candidates in (stop number 1…4), one per fork slot in slot order, with the
 * given looks, each carrying its picture (`pictures`, slot order; none when there are fewer);
 * `target` is the slot of the right one (sturdy) — the others are crumbly. Floating ones drift down
 * into their slots, branches grow in from the edge. Returns them in slot order. Event time.
 */
export function bringCandidates(
  _course: ClimbCourse,
  _stop: number,
  _looks: readonly PerchLook.PerchLook[],
  _target: number,
  _pictures: readonly SkySight.SkySight[] = [],
): Perch.Perch[] {
  return notPorted('ClimbCourse.bringCandidates')
}

/** The right candidate was landed on: the others go away harmlessly. */
export function dismissDecoys(_course: ClimbCourse, _stop: number): void {
  return notPorted('ClimbCourse.dismissDecoys')
}

/** Brings in the golden flower carrying Pip's wings at the wings slot (it drifts down into place). Event time. */
export function bringWingsPerch(_course: ClimbCourse, _look: PerchLook.PerchLook = LayoutTuning.wingsLook): Perch.Perch {
  return notPorted('ClimbCourse.bringWingsPerch')
}

/** Brings in the big leaf carrying the door out at the exit slot (it drifts down into place). Event time. */
export function bringExitPerch(
  _course: ClimbCourse,
  _look: PerchLook.PerchLook = LayoutTuning.exitLook,
  _scale: number = LayoutTuning.exitScale,
): Perch.Perch {
  return notPorted('ClimbCourse.bringExitPerch')
}

// MARK: Drawing

/** Every perch on screen (highest first), then the loose bits, then the candidates' pictures. Call behind the player. Frame path. */
export function draw(_course: ClimbCourse, _r: Quads.Quads, _view: CameraView, _alpha: number): void {
  return notPorted('ClimbCourse.draw')
}
