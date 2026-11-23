// Port of FairyWings/Game/Pool/SkySights.swift (SkySights)
// SKELETON: signatures only

// The things the sentences describe: painted (`SkySightArt`, its own module) or, without the art,
// simple cartoons from the renderer's shapes; standing on a cloud's walking line, in screen space at
// the cloud's size. The reading pool's figures and toys, `Pose`, `extent` and the `Motion` moves are
// in `pool/skySightsFigures.ts` (the Swift `SkySights+Figures.swift` extension).
//
// `Brush` is a nested Swift struct with methods; it stays here, its functions named `brush…`.
//
// Not ported: the cartoons drawn from shapes without the art (`Pen`, its `blob`/`fill`/`stroke`/
// `shine`/`at`, `ink`, `line`, and `flowerAndBug`, `bug`, `dotOnLeaf`, `dotOnHat`, `hat`, `owlInHat`,
// `ship`, `sheep`, `eye`, `pig`, `seated`, `animal`, `frog`, `duck`, `fox`, `log`, `tub`, `box`,
// `ladybug`): stand-ins for art that now exists (every sky-sights frame is in the atlas).

import type { Vec2 } from '../../engine/core/math'
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as SkyFrame from '../clouds/skyFrame'
import { notPorted } from '../notPorted'
import type * as SkySight from './skySight'
import type * as SkySightArt from './skySightArt'
import type * as SkySightsFigures from './skySightsFigures'

/** How wide one is in its row's own units (the clouds walk about 420–480 across). */
export const width = 340
/** A stacked pair's second thing hangs this far below the first (row units). */
export const stackGap = 55

/** Draws `sight` with its feet at (x, y) on the screen, `s` times its row size, `alpha` opaque; `t`
 *  (seconds) makes it bob and wiggle. Painted when `art` is there. `stacked` puts a pair's second
 *  thing (the ship's bug or sheep, the flower's bug) below the first instead of beside it (Level 4
 *  hangs them from a dandypuff; `hang` says where). With `art` null (headless) nothing is drawn: the
 *  Swift's shape cartoons are not ported. Frame path. */
export function draw(
  _r: Quads.Quads, _sight: SkySight.SkySight, _x: number, _y: number, _s: number, _alpha: number, _t: number,
  _art: SkySightArt.SkySightArt | null = null, _stacked = false,
): void {
  return notPorted('SkySights.draw')
}

// MARK: Painted

/** Places painted frames in a thing's own units: (u, v) from its feet, v up negative, `s` to the
 *  screen, moved, turned and squashed as `pose` says. A Swift value type, like `Pen`. */
export type Brush = {
  r: Quads.Quads
  art: SkySightArt.SkySightArt
  x: number
  y: number
  s: number
  a: number
  pose: SkySightsFigures.Pose
}

/** Swift's `Brush(r:art:x:y:s:a:pose:)` (`pose` copied; null: the still pose). Load time. */
export function createBrush(
  _r: Quads.Quads, _art: SkySightArt.SkySightArt, _x: number, _y: number, _s: number, _a: number, _pose: SkySightsFigures.Pose | null = null,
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
export function brushAt(_b: Brush, _u: number, _v: number, _k: number, _pose: SkySightsFigures.Pose | null, _out: Brush): Brush {
  return notPorted('SkySights.Brush.at')
}

/** The animals' heights, on a log or in a tub or a box, row units: frog 150, duck 175, fox 215
 *  (Swift `Painted.critterHeight`). (Ported: a table.) */
export function paintedCritterHeight(c: SkySight.Critter): number {
  switch (c) {
    case 'frog':
      return 150
    case 'duck':
      return 175
    case 'fox':
      return 215
  }
}

/** The painted sizes, row units: the flower's and the ship's height, the bug's, the owl's; the
 *  sheep's, the leaf's, the ladybug's and the lone hat's width; a dot's (Swift `SkySights.Painted`;
 *  its function is `paintedCritterHeight`). */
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
export function hang(_sight: SkySight.SkySight, _stacked: boolean, _out: Hang): Hang {
  return notPorted('SkySights.hang')
}

/** The seat, and the animal on it (in a tub or a box: behind its front, feet hidden). */
export function paintSeated(_b: Brush, _t: number, _critter: SkySight.Critter | null, _seat: SkySight.Seat): void {
  return notPorted('SkySights.paintSeated')
}

export function paintSheep(_b: Brush, _t: number, _u: number, _hat: boolean): void {
  return notPorted('SkySights.paintSheep')
}
