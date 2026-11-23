// Port of FairyWings/Game/Climb/Perch.swift
// SKELETON: signatures only
// `ClimbPlayfield` and `PerchMetrics` have methods, so they are their own modules beside this one
// (`climbPlayfield.ts`, `perchMetrics.ts`); the data-only `PerchStability`, `PerchState` and
// `PerchRole` stay here.
import type * as ClosedRange from '../../engine/core/closedRange'
import { closed } from '../../engine/core/closedRange'
import type * as AABB from '../../engine/physics/aabb'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import type * as PerchLook from './perchLook'
import type * as PerchMetrics from './perchMetrics'
import { notPorted } from '../notPorted'
import type * as SkySight from '../pool/skySight'

/**
 * How sturdy a perch is (DESIGN §4.3). `stable`: never breaks. `crumbly`: a wrong candidate: shakes
 * when landed on, breaks, and is gone for good. `trap`: on the single path: shakes and breaks the
 * first time she lands; regrows sturdy once she has floated back down.
 */
export type PerchStability = 'stable' | 'crumbly' | 'trap'

/**
 * Where a perch is in its little life.
 * - `arriving`: drifting down into its spot (floating) or growing in from the edge (branch).
 *   Already standable.
 * - `idle`: in place, drifting gently. Standable.
 * - `shaking`: landed on and about to break. Still standable.
 * - `breaking`: just broke: out of the terrain, its pieces falling (the painter animates them).
 * - `leaving`: fading or drifting away harmlessly after `dismiss`; out of the terrain.
 * - `gone`: broken or dismissed and finished animating. Nothing left to stand on (a branch's stub
 *   stays drawn).
 * - `regrowing`: a broken trap growing back, sturdy now, with a sparkle. Standable.
 */
export type PerchState = 'arriving' | 'idle' | 'shaking' | 'breaking' | 'leaving' | 'gone' | 'regrowing'

/**
 * What a perch is for in the climb (from the layout).
 * - `path`: one of a section's single-path perches (sections 1…5).
 * - `stop`: the perch a reading stop happens on (stops 1…5; Swift's unlabelled `.stop(Int)`).
 * - `candidate`: a candidate brought in at a reading stop's fork (stop 1…4, slot 0…).
 * - `wings`: the golden flower carrying Pip's wings.
 * - `exit`: the leaf carrying the door out.
 */
export type PerchRole =
  | { readonly kind: 'path'; readonly section: number }
  | { readonly kind: 'stop'; readonly stop: number }
  | { readonly kind: 'candidate'; readonly stop: number; readonly slot: number }
  | { readonly kind: 'wings' }
  | { readonly kind: 'exit' }

/** Tunables (DESIGN §4.2–4.3). */
export const Tuning = {
  /**
   * A candidate's picture fades this long once the fork is decided, seconds; it's at most this
   * tall and this wide on the perch, world units.
   */
  pictureFadeFor: 1.2,
  pictureHeight: 200,
  pictureWidth: 280,
  /** A floating perch drifts down into place over this long, seconds… */
  arriveTime: 2,
  /** …from this far above its spot, by default, world units. */
  arriveRise: 700,
  /** A branch grows in from the edge over this long, seconds. */
  growTime: 1.5,
  /** Shaking lasts this long before it breaks, seconds. */
  shakeTime: 0.45,
  /** The break animation lasts this long, seconds. */
  breakTime: 1.6,
  /** A broken trap regrows over this long, seconds. */
  regrowTime: 0.8,
  /** A dismissed perch fades and drifts away over this long, seconds, rising this far, world units. */
  leaveTime: 1,
  leaveRise: 240,
  /**
   * A branch's walkable part starts this far inside the playfield edge and stops this far short of
   * its tip; its art starts this far beyond the edge (off-screen), world units.
   */
  branchInset: 120,
  branchTipShort: 60,
  branchRootBeyond: 250,
  /** How far a branch reaches in from the edge, world units. */
  branchReach: closed(500, 950),
  /**
   * The puff's springy dip when landed on: spring stiffness (1/s²), damping (1/s), the kick per
   * unit of landing speed (1/s per unit/s) and the deepest dip, world units.
   */
  dipStiffness: 70,
  dipDamping: 7,
  dipKick: 0.11,
  dipMax: 30,
  /** Shaking wobbles the drawing this far at its strongest, world units, this fast (rad/s). */
  shakeAmount: 10,
  shakeRate: 70,
} as const

/**
 * One perch on the tall tree (DESIGN §4): a giant leaf, dandelion puff or flower floating on the
 * air, or a branch reaching in from off the side of the screen. It's a one-way platform
 * (`Terrain.Platform`) that drifts in both axes (branches never move), can arrive, shake, break,
 * regrow and be dismissed, and is drawn by a `PerchPainter`.
 *
 * Per step: `update` before the player steps (it reports `moved` / `movedY` for the ride).
 * `ClimbCourse` owns perches, keeps the terrain in step with which ones are standable, and calls
 * `landed` when she lands on one. Swift's is a class: perches are shared by reference and found by
 * identity (the terrain, the fall-back's history, the reading's candidates).
 *
 * Fields the Swift marks `private(set)` are plain fields: read them, never write them outside this
 * module.
 */
export type Perch = {
  /** What it looks like (kind, colour, size, extra) and what it's for. */
  readonly look: PerchLook.PerchLook
  readonly role: PerchRole
  /** Its size and drift. */
  readonly metrics: PerchMetrics.PerchMetrics
  /** 1, 1.3 for `big`, or what the layout asked for (the exit leaf is 1.6). */
  readonly scale: number
  /** The middle of its walking surface at rest, world units (a branch's when fully grown). */
  readonly homeX: number
  readonly homeY: number
  /**
   * Branches: the edge it grows from (−1 left, +1 right) and how far in from that edge its tip
   * reaches, world units. 0 and 0 for floating perches.
   */
  readonly side: number
  readonly reach: number
  /** Its own random seed (drift phases, the painter's variety); a UInt32. */
  readonly seed: number

  stability: PerchStability
  state: PerchState
  /** Seconds in the current state. */
  stateTime: number
  /** 0…1: the confirmation wash (the reading challenge drives it, the painter draws it). */
  glow: number
  /** True once it has been dismissed (it never comes back). */
  dismissed: boolean
  /**
   * A reading stop's candidate carries a picture standing on it (the reading pool's: what the
   * sentence describes on the right one, a near miss on the others), null otherwise; it shows as
   * much as `pictureShown` (0…1), fading once the fork is decided (`retirePicture`).
   */
  picture: SkySight.SkySight | null
  pictureShown: number

  /** The middle of the walking surface now and a step ago, world units. */
  x: number
  surfaceY: number
  prevX: number
  prevY: number
  /** How far it moved in the last step (`Platform.moved`, `Platform.movedY`). */
  moved: number
  movedY: number
  /**
   * `Platform`: the walkable extent now (a growing branch only as far as it has grown) and the
   * walking surface's y. Swift computes these; here they are fields refreshed wherever `x`,
   * `surfaceY` or `grown` change (every `update`, `arrive`, `regrow`, `show`), so the terrain reads
   * them without a call.
   */
  left: number
  right: number
  y: number
  /** Branches: 0 (not grown in yet) … 1 (full reach). */
  grown: number
  /** 0 invisible … 1 fully there (arriving, regrowing, leaving). */
  appear: number
  /** Tilt now, radians (the look only). */
  tilt: number
  /** Where the walking surface's middle was when it broke (the painter animates from there). */
  brokeX: number
  brokeY: number
  /** The course keeps this in step with the terrain (true while it's in `Terrain.platforms`). */
  inTerrain: boolean
  /** Seconds since it was made (drift clock). */
  time: number
  /**
   * This perch as a reading clue's candidate (`Perch+Clue.swift`'s conformance, `PerchClue`), made
   * once in `create`. Hand the reading this record, never a new wrapper: the challenge finds its
   * candidates by identity.
   */
  readonly clue: ClueProtocols.ClueCandidate
  // + private state
}

/**
 * A perch whose walking surface's middle rests at (x, y). Branches pass their `side` and `reach`
 * (x is then worked out from them). `scale` null means 1.3 for big looks, else 1. `seed` is a
 * UInt32. Event time (allocates).
 */
export function create(
  _look: PerchLook.PerchLook,
  _x: number,
  _y: number,
  _stability: PerchStability = 'stable',
  _role: PerchRole = { kind: 'path', section: 0 },
  _side = 0,
  _reach = 0,
  _scale: number | null = null,
  _seed = 1,
): Perch {
  return notPorted('Perch.create')
}

/** The middle of a fully grown branch's walking surface, world x. */
export function branchMiddle(_side: number, _reach: number): number {
  return notPorted('Perch.branchMiddle')
}

// MARK: What the story asks about (the reading clues use these names)

/** The middle of the walking surface now, world units. */
export function surfaceX(_perch: Perch): number {
  return notPorted('Perch.surfaceX')
}

/** The walkable width now, world units. */
export function walkWidth(_perch: Perch): number {
  return notPorted('Perch.walkWidth')
}

/** It has finished drifting / growing into place. */
export function arrived(_perch: Perch): boolean {
  return notPorted('Perch.arrived')
}

/** It broke or was dismissed (it is out of play). */
export function gone(_perch: Perch): boolean {
  return notPorted('Perch.gone')
}

/** She can stand on it now (the course keeps exactly these in the terrain). */
export function standable(_perch: Perch): boolean {
  return notPorted('Perch.standable')
}

/** True while it shakes, about to break. */
export function shaking(_perch: Perch): boolean {
  return notPorted('Perch.shaking')
}

/** Floating perches drift; branches stay put. */
export function floats(_perch: Perch): boolean {
  return notPorted('Perch.floats')
}

/** For a branch, where its art starts beyond the playfield edge (off-screen), world x. */
export function rootX(_perch: Perch): number {
  return notPorted('Perch.rootX')
}

/** For a branch, where its tip is now (as far as it has grown), world x. */
export function tipX(_perch: Perch): number {
  return notPorted('Perch.tipX')
}

// MARK: Things that happen to it

/**
 * Brings it in: a floating perch drifts down into its spot from `rise` above it over ~2 s; a
 * branch grows in from its edge over ~1.5 s. It's standable on the way.
 */
export function arrive(_perch: Perch, _rise: number = Tuning.arriveRise): void {
  return notPorted('Perch.arrive')
}

/**
 * She landed on it (`impact`: her downward speed, units/s). A puff dips; a crumbly or trap perch
 * starts shaking. Returns true if it started shaking.
 */
export function landed(_perch: Perch, _impact = 0): boolean {
  return notPorted('Perch.landed')
}

/**
 * Breaks it now (shaking does this by itself): it leaves the terrain at once and its pieces fall
 * (leaf tears in two, branch snaps, puff bursts into seeds, flower drops its petals).
 */
export function breakApart(_perch: Perch): void {
  return notPorted('Perch.breakApart')
}

/** True once after it broke (the course spawns the debris and tells the game). */
export function takeBreak(_perch: Perch): boolean {
  return notPorted('Perch.takeBreak')
}

/** Its picture fades away (the fork is decided). */
export function retirePicture(_perch: Perch): void {
  return notPorted('Perch.retirePicture')
}

/** Sends it away harmlessly (a decoy after the right pick): it leaves the terrain at once and fades and drifts away. */
export function dismiss(_perch: Perch): void {
  return notPorted('Perch.dismiss')
}

/**
 * Grows a broken perch back in the same place, sturdy now, with a sparkle (the course does this for
 * traps once she has floated back down). Ignored unless it broke.
 */
export function regrow(_perch: Perch): void {
  return notPorted('Perch.regrow')
}

// MARK: Step

/** One step: drift, arrive, shake, break, regrow, leave; remembers how far it moved. Frame path. */
export function update(_perch: Perch, _dt: number): void {
  return notPorted('Perch.update')
}

// MARK: Drawing helpers (for painters)

/**
 * Puts a display-only floating perch — one that isn't in the course, like the big leaf the exit's
 * door stands on (drawn through the painter where the exit's platform is) — with its walking
 * surface's middle at (x, y) for the next draw, at rest: no drift, no tilt. Never use it on a perch
 * in play (the course moves those). Frame path (Swift `show(atX:y:)`).
 */
export function show(_perch: Perch, _x: number, _y: number): void {
  return notPorted('Perch.show')
}

/** The middle of the walking surface to draw at, interpolated by `alpha`. */
export function drawX(_perch: Perch, _alpha: number): number {
  return notPorted('Perch.drawX')
}

export function drawY(_perch: Perch, _alpha: number): number {
  return notPorted('Perch.drawY')
}

/** The shaking wobble now, world units (0 unless shaking; the look only, she isn't jolted). */
export function shakeOffset(_perch: Perch): number {
  return notPorted('Perch.shakeOffset')
}

/** The puff's dip now (world units, + down), for squashing its drawing. */
export function dipAmount(_perch: Perch): number {
  return notPorted('Perch.dipAmount')
}

/**
 * The drawn body's box with every bit of drift it can do (the layout keeps these apart). `scale`
 * null as for `create`. A new record: load time (the layout generator).
 */
export function reachBox(
  _look: PerchLook.PerchLook,
  _x: number,
  _y: number,
  _side: number,
  _reach: number,
  _scale: number | null = null,
  _margin = 0,
): AABB.AABB {
  return notPorted('Perch.reachBox')
}

/**
 * The stretch of world x that has to be in view to see a perch and its extra: a floating perch's
 * drawn body with all its sway; a fully grown branch from its tip to its walkable middle (the
 * painters put its nest or bird between the two, so they're in view whenever the tip half is).
 * Into `out` (frame path: the instance `showSpan` calls it every step). Swift's static
 * `showSpan(look:x:side:reach:scale:)`, named apart from the instance form; its default `scale`
 * (null) is spelt out because `out` comes last.
 */
export function showSpanLook(
  _look: PerchLook.PerchLook,
  _x: number,
  _side: number,
  _reach: number,
  _scale: number | null,
  _out: ClosedRange.ClosedRange,
): ClosedRange.ClosedRange {
  return notPorted('Perch.showSpanLook')
}

/** What has to be in view to see it at home (`showSpanLook`), into `out`. Frame path. */
export function showSpan(_perch: Perch, _out: ClosedRange.ClosedRange): ClosedRange.ClosedRange {
  return notPorted('Perch.showSpan')
}

/** The drawn body's box now (with stem), for culling, into `out`. Frame path. */
export function drawBox(_perch: Perch, _out: AABB.AABB): AABB.AABB {
  return notPorted('Perch.drawBox')
}
