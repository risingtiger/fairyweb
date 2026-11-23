// Port of FairyWings/Game/Pool/SkySights+Figures.swift
// SKELETON: signatures only

// The reading pool's pictures made of `Thing`s (`SkySight` kinds `one`, `two`) and of Level 1's toys
// (`toy`): where each thing stands, how it moves (`Motion`), how it's coloured, painted from the
// sky-sights atlas (docs/objects/prompt-pool.md) and drawn from shapes when a frame is missing.
// The Swift file is an `extension SkySights` plus an `extension Motion`; both are this module.
// Everything here is frame path unless it says otherwise.

import type { Vec2 } from '../../engine/core/math'
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as MeadowArt from '../reading/meadowArt'
import type * as ThingColor from '../reading/thingColor'
import type * as ThingLook from '../reading/thingLook'
import type * as Figure from './figure'
import type * as Picture from './picture'
import type * as SkySight from './skySight'
import type * as SkySightArt from './skySightArt'

/** Where a moving thing is now, in its own units: squashed (`kx`, `ky`, about its feet; `flip`
 *  mirrors it), turned `turn` (radians, clockwise) about the point `pivot` up from its feet, then
 *  moved (`du`, `dv`; v up negative). A Swift value type: copy it field by field. */
export type Pose = {
  du: number
  dv: number
  turn: number
  pivot: number
  kx: number
  ky: number
  flip: boolean
}

/** Swift's `Pose()`: the still pose (no move, no turn, scale 1, not flipped). Load time. */
export function makePose(): Pose {
  return notPorted('SkySights.Pose.init')
}

/** Where (u, v) of the thing is now, into `out`. */
export function place(_pose: Pose, _u: number, _v: number, _out: Vec2): Vec2 {
  return notPorted('SkySights.Pose.place')
}

/** A part turned `rot` in the thing is turned this much now. */
export function angle(_pose: Pose, _rot: number): number {
  return notPorted('SkySights.Pose.angle')
}

// MARK: Sizes

/** How wide and tall each thing is at its normal size (row units, the clouds' walk is ~450):
 *  painted ones as wide as their art at that height. Into `out`. */
export function size(_thing: Picture.Thing, _out: Vec2): Vec2 {
  return notPorted('SkySights.size')
}

/** How far up from its feet something stands on it (row units, normal size). */
export function top(_thing: Picture.Thing): number {
  return notPorted('SkySights.top')
}

/** How far a thing's feet sink into what it stands on (row units, normal size): a nest nestles down
 *  onto its branch. */
export function sink(_thing: Picture.Thing): number {
  return notPorted('SkySights.sink')
}

/** A second thing that turns round to face the first (they're painted facing right). */
export function facesPartner(_thing: Picture.Thing): boolean {
  return notPorted('SkySights.facesPartner')
}

/** The widest a picture is drawn (row units): wider ones are shrunk to fit; narrower still when
 *  Level 4 hangs it from a dandypuff. */
export const maxWidth = 470
export const maxStackedWidth = 360

/** A toy's size in a picture, and how high it floats (up in the sky, or sitting on a bench). */
export function toySize(_look: ThingLook.ThingLook): number {
  return notPorted('SkySights.toySize')
}

export function toyLift(_look: ThingLook.ThingLook): number {
  return notPorted('SkySights.toyLift')
}

/** How far a toy's hat or chick stands up above it. */
export function toyCap(_look: ThingLook.ThingLook): number {
  return notPorted('SkySights.toyCap')
}

/** How wide (x) and tall (y) `sight` stands, row units, into `out` (Level 1's field and Level 2's
 *  perches fit it by this). */
export function extent(_sight: SkySight.SkySight, _out: Vec2): Vec2 {
  return notPorted('SkySights.extent')
}

// MARK: Layout

/** Where one thing of a picture stands: its feet (row units from the picture's feet) and its scale. */
export type Spot = { u: number; v: number; k: number }

/** A picture's things laid out: the first (`a`, the one that moves), the second (`b`, valid only
 *  when `hasB`: the Swift `Spot?`), whether the second is drawn first, how far the first travels
 *  (`to`, `over`) and how high it clears the second (`over`); the picture's width, its height above
 *  its feet and the middle of its lowest thing (where Level 4's stalk holds it). */
export type Layout = {
  a: Spot
  b: Spot
  hasB: boolean
  bFirst: boolean
  travel: number
  clear: number
  width: number
  top: number
  hold: number
}

/** Swift's `Layout()`: `a` at (0, 0) scale 1, no `b`, everything else 0. Load time (scratch). */
export function makeLayout(): Layout {
  return notPorted('SkySights.Layout.init')
}

/** The figures of a `one` or `two` (the Swift tuple `(a:, relation:, b:)`): `relation` null for a
 *  `one`, `b` null for a `one` or a `two` without its partner. The figures are the sight's own,
 *  shared read only. */
export type Figures = { a: Figure.Figure; relation: Picture.Relation | null; b: Figure.Figure | null }

/** A `Figures` to fill (load time). */
export function makeFigures(): Figures {
  return notPorted('SkySights.makeFigures')
}

/** The figures of a `one` or `two` into `out`; false (out untouched) for anything else. */
export function figures(_sight: SkySight.SkySight, _out: Figures): boolean {
  return notPorted('SkySights.figures')
}

/** `sight`'s things laid out into `out` (centred, shrunk to `maxWidth`, or `maxStackedWidth` when
 *  stacked); `makeLayout()`'s values for anything but a `one` or `two`. */
export function layout(_sight: SkySight.SkySight, _stacked: boolean, _out: Layout): Layout {
  return notPorted('SkySights.layout')
}

// MARK: Drawing

/** A `one` or a `two`: the second thing still, the first doing its move, and what the move adds
 *  (rings of a howl, notes of a song, dust of a stomp, speed lines). */
export function drawFigures(
  _r: Quads.Quads, _sight: SkySight.SkySight, _x: number, _y: number, _s: number, _alpha: number, _t: number,
  _art: SkySightArt.SkySightArt | null, _stacked: boolean,
): void {
  return notPorted('SkySights.drawFigures')
}

/** One thing with its feet at (x, y) on the screen, `s` per row unit, as `pose` has it, painted from
 *  `art` (null, headless: nothing). The Swift's private `shapeThing` fallback and its cartoons are
 *  stand-ins for art that now exists (every frame is painted) and are not ported. */
export function drawThing(
  _r: Quads.Quads, _f: Figure.Figure, _x: number, _y: number, _s: number, _alpha: number, _t: number, _pose: Pose,
  _move: Picture.Motion, _art: SkySightArt.SkySightArt | null,
): void {
  return notPorted('SkySights.drawThing')
}

/** The colour a sentence's colour word paints (`ClueThing.toyColor`; a shared constant). */
export function paint(_c: ThingColor.ThingColor): Color.Color {
  return notPorted('SkySights.paint')
}

/** One of Level 1's toys with its feet at (x, y), moving as its look says (up in the sky, on a
 *  bench), painted when `art` is there. */
export function drawToy(
  _r: Quads.Quads, _look: ThingLook.ThingLook, _x: number, _y: number, _s: number, _alpha: number, _t: number,
  _art: MeadowArt.MeadowArt | null,
): void {
  return notPorted('SkySights.drawToy')
}

// MARK: Motion (the Swift `extension Motion`)

/** Where a thing doing `motion` is at `t` (seconds), for a thing `height` tall (its own units), into
 *  `out`: `travel` is how far it goes forward (`to`: towards its partner; `over`: across), `clear`
 *  how high it leaps over its partner. (Swift's `travel: 0, clear: 0` defaults sit before `out`, so
 *  they are spelt out.) */
export function pose(_motion: Picture.Motion, _t: number, _height: number, _travel: number, _clear: number, _out: Pose): Pose {
  return notPorted('Motion.pose')
}

/** A zooming thing's offset, −1…1 (fast through the middle, a pause at either end). */
export function zoomOffset(_t: number): number {
  return notPorted('Motion.zoomOffset')
}

/** Its speed, −1…1 (+: going right). */
export function zoomHeading(_t: number): number {
  return notPorted('Motion.zoomHeading')
}

/** Going `around` something, it's behind it at `t`. */
export function aroundBehind(_t: number): boolean {
  return notPorted('Motion.aroundBehind')
}

/** A jumper is off the ground at `t`. */
export function inAir(_t: number): boolean {
  return notPorted('Motion.inAir')
}

/** A stomper has its foot up at `t`. */
export function stompRaised(_t: number): boolean {
  return notPorted('Motion.stompRaised')
}

/** How hard the last stomp landed, 1 just as it lands … 0. */
export function stompHit(_t: number): number {
  return notPorted('Motion.stompHit')
}
