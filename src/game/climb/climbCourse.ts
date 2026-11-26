// Port of FairyWings/Game/Climb/ClimbCourse.swift
// NOTE: iOS defaults the painter to `PlaceholderPerchPainter()` and tints break debris with
// `PlaceholderPerchPainter.color(for: look)` / `.Tuning.bark`. The placeholder is not ported, so
// `create` takes the painter without a default, and this module keeps that colour table privately
// (`debrisColor`, `BARK`).
import * as ClosedRange from '../../engine/core/closedRange'
import { closed } from '../../engine/core/closedRange'
import { clamp } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as AABB from '../../engine/physics/aabb'
import * as Terrain from '../../engine/physics/terrain'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import * as SkySights from '../pool/skySights'
import * as SkySightsFigures from '../pool/skySightsFigures'
import type * as SkySightArt from '../pool/skySightArt'
import type * as ClimbEvents from './climbEvents'
import * as ClimbLayout from './climbLayout'
import * as ClimbPlayfield from './climbPlayfield'
import * as Fallback from './fallback'
import * as Perch from './perch'
import * as PerchDebris from './perchDebris'
import type * as PerchLook from './perchLook'
import type * as PerchPainter from './perchPainter'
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
  // Private state (this module only).
  /** Indices into `perches`, highest perch first (stems hang behind the perches below). */
  readonly drawOrder: number[]
  /** `perches`, `candidates` and `targets` as this module writes them (the same arrays). */
  readonly perchList: Perch.Perch[]
  readonly candidateLists: Perch.Perch[][]
  readonly targetList: (number | null)[]
  wasGrounded: boolean
  lastVy: number
  settledSeen: number
}

/** `ClimbCourse` with `events` writable: only `setEvents` writes it. */
type Writable = { -readonly [K in keyof ClimbCourse]: ClimbCourse[K] }

/** Builds a perch for every placement of `layout` and puts them in `terrain`. Load time. */
export function create(
  layout: ClimbLayout.ClimbLayout,
  terrain: Terrain.Terrain,
  painter: PerchPainter.PerchPainter,
): ClimbCourse {
  const perchList: Perch.Perch[] = []
  const candidateLists: Perch.Perch[][] = [[], [], [], [], []]
  const targetList: (number | null)[] = [null, null, null, null, null]
  const course: ClimbCourse = {
    layout, terrain, fallback: Fallback.create(), debris: PerchDebris.create(), painter, events: null,
    perches: perchList, candidates: candidateLists, targets: targetList, wingsPerch: null, exitPerch: null,
    standingOn: null, sightArt: null, drawOrder: [], perchList, candidateLists, targetList, wasGrounded: true,
    lastVy: 0, settledSeen: 0,
  }
  for (const p of layout.placements) {
    add(course, Perch.create(p.look, p.x, p.y, p.stability, p.role, p.side, p.reach, null, p.seed))
  }
  syncTerrain(course)
  return course
}

function add(course: ClimbCourse, perch: Perch.Perch): void {
  const perches = course.perchList
  perches.push(perch)
  const index = perches.length - 1
  const order = course.drawOrder
  let at = order.length
  for (let k = 0; k < order.length; k++) {
    if (perches[order[k]].homeY > perch.homeY) {
      at = k
      break
    }
  }
  order.splice(at, 0, index)
}

/** Swift's `events` setter: also hands `events` to the fall-back. */
export function setEvents(course: ClimbCourse, events: ClimbEvents.ClimbEvents | null): void {
  ;(course as Writable).events = events
  course.fallback.events = events
}

/** The perch for a layout placement (Swift `perch(placement:)`). */
export function perch(course: ClimbCourse, placement: number): Perch.Perch {
  return course.perches[placement]
}

/** A reading stop's perch (stop number 1…5). */
export function stopPerch(course: ClimbCourse, stop: number): Perch.Perch {
  return course.perches[course.layout.stops[stop - 1].perch]
}

/** A perch's span, for `candidateSpan` (the frame path keeps one). */
const spanScratch: ClosedRange.ClosedRange = closed(0, 0)

/**
 * The stretch of world x that shows every candidate of a reading stop still in play (stop number
 * 1…4; `Perch.showSpan`), into `out`; false (and `out` untouched) when none is. Frame path: the
 * story calls it every step while she picks and copies it into `ClimbCamera.show`.
 */
export function candidateSpan(course: ClimbCourse, stop: number, out: ClosedRange.ClosedRange): boolean {
  if (!(stop >= 1 && stop - 1 < course.candidates.length)) return false
  let found = false
  for (const p of course.candidates[stop - 1]) {
    if (Perch.gone(p)) continue
    const s = Perch.showSpan(p, spanScratch)
    if (found) {
      ClosedRange.set(out, Math.min(out.lowerBound, s.lowerBound), Math.max(out.upperBound, s.upperBound))
    } else {
      ClosedRange.copy(s, out)
    }
    found = true
  }
  return found
}

// MARK: Step

/** `PlaceholderPerchPainter.Tuning`'s body colours, which tint the debris of a break. */
const LEAF_GREEN = Color.rgb(118, 201, 72)
const LEAF_YELLOW = Color.rgb(246, 206, 70)
const LEAF_RED = Color.rgb(226, 86, 58)
const FLOWER_RED = Color.rgb(238, 64, 84)
const FLOWER_PINK = Color.rgb(248, 140, 196)
const FLOWER_YELLOW = Color.rgb(255, 214, 58)
const FLOWER_BLUE = Color.rgb(86, 148, 248)
const FLOWER_PURPLE = Color.rgb(168, 98, 232)
const PUFF_WHITE = Color.rgb(252, 252, 255)
/** The bark (a branch's body, and the accent of its chips). */
const BARK = Color.rgb(128, 84, 50)

/** The body colour a look is painted in (`PlaceholderPerchPainter.color(for:)`). */
function debrisColor(look: PerchLook.PerchLook): Color.Color {
  switch (look.kind) {
    case 'leaf':
      return look.color === 'yellow' ? LEAF_YELLOW : look.color === 'red' ? LEAF_RED : LEAF_GREEN
    case 'flower':
      return flowerColor(look.color)
    case 'puff':
      return PUFF_WHITE
    case 'branch':
      return BARK
  }
}

function flowerColor(color: PerchLook.PerchLook['color']): Color.Color {
  switch (color) {
    case 'red': return FLOWER_RED
    case 'pink': return FLOWER_PINK
    case 'yellow': return FLOWER_YELLOW
    case 'blue': return FLOWER_BLUE
    default: return FLOWER_PURPLE
  }
}

/**
 * One step: perches drift, arrive, shake, break (leaving the terrain at once), regrow; the debris
 * flutters. Call before the player steps. Frame path.
 */
export function update(course: ClimbCourse, dt: number): void {
  const perches = course.perches
  const n = perches.length
  for (let i = 0; i < n; i++) {
    const p = perches[i]
    Perch.update(p, dt)
    if (!Perch.takeBreak(p)) continue
    PerchDebris.burst(course.debris, p, debrisColor(p.look), BARK)
    Fallback.perchBroke(course.fallback, p)
    course.events?.climbPerchBroke(p)
  }
  syncTerrain(course)
  PerchDebris.update(course.debris, dt)
}

/** Keeps exactly the standable perches in the terrain (a change is an event: it may allocate). */
function syncTerrain(course: ClimbCourse): void {
  for (const p of course.perches) {
    const standable = Perch.standable(p)
    if (standable === p.inTerrain) continue
    if (standable) {
      course.terrain.platforms.push(p)
    } else {
      Terrain.remove(course.terrain, p)
    }
    p.inTerrain = standable
  }
}

/**
 * After she has moved: her landings (a puff dips, crumbly and trap perches start shaking, sturdy
 * ones join the landing history), the fall-back, and broken traps regrowing once she has been set
 * back down. Frame path.
 */
export function watch(course: ClimbCourse, player: Player.Player, dt: number): void {
  const on = player.grounded ? perchUnder(course, player) : null
  if (player.grounded && (!course.wasGrounded || on !== course.standingOn)) noteLanding(course, player, on)
  course.standingOn = on
  course.wasGrounded = player.grounded
  course.lastVy = player.vy
  Fallback.update(course.fallback, player, dt)
  if (course.fallback.settledCount !== course.settledSeen) {
    course.settledSeen = course.fallback.settledCount
    regrowTraps(course)
  }
}

/** She just landed on `on` (null: the ground, or a platform that isn't a perch). */
function noteLanding(course: ClimbCourse, player: Player.Player, on: Perch.Perch | null): void {
  const impact = Math.max(course.lastVy, 0)
  if (on !== null) {
    if (Perch.landed(on, impact)) course.events?.climbPerchShakes(on)
    Fallback.landed(course.fallback, on)
  } else if (player.supportPlatform === null) {
    Fallback.landed(course.fallback, null)
  }
  if (on !== null || player.supportPlatform === null) course.events?.climbLanded(on, impact)
}

/**
 * The perch she stands on, if it's one of ours. Frame path.
 * NOTE: Swift casts `terrain.platforms[i] as? Perch`; here the platform is looked up by identity
 * among `perches` (no allocation).
 */
export function perchUnder(course: ClimbCourse, player: Player.Player): Perch.Perch | null {
  const i = player.supportPlatform
  if (!player.grounded || i === null || !(i < course.terrain.platforms.length)) return null
  const platform = course.terrain.platforms[i]
  for (const p of course.perches) {
    if (p === platform) return p
  }
  return null
}

/** Every broken trap grows back sturdy, with a sparkle. */
export function regrowTraps(course: ClimbCourse): void {
  for (const p of course.perches) {
    if (!(p.stability === 'trap' && (p.state === 'breaking' || p.state === 'gone'))) continue
    Perch.regrow(p)
    PerchDebris.sparkle(course.debris, Perch.surfaceX(p), p.surfaceY, Perch.walkWidth(p))
    course.events?.climbPerchRegrew(p)
  }
  syncTerrain(course)
}

// MARK: What the story asks for

/**
 * Brings a reading stop's candidates in (stop number 1…4), one per fork slot in slot order, with the
 * given looks, each carrying its picture (`pictures`, slot order; none when there are fewer);
 * `target` is the slot of the right one (sturdy) — the others are crumbly. Floating ones drift down
 * into their slots, branches grow in from the edge. Returns them in slot order. Event time.
 */
export function bringCandidates(
  course: ClimbCourse,
  stop: number,
  looks: readonly PerchLook.PerchLook[],
  target: number,
  pictures: readonly SkySight.SkySight[] = [],
): Perch.Perch[] {
  if (!(stop >= 1 && stop <= course.layout.stops.length)) return []
  const slots = course.layout.stops[stop - 1].slots
  const made: Perch.Perch[] = []
  looks.forEach((look, i) => {
    if (i >= slots.length) return
    const p = candidate(course, stop, slots[i], look, i, target)
    p.picture = i < pictures.length ? pictures[i] : null
    Perch.arrive(p)
    add(course, p)
    made.push(p)
  })
  if (stop - 1 < course.candidates.length) {
    course.candidateLists[stop - 1] = made
    course.targetList[stop - 1] = target
  }
  syncTerrain(course)
  return made
}

/** Candidate `i` of a stop at its slot (a branch in a floating slot grows from the nearer edge so its middle is there). */
function candidate(
  course: ClimbCourse, stop: number, s: ClimbLayout.Slot, look: PerchLook.PerchLook, i: number, target: number,
): Perch.Perch {
  let side = s.side
  let reach = s.reach
  const branch = look.kind === 'branch'
  if (branch && !ClimbLayout.isBranch(s)) {
    side = s.x < 0 ? -1 : 1
    const r = Perch.Tuning.branchReach
    reach = clamp(2 * Math.abs(ClimbPlayfield.edge(side) - s.x) - Perch.Tuning.branchInset + Perch.Tuning.branchTipShort,
      r.lowerBound, r.upperBound)
  }
  return Perch.create(look, s.x, s.y, i === target ? 'stable' : 'crumbly', { kind: 'candidate', stop, slot: i },
    branch ? side : 0, branch ? reach : 0, null, course.layout.seed + stop * 16 + i)
}

/** The right candidate was landed on: the others go away harmlessly. */
export function dismissDecoys(course: ClimbCourse, stop: number): void {
  if (!(stop >= 1 && stop - 1 < course.candidates.length)) return
  course.candidates[stop - 1].forEach((p, i) => {
    Perch.retirePicture(p)
    if (i !== course.targets[stop - 1]) Perch.dismiss(p)
  })
  syncTerrain(course)
}

/** Brings in the golden flower carrying Pip's wings at the wings slot (it drifts down into place). Event time. */
export function bringWingsPerch(course: ClimbCourse, look: PerchLook.PerchLook = ClimbLayout.Tuning.wingsLook): Perch.Perch {
  if (course.wingsPerch !== null) return course.wingsPerch
  const s = course.layout.wingsSlot
  const p = Perch.create(look, s.x, s.y, 'stable', { kind: 'wings' }, 0, 0, null, course.layout.seed + 901)
  Perch.arrive(p)
  add(course, p)
  course.wingsPerch = p
  syncTerrain(course)
  return p
}

/** Brings in the big leaf carrying the door out at the exit slot (it drifts down into place). Event time. */
export function bringExitPerch(
  course: ClimbCourse,
  look: PerchLook.PerchLook = ClimbLayout.Tuning.exitLook,
  scale: number = ClimbLayout.Tuning.exitScale,
): Perch.Perch {
  if (course.exitPerch !== null) return course.exitPerch
  const s = course.layout.exitSlot
  const p = Perch.create(look, s.x, s.y, 'stable', { kind: 'exit' }, 0, 0, scale, course.layout.seed + 902)
  Perch.arrive(p)
  add(course, p)
  course.exitPerch = p
  syncTerrain(course)
  return p
}

// MARK: Drawing

/** Scratch records for the frame path. */
const viewBox = AABB.create(0, 0, 0, 0)
const box = AABB.create(0, 0, 0, 0)
const extent: Vec2 = { x: 0, y: 0 }

/** Every perch on screen (highest first), then the loose bits, then the candidates' pictures. Call behind the player. Frame path. */
export function draw(course: ClimbCourse, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  const m = Tuning.viewMargin
  viewBox.minX = Camera.left(view) - m
  viewBox.minY = Camera.top(view) - m
  viewBox.maxX = Camera.right(view) + m
  viewBox.maxY = Camera.bottom(view) + m
  for (const i of course.drawOrder) {
    const p = course.perches[i]
    if (AABB.intersects(Perch.drawBox(p, box), viewBox)) course.painter.draw(p, r, alpha)
  }
  course.painter.drawDebris(course.debris, r, alpha)
  for (const i of course.drawOrder) {
    const p = course.perches[i]
    if (p.picture !== null && AABB.intersects(Perch.drawBox(p, box), viewBox)) drawPicture(course, p.picture, p, r, alpha)
  }
}

/** A candidate's picture standing on its walking surface, gone with it. */
function drawPicture(course: ClimbCourse, picture: SkySight.SkySight, p: Perch.Perch, r: Quads.Quads, alpha: number): void {
  const shown = p.pictureShown * p.appear * (Perch.gone(p) ? 0 : 1)
  if (!(shown > 0.01)) return
  const e = SkySightsFigures.extent(picture, extent)
  const s = Math.min(Perch.Tuning.pictureHeight / Math.max(e.y, 1), Perch.Tuning.pictureWidth / Math.max(e.x, 1))
  SkySights.draw(r, picture, Perch.drawX(p, alpha), Perch.drawY(p, alpha) + 6, s, shown, p.time, course.sightArt)
}
