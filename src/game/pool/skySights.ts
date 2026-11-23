// Port of FairyWings/Game/Pool/SkySights.swift (SkySights)
// SKELETON: signatures only

// The things the sentences describe: painted (`SkySightArt`, its own module) or, without the art,
// simple cartoons from the renderer's shapes; standing on a cloud's walking line, in screen space at
// the cloud's size. The reading pool's figures and toys, `Pose`, `extent` and the `Motion` moves are
// in `pool/skySightsFigures.ts` (the Swift `SkySights+Figures.swift` extension).
//
// `Pen` and `Brush` are nested Swift structs with methods; they stay here, their functions named
// `pen…` and `brush…` so they don't collide with each other or with the cartoons (`hat`).

import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type { Shape } from '../../engine/render/shape'
import type * as SkyFrame from '../clouds/skyFrame'
import { notPorted } from '../notPorted'
import type { SkySight, Critter, Seat } from './skySight'
import type { SkySightArt } from './skySightArt'
import type { Pose } from './skySightsFigures'

/** How wide one is in its row's own units (the clouds walk about 420–480 across). */
export const width = 340
/** The outline's colour and thickness (row units). */
export const ink = Color.rgb(64, 32, 56)
export const line = 7

/** A stacked pair's second thing hangs this far below the first (row units). */
export const stackGap = 55

/** Draws `sight` with its feet at (x, y) on the screen, `s` times its row size, `alpha` opaque; `t`
 *  (seconds) makes it bob and wiggle. Painted when `art` is there. `stacked` puts a pair's second
 *  thing (the ship's bug or sheep, the flower's bug) below the first instead of beside it (Level 4
 *  hangs them from a dandypuff; `hang` says where). Frame path. */
export function draw(
  _r: Quads.Quads, _sight: SkySight, _x: number, _y: number, _s: number, _alpha: number, _t: number,
  _art: SkySightArt | null = null, _stacked = false,
): void {
  return notPorted('SkySights.draw')
}

// MARK: Pen

/** Draws in a thing's own units: (u, v) from its feet, v up negative, `s` to the screen, moved,
 *  turned and squashed as `pose` says. A Swift value type: keep scratch pens and fill their fields
 *  (copy `pose` field by field) rather than making one per draw. */
export type Pen = {
  r: Quads.Quads
  x: number
  y: number
  s: number
  a: number
  pose: Pose
}

/** Swift's `Pen(r:x:y:s:a:pose:)` (`pose` copied; null: the still pose). Load time (scratch pens). */
export function createPen(
  _r: Quads.Quads, _x: number, _y: number, _s: number, _a: number, _pose: Pose | null = null,
): Pen {
  return notPorted('SkySights.Pen.init')
}

/** A filled shape with an ink outline round it. `c`'s own alpha × the pen's. */
export function penBlob(
  _p: Pen, _shape: Shape, _u: number, _v: number, _w: number, _h: number, _c: Color.Color, _rot = 0, _param = 0.85,
  _outline = true,
): void {
  return notPorted('SkySights.Pen.blob')
}

/** A filled shape, no outline. `c`'s own alpha × the pen's. */
export function penFill(
  _p: Pen, _shape: Shape, _u: number, _v: number, _w: number, _h: number, _c: Color.Color, _rot = 0, _param = 0.85,
): void {
  return notPorted('SkySights.Pen.fill')
}

/** A thin ink line from (u0, v0) to (u1, v1), `width` thick. */
export function penStroke(
  _p: Pen, _u0: number, _v0: number, _u1: number, _v1: number, _width = 7, _color: Color.Color = ink,
): void {
  return notPorted('SkySights.Pen.stroke')
}

/** A soft white shine. */
export function penShine(_p: Pen, _u: number, _v: number, _w: number, _h: number, _rot = 0): void {
  return notPorted('SkySights.Pen.shine')
}

/** The same pen for a thing standing at (u, v) of this one, `k` times its size, in `pose` (null:
 *  the still pose), into `out`. (Swift's defaults `scale: 1`, `pose: Pose()` sit before `out`, so
 *  they are spelt out.) Frame path. */
export function penAt(_p: Pen, _u: number, _v: number, _k: number, _pose: Pose | null, _out: Pen): Pen {
  return notPorted('SkySights.Pen.at')
}

// MARK: Painted

/** Places painted frames in a thing's own units: (u, v) from its feet, v up negative, `s` to the
 *  screen, moved, turned and squashed as `pose` says. A Swift value type, like `Pen`. */
export type Brush = {
  r: Quads.Quads
  art: SkySightArt
  x: number
  y: number
  s: number
  a: number
  pose: Pose
}

/** Swift's `Brush(r:art:x:y:s:a:pose:)` (`pose` copied; null: the still pose). Load time. */
export function createBrush(
  _r: Quads.Quads, _art: SkySightArt, _x: number, _y: number, _s: number, _a: number, _pose: Pose | null = null,
): Brush {
  return notPorted('SkySights.Brush.init')
}

/** `f` with its anchor at (u, v), `width` across (row units), turned `rot`. `paint` colours it,
 *  keeping its shading (`lightness` light is the colour itself). Where its mark landed (row units,
 *  before the pose) goes into `mark` when given (the Swift `@discardableResult` Vec2). Frame path. */
export function brushPut(
  _b: Brush, _f: SkyFrame.SkyFrame, _u: number, _v: number, _width: number, _rot = 0,
  _paint: Color.Color | null = null, _lightness = 0.8, _mark: Vec2 | null = null,
): void {
  return notPorted('SkySights.Brush.put(width:)')
}

/** `f` with its anchor at (u, v), `height` tall (Swift `put(_:_:_:height:…)`). */
export function brushPutHeight(
  _b: Brush, _f: SkyFrame.SkyFrame, _u: number, _v: number, _height: number, _rot = 0,
  _paint: Color.Color | null = null, _lightness = 0.8, _mark: Vec2 | null = null,
): void {
  return notPorted('SkySights.Brush.put(height:)')
}

/** The top hat, its brim's bottom at (u, v). */
export function brushHat(_b: Brush, _u: number, _v: number, _width: number, _tip: number): void {
  return notPorted('SkySights.Brush.hat')
}

/** The same brush for a thing standing at (u, v) of this one, `k` times its size, in `pose` (null:
 *  the still pose), into `out`. Frame path. */
export function brushAt(_b: Brush, _u: number, _v: number, _k: number, _pose: Pose | null, _out: Brush): Brush {
  return notPorted('SkySights.Brush.at')
}

/** The painted sizes, row units: the flower's and the ship's height, the bug's, the owl's; the
 *  sheep's, the leaf's, the ladybug's and the lone hat's width; a dot's. */
export const Painted = {
  flowerHeight: 310,
  bugHeight: 100,
  owlHeight: 250,
  sheepWidth: 210,
  shipHeight: 275,
  leafWidth: 370,
  ladybugWidth: 330,
  hatWidth: 260,
  dotWidth: 76,
  /** A hat sits this far below the very top of a head (row units, at the owl's size). */
  hatSink: 22,
  pigHeight: 240,
  /** The animals' heights, on a log or in a tub or a box: frog 150, duck 175, fox 215. */
  critterHeight(c: Critter): number {
    return c === 'frog' ? 150 : c === 'duck' ? 175 : 215
  },
  logWidth: 340,
  tubWidth: 290,
  boxWidth: 270,
  /** How much of an animal in a tub or a box is hidden below the rim (of its height). */
  sink: 0.45,
  pigHatWidth: 130,
  /** Height over width of the painted sheep and the top hat. */
  sheepAspect: 0.71,
  hatAspect: 0.7,
} as const

/** Where a dandypuff holds a picture (the Swift tuple `(top:, hold:)`). */
export type Hang = {
  /** The top of it all (the puff floats above that), row units up from its feet. */
  top: number
  /** The middle of its lowest thing (where the stalk ends, out of sight behind it). */
  hold: number
}

/** A zeroed `Hang` for a caller's reusable `out`. */
export function makeHang(): Hang {
  return notPorted('SkySights.makeHang')
}

/** Where a dandypuff holds `sight` (Level 4), row units up from its feet, into `out`. Stacked as
 *  `draw(…, stacked)` stacks it; from the painted sizes. (Swift's `stacked: Bool = true` sits before
 *  `out`, so it is spelt out.) Frame path. */
export function hang(_sight: SkySight, _stacked: boolean, _out: Hang): Hang {
  return notPorted('SkySights.hang')
}

/** The seat, and the animal on it (in a tub or a box: behind its front, feet hidden). */
export function paintSeated(_b: Brush, _t: number, _critter: Critter | null, _seat: Seat): void {
  return notPorted('SkySights.paintSeated')
}

export function paintSheep(_b: Brush, _t: number, _u: number, _hat: boolean): void {
  return notPorted('SkySights.paintSheep')
}

// MARK: Shapes (no art)

export function flowerAndBug(_p: Pen, _t: number, _petals: Color.Color, _bug: boolean): void {
  return notPorted('SkySights.flowerAndBug')
}

/** A round green beetle walking by, antennae waving. */
export function bug(_p: Pen, _t: number, _u: number): void {
  return notPorted('SkySights.bug')
}

export function dotOnLeaf(_p: Pen, _t: number, _dot: Color.Color | null): void {
  return notPorted('SkySights.dotOnLeaf')
}

/** A big purple top hat standing on the cloud, with a dot on its front. */
export function dotOnHat(_p: Pen, _t: number, _dot: Color.Color | null): void {
  return notPorted('SkySights.dotOnHat')
}

/** A purple top hat with a red band, its brim's middle at (u, v), `k` times the owl's. */
export function hat(_p: Pen, _u: number, _v: number, _k: number, _tip: number): void {
  return notPorted('SkySights.hat')
}

export function owlInHat(_p: Pen, _t: number, _wearing: boolean): void {
  return notPorted('SkySights.owlInHat')
}

/** The ship: mast, sail and flag, a hull with portholes, its keel's middle at `sx`. */
export function ship(_p: Pen, _t: number, _sx: number, _hull: Color.Color): void {
  return notPorted('SkySights.ship')
}

/** The sheep: woolly, with a black face and legs, its middle at `hx` (a little top hat on its head
 *  when `wearing`). */
export function sheep(_p: Pen, _t: number, _hx: number, _wearing: boolean): void {
  return notPorted('SkySights.sheep')
}

/** A round dark eye with a white shine. */
export function eye(_p: Pen, _u: number, _v: number, _k = 1): void {
  return notPorted('SkySights.eye')
}

/** A pink pig standing, facing us (a purple top hat on its head when `wearing`). */
export function pig(_p: Pen, _t: number, _wearing: boolean): void {
  return notPorted('SkySights.pig')
}

/** A seat, and the animal on it (in a tub or a box: behind its front, feet hidden). */
export function seated(_p: Pen, _t: number, _critter: Critter | null, _seat: Seat): void {
  return notPorted('SkySights.seated')
}

export function animal(_p: Pen, _t: number, _c: Critter, _u: number, _v: number): void {
  return notPorted('SkySights.animal')
}

/** A green frog sitting, facing us, its feet's middle at (u, v). */
export function frog(_p: Pen, _u: number, _v: number): void {
  return notPorted('SkySights.frog')
}

/** A yellow duckling facing right, its feet's middle at (u, v). */
export function duck(_p: Pen, _u: number, _v: number): void {
  return notPorted('SkySights.duck')
}

/** A little orange fox sitting, facing us, its tail curled round, its feet's middle at (u, v). */
export function fox(_p: Pen, _t: number, _u: number, _v: number): void {
  return notPorted('SkySights.fox')
}

/** A brown log lying on the cloud, its cut end towards us on the right. */
export function log(_p: Pen): void {
  return notPorted('SkySights.log')
}

/** A blue wash tub with a white rim and bubbles. */
export function tub(_p: Pen): void {
  return notPorted('SkySights.tub')
}

/** A wooden box, open at the top, its flaps folded out. */
export function box(_p: Pen): void {
  return notPorted('SkySights.box')
}

export function ladybug(_p: Pen, _t: number, _dots: Color.Color | null): void {
  return notPorted('SkySights.ladybug')
}
