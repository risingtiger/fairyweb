// Port of FairyWings/Game/Reading/ClueThings.swift (ClueThing)

// One clue thing in the meadow (spec 9.2): a glossy toy ball, a rounded box, a chubby star, a
// crescent moon or a fish in a bright colour, maybe big, high in the sky, hopping, spinning or
// zooming to and fro, with sparkles, dots, a hat, a grin, a big tooth or a chick on top, sitting in a
// dish or on a bench — or a picture of anything else the reading pool's phrases describe
// (`SkySight`), standing on the grass. The wings hide in exactly one of them.
//
// States: rest → (caught wrong) nope for 0.7 s → rest; (caught right) open: it trembles, glows and
// lifts for 1.4 s, then the quest bursts it (`isOpened`); vanished things are gone.
//
// The Swift file's two classes are two modules: this one and `reading/clueField.ts`.
//
// Not ported: the toys drawn from shader shapes without the meadow's art (the shader branch of
// `draw`/`drawToy`, `faceLayout`, `drawChick`, the wooden bench of `drawBench`, and the colours only
// they use: `ink`, `hatColor`, `bandColor`, `chickColor`, `beakColor`, `dishColor`, `dishRim`,
// `benchColor`, `benchEdge`): stand-ins for art that now exists (every meadow-things frame is in the
// atlas). With `art` null (headless) a toy draws only its shadow and halo, and no bench.

import { clamp, f32, f32Add, fract, sat, TAU, type Vec2 } from '../../engine/core/math'
import * as Spring from '../../engine/core/spring'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import * as Effects from '../fx/effects'
import type * as SkySight from '../pool/skySight'
import type * as SkySightArt from '../pool/skySightArt'
import * as SkySights from '../pool/skySights'
import * as SkySightsFigures from '../pool/skySightsFigures'
import * as ClueField from './clueField'
import * as MeadowArt from './meadowArt'
import type * as ThingColor from './thingColor'
import type * as ThingLook from './thingLook'
import type * as ThingShape from './thingShape'

/** What it's doing. */
export type State = 'rest' | 'nope' | 'open' | 'gone'

/** A clue thing. It is an engine `Terrain.Reachable` (for `Reach.nearestInFront`): the Swift
 *  computed `x`, `centreY`, `halfWidth` and `isActive` are stored fields here, refreshed by
 *  `update` and by every state change (`nope`, `open`, `vanish`, `reset`). */
export type ClueThing = {
  /** What it is: one of the meadow's toys, or a picture from the reading pool. Read only. */
  sight: SkySight.SkySight
  /** Where it stands, world units (a zooming one zooms either side of it). Read only. */
  homeX: number
  /** Its centre x now, world units (`homeX` + its zoom). Read only. */
  readonly x: number
  /** Its centre y now (spec 9.2), world units. Read only. */
  readonly centreY: number
  /** Half its width, for the reach check. Read only. */
  readonly halfWidth: number
  /** Rest or nope: it can still be bopped and caught. Read only. */
  readonly isActive: boolean
  /** The wings hide in this one. */
  isTarget: boolean
  /** Read only. */
  state: State
  /** Seconds in the current state. Read only. */
  stateTime: number
  /** Random 0..<2π: offsets its bob, hop cycle, sparkles and spin direction. */
  readonly phase: number
  /** Its own clock, seconds. Read only. */
  time: number
  /** The squash spring, Spring(220, 10); kicked by bops and catches. Read only. */
  readonly squash: Spring.Spring
}

/** The record as this module writes it: the `Reachable` fields Swift computes are refreshed here. */
type Mutable = { -readonly [K in keyof ClueThing]: ClueThing[K] }

// Scratch records (frame path).
const hopScratch: Hop = { lift: 0, squash: 0 }
const zoomScratch: Zoom = { offset: 0, speed: 0 }
const extentScratch: Vec2 = { x: 0, y: 0 }
const boxScratch: Vec2 = { x: 0, y: 0 }
const pointScratch: Vec2 = { x: 0, y: 0 }
const markScratch: Vec2 = { x: 0, y: 0 }
const poseScratch: Pose = makePose()
const faceScratch: Face = { cx: 0, cy: 0, w: 0, h: 0, c: 1, s: 0, du: 0, k: 1 }
const frameScratch: Face = { cx: 0, cy: 0, w: 0, h: 0, c: 1, s: 0, du: 0, k: 1 }

export function create(sight: SkySight.SkySight, x: number, phase: number, isTarget = false): ClueThing {
  const thing: ClueThing = {
    sight, homeX: x, x, centreY: 0, halfWidth: 0, isActive: true, isTarget, state: 'rest', stateTime: 0, phase, time: 0,
    squash: Spring.create(220, 10),
  }
  refresh(thing)
  return thing
}

/** Refreshes the fields Swift computes from the clock and the state (`x`, `centreY`, `halfWidth`,
 *  `isActive`): after every step and every change of state, look or place. */
function refresh(thing: ClueThing): void {
  const m: Mutable = thing
  m.x = thing.homeX + zoom(thing, thing.time, zoomScratch).offset
  m.isActive = thing.state === 'rest' || thing.state === 'nope'
  m.centreY = centreYAt(thing, thing.time, thing.stateTime)
  m.halfWidth = look(thing) === null ? pictureSize(thing, boxScratch).x / 2 : size(thing) / 2
}

// MARK: Size and place

/** Its toy look (null: a picture of something else). */
export function look(thing: ClueThing): ThingLook.ThingLook | null {
  return thing.sight.kind.kind === 'toy' ? thing.sight.kind.look : null
}

/** Across, world units: a toy 220 big, 150 otherwise; a picture as tall as it stands. */
export function size(thing: ClueThing): number {
  const l = look(thing)
  if (l === null) return pictureSize(thing, boxScratch).y
  return l.big ? ClueField.Tuning.bigSize : ClueField.Tuning.normalSize
}

/** A picture's scale (world units per row unit). */
export function pictureScale(thing: ClueThing): number {
  const e = SkySightsFigures.extent(thing.sight, extentScratch)
  return Math.min(ClueField.Tuning.pictureHeight / Math.max(e.y, 1), ClueField.Tuning.pictureWidth / Math.max(e.x, 1))
}

/** A picture's width and height, world units, into `out`. */
export function pictureSize(thing: ClueThing, out: Vec2): Vec2 {
  const scale = pictureScale(thing)
  const e = SkySightsFigures.extent(thing.sight, extentScratch)
  out.x = e.x * scale
  out.y = e.y * scale
  return out
}

/** The gap between its bottom and the grass, world units: higher when high, but never so high that
 *  its top (bobbing) rises past `ClueField.Tuning.ceiling`. */
export function hover(thing: ClueThing): number {
  const l = look(thing)
  const T = ClueField.Tuning
  if (l === null) return T.hover
  const wanted = l.high ? T.highHover : l.bench ? T.benchHover : T.hover
  return l.high || l.bench ? Math.min(wanted, T.ceiling - T.bob - size(thing)) : wanted
}

/** How high it hops: as high as it can without its top rising past the ceiling. */
export function hopHeight(thing: ClueThing): number {
  const T = ClueField.Tuning
  return Math.max(0, Math.min(T.hopHeight, T.ceiling - T.bob - hover(thing) - size(thing)))
}

/** Caught right and done opening: time to burst it. */
export function isOpened(thing: ClueThing): boolean {
  return thing.state === 'open' && thing.stateTime >= f32(ClueField.Tuning.openFor)
}

/** Hop lift and landing squash (the Swift tuple `(lift:, squash:)`). */
export type Hop = { lift: number; squash: number }

/** Hop lift (units above its rest height) and landing squash (0...1) at time t (spec 9.2), into
 *  `out`. */
export function hop(thing: ClueThing, t: number, out: Hop): Hop {
  out.lift = 0
  out.squash = 0
  if (look(thing)?.move !== 'hop' || thing.state === 'open') return out
  const T = ClueField.Tuning
  const u = fract(t / T.hopEvery + thing.phase)
  const s = T.hopSquash / 2
  if (u >= s && u <= 1 - s) {
    const air = (u - s) / (1 - 2 * s)
    out.lift = 4 * air * (1 - air) * hopHeight(thing)
  }
  const d = Math.min(u, 1 - u)
  out.squash = d < s ? Math.sin(((1 - d / s) * Math.PI) / 2) : 0
  return out
}

/** Zoom offset and speed (the Swift tuple `(offset:, speed:)`). */
export type Zoom = { offset: number; speed: number }

/** How far it has zoomed from where it stands at time t (units, ±), and its speed then (units/s):
 *  a quick to-and-fro that lingers a moment at each end. Into `out`. */
export function zoom(thing: ClueThing, t: number, out: Zoom): Zoom {
  out.offset = 0
  out.speed = 0
  if (look(thing)?.move !== 'zoom') return out
  const T = ClueField.Tuning
  const a = T.zoomRate * t + thing.phase
  const w = T.zoomRate
  // sin shaped toward a square wave: fast through the middle, a pause at either end.
  const k = 1.6
  const c = Math.sin(a)
  const norm = Math.tanh(k)
  const th = Math.tanh(k * c)
  out.offset = (T.zoomReach * th) / norm
  out.speed = (T.zoomReach * k * w * Math.cos(a) * (1 - th * th)) / norm
  return out
}

/** Centre y at a given clock (drawing interpolates the clock). Its top never rises past the ceiling
 *  (opening, it lifts only as far as there's room). Swift `centreY(at:stateTime:)`, renamed beside
 *  the `centreY` field. */
export function centreYAt(thing: ClueThing, t: number, stateTime: number): number {
  const T = ClueField.Tuning
  const hv = hover(thing)
  const sz = size(thing)
  const room = Math.max(0, T.ceiling - T.bob - hv - sz)
  const rise = thing.state === 'open' ? -Math.min(90, room) * sat(stateTime / T.openFor) : 0
  return -hv - sz / 2 + Math.sin(2 * t + thing.phase) * T.bob - hop(thing, t, hopScratch).lift + rise
}

// MARK: Interactions

/** The wand bops it: a wobble (squash kick 6). The field adds the stomp effect. */
export function bonk(thing: ClueThing): void {
  if (!thing.isActive) return
  Spring.kick(thing.squash, 6)
}

/** Caught, but it's the wrong one: shakes "no" for 0.7 s (squash kick 4). */
export function nope(thing: ClueThing): void {
  if (!thing.isActive) return
  thing.state = 'nope'
  thing.stateTime = 0
  Spring.kick(thing.squash, 4)
  refresh(thing)
}

/** Caught, and it's the right one: trembles, glows and lifts for 1.4 s (squash kick −6). */
export function open(thing: ClueThing): void {
  if (!thing.isActive) return
  thing.state = 'open'
  thing.stateTime = 0
  Spring.kick(thing.squash, -6)
  refresh(thing)
}

/** Gone (the field adds the poof or the burst). */
export function vanish(thing: ClueThing): void {
  thing.state = 'gone'
  thing.stateTime = 0
  refresh(thing)
}

/** Back at rest with a new look and place (recycling, or a fresh start). */
export function reset(thing: ClueThing, sight: SkySight.SkySight, x: number, isTarget: boolean): void {
  thing.sight = sight
  thing.homeX = x
  thing.isTarget = isTarget
  thing.state = 'rest'
  thing.stateTime = 0
  // `squash = Spring(stiffness: 220, damping: 10)`, in place.
  const s = thing.squash
  s.stiffness = 220
  s.damping = 10
  s.value = 0
  s.velocity = 0
  s.target = 0
  refresh(thing)
}

/** One step. */
export function update(thing: ClueThing, dt: number): void {
  // Its clocks count in 32 bits (docs/PORTING.md §5): they end the nope and the opening, and set the
  // hop schedule.
  thing.time = f32Add(thing.time, dt)
  thing.stateTime = f32Add(thing.stateTime, dt)
  Spring.update(thing.squash, dt)
  if (thing.state === 'nope' && thing.stateTime >= f32(ClueField.Tuning.nopeFor)) {
    thing.state = 'rest'
    thing.stateTime = 0
  }
  refresh(thing)
}

// MARK: Drawing

const TOY_COLORS: Readonly<Record<ThingColor.ThingColor, Color.Color>> = {
  red: Color.rgb(232, 52, 58),
  blue: Color.rgb(52, 112, 236),
  green: Color.rgb(64, 184, 84),
  yellow: Color.rgb(255, 212, 40),
  purple: Color.rgb(146, 74, 222),
  orange: Color.rgb(255, 138, 30),
  pink: Color.rgb(255, 116, 196),
}

/** Toy colours (spec 9.2). Returns a shared constant. */
export function toyColor(c: ThingColor.ThingColor): Color.Color {
  return TOY_COLORS[c]
}

/** Dots on the face: (u, v) as fractions of its width and height. */
export const dots: readonly Readonly<Vec2>[] = [
  { x: -0.22, y: -0.2 }, { x: 0.2, y: -0.24 }, { x: 0.02, y: 0.02 }, { x: -0.24, y: 0.22 }, { x: 0.24, y: 0.18 },
]

/** A point on its face: fractions (u, v) of width and height from the centre, turned with it (`c`,
 *  `s`: cos and sin of the turn). The face sits `du` across (the moon's is on its thick side) and is
 *  `k` of the usual size. */
export type Face = { cx: number; cy: number; w: number; h: number; c: number; s: number; du: number; k: number }

/** The point (u, v) of `face`, into `out`. */
export function faceAt(face: Face, u: number, v: number, out: Vec2): Vec2 {
  const ox = (face.du + u * face.k) * face.w
  const oy = v * face.k * face.h
  out.x = face.cx + ox * face.c - oy * face.s
  out.y = face.cy + ox * face.s + oy * face.c
  return out
}

/** Where things go on a painted body: its face is `du` across (fractions of its width; the moon's on its
 *  thick left side, the fish's on its body) and `k` of the usual size; above the face its top is at
 *  `top` and below it its bottom at `bottom` (fractions of its height), and a hat or chick on it is
 *  `hat` of the usual size. Swift defaults: du 0, k 1, top −0.5, bottom 0.5, hat 1. */
export type FaceLayout = { du: number; k: number; top: number; bottom: number; hat: number }

// NOTE: Swift's `faceLayout(_:)` (the shader toys' layout) is not ported with the stand-ins it serves.
const PLAIN_LAYOUT: Readonly<FaceLayout> = { du: 0, k: 1, top: -0.5, bottom: 0.5, hat: 1 }
const PAINTED_LAYOUTS: Readonly<Record<ThingShape.ThingShape, Readonly<FaceLayout>>> = {
  ball: PLAIN_LAYOUT,
  box: PLAIN_LAYOUT,
  star: { du: 0, k: 1, top: -0.4, bottom: 0.42, hat: 1 },
  moon: { du: -0.19, k: 0.62, top: -0.41, bottom: 0.42, hat: 0.8 },
  fish: { du: 0.1, k: 0.72, top: -0.3, bottom: 0.3, hat: 0.85 },
}
const PAINTED_FILL: Readonly<Record<ThingShape.ThingShape, number>> = {
  ball: 1.02, box: 0.98, star: 0.97, moon: 0.82, fish: 0.94,
}

/** Each painted body's visible width, of the squashed width (Swift `Painted.fill`). */
export function paintedFill(shape: ThingShape.ThingShape): number {
  return PAINTED_FILL[shape]
}

/** Where things go on each painted body (the moon is chunkier than the shader's: its face sits
 *  further in and bigger). A shared constant record per shape (Swift `Painted.layout`). */
export function paintedLayout(shape: ThingShape.ThingShape): Readonly<FaceLayout> {
  return PAINTED_LAYOUTS[shape]
}

/** How the painted art (`MeadowArt`) sits on it, fractions of its size (Swift `ClueThing.Painted`;
 *  its two functions are `paintedFill` and `paintedLayout`): the face's width and drop below its
 *  middle, the tooth's width, the dish's width and how far its rim sits above the bottom, the
 *  chick's and the hat's width (the add-ons are measured on the ball: docs/objects/prompt.md,
 *  unit C). */
export const Painted = {
  faceWidth: 0.66,
  faceDrop: 0.02,
  toothWidth: 0.12,
  mouthWidth: 0.3,
  dishWidth: 1.3,
  dishSink: 0.12,
  chickWidth: 0.45,
  hatWidth: 0.74,
} as const

/** Where and how a toy is drawn this frame: its middle, its squashed width and height, its turn and
 *  squash, its size, how far it has opened (0…1), its clock and phase (seconds, radians), how fast
 *  it's zooming (speed lines past 120 units a second) and how opaque it is. Fill a scratch one per
 *  draw. */
export type Pose = {
  cx: number
  cy: number
  w: number
  h: number
  rot: number
  sq: number
  size: number
  opening: number
  t: number
  phase: number
  zoomSpeed: number
  alpha: number
}

/** A pose to fill: every field 0 but `alpha` 1 (the Swift defaults: opening 0, zoomSpeed 0, alpha
 *  1). Load time. */
export function makePose(): Pose {
  return { cx: 0, cy: 0, w: 0, h: 0, rot: 0, sq: 0, size: 0, opening: 0, t: 0, phase: 0, zoomSpeed: 0, alpha: 1 }
}

// Colours, alpha 1 unless the Swift's carries its own: each draw passes the rest as `alpha`.
const REST_HALO = Color.rgb(255, 250, 240)
const OPEN_HALO = Color.rgb(220, 150, 255)
const OPEN_GLOW = Color.rgb(255, 235, 255)
const OPEN_SPARKLE = Color.rgb(255, 240, 255)
const SPEED_LINE = Color.rgb(255, 255, 255)
const SPARKLE_SHADOW = Color.rgba(150, 70, 210, 0.55)
const SPARKLE_GOLD = Color.rgb(255, 196, 40)
const SPARKLE_SHINE = Color.rgba(255, 255, 240, 0.9)

/** Draws it in the world camera view (spec 9.2's layers), painted from `art` (the Swift's shader
 *  stand-ins for a null `art` are not ported). `dtBack` = how far behind the latest step to draw (interpolation:
 *  (1 − alpha) × dt). */
export function draw(
  thing: ClueThing, r: Quads.Quads, dtBack = 0, art: MeadowArt.MeadowArt | null = null,
  sightArt: SkySightArt.SkySightArt | null = null,
): void {
  if (thing.state === 'gone') return
  const l = look(thing)
  if (l === null) {
    drawPicture(thing, r, dtBack, sightArt)
    return
  }
  const T = ClueField.Tuning
  const t = thing.time - dtBack
  const st = Math.max(0, thing.stateTime - dtBack)
  const sz = size(thing)
  const opening = thing.state === 'open' ? sat(st / T.openFor) : 0
  const nopeAmount = thing.state === 'nope' ? Math.max(0, 1 - st / T.nopeFor) : 0
  const hp = hop(thing, t, hopScratch)
  const sq = 0.04 * thing.squash.value + 0.22 * hp.squash - 0.06 * (hp.lift / T.hopHeight)
  let rot = 0.06 * Math.sin(1.3 * t + thing.phase) + 0.3 * Math.sin(28 * st) * nopeAmount +
    0.12 * Math.sin(47 * t) * opening * opening
  if (l.move === 'spin') rot += t * T.spinTurns * TAU * (thing.phase < Math.PI ? 1 : -1)
  const grow = (l.shape === 'star' ? 1.18 : 1) * (1 + 0.12 * opening)
  const w = sz * (1 + sq) * grow
  const h = sz * (1 - sq) * grow
  const baseY = centreYAt(thing, t, st)
  const cy = baseY + (sz - h / grow) / 2
  const zm = zoom(thing, t, zoomScratch)
  const cx = thing.homeX + zm.offset

  // 1. Shadow on the grass, and the bench it sits on.
  const up = clamp((-baseY - sz / 2) / 900, 0, 0.7)
  Effects.drawShadow(r, cx, 0, (l.bench ? 1.6 : 0.8) * sz * (1 - up), 20, 0.25 * (1 - up))
  if (l.bench && art !== null) {
    // (Swift's `lay` here is the painted layout whenever the art is there; without it the bench is a
    // stand-in, not drawn.)
    const lay = paintedLayout(l.shape)
    drawBench(r, art, cx, 0, -hover(thing) + T.bob - (0.5 - lay.bottom) * sz, 1.5 * sz)
  }
  // 2. A soft light behind.
  const halo = sz * (1.9 + 1.6 * opening)
  if (thing.state === 'open') {
    Quads.shape(r, Shape.glow, cx, cy, halo, halo, OPEN_HALO, 0.5 + 0.4 * opening, Blend.additive, 0.3)
  } else {
    Quads.shape(r, Shape.glow, cx, cy, halo, halo, REST_HALO, 0.32, Blend.alpha, 0.3)
  }
  const p = poseScratch
  p.cx = cx
  p.cy = cy
  p.w = w
  p.h = h
  p.rot = rot
  p.sq = sq
  p.size = sz
  p.opening = opening
  p.t = t
  p.phase = thing.phase
  p.zoomSpeed = zm.speed
  p.alpha = 1
  drawToy(r, l, p, art)
}

/** A picture from the reading pool standing on the grass: its shadow and halo, the picture (shaking
 *  "no", or growing and glowing as it opens), the opening's sparkles. */
function drawPicture(thing: ClueThing, r: Quads.Quads, dtBack: number, art: SkySightArt.SkySightArt | null): void {
  const T = ClueField.Tuning
  const t = thing.time - dtBack
  const st = Math.max(0, thing.stateTime - dtBack)
  const opening = thing.state === 'open' ? sat(st / T.openFor) : 0
  const nopeAmount = thing.state === 'nope' ? Math.max(0, 1 - st / T.nopeFor) : 0
  const box = pictureSize(thing, boxScratch)
  const boxX = box.x
  const boxY = box.y
  const cy = centreYAt(thing, t, st)
  const feet = cy + boxY / 2
  const cx = thing.homeX + 18 * Math.sin(40 * st) * nopeAmount + 4 * thing.squash.value
  Effects.drawShadow(r, thing.homeX, 0, 0.8 * boxX, 20, 0.25)
  const halo = Math.max(boxX, boxY) * (1.5 + 1.2 * opening)
  if (thing.state === 'open') {
    Quads.shape(r, Shape.glow, cx, cy, halo, halo, OPEN_HALO, 0.5 + 0.4 * opening, Blend.additive, 0.3)
  } else {
    Quads.shape(r, Shape.glow, cx, cy, halo, halo, REST_HALO, 0.32, Blend.alpha, 0.3)
  }
  const grow = 1 + 0.12 * opening
  SkySights.draw(r, thing.sight, cx, feet + ((grow - 1) * boxY) / 2, pictureScale(thing) * grow, 1, t + thing.phase, art)
  if (!(opening > 0)) return
  Quads.shape(r, Shape.glow, cx, cy, boxX, boxY, OPEN_GLOW, 0.6 * opening * opening, Blend.additive, 0.3)
  drawOpeningSparkles(r, cx, cy, 0.6 * boxX, 0.45 * boxY, t, opening)
}

/** Eight sparkles circling an opening thing, `rx` × `ry` round (cx, cy). */
function drawOpeningSparkles(r: Quads.Quads, cx: number, cy: number, rx: number, ry: number, t: number, opening: number): void {
  for (let i = 0; i < 8; i++) {
    const a = t * (3 + 6 * opening) + (i / 8) * TAU
    const s = 40 + 30 * opening
    Quads.shape(r, Shape.sparkle, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, s, s, OPEN_SPARKLE, 0.9 * opening,
      Blend.additive, 0, 4 * t + i)
  }
}

/** A toy's own layers 2b–11 at `p` (the speed lines, sparkles, the body and its add-ons, the
 *  opening glow): the meadow's field draws them over its shadow and halo, and every other level
 *  draws pictures of toys with them (`SkySightsFigures.drawToy`). */
export function drawToy(r: Quads.Quads, look: ThingLook.ThingLook, p: Pose, art: MeadowArt.MeadowArt | null): void {
  // Swift's `fade(c)`: c unchanged when opaque, else its alpha × p.alpha.
  const fa = p.alpha >= 1 ? 1 : p.alpha
  // Speed lines trailing a zooming one.
  if (look.move === 'zoom' && Math.abs(p.zoomSpeed) > 120) drawSpeedLines(r, p, fa)
  // 3. Sparkles round it.
  if (look.sparkles) drawToySparkles(r, p, fa)
  if (art !== null) {
    drawPainted(r, art, look, p, paintedLayout(look.shape))
  }
  // NOTE: with no art, Swift draws the toy from shader shapes here (3b–10: the dish's rim, outline,
  // body, face, dots, gloss, grin, tooth, bowl, chick, hat): a stand-in for the meadow's painted
  // atlas, not ported (docs/GAME-MODULES.md "Stand-ins"); nothing is drawn instead.
  // 11. Opening: glowing, with sparkles circling.
  if (!(p.opening > 0)) return
  // NOTE: Swift's opening flash of the shader body (`art == nil` only) goes with the stand-in.
  drawOpeningSparkles(r, p.cx, p.cy, 0.8 * p.size, 0.45 * p.size, p.t, p.opening)
}

function drawSpeedLines(r: Quads.Quads, p: Pose, fa: number): void {
  const back = p.zoomSpeed > 0 ? -1 : 1
  const lines = Math.min(1, (Math.abs(p.zoomSpeed) - 120) / 300)
  for (let i = 0; i < 3; i++) {
    const len = p.size * (0.5 + 0.18 * i)
    Quads.shape(r, Shape.box, p.cx + back * (0.55 * p.size + 0.5 * len), p.cy + (i - 1) * 0.26 * p.size, len,
      0.07 * p.size, SPEED_LINE, 0.7 * lines * fa, Blend.alpha, 1)
  }
}

function drawToySparkles(r: Quads.Quads, p: Pose, fa: number): void {
  const t = p.t
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5 * t + p.phase
    const d = p.size * (0.8 + 0.1 * Math.sin(1.7 * t + 2.3 * i))
    const tw = 0.5 + 0.5 * Math.sin(3.2 * t + 2.1 * i)
    const sz = p.size * (0.55 + 0.6 * tw)
    const px = p.cx + Math.cos(a) * d
    const py = p.cy + Math.sin(a) * d * 0.85
    const sr = 0.3 * Math.sin(t + i)
    Quads.shape(r, Shape.sparkle, px, py, 1.2 * sz, 1.2 * sz, SPARKLE_SHADOW, fa, Blend.alpha, 0, sr)
    Quads.shape(r, Shape.sparkle, px, py, sz, sz, SPARKLE_GOLD, fa, Blend.alpha, 0, sr)
    Quads.shape(r, Shape.sparkle, px, py, 0.6 * sz, 0.6 * sz, SPARKLE_SHINE, fa, Blend.additive, 0, sr)
  }
}

/** Layers 3b–10 painted: the dish's back, the body, its spots and face, the dish's front, the chick
 *  and the hat, all turning and squashing with it; opening flashes the body white. */
function drawPainted(r: Quads.Quads, art: MeadowArt.MeadowArt, look: ThingLook.ThingLook, p: Pose,
  lay: Readonly<FaceLayout>): void {
  setFace(frameScratch, p, lay.du, 1)
  setFace(faceScratch, p, lay.du, lay.k)
  const fk = lay.k
  const hk = lay.hat
  const sz = p.size
  // Both halves of the dish at the front half's scale, so they meet along the rim.
  const rim = faceAt(frameScratch, 0, lay.bottom - Painted.dishSink, pointScratch)
  const rimX = rim.x
  const rimY = rim.y
  const dishScale = (Painted.dishWidth * sz) / art.dishFront.span.x
  if (look.dish) part(r, art, art.dishBack, p, rimX, rimY, art.dishBack.span.x * dishScale, p.rot)
  const body = MeadowArt.body(art, look.shape, look.color)
  const fill = paintedFill(look.shape)
  CloudsArt.atlasPart(r, art.texture, body, p.cx, p.cy, fill * p.w, (fill * p.h * body.span.y) / body.span.x, p.rot,
    Color.WHITE, p.alpha, 0.7 * p.opening * p.opening)
  if (look.dots) drawDots(r, art, look, p, sz * fk)
  if (look.grin) {
    const at = faceAt(faceScratch, 0, Painted.faceDrop, pointScratch)
    const mouth = part(r, art, art.face, p, at.x, at.y, Painted.faceWidth * sz * fk, p.rot)
    if (look.tooth) part(r, art, art.tooth, p, mouth.x, mouth.y, Painted.toothWidth * sz * fk, p.rot)
  } else if (look.tooth) {
    const at = faceAt(faceScratch, 0, 0.12, pointScratch)
    part(r, art, art.mouthTooth, p, at.x, at.y, Painted.mouthWidth * sz * fk, p.rot)
  }
  if (look.dish) part(r, art, art.dishFront, p, rimX, rimY, art.dishFront.span.x * dishScale, p.rot)
  if (look.chick) {
    const cheep = fract(0.7 * p.t + p.phase / TAU) < 0.22
    const at = faceAt(frameScratch, 0.02 * hk, lay.top + 0.03, pointScratch)
    part(r, art, cheep ? art.chick.cheeping : art.chick.sitting, p, at.x, at.y, Painted.chickWidth * sz * hk, p.rot)
  }
  if (look.hat) {
    const at = faceAt(frameScratch, 0.03 * hk, lay.top + 0.05 * hk, pointScratch)
    part(r, art, art.hat, p, at.x, at.y, Painted.hatWidth * sz * hk, p.rot - 0.18)
  }
}

function drawDots(r: Quads.Quads, art: MeadowArt.MeadowArt, look: ThingLook.ThingLook, p: Pose, sizeK: number): void {
  const k = look.shape === 'star' ? 0.62 : 1
  for (const d of dots) {
    const at = faceAt(faceScratch, d.x * k, d.y * k, pointScratch)
    part(r, art, art.dot, p, at.x, at.y, 0.15 * sizeK * k, p.rot)
  }
}

/** Fills `face` for pose `p` (`Face(cx:cy:w:h:c:s:du:k:)`). */
function setFace(face: Face, p: Pose, du: number, k: number): void {
  face.cx = p.cx
  face.cy = p.cy
  face.w = p.w
  face.h = p.h
  face.c = Math.cos(p.rot)
  face.s = Math.sin(p.rot)
  face.du = du
  face.k = k
}

/** An add-on `width` across before the squash, its height in proportion, at (x, y) turned
 *  `rotation`; returns where its mark landed (a shared scratch: read it at once). */
function part(
  r: Quads.Quads, art: MeadowArt.MeadowArt, f: SkyFrame.SkyFrame, p: Pose, x: number, y: number, width: number,
  rotation: number,
): Vec2 {
  const pw = width * (1 + p.sq)
  const ph = ((width * f.span.y) / f.span.x) * (1 - p.sq)
  CloudsArt.atlasPart(r, art.texture, f, x, y, pw, ph, rotation, Color.WHITE, p.alpha)
  return MeadowArt.markPoint(f, x, y, pw, ph, rotation, markScratch)
}

/** The bench a toy sits on, `width` across, standing on `groundY` with its seat's top at `seatTop`:
 *  painted (stretched or squeezed upright to fit); nothing with `art` null (the Swift's wooden seat
 *  on two legs is a stand-in, not ported). */
export function drawBench(
  r: Quads.Quads, art: MeadowArt.MeadowArt | null, x: number, groundY: number, seatTop: number, width: number, alpha = 1,
): void {
  // NOTE: with no art, Swift draws a wooden seat on two legs from shapes: a stand-in, not ported.
  if (art === null) return
  const b = art.bench
  if (!b.hasMark || !(b.anchor.y > b.mark.y)) return
  CloudsArt.atlasPart(r, art.texture, b, x, groundY, width, (b.span.y * (groundY - seatTop)) / (b.anchor.y - b.mark.y), 0,
    Color.WHITE, alpha)
}
