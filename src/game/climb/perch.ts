// Port of FairyWings/Game/Climb/Perch.swift
// `ClimbPlayfield` and `PerchMetrics` have methods, so they are their own modules beside this one
// (`climbPlayfield.ts`, `perchMetrics.ts`); the data-only `PerchStability`, `PerchState` and
// `PerchRole` stay here.
import * as ClosedRange from '../../engine/core/closedRange'
import { closed } from '../../engine/core/closedRange'
import { clamp, f32, f32Add, f32Sub, lerp, sat, smooth, smoothstep, TAU } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Spring from '../../engine/core/spring'
import * as AABB from '../../engine/physics/aabb'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import * as ClimbPlayfield from './climbPlayfield'
import * as PerchClue from './perchClue'
import * as PerchKind from './perchKind'
import type * as PerchLook from './perchLook'
import * as PerchMetrics from './perchMetrics'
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
  // Private state (this module only).
  /** The picture has started fading (`retirePicture`). */
  pictureRetired: boolean
  /** Drift phases, radians. */
  readonly swayPhase: number
  readonly bobPhase: number
  readonly tiltPhase: number
  /** The puff's springy dip. */
  readonly dip: Spring.Spring
  /** Arriving: how far above its spot it starts, and over how long it comes in (seconds). */
  arriveRise: number
  arriveFor: number
  /** It broke and the course hasn't heard yet (`takeBreak`). */
  brokePending: boolean
}

/** `Perch` with the fields only this module writes made writable. */
type Writable = { -readonly [K in keyof Perch]: Perch[K] }

/** Stands in for `clue` for the moment between making a perch and making its clue record. */
const NO_CLUE: ClueProtocols.ClueCandidate = {
  look: () => { throw new Error('Perch.clue used before it was made') },
  surfaceX: () => 0,
  surfaceY: () => 0,
  arrived: () => false,
  gone: () => false,
  glow: () => 0,
  setGlow: () => {},
}

/**
 * A perch whose walking surface's middle rests at (x, y). Branches pass their `side` and `reach`
 * (x is then worked out from them). `scale` null means 1.3 for big looks, else 1. `seed` is a
 * UInt32. Event time (allocates).
 */
export function create(
  look: PerchLook.PerchLook,
  x: number,
  y: number,
  stability: PerchStability = 'stable',
  role: PerchRole = { kind: 'path', section: 0 },
  side = 0,
  reach = 0,
  scale: number | null = null,
  seed = 1,
): Perch {
  const s = scale ?? (look.big ? 1.3 : 1)
  const branch = look.kind === 'branch'
  const sd = side < 0 ? -1 : 1
  const homeX = branch ? branchMiddle(sd, reach) : x
  const rng = Rng.create(Math.imul(seed, 2_654_435_761) + 0x9e37_79b9)
  const swayPhase = Rng.range(rng, 0, TAU)
  const bobPhase = Rng.range(rng, 0, TAU)
  const tiltPhase = Rng.range(rng, 0, TAU)
  const perch: Perch = {
    look, role, metrics: PerchMetrics.of(look.kind, s), scale: s, homeX, homeY: y,
    side: branch ? sd : 0, reach: branch ? reach : 0, seed: seed >>> 0,
    stability, state: 'idle', stateTime: 0, glow: 0, dismissed: false, picture: null, pictureShown: 1,
    x: homeX, surfaceY: y, prevX: homeX, prevY: y, moved: 0, movedY: 0, left: 0, right: 0, y,
    grown: 1, appear: 1, tilt: 0, brokeX: 0, brokeY: 0, inTerrain: false, time: 0,
    clue: NO_CLUE,
    pictureRetired: false, swayPhase, bobPhase, tiltPhase,
    dip: Spring.create(Tuning.dipStiffness, Tuning.dipDamping), arriveRise: 0, arriveFor: Tuning.arriveTime,
    brokePending: false,
  }
  place(perch)
  perch.prevX = perch.x
  perch.prevY = perch.surfaceY
  ;(perch as Writable).clue = PerchClue.clueCandidate(perch)
  return perch
}

/**
 * The middle of a fully grown branch's walking surface, world x. In 32 bits, as Swift's `Float`s:
 * the layout generator places by it and must come out exactly as on iOS.
 */
export function branchMiddle(side: number, reach: number): number {
  const edge = ClimbPlayfield.edge(side)
  const inner = f32(edge - side * Tuning.branchInset)
  const tip = f32(edge - f32(side * f32(reach - Tuning.branchTipShort)))
  return f32(inner + tip) / 2
}

// MARK: Platform

/** `left`, `right` and `y` (Swift's computed `Platform` members) from where it is now. */
function refreshPlatform(perch: Perch): void {
  if (perch.look.kind !== 'branch') {
    perch.left = perch.x - perch.metrics.walkWidth / 2
    perch.right = perch.x + perch.metrics.walkWidth / 2
  } else if (perch.side < 0) {
    perch.left = ClimbPlayfield.left + Tuning.branchInset
    perch.right = tipEnd(perch)
  } else {
    perch.left = tipEnd(perch)
    perch.right = ClimbPlayfield.right - Tuning.branchInset
  }
  perch.y = perch.surfaceY
}

/** A branch's walkable end toward its tip now, world x. */
function tipEnd(perch: Perch): number {
  return ClimbPlayfield.edge(perch.side) - perch.side * (perch.reach * perch.grown - Tuning.branchTipShort)
}

// MARK: What the story asks about (the reading clues use these names)

/** The middle of the walking surface now, world units. */
export function surfaceX(perch: Perch): number {
  return perch.look.kind === 'branch' ? (perch.left + perch.right) / 2 : perch.x
}

/** The walkable width now, world units. */
export function walkWidth(perch: Perch): number {
  return Math.max(0, perch.right - perch.left)
}

/** It has finished drifting / growing into place. */
export function arrived(perch: Perch): boolean {
  return perch.state !== 'arriving'
}

/** It broke or was dismissed (it is out of play). */
export function gone(perch: Perch): boolean {
  return perch.state === 'breaking' || perch.state === 'leaving' || perch.state === 'gone'
}

/** She can stand on it now (the course keeps exactly these in the terrain). */
export function standable(perch: Perch): boolean {
  const s = perch.state
  return s === 'arriving' || s === 'idle' || s === 'shaking' || s === 'regrowing'
}

/** True while it shakes, about to break. */
export function shaking(perch: Perch): boolean {
  return perch.state === 'shaking'
}

/** Floating perches drift; branches stay put. */
export function floats(perch: Perch): boolean {
  return PerchKind.floats(perch.look.kind)
}

/** For a branch, where its art starts beyond the playfield edge (off-screen), world x. */
export function rootX(perch: Perch): number {
  return ClimbPlayfield.edge(perch.side) + perch.side * Tuning.branchRootBeyond
}

/** For a branch, where its tip is now (as far as it has grown), world x. */
export function tipX(perch: Perch): number {
  return ClimbPlayfield.edge(perch.side) - perch.side * perch.reach * perch.grown
}

// MARK: Things that happen to it

/**
 * Brings it in: a floating perch drifts down into its spot from `rise` above it over ~2 s; a
 * branch grows in from its edge over ~1.5 s. It's standable on the way.
 */
export function arrive(perch: Perch, rise: number = Tuning.arriveRise): void {
  perch.state = 'arriving'
  perch.stateTime = 0
  perch.dismissed = false
  if (perch.look.kind === 'branch') {
    perch.arriveFor = Tuning.growTime
    perch.grown = 0
  } else {
    perch.arriveFor = Tuning.arriveTime
    perch.arriveRise = Math.max(0, rise)
  }
  restart(perch)
}

/** Where it is now from its clock, at rest from here (no motion this step). */
function restart(perch: Perch): void {
  place(perch)
  perch.prevX = perch.x
  perch.prevY = perch.surfaceY
  perch.moved = 0
  perch.movedY = 0
}

/**
 * She landed on it (`impact`: her downward speed, units/s). A puff dips; a crumbly or trap perch
 * starts shaking. Returns true if it started shaking.
 */
export function landed(perch: Perch, impact = 0): boolean {
  if (perch.look.kind === 'puff') Spring.kick(perch.dip, clamp(impact, 0, 1900) * Tuning.dipKick)
  const s = perch.state
  if (perch.stability === 'stable' || !(s === 'idle' || s === 'arriving' || s === 'regrowing')) return false
  perch.state = 'shaking'
  perch.stateTime = 0
  return true
}

/**
 * Breaks it now (shaking does this by itself): it leaves the terrain at once and its pieces fall
 * (leaf tears in two, branch snaps, puff bursts into seeds, flower drops its petals).
 */
export function breakApart(perch: Perch): void {
  if (!standable(perch)) return
  perch.brokeX = surfaceX(perch)
  perch.brokeY = perch.surfaceY
  perch.state = 'breaking'
  perch.stateTime = 0
  perch.glow = 0
  perch.brokePending = true
}

/** True once after it broke (the course spawns the debris and tells the game). */
export function takeBreak(perch: Perch): boolean {
  const broke = perch.brokePending
  perch.brokePending = false
  return broke
}

/** Its picture fades away (the fork is decided). */
export function retirePicture(perch: Perch): void {
  perch.pictureRetired = true
}

/** Sends it away harmlessly (a decoy after the right pick): it leaves the terrain at once and fades and drifts away. */
export function dismiss(perch: Perch): void {
  if (gone(perch)) return
  perch.dismissed = true
  perch.state = 'leaving'
  perch.stateTime = 0
}

/**
 * Grows a broken perch back in the same place, sturdy now, with a sparkle (the course does this for
 * traps once she has floated back down). Ignored unless it broke.
 */
export function regrow(perch: Perch): void {
  if (perch.dismissed || !(perch.state === 'breaking' || perch.state === 'gone')) return
  perch.stability = 'stable'
  perch.state = 'regrowing'
  perch.stateTime = 0
  perch.grown = 1
  restart(perch)
}

// MARK: Step

// Timers count in 32 bits (docs/PORTING.md §5): `stateTime` (each state ends when it crosses its
// time) and the picture's fade (`pictureShown`, a constant-rate ramp the course compares with
// 0.01). The drift clock `time` only feeds `sin`, so it stays a double.

/** One step: drift, arrive, shake, break, regrow, leave; remembers how far it moved. Frame path. */
export function update(perch: Perch, dt: number): void {
  perch.prevX = perch.x
  perch.prevY = perch.surfaceY
  perch.time += dt
  perch.stateTime = f32Add(perch.stateTime, dt)
  if (perch.pictureRetired) {
    perch.pictureShown = Math.max(0, f32Sub(perch.pictureShown, f32(f32(dt) / f32(Tuning.pictureFadeFor))))
  }
  stepState(perch)
  if (perch.look.kind === 'puff') {
    Spring.update(perch.dip, dt)
    perch.dip.value = clamp(perch.dip.value, -Tuning.dipMax * 0.4, Tuning.dipMax)
  }
  place(perch)
  perch.moved = perch.x - perch.prevX
  perch.movedY = perch.surfaceY - perch.prevY
}

/** The state machine: each timed state moves on once its time is up. */
function stepState(perch: Perch): void {
  const t = perch.stateTime
  switch (perch.state) {
    case 'arriving':
      if (t >= f32(perch.arriveFor)) enter(perch, 'idle')
      return
    case 'shaking':
      if (t >= f32(Tuning.shakeTime)) breakApart(perch)
      return
    case 'breaking':
      if (t >= f32(Tuning.breakTime)) enter(perch, 'gone')
      return
    case 'regrowing':
      if (t >= f32(Tuning.regrowTime)) enter(perch, 'idle')
      return
    case 'leaving':
      if (t >= f32(Tuning.leaveTime)) enter(perch, 'gone')
      return
    case 'idle':
    case 'gone':
      return
  }
}

function enter(perch: Perch, state: PerchState): void {
  perch.state = state
  perch.stateTime = 0
}

/** How far through its current change it is (0…1; 1 when settled). */
function progress(perch: Perch): number {
  switch (perch.state) {
    case 'arriving': return sat(perch.stateTime / perch.arriveFor)
    case 'regrowing': return sat(perch.stateTime / Tuning.regrowTime)
    case 'leaving': return 1 - sat(perch.stateTime / Tuning.leaveTime)
    case 'gone': return perch.dismissed ? 0 : 1
    default: return 1
  }
}

/** Works out where it is now from its clock and state (and refreshes the platform's fields). */
function place(perch: Perch): void {
  const p = progress(perch)
  if (perch.look.kind === 'branch') {
    placeBranch(perch, p)
  } else {
    placeFloating(perch, p)
  }
  refreshPlatform(perch)
}

function placeBranch(perch: Perch, p: number): void {
  switch (perch.state) {
    case 'arriving':
    case 'leaving':
      perch.grown = smooth(p)
      break
    case 'gone':
      perch.grown = perch.dismissed ? 0 : 1
      break
    default:
      perch.grown = 1
  }
  perch.appear = perch.state === 'regrowing' ? smooth(p) : 1
  perch.x = perch.homeX
  perch.surfaceY = perch.homeY
  perch.tilt = 0
}

function placeFloating(perch: Perch, p: number): void {
  const m = perch.metrics
  const sway = m.sway * Math.sin(TAU * perch.time / m.swayPeriod + perch.swayPhase)
  const bob = m.bob * Math.sin(TAU * perch.time / m.bobPeriod + perch.bobPhase)
  let offsetY = perch.dip.value
  switch (perch.state) {
    case 'arriving':
      offsetY -= perch.arriveRise * (1 - smooth(p))
      perch.appear = smoothstep(0, 0.35, p)
      break
    case 'leaving':
      offsetY -= Tuning.leaveRise * (1 - smooth(p))
      perch.appear = p
      break
    case 'regrowing':
      perch.appear = smooth(p)
      break
    case 'gone':
      perch.appear = perch.dismissed ? 0 : 1
      break
    default:
      perch.appear = 1
  }
  perch.x = perch.homeX + sway
  perch.surfaceY = perch.homeY + bob + offsetY
  perch.tilt = m.tilt * Math.sin(TAU * perch.time / (m.swayPeriod * 0.8) + perch.tiltPhase)
}

// MARK: Drawing helpers (for painters)

/**
 * Puts a display-only floating perch — one that isn't in the course, like the big leaf the exit's
 * door stands on (drawn through the painter where the exit's platform is) — with its walking
 * surface's middle at (x, y) for the next draw, at rest: no drift, no tilt. Never use it on a perch
 * in play (the course moves those). Frame path (Swift `show(atX:y:)`).
 */
export function show(perch: Perch, x: number, y: number): void {
  if (perch.look.kind === 'branch') return
  perch.x = x
  perch.surfaceY = y
  perch.prevX = x
  perch.prevY = y
  perch.moved = 0
  perch.movedY = 0
  perch.tilt = 0
  refreshPlatform(perch)
}

/** The middle of the walking surface to draw at, interpolated by `alpha`. */
export function drawX(perch: Perch, alpha: number): number {
  return lerp(perch.prevX, perch.x, alpha)
}

export function drawY(perch: Perch, alpha: number): number {
  return lerp(perch.prevY, perch.surfaceY, alpha)
}

/** The shaking wobble now, world units (0 unless shaking; the look only, she isn't jolted). */
export function shakeOffset(perch: Perch): number {
  if (perch.state !== 'shaking') return 0
  const p = sat(perch.stateTime / Tuning.shakeTime)
  return Math.sin(perch.stateTime * Tuning.shakeRate) * Tuning.shakeAmount * (0.4 + 0.6 * p)
}

/** The puff's dip now (world units, + down), for squashing its drawing. */
export function dipAmount(perch: Perch): number {
  return perch.dip.value
}

/**
 * The drawn body's box with every bit of drift it can do (the layout keeps these apart). `scale`
 * null as for `create`. A new record: load time (the layout generator). In 32 bits, as Swift's
 * `Float`s, so the layout's clearance checks decide exactly as on iOS.
 */
export function reachBox(
  look: PerchLook.PerchLook,
  x: number,
  y: number,
  side: number,
  reach: number,
  scale: number | null = null,
  margin = 0,
): AABB.AABB {
  const m = PerchMetrics.of(look.kind, f32(scale ?? (look.big ? 1.3 : 1)))
  const bodyAbove = f32(m.bodyAbove)
  const bodyBelow = f32(f32(m.bodyHeight) - bodyAbove)
  if (look.kind === 'branch') {
    const edge = ClimbPlayfield.edge(side)
    const a = f32(edge + side * Tuning.branchRootBeyond)
    const b = f32(edge - side * reach)
    return AABB.create(f32(Math.min(a, b) - margin), f32(f32(y - bodyAbove) - margin),
      f32(Math.max(a, b) + margin), f32(f32(y + bodyBelow) + margin))
  }
  const half = f32(m.bodyWidth) / 2
  return AABB.create(
    f32(f32(f32(x - half) - m.sway) - margin),
    f32(f32(f32(y - bodyAbove) - m.bob) - margin),
    f32(f32(f32(x + half) + m.sway) + margin),
    f32(f32(f32(f32(y + bodyBelow) + m.bob) + Tuning.dipMax) + margin),
  )
}

/** Metrics for the two sizes of each kind, made on first use (the static `showSpanLook` is frame path). */
const metricsCache: (PerchMetrics.PerchMetrics | null)[] = [null, null, null, null, null, null, null, null]

function metricsFor(look: PerchLook.PerchLook, scale: number | null): PerchMetrics.PerchMetrics {
  if (scale !== null && scale !== 1 && scale !== 1.3) return PerchMetrics.of(look.kind, scale)
  const big = scale === null ? look.big : scale === 1.3
  const i = PerchKind.allPerchKinds.indexOf(look.kind) * 2 + (big ? 1 : 0)
  const cached = metricsCache[i]
  if (cached !== null) return cached
  const made = PerchMetrics.of(look.kind, big ? 1.3 : 1)
  metricsCache[i] = made
  return made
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
  look: PerchLook.PerchLook,
  x: number,
  side: number,
  reach: number,
  scale: number | null,
  out: ClosedRange.ClosedRange,
): ClosedRange.ClosedRange {
  return showSpanWith(metricsFor(look, scale), look.kind === 'branch', x, side, reach, out)
}

function showSpanWith(
  m: PerchMetrics.PerchMetrics, branch: boolean, x: number, side: number, reach: number, out: ClosedRange.ClosedRange,
): ClosedRange.ClosedRange {
  if (branch) {
    const tip = ClimbPlayfield.edge(side) - side * reach
    const middle = branchMiddle(side, reach)
    return ClosedRange.set(out, Math.min(tip, middle), Math.max(tip, middle))
  }
  const half = m.bodyWidth / 2 + m.sway
  return ClosedRange.set(out, x - half, x + half)
}

/** What has to be in view to see it at home (`showSpanLook`), into `out`. Frame path. */
export function showSpan(perch: Perch, out: ClosedRange.ClosedRange): ClosedRange.ClosedRange {
  return showSpanWith(perch.metrics, perch.look.kind === 'branch', perch.homeX, perch.side, perch.reach, out)
}

/** The drawn body's box now (with stem), for culling, into `out`. Frame path. */
export function drawBox(perch: Perch, out: AABB.AABB): AABB.AABB {
  const m = perch.metrics
  const below = PerchMetrics.bodyBelow(m)
  if (perch.look.kind === 'branch') {
    const a = rootX(perch)
    const b = tipX(perch)
    out.minX = Math.min(a, b) - 80
    out.minY = perch.surfaceY - m.bodyAbove - 60
    out.maxX = Math.max(a, b) + 80
    out.maxY = perch.surfaceY + below + 200
    return out
  }
  // Breaking pieces fall well below it; leaving ones rise above it.
  const fall = perch.state === 'breaking' ? 1200 : 0
  out.minX = perch.x - m.bodyWidth / 2 - 120
  out.minY = perch.surfaceY - m.bodyAbove - 140
  out.maxX = perch.x + m.bodyWidth / 2 + 120
  out.maxY = perch.surfaceY + below + m.stem + 60 + fall
  return out
}
