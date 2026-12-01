// Port of FairyWings/Game/Pool/SkySights.swift (SkySights)

// The things the sentences describe: painted (`SkySightArt`, its own module) or, without the art,
// simple cartoons from the renderer's shapes; standing on a cloud's walking line, in screen space at
// the cloud's size. The reading pool's figures and toys, `Pose`, `extent` and the `Motion` moves are
// in `pool/skySightsFigures.ts` (the Swift `SkySights+Figures.swift` extension); the two modules
// import each other and neither reads the other while loading.
//
// `Brush` is a nested Swift struct with methods; it stays here, its functions named `brush…`.
// Everything here is frame path unless it says otherwise: Swift's value-type `Brush`es, `Pose`s and
// `(top:, hold:)` tuples are module-level scratch records, filled per call.
//
// Not ported: the cartoons drawn from shapes without the art (`Pen`, its `blob`/`fill`/`stroke`/
// `shine`/`at`, `ink`, `line`, and `flowerAndBug`, `bug`, `dotOnLeaf`, `dotOnHat`, `hat`, `owlInHat`,
// `ship`, `sheep`, `eye`, `pig`, `seated`, `animal`, `frog`, `duck`, `fox`, `log`, `tub`, `box`,
// `ladybug`): stand-ins for art that now exists (every sky-sights frame is in the atlas).

import { fract } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import * as MeadowArt from '../reading/meadowArt'
import * as SkySight from './skySight'
import * as SkySightArt from './skySightArt'
import * as SkySightsFigures from './skySightsFigures'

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
  r: Quads.Quads, sight: SkySight.SkySight, x: number, y: number, s: number, alpha: number, t: number,
  art: SkySightArt.SkySightArt | null = null, stacked = false,
): void {
  if (!(alpha > 0.01)) return
  const kind = sight.kind
  if (kind.kind === 'toy') {
    SkySightsFigures.drawToy(r, kind.look, x, y, s, alpha, t, art === null ? null : art.toys)
    return
  }
  if (kind.kind === 'one' || kind.kind === 'two') {
    SkySightsFigures.drawFigures(r, sight, x, y, s, alpha, t, art, stacked)
    return
  }
  const lift = stacked && sight.partner ? pairBelow(sight) : null
  // The whole thing moves (Level 3's cartoons have no first figure of their own).
  const pose = SkySightsFigures.pose(sight.move, t, hang(sight, lift !== null, drawHang).top, 0, 0, drawPose)
  // NOTE: without the art (or a seated or pig picture without its frames) Swift draws the cartoon
  // from shapes (`Pen`); not ported (see the header): nothing is drawn.
  if (art === null || !SkySightArt.paints(art, sight)) return
  if (drawBrush === null) drawBrush = createBrush(r, art, x, y, s, alpha, pose)
  else setBrush(drawBrush, r, art, x, y, s, alpha, pose)
  paint(drawBrush, sight, t, lift)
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
  r: Quads.Quads, art: SkySightArt.SkySightArt, x: number, y: number, s: number, a: number, pose: SkySightsFigures.Pose | null = null,
): Brush {
  const b: Brush = { r, art, x, y, s, a, pose: { du: 0, dv: 0, turn: 0, pivot: 0, kx: 1, ky: 1, flip: false } }
  if (pose !== null) copyPose(pose, b.pose)
  return b
}

/** Swift's `Brush(r:art:x:y:s:a:pose:)` into a brush that is kept (`pose` copied into its own;
 *  null: the still pose). Frame path. */
export function setBrush(
  out: Brush, r: Quads.Quads, art: SkySightArt.SkySightArt, x: number, y: number, s: number, a: number,
  pose: SkySightsFigures.Pose | null = null,
): Brush {
  out.r = r
  out.art = art
  out.x = x
  out.y = y
  out.s = s
  out.a = a
  if (pose === null) resetPose(out.pose)
  else copyPose(pose, out.pose)
  return out
}

/** `f` with its anchor at (u, v), `width` across (row units), turned `rot`. `paint` colours it,
 *  keeping its shading (`lightness` light is the colour itself). Where its mark landed (row units,
 *  before the pose) goes into `mark` when given (the Swift `@discardableResult` Vec2). Frame path. */
export function brushPut(
  b: Brush, f: SkyFrame.SkyFrame, u: number, v: number, width: number, rot = 0,
  paint: Color.Color | null = null, lightness = 0.8, mark: Vec2 | null = null,
): void {
  const pose = b.pose
  const p = SkySightsFigures.place(pose, u, v, placed)
  const w = width * pose.kx * (pose.flip ? -1 : 1)
  CloudsArt.atlasPart(b.r, SkySightArt.textureOf(b.art, f), f, b.x + p.x * b.s, b.y + p.y * b.s, w * b.s,
    width * f.span.y / f.span.x * pose.ky * b.s, SkySightsFigures.angle(pose, rot), Color.WHITE, b.a, 0, paint, 1, lightness)
  if (mark !== null) MeadowArt.markPoint(f, u, v, width, null, rot, mark)
}

/** `f` with its anchor at (u, v), `height` tall (Swift `put(_:_:_:height:…)`). */
export function brushPutHeight(
  b: Brush, f: SkyFrame.SkyFrame, u: number, v: number, height: number, rot = 0,
  paint: Color.Color | null = null, lightness = 0.8, mark: Vec2 | null = null,
): void {
  brushPut(b, f, u, v, height * f.span.x / f.span.y, rot, paint, lightness, mark)
}

/** The top hat, its brim's bottom at (u, v). */
export function brushHat(b: Brush, u: number, v: number, width: number, tip: number): void {
  brushPut(b, b.art.hat, u, v, width, tip)
}

/** The same brush for a thing standing at (u, v) of this one, `k` times its size, in `pose` (null:
 *  the still pose), into `out`. Frame path. */
export function brushAt(b: Brush, u: number, v: number, k: number, pose: SkySightsFigures.Pose | null, out: Brush): Brush {
  const o = SkySightsFigures.place(b.pose, u, v, placed)
  return setBrush(out, b.r, b.art, b.x + o.x * b.s, b.y + o.y * b.s, b.s * k, b.a, pose)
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

/** How far up a stacked pair's first thing stands (its second thing's height and the gap); null for
 *  things that aren't pairs. */
function pairBelow(sight: SkySight.SkySight): number | null {
  switch (sight.kind.kind) {
    case 'flowerAndBug':
    case 'shipAndBug':
      return Painted.bugHeight + stackGap
    case 'shipAndSheep':
      return Painted.sheepWidth * 0.95 * Painted.sheepAspect + stackGap
    default:
      return null
  }
}

/** Where a dandypuff holds a picture (the Swift tuple `(top:, hold:)`). */
export type Hang = {
  /** The top of it all (the puff floats above that), row units up from its feet. */
  top: number
  /** The middle of its lowest thing (where the stalk ends, out of sight behind it). */
  hold: number
}

/** A zeroed `Hang` for a caller's reusable `out`. */
export function makeHang(): Hang {
  return { top: 0, hold: 0 }
}

/** Where a dandypuff holds `sight` (Level 4), row units up from its feet, into `out`. Stacked as
 *  `draw(…, stacked)` stacks it; from the painted sizes. (Swift's `stacked: Bool = true` sits before
 *  `out`, so it is spelt out.) Frame path. */
export function hang(sight: SkySight.SkySight, stacked: boolean, out: Hang): Hang {
  const p = sight.partner
  const kind = sight.kind
  switch (kind.kind) {
    case 'toy': {
      const size = SkySightsFigures.toySize(kind.look)
      const lift = SkySightsFigures.toyLift(kind.look)
      return setHang(out, size + lift + SkySightsFigures.toyCap(kind.look), lift + 0.5 * size)
    }
    case 'one':
    case 'two': {
      const l = SkySightsFigures.layout(sight, stacked, hangLayout)
      return setHang(out, l.top, l.hold)
    }
    case 'flowerAndBug':
      if (p && stacked) return setHang(out, Painted.flowerHeight + Painted.bugHeight + stackGap, 0.5 * Painted.bugHeight)
      return single(out, Painted.flowerHeight)
    case 'shipAndBug':
    case 'shipAndSheep': {
      const below = pairBelow(sight)
      if (p && stacked && below !== null) return setHang(out, Painted.shipHeight + below, 0.5 * (below - stackGap))
      return single(out, Painted.shipHeight)
    }
    case 'dotOnLeaf': return single(out, 130)
    case 'dotOnHat': return single(out, Painted.hatWidth * Painted.hatAspect)
    case 'owlInHat': return setHang(out, Painted.owlHeight + (p ? 90 : 0), 0.5 * Painted.owlHeight)
    case 'sheepInHat':
      return setHang(out, Painted.sheepWidth * Painted.sheepAspect + 60, 0.5 * Painted.sheepWidth * Painted.sheepAspect)
    case 'ladybug': return single(out, Painted.ladybugWidth * 0.67)
    case 'pigInHat': return setHang(out, Painted.pigHeight + (p ? 60 : 0), 0.5 * Painted.pigHeight)
    case 'seated': return hangSeated(out, kind.critter, kind.seat, p)
  }
}

/** A seated picture's hang: the seat's height, then the animal's head above its rim (a log's top, a
 *  tub's rim). */
function hangSeated(out: Hang, c: SkySight.Critter, seat: SkySight.Seat, partner: boolean): Hang {
  const seatHeight = seat === 'log' ? 100 : seat === 'tub' ? 130 : 127
  const rim = seat === 'log' ? 75 : seat === 'tub' ? 101 : 110
  const sink = seat === 'log' ? 0 : Painted.sink
  if (!partner) return single(out, seatHeight)
  const h = paintedCritterHeight(c)
  const feet = seat === 'log' ? rim - 6 : Math.max(rim - sink * h, 13)
  return setHang(out, feet + h, 0.5 * seatHeight)
}

/** One thing on its own: its height, held at its middle. */
function single(out: Hang, h: number): Hang {
  return setHang(out, h, 0.5 * h)
}

function setHang(out: Hang, top: number, hold: number): Hang {
  out.top = top
  out.hold = hold
  return out
}

/** Level 3's cartoons, painted (`art.paints(sight)` holds). A stacked pair: the first thing stands
 *  `lift` up, both in the middle. */
function paint(b: Brush, sight: SkySight.SkySight, t: number, lift: number | null): void {
  const art = b.art
  const up = -(lift ?? 0)
  const kind = sight.kind
  switch (kind.kind) {
    case 'flowerAndBug': {
      const flower = sameColor(sight.tint, SkySight.blue) ? art.flowerBlue : art.flowerRed
      brushPutHeight(b, flower, sight.partner && lift === null ? -60 : 0, up, Painted.flowerHeight, 0.05 * Math.sin(1.6 * t))
      if (sight.partner) brushPutHeight(b, art.ladybug, (lift === null ? 95 : 0) + 10 * Math.sin(0.9 * t), 0, Painted.bugHeight)
      return
    }
    case 'dotOnLeaf': {
      const tilt = -0.08 + 0.03 * Math.sin(1.2 * t)
      brushPut(b, art.leaf, 0, -70, Painted.leafWidth, tilt)
      const dot = sight.tint
      if (dot !== null) {
        brushPut(b, sameColor(dot, SkySight.blue) ? art.dotBlue : art.dotPink, 10, -88,
          Painted.dotWidth * (1 + 0.04 * Math.sin(3 * t)), tilt)
      }
      return
    }
    case 'dotOnHat': {
      const tip = 0.04 * Math.sin(1.1 * t)
      brushHat(b, 0, 0, Painted.hatWidth, tip)
      const dot = sight.tint
      if (dot !== null) {
        const h = Painted.hatWidth * art.hat.span.y / art.hat.span.x
        brushPut(b, sameColor(dot, SkySight.blue) ? art.dotBlue : art.dotPink, 0.55 * h * Math.sin(tip), -0.55 * h,
          0.8 * Painted.dotWidth * (1 + 0.04 * Math.sin(3 * t)), tip)
      }
      return
    }
    case 'owlInHat': {
      const head = headMark
      brushPutHeight(b, fract(0.23 * t) > 0.96 ? art.owlBlink : art.owl, 0, 0, Painted.owlHeight, 0, null, 0.8, head)
      if (sight.partner) brushHat(b, head.x, head.y + Painted.hatSink, 170, 0.08 * Math.sin(1.1 * t))
      return
    }
    case 'sheepInHat':
      paintSheep(b, t, 0, true)
      return
    case 'shipAndSheep':
    case 'shipAndBug':
      paintShip(b, sight, t, lift, up)
      return
    case 'ladybug': {
      const tint = sight.tint
      const f = tint === null ? art.ladybugPlain : sameColor(tint, SkySight.yellow) ? art.ladybugYellow : art.ladybug
      brushPut(b, f, 0, 0, Painted.ladybugWidth, 0.015 * Math.sin(4 * t))
      return
    }
    case 'pigInHat': {
      const pig = art.pig
      if (pig === null) return
      const head = headMark
      brushPutHeight(b, pig, 0, 0, Painted.pigHeight, 0, null, 0.8, head)
      if (sight.partner) brushHat(b, head.x, head.y + Painted.hatSink, Painted.pigHatWidth, 0.08 * Math.sin(1.1 * t))
      return
    }
    case 'seated':
      paintSeated(b, t, sight.partner ? kind.critter : null, kind.seat)
      return
    case 'toy':
    case 'one':
    case 'two':
      return
  }
}

/** The ship (gold unless it's red), rocking, a sparkle on a gold one now and then, and its sheep or
 *  bug beside it (or below, stacked). */
function paintShip(b: Brush, sight: SkySight.SkySight, t: number, lift: number | null, up: number): void {
  const art = b.art
  const gold = !sameColor(sight.tint, SkySight.red)
  const rock = 0.05 * Math.sin(1.4 * t)
  const shipU = lift === null ? -90 : 0
  brushPutHeight(b, gold ? art.shipGold : art.shipRed, shipU, up, Painted.shipHeight, rock)
  if (gold && fract(0.7 * t) < 0.2) {
    const g = Math.sin(Math.PI * fract(0.7 * t) / 0.2) * 50 * b.s
    Quads.shape(b.r, Shape.sparkle, b.x + (shipU + 70 + 300 * Math.sin(rock)) * b.s, b.y + (up - 70) * b.s, g, g, SPARKLE,
      0.9 * b.a)
  }
  if (!sight.partner) return
  const u = lift === null ? 110 : 0
  if (sight.kind.kind === 'shipAndSheep') paintSheep(b, t, u, false)
  else brushPutHeight(b, art.ladybug, u, 0, Painted.bugHeight)
}

/** The seat, and the animal on it (in a tub or a box: behind its front, feet hidden). */
export function paintSeated(b: Brush, t: number, critter: SkySight.Critter | null, seat: SkySight.Seat): void {
  const s = SkySightArt.seat(b.art, seat)
  if (s === null) return
  const animal = critter === null ? null : SkySightArt.critter(b.art, critter)
  const height = critter === null ? 0 : paintedCritterHeight(critter)
  const bob = Math.max(0, Math.sin(2 * t)) * 5
  if (seat === 'log') {
    const mark = seatMark
    brushPut(b, s, 0, 0, Painted.logWidth, 0, null, 0.8, mark)
    const top = !s.hasMark ? -0.8 * Painted.logWidth * s.span.y / s.span.x : mark.y
    if (animal !== null) brushPutHeight(b, animal, 0, top + 6 - bob, height)
    return
  }
  const w = seat === 'tub' ? Painted.tubWidth : Painted.boxWidth
  const h = w * s.span.y / s.span.x
  // The rim: measured, else about a fifth of the way down. The animal's feet stay above the seat's
  // bottom, out of sight.
  const rim = !s.hasMark ? -0.8 * h : MeadowArt.markPoint(s, 0, 0, w, null, 0, seatMark).y
  if (animal !== null) brushPutHeight(b, animal, 0, Math.min(rim + Painted.sink * height, -0.1 * h) - bob, height)
  brushPut(b, s, 0, 0, w)
}

export function paintSheep(b: Brush, t: number, u: number, hat: boolean): void {
  const hop = Math.max(0, Math.sin(2.2 * t)) * 6
  const w = Painted.sheepWidth * (hat ? 1 : 0.95)
  const head = sheepMark
  brushPut(b, b.art.sheep, u, -hop, w, 0, null, 0.8, head)
  if (hat) brushHat(b, head.x, head.y + 0.4 * Painted.hatSink, 95, 0.1 + 0.06 * Math.sin(1.1 * t))
}

// MARK: Private

/** Swift's `Color?` compared with `==` to a colour: there, with the same four components. */
function sameColor(a: Color.Color | null, b: Color.Color): boolean {
  return a !== null && a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a
}

function copyPose(from: SkySightsFigures.Pose, into: SkySightsFigures.Pose): void {
  into.du = from.du
  into.dv = from.dv
  into.turn = from.turn
  into.pivot = from.pivot
  into.kx = from.kx
  into.ky = from.ky
  into.flip = from.flip
}

/** Back to Swift's `Pose()`, in place. */
function resetPose(p: SkySightsFigures.Pose): void {
  p.du = 0
  p.dv = 0
  p.turn = 0
  p.pivot = 0
  p.kx = 1
  p.ky = 1
  p.flip = false
}

/** The gold ship's sparkle (faded per draw). */
const SPARKLE = Color.rgb(255, 255, 230)

// Scratch records (Swift's value types), each used by one function only. Written as literals: this
// module reads nothing of `skySightsFigures` while loading.
const placed: Vec2 = { x: 0, y: 0 }
const headMark: Vec2 = { x: 0, y: 0 }
const seatMark: Vec2 = { x: 0, y: 0 }
const sheepMark: Vec2 = { x: 0, y: 0 }
const drawHang: Hang = { top: 0, hold: 0 }
const drawPose: SkySightsFigures.Pose = { du: 0, dv: 0, turn: 0, pivot: 0, kx: 1, ky: 1, flip: false }
const hangLayout: SkySightsFigures.Layout = {
  a: { u: 0, v: 0, k: 1 }, b: { u: 0, v: 0, k: 1 }, hasB: false, bFirst: false, travel: 0, clear: 0, width: 0, top: 0,
  hold: 0,
}
/** `draw`'s brush, made on its first use (it holds the renderer and the art). */
let drawBrush: Brush | null = null
