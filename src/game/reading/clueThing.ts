// Port of FairyWings/Game/Reading/ClueThings.swift (ClueThing)
// SKELETON: signatures only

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

import type { Vec2 } from '../../engine/core/math'
import type * as Spring from '../../engine/core/spring'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type { SkySight } from '../pool/skySight'
import type { SkySightArt } from '../pool/skySightArt'
import type { MeadowArt } from './meadowArt'
import type { ThingColor } from './thingColor'
import type { ThingLook } from './thingLook'
import type { ThingShape } from './thingShape'

/** What it's doing. */
export type State = 'rest' | 'nope' | 'open' | 'gone'

/** A clue thing. It is an engine `Terrain.Reachable` (for `Reach.nearestInFront`): the Swift
 *  computed `x`, `centreY`, `halfWidth` and `isActive` are stored fields here, refreshed by
 *  `update` and by every state change (`nope`, `open`, `vanish`, `reset`). */
export type ClueThing = {
  /** What it is: one of the meadow's toys, or a picture from the reading pool. Read only. */
  sight: SkySight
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

export function create(_sight: SkySight, _x: number, _phase: number, _isTarget = false): ClueThing {
  return notPorted('ClueThing.create')
}

// MARK: Size and place

/** Its toy look (null: a picture of something else). */
export function look(_thing: ClueThing): ThingLook | null {
  return notPorted('ClueThing.look')
}

/** Across, world units: a toy 220 big, 150 otherwise; a picture as tall as it stands. */
export function size(_thing: ClueThing): number {
  return notPorted('ClueThing.size')
}

/** A picture's scale (world units per row unit). */
export function pictureScale(_thing: ClueThing): number {
  return notPorted('ClueThing.pictureScale')
}

/** A picture's width and height, world units, into `out`. */
export function pictureSize(_thing: ClueThing, _out: Vec2): Vec2 {
  return notPorted('ClueThing.pictureSize')
}

/** The gap between its bottom and the grass, world units: higher when high, but never so high that
 *  its top (bobbing) rises past `ClueField.Tuning.ceiling`. */
export function hover(_thing: ClueThing): number {
  return notPorted('ClueThing.hover')
}

/** How high it hops: as high as it can without its top rising past the ceiling. */
export function hopHeight(_thing: ClueThing): number {
  return notPorted('ClueThing.hopHeight')
}

/** Caught right and done opening: time to burst it. */
export function isOpened(_thing: ClueThing): boolean {
  return notPorted('ClueThing.isOpened')
}

/** Hop lift and landing squash (the Swift tuple `(lift:, squash:)`). */
export type Hop = { lift: number; squash: number }

/** Hop lift (units above its rest height) and landing squash (0...1) at time t (spec 9.2), into
 *  `out`. */
export function hop(_thing: ClueThing, _t: number, _out: Hop): Hop {
  return notPorted('ClueThing.hop')
}

/** Zoom offset and speed (the Swift tuple `(offset:, speed:)`). */
export type Zoom = { offset: number; speed: number }

/** How far it has zoomed from where it stands at time t (units, ±), and its speed then (units/s):
 *  a quick to-and-fro that lingers a moment at each end. Into `out`. */
export function zoom(_thing: ClueThing, _t: number, _out: Zoom): Zoom {
  return notPorted('ClueThing.zoom')
}

/** Centre y at a given clock (drawing interpolates the clock). Its top never rises past the ceiling
 *  (opening, it lifts only as far as there's room). Swift `centreY(at:stateTime:)`, renamed beside
 *  the `centreY` field. */
export function centreYAt(_thing: ClueThing, _t: number, _stateTime: number): number {
  return notPorted('ClueThing.centreY(at:stateTime:)')
}

// MARK: Interactions

/** The wand bops it: a wobble (squash kick 6). The field adds the stomp effect. */
export function bonk(_thing: ClueThing): void {
  return notPorted('ClueThing.bonk')
}

/** Caught, but it's the wrong one: shakes "no" for 0.7 s (squash kick 4). */
export function nope(_thing: ClueThing): void {
  return notPorted('ClueThing.nope')
}

/** Caught, and it's the right one: trembles, glows and lifts for 1.4 s (squash kick −6). */
export function open(_thing: ClueThing): void {
  return notPorted('ClueThing.open')
}

/** Gone (the field adds the poof or the burst). */
export function vanish(_thing: ClueThing): void {
  return notPorted('ClueThing.vanish')
}

/** Back at rest with a new look and place (recycling, or a fresh start). */
export function reset(_thing: ClueThing, _sight: SkySight, _x: number, _isTarget: boolean): void {
  return notPorted('ClueThing.reset')
}

/** One step. */
export function update(_thing: ClueThing, _dt: number): void {
  return notPorted('ClueThing.update')
}

// MARK: Drawing

/** Toy colours (spec 9.2). Returns a shared constant. */
export function toyColor(_c: ThingColor): Color.Color {
  return notPorted('ClueThing.toyColor')
}

/** The outline and hat ink. */
export const ink = Color.rgba(66, 28, 104, 0.95)
export const hatColor = Color.rgb(58, 30, 96)
export const bandColor = Color.rgb(255, 206, 70)
/** The chick, its beak; the dish and its rim; the bench's wood and its darker edge. */
export const chickColor = Color.rgb(255, 222, 60)
export const beakColor = Color.rgb(255, 140, 30)
export const dishColor = Color.rgb(236, 246, 255)
export const dishRim = Color.rgb(176, 208, 246)
export const benchColor = Color.rgb(196, 126, 70)
export const benchEdge = Color.rgb(120, 70, 38)
/** Dots on the face: (u, v) as fractions of its width and height. */
export const dots: readonly Readonly<Vec2>[] = [
  { x: -0.22, y: -0.2 }, { x: 0.2, y: -0.24 }, { x: 0.02, y: 0.02 }, { x: -0.24, y: 0.22 }, { x: 0.24, y: 0.18 },
]

/** A point on its face: fractions (u, v) of width and height from the centre, turned with it (`c`,
 *  `s`: cos and sin of the turn). The face sits `du` across (the moon's is on its thick side) and is
 *  `k` of the usual size. */
export type Face = { cx: number; cy: number; w: number; h: number; c: number; s: number; du: number; k: number }

/** The point (u, v) of `face`, into `out`. */
export function faceAt(_face: Face, _u: number, _v: number, _out: Vec2): Vec2 {
  return notPorted('ClueThing.Face.at')
}

/** Where things go on a shape: its face is `du` across (fractions of its width; the moon's on its
 *  thick left side, the fish's on its body) and `k` of the usual size; above the face its top is at
 *  `top` and below it its bottom at `bottom` (fractions of its height), and a hat or chick on it is
 *  `hat` of the usual size. Swift defaults: du 0, k 1, top −0.5, bottom 0.5, hat 1. */
export type FaceLayout = { du: number; k: number; top: number; bottom: number; hat: number }

/** The shader-drawn shapes' face layouts (a shared constant per shape). */
export function faceLayout(_shape: ThingShape): Readonly<FaceLayout> {
  return notPorted('ClueThing.faceLayout')
}

/** How the painted art (`MeadowArt`) sits on it, fractions of its size: each body's visible width
 *  (of the squashed width, `fill`), where things go on each painted body (`layout`: the moon is
 *  chunkier than the shader's: its face sits further in and bigger), the face's width and drop below
 *  its middle, the tooth's width, the dish's width and how far its rim sits above the bottom, the
 *  chick's and the hat's width (the add-ons are measured on the ball: docs/objects/prompt.md,
 *  unit C). */
export const Painted = {
  fill(_shape: ThingShape): number {
    return notPorted('ClueThing.Painted.fill')
  },
  layout(_shape: ThingShape): Readonly<FaceLayout> {
    return notPorted('ClueThing.Painted.layout')
  },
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
  return notPorted('ClueThing.Pose.init')
}

/** Draws it in the world camera view (spec 9.2's layers), painted when `art` is there, from shader
 *  shapes otherwise. `dtBack` = how far behind the latest step to draw (interpolation:
 *  (1 − alpha) × dt). */
export function draw(
  _thing: ClueThing, _r: Quads.Quads, _dtBack = 0, _art: MeadowArt | null = null, _sightArt: SkySightArt | null = null,
): void {
  return notPorted('ClueThing.draw')
}

/** A toy's own layers 2b–11 at `p` (the speed lines, sparkles, the body and its add-ons, the
 *  opening glow): the meadow's field draws them over its shadow and halo, and every other level
 *  draws pictures of toys with them (`SkySightsFigures.drawToy`). */
export function drawToy(_r: Quads.Quads, _look: ThingLook, _p: Pose, _art: MeadowArt | null): void {
  return notPorted('ClueThing.drawToy')
}

/** The bench a toy sits on, `width` across, standing on `groundY` with its seat's top at `seatTop`:
 *  painted (stretched or squeezed upright to fit) or a wooden seat on two legs. */
export function drawBench(
  _r: Quads.Quads, _art: MeadowArt | null, _x: number, _groundY: number, _seatTop: number, _width: number, _alpha = 1,
): void {
  return notPorted('ClueThing.drawBench')
}
