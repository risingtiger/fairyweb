// Port of FairyWings/Game/Pool/SkySights+Figures.swift

// The reading pool's pictures made of `Thing`s (`SkySight` kinds `one`, `two`) and of Level 1's toys
// (`toy`): where each thing stands, how it moves (`Motion`), how it's coloured, painted from the
// sky-sights atlas (docs/objects/prompt-pool.md) and drawn from shapes when a frame is missing.
// The Swift file is an `extension SkySights` plus an `extension Motion`; both are this module.
// Everything here is frame path unless it says otherwise: Swift's value-type `Pose`s, `Spot`s,
// `Layout`s and `Brush`es are module-level scratch records here, filled per call.
//
// Not ported: `shapeThing` and its cartoons (`goat`, `boat`, `snail`, `kite`, `popcorn`, `pot`,
// `shark`, `starfish`, `whale`, `snowman`, `bee`, `royal`, `cupcake`, `plate`, `hay`, `turtle`,
// `stone`, `dragon`, `cat`, `dog`, `horse`, `robin`, `worms`, `person`, `food`, `iceCream`, `igloo`,
// `water`, `book`, `rabbit`, `moon`, `truck`, `car`, `cow`, `elephant`, `tiger`, `doll`, `glass`,
// `leaf`, `bird`, `nest`, `branch`), drawn from the renderer's shapes only when a thing's frame is
// missing: stand-ins for art that now exists (every frame the pictures name is in the atlas).
//
// This module and `pool/skySights` import each other (the Swift is one type over two files);
// neither reads the other while loading.

import { fract, sat, smoothstep, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as SkyFrame from '../clouds/skyFrame'
import * as ClueField from '../reading/clueField'
import * as ClueThing from '../reading/clueThing'
import type * as MeadowArt from '../reading/meadowArt'
import type * as ThingColor from '../reading/thingColor'
import type * as ThingLook from '../reading/thingLook'
import * as Figure from './figure'
import type * as Picture from './picture'
import type * as SkySight from './skySight'
import * as SkySightArt from './skySightArt'
import * as SkySights from './skySights'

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
  return { du: 0, dv: 0, turn: 0, pivot: 0, kx: 1, ky: 1, flip: false }
}

/** Where (u, v) of the thing is now, into `out`. */
export function place(pose: Pose, u: number, v: number, out: Vec2): Vec2 {
  const u1 = (pose.flip ? -u : u) * pose.kx
  const v1 = v * pose.ky
  if (pose.turn === 0) {
    out.x = u1 + pose.du
    out.y = v1 + pose.dv
    return out
  }
  const c = Math.cos(pose.turn)
  const s = Math.sin(pose.turn)
  const rv = v1 + pose.pivot
  out.x = u1 * c - rv * s + pose.du
  out.y = u1 * s + rv * c - pose.pivot + pose.dv
  return out
}

/** A part turned `rot` in the thing is turned this much now. */
export function angle(pose: Pose, rot: number): number {
  return (pose.flip ? -rot : rot) + pose.turn
}

// MARK: Sizes

/** How wide and tall each thing is at its normal size (row units, the clouds' walk is ~450):
 *  painted ones as wide as their art at that height. Into `out`. */
export function size(thing: Picture.Thing, out: Vec2): Vec2 {
  switch (thing) {
    case 'fox': return setVec(out, 150, 215)
    case 'rabbit': return setVec(out, 125, 170)
    case 'moon': return setVec(out, 105, 150)
    case 'truck': return setVec(out, 360, 173)
    case 'car': return setVec(out, 300, 138)
    case 'flower': return setVec(out, 226, 310)
    case 'owl': return setVec(out, 235, 250)
    case 'cow': return setVec(out, 340, 210)
    case 'elephant': return setVec(out, 374, 220)
    case 'tiger': return setVec(out, 304, 160)
    case 'doll': return setVec(out, 152, 220)
    case 'box': return setVec(out, 270, 130)
    case 'glass': case 'milk': return setVec(out, 85, 180)
    case 'leaf': return setVec(out, 370, 150)
    case 'bug': return setVec(out, 160, 100)
    case 'bird': return setVec(out, 107, 120)
    case 'nest': return setVec(out, 196, 90)
    case 'branch': return setVec(out, 190, 70)
    case 'frog': return setVec(out, 176, 150)
    case 'duck': return setVec(out, 180, 175)
    case 'pig': return setVec(out, 210, 240)
    case 'sheep': return setVec(out, 210, 150)
    case 'log': return setVec(out, 340, 100)
    case 'tub': return setVec(out, 290, 130)
    case 'dragon': return setVec(out, 194, 210)
    case 'cat': return setVec(out, 176, 190)
    case 'puppy': return setVec(out, 172, 180)
    case 'dogs': return setVec(out, 309, 190)
    case 'horse': return setVec(out, 328, 290)
    case 'robin': return setVec(out, 141, 150)
    case 'worms': return setVec(out, 221, 84)
    case 'girl': return setVec(out, 84, 190)
    case 'sister': return setVec(out, 92, 260)
    case 'boy': return setVec(out, 94, 195)
    case 'brother': return setVec(out, 114, 270)
    case 'woman': return setVec(out, 106, 300)
    case 'daddy': return setVec(out, 120, 320)
    case 'food': return setVec(out, 289, 94)
    case 'iceCream': return setVec(out, 82, 280)
    case 'igloo': return setVec(out, 435, 170)
    case 'water': return setVec(out, 307, 144)
    case 'book': case 'blankBook': return setVec(out, 414, 190)
    case 'goat': return setVec(out, 185, 200)
    case 'boat': return setVec(out, 360, 120)
    case 'snail': return setVec(out, 230, 120)
    case 'kite': return setVec(out, 128, 340)
    case 'popcorn': return setVec(out, 220, 120)
    case 'pot': return setVec(out, 316, 120)
    case 'shark': return setVec(out, 280, 130)
    case 'starfish': return setVec(out, 150, 150)
    case 'whale': return setVec(out, 378, 190)
    case 'snowman': return setVec(out, 134, 280)
    case 'bee': return setVec(out, 99, 90)
    case 'king': return setVec(out, 132, 300)
    case 'queen': return setVec(out, 106, 300)
    case 'cupcake': return setVec(out, 115, 160)
    case 'plate': return setVec(out, 252, 32)
    case 'hay': return setVec(out, 360, 120)
    case 'turtle': return setVec(out, 217, 110)
    case 'stone': return setVec(out, 298, 100)
    case 'rainbow': return setVec(out, 260, 140)
    case 'castle': return setVec(out, 260, 240)
    case 'carrot': return setVec(out, 110, 130)
    case 'butterfly': return setVec(out, 170, 130)
    case 'mushroom': return setVec(out, 240, 180)
    case 'penguin': return setVec(out, 165, 195)
    case 'iceberg': return setVec(out, 340, 140)
    case 'crown': return setVec(out, 180, 125)
    case 'pillow': return setVec(out, 300, 125)
    case 'dolphin': return setVec(out, 260, 140)
    case 'wave': return setVec(out, 320, 140)
    case 'squirrel': return setVec(out, 180, 175)
    case 'acorn': return setVec(out, 95, 110)
    case 'zebra': return setVec(out, 290, 240)
    case 'bridge': return setVec(out, 380, 130)
    case 'campfire': return setVec(out, 180, 175)
    case 'tent': return setVec(out, 310, 220)
    case 'lantern': return setVec(out, 120, 165)
  }
}

/** How far up from its feet something stands on it (row units, normal size). */
export function top(thing: Picture.Thing): number {
  switch (thing) {
    case 'box': return 112
    case 'branch': return 48
    case 'leaf': return 100
    case 'log': return 75
    case 'tub': return 101
    case 'nest': return 58
    case 'boat': return 112
    case 'pot': return 115
    case 'plate': return 31
    case 'hay': return 102
    case 'stone': return 98
    case 'mushroom': return 165
    case 'iceberg': return 115
    case 'pillow': return 100
    case 'bridge': return 105
    case 'wave': return 115
    case 'castle': return 210
    default: return size(thing, topSize).y
  }
}

/** How far a thing's feet sink into what it stands on (row units, normal size): a nest nestles down
 *  onto its branch. */
export function sink(thing: Picture.Thing): number {
  switch (thing) {
    case 'nest': return 30
    case 'water': return 50
    default: return 0
  }
}

/** A second thing that turns round to face the first (they're painted facing right). */
export function facesPartner(thing: Picture.Thing): boolean {
  switch (thing) {
    case 'girl': case 'sister': case 'boy': case 'brother': case 'woman': case 'daddy': case 'horse': case 'queen':
      return true
    default:
      return false
  }
}

/** The widest a picture is drawn (row units): wider ones are shrunk to fit; narrower still when
 *  Level 4 hangs it from a dandypuff. */
export const maxWidth = 470
export const maxStackedWidth = 360

/** A toy's size in a picture, and how high it floats (up in the sky, or sitting on a bench). */
export function toySize(look: ThingLook.ThingLook): number {
  return look.big ? 280 : 210
}

export function toyLift(look: ThingLook.ThingLook): number {
  return (look.high ? 150 : 0) + (look.bench ? 95 : 0)
}

/** How far a toy's hat or chick stands up above it. */
export function toyCap(look: ThingLook.ThingLook): number {
  return look.hat || look.chick ? 0.4 * toySize(look) : 0
}

/** How wide (x) and tall (y) `sight` stands, row units, into `out` (Level 1's field and Level 2's
 *  perches fit it by this). */
export function extent(sight: SkySight.SkySight, out: Vec2): Vec2 {
  const kind = sight.kind
  switch (kind.kind) {
    case 'toy': {
      const look = kind.look
      return setVec(out, toySize(look) * (look.bench ? 1.5 : 1), toySize(look) + toyLift(look) + toyCap(look))
    }
    case 'one':
    case 'two': {
      const l = layout(sight, false, extentLayout)
      return setVec(out, l.width, l.top)
    }
    default:
      return setVec(out, SkySights.width, SkySights.hang(sight, false, extentHang).top)
  }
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
  return {
    a: { u: 0, v: 0, k: 1 }, b: { u: 0, v: 0, k: 1 }, hasB: false, bFirst: false, travel: 0, clear: 0, width: 0, top: 0,
    hold: 0,
  }
}

/** The figures of a `one` or `two` (the Swift tuple `(a:, relation:, b:)`): `relation` null for a
 *  `one`, `b` null for a `one` or a `two` without its partner. The figures are the sight's own,
 *  shared read only. */
export type Figures = { a: Figure.Figure; relation: Picture.Relation | null; b: Figure.Figure | null }

/** A `Figures` to fill (load time). */
export function makeFigures(): Figures {
  return { a: Figure.create('box'), relation: null, b: null }
}

/** The figures of a `one` or `two` into `out`; false (out untouched) for anything else. */
export function figures(sight: SkySight.SkySight, out: Figures): boolean {
  const kind = sight.kind
  if (kind.kind === 'one') {
    out.a = kind.figure
    out.relation = null
    out.b = null
    return true
  }
  if (kind.kind === 'two') {
    out.a = kind.first
    out.relation = kind.relation
    out.b = sight.partner ? kind.second : null
    return true
  }
  return false
}

/** `sight`'s things laid out into `out` (centred, shrunk to `maxWidth`, or `maxStackedWidth` when
 *  stacked); `makeLayout()`'s values for anything but a `one` or `two`. */
export function layout(sight: SkySight.SkySight, stacked: boolean, out: Layout): Layout {
  resetLayout(out)
  if (!figures(sight, layoutFigures)) return out
  const fa = layoutFigures.a
  const rel = layoutFigures.relation
  const fb = layoutFigures.b
  const l = out
  const ka = Figure.scale(fa.size)
  size(fa.thing, sa)
  sa.x *= ka
  sa.y *= ka
  l.a.k = ka
  setVec(sb, 0, 0)
  if (fb !== null && rel !== null) placeSecond(l, fa, rel, fb, ka)
  // Centre it, then shrink it to fit.
  let left = l.a.u - sa.x / 2
  let right = l.a.u + sa.x / 2 + l.travel
  let topY = -l.a.v + sa.y + l.clear
  if (l.hasB) {
    left = Math.min(left, l.b.u - sb.x / 2)
    right = Math.max(right, l.b.u + sb.x / 2)
    topY = Math.max(topY, -l.b.v + sb.y)
  }
  const mid = (left + right) / 2
  l.a.u -= mid
  if (l.hasB) l.b.u -= mid
  const width = right - left
  const fit = Math.min(1, (stacked ? maxStackedWidth : maxWidth) / Math.max(width, 1))
  if (fit < 1) shrink(l, fit)
  l.width = width * fit
  l.top = topY * fit
  const lowest = l.hasB ? (l.b.v >= l.a.v ? sb.y * fit : sa.y * fit) : sa.y * fit
  l.hold = 0.5 * lowest
  return l
}

/** The second thing's spot, and the first's as their relation moves it (`sa` holds the first's
 *  size; fills `sb` with the second's). */
function placeSecond(l: Layout, fa: Figure.Figure, rel: Picture.Relation, fb: Figure.Figure, ka: number): void {
  const kb = Figure.scale(fb.size)
  size(fb.thing, sb)
  sb.x *= kb
  sb.y *= kb
  const b = l.b
  b.u = 0
  b.v = 0
  b.k = kb
  switch (rel) {
    case 'and': {
      const total = sa.x + 40 + sb.x
      l.a.u = -total / 2 + sa.x / 2
      b.u = total / 2 - sb.x / 2
      break
    }
    case 'on':
      b.u = 0
      l.a.v = -top(fb.thing) * kb + sink(fa.thing) * ka
      l.bFirst = true
      break
    case 'with':
      b.u = fb.thing === 'bug' ? 20 * ka : 0
      b.v = -top(fa.thing) * ka + sink(fb.thing) * kb
      break
    case 'in':
      l.a.v = -(top(fb.thing) * kb - 0.45 * sa.y)
      break
    case 'at':
      l.a.u = -sb.x / 2 - 30
      b.u = l.a.u + sa.x / 2 + 40 + sb.x / 2
      b.v = -(0.85 * sa.y + 30)
      break
    case 'to': {
      const gap = 170
      const total = sa.x + gap + sb.x
      l.a.u = -total / 2 + sa.x / 2
      b.u = total / 2 - sb.x / 2
      if (fb.thing === 'moon') b.v = -(0.6 * sa.y + 40)
      l.travel = gap - 30
      break
    }
    case 'over':
      l.a.u = -(sb.x / 2 + sa.x / 2 + 20)
      l.travel = 2 * (sb.x / 2 + sa.x / 2 + 20)
      l.clear = sb.y + 50
      break
    case 'around':
      // A bee flies round the flower's head, not its stem.
      if (fa.thing === 'bee') l.a.v = -0.55 * sb.y
      l.a.u = -(sb.x / 2 + 0.3 * sa.x)
      l.travel = 2 * (sb.x / 2 + 0.3 * sa.x)
      break
  }
  l.hasB = true
}

/** Everything placed scaled by `fit`. */
function shrink(l: Layout, fit: number): void {
  l.a.u *= fit
  l.a.v *= fit
  l.a.k *= fit
  if (l.hasB) {
    l.b.u *= fit
    l.b.v *= fit
    l.b.k *= fit
  }
  l.travel *= fit
  l.clear *= fit
}

function resetLayout(l: Layout): void {
  l.a.u = 0
  l.a.v = 0
  l.a.k = 1
  l.b.u = 0
  l.b.v = 0
  l.b.k = 1
  l.hasB = false
  l.bFirst = false
  l.travel = 0
  l.clear = 0
  l.width = 0
  l.top = 0
  l.hold = 0
}

// MARK: Drawing

/** A `one` or a `two`: the second thing still, the first doing its move, and what the move adds
 *  (rings of a howl, notes of a song, dust of a stomp, speed lines). */
export function drawFigures(
  r: Quads.Quads, sight: SkySight.SkySight, x: number, y: number, s: number, alpha: number, t: number,
  art: SkySightArt.SkySightArt | null, stacked: boolean,
): void {
  if (!figures(sight, drawnFigures)) return
  const fa = drawnFigures.a
  const l = layout(sight, stacked, drawnLayout)
  const height = size(fa.thing, drawnSize).y
  const p = pose(sight.move, t, height, l.travel / Math.max(l.a.k, 0.01), l.clear / Math.max(l.a.k, 0.01), drawnPose)
  const hit = sight.move === 'stomp' ? stompHit(t) : 0
  const bFirst = sight.move === 'around' ? !aroundBehind(t) : l.bFirst
  if (bFirst) drawSecond(r, drawnFigures, l, x, y, s, alpha, t, hit, art)
  drawThing(r, fa, x + l.a.u * s, y + l.a.v * s, s * l.a.k, alpha, t, p, sight.move, art)
  if (!bFirst) drawSecond(r, drawnFigures, l, x, y, s, alpha, t, hit, art)
  // What the move adds: rings of a howl, notes of a song, dust of a stomp, speed lines.
  const headX = x + (l.a.u + p.du * l.a.k) * s
  const headY = y + (l.a.v + p.dv * l.a.k - 0.85 * height * l.a.k) * s
  const k = s * l.a.k
  switch (sight.move) {
    case 'howl': return drawHowl(r, headX, headY, k, alpha, t)
    case 'sing': return drawSong(r, headX, headY, height, k, alpha, t)
    case 'bark': return drawBark(r, headX, headY, size(fa.thing, drawnSize).x, k, alpha, t)
    case 'splash':
      return drawSplash(r, x + l.a.u * s, y + (l.a.v - 0.5 * height * l.a.k) * s, size(fa.thing, drawnSize).x, k, alpha, t)
    case 'stomp':
      if (hit > 0) drawStompDust(r, x + l.a.u * s, y + l.a.v * s, hit, k, alpha)
      return
    case 'zoom': return drawSpeedLines(r, fa, l, p, x, y, s, height, k, alpha, t)
    default:
      return
  }
}

/** Swift's nested `second()`: the second thing, still (turned to face the first where it would),
 *  shaking when the first stomps on it. */
function drawSecond(
  r: Quads.Quads, f: Figures, l: Layout, x: number, y: number, s: number, alpha: number, t: number, hit: number,
  art: SkySightArt.SkySightArt | null,
): void {
  const fb = f.b
  if (fb === null || !l.hasB) return
  const b = l.b
  const still = resetPose(stillPose)
  still.flip = facesPartner(fb.thing) && (f.relation === 'and' || f.relation === 'to')
  if (hit > 0) {
    // The thing stomped on shakes.
    still.du = 6 * hit * Math.sin(60 * t)
    still.ky = 1 - 0.05 * hit
    still.kx = 1 + 0.03 * hit
  }
  drawThing(r, fb, x + b.u * s, y + b.v * s, s * b.k, alpha, t, still, 'still', art)
}

function drawHowl(r: Quads.Quads, headX: number, headY: number, k: number, alpha: number, t: number): void {
  const u = fract(t / 2.4)
  if (!(u > 0.2 && u < 0.75)) return
  for (let i = 0; i < 3; i++) {
    const w = fract((u - 0.2) / 0.55 * 1.5 + i / 3)
    Quads.shape(r, Shape.ring, headX + (40 + 90 * w) * k, headY - (30 + 70 * w) * k, (30 + 60 * w) * k, (30 + 60 * w) * k,
      Color.WHITE, 0.7 * (1 - w) * alpha, Blend.alpha, 0.15)
  }
}

/** Notes as big as half its height, rising and drifting off its beak. */
function drawSong(r: Quads.Quads, headX: number, headY: number, height: number, k: number, alpha: number, t: number): void {
  const n = 0.5 * height * k
  for (let i = 0; i < 3; i++) {
    const w = fract(0.45 * t + i / 3)
    const nx = headX + (0.3 + 0.5 * w) * height * k + 0.1 * n * Math.sin(5 * t + i)
    const ny = headY - (0.1 + 1.0 * w) * height * k
    const a = Math.min(1, 1.6 * Math.sin(Math.PI * w)) * alpha
    Quads.shape(r, Shape.disc, nx, ny, 0.42 * n, 0.34 * n, NOTE, a, Blend.alpha, 0, -0.3)
    Quads.shape(r, Shape.box, nx + 0.18 * n, ny - 0.42 * n, 0.08 * n, 0.84 * n, NOTE, a, Blend.alpha, 1)
    Quads.shape(r, Shape.box, nx + 0.32 * n, ny - 0.78 * n, 0.3 * n, 0.1 * n, NOTE, a, Blend.alpha, 1, 0.4)
  }
}

function drawBark(r: Quads.Quads, headX: number, headY: number, wide: number, k: number, alpha: number, t: number): void {
  const u = fract(t / 0.8)
  if (!(u < 0.6)) return
  for (let i = 0; i < 2; i++) {
    const w = sat(u / 0.6 - 0.25 * i)
    Quads.shape(r, Shape.ring, headX + (0.55 * wide + 50 * w) * k, headY, (24 + 50 * w) * k, (24 + 50 * w) * k,
      Color.WHITE, 0.8 * (1 - w) * alpha, Blend.alpha, 0.15)
  }
}

/** Drops flung out to both sides, falling back past the thing it splashes. */
function drawSplash(r: Quads.Quads, midX: number, midY: number, wide: number, k: number, alpha: number, t: number): void {
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const w = fract(0.8 * t + i / 8)
    const dx = side * (0.25 + 0.04 * i + 0.35 * w) * wide * k
    const dy = (-90 * Math.sin(Math.PI * w) + 110 * w) * k
    Quads.shape(r, Shape.disc, midX + dx, midY + dy, 16 * k, 22 * k, DROP, Math.min(1, 2 * (1 - w)) * alpha)
  }
}

function drawStompDust(r: Quads.Quads, feetX: number, feetY: number, hit: number, k: number, alpha: number): void {
  for (let side = -1; side <= 1; side += 2) {
    Quads.shape(r, Shape.cloud, feetX + side * (90 + 60 * (1 - hit)) * k, feetY - 20 * k, 90 * hit * k, 60 * hit * k, DUST,
      0.8 * hit * alpha, Blend.alpha, 0.55)
  }
}

function drawSpeedLines(
  r: Quads.Quads, fa: Figure.Figure, l: Layout, p: Pose, x: number, y: number, s: number, height: number, k: number,
  alpha: number, t: number,
): void {
  const speed = zoomHeading(t)
  if (!(Math.abs(speed) > 0.35)) return
  const back = speed > 0 ? -1 : 1
  const midX = x + (l.a.u + p.du * l.a.k) * s
  const midY = y + (l.a.v - 0.5 * height) * l.a.k * s
  const sx = size(fa.thing, drawnSize).x
  for (let i = 0; i < 3; i++) {
    const len = sx * (0.4 + 0.15 * i) * k
    Quads.shape(r, Shape.box, midX + back * (0.55 * sx * k + 0.5 * len), midY + (i - 1) * 0.22 * height * k, len,
      0.05 * height * k, Color.WHITE, 0.7 * (Math.abs(speed) - 0.35) / 0.65 * alpha, Blend.alpha, 1)
  }
}

/** One thing with its feet at (x, y) on the screen, `s` per row unit, as `pose` has it, painted from
 *  `art` (null, headless: nothing). The Swift's private `shapeThing` fallback and its cartoons are
 *  stand-ins for art that now exists (every frame is painted) and are not ported. */
export function drawThing(
  r: Quads.Quads, f: Figure.Figure, x: number, y: number, s: number, alpha: number, t: number, pose: Pose,
  move: Picture.Motion, art: SkySightArt.SkySightArt | null,
): void {
  if (art === null) return
  if (thingBrush === null) thingBrush = SkySights.createBrush(r, art, x, y, s, alpha, pose)
  else SkySights.setBrush(thingBrush, r, art, x, y, s, alpha, pose)
  paintThing(thingBrush, f, t, move)
  // NOTE: when a frame is missing `paintThing` is false and Swift draws the thing from shapes
  // (`shapeThing`); not ported (see the header): nothing is drawn.
}

/** The colour a sentence's colour word paints (`ClueThing.toyColor`; a shared constant). */
export function paint(c: ThingColor.ThingColor): Color.Color {
  return ClueThing.toyColor(c)
}

// MARK: Painted things

/** Paints `f` if its frames are there; false (Swift draws it from shapes) if not. `b` is this
 *  module's scratch brush: its pose may be changed (Swift changes its own copy). */
function paintThing(b: SkySights.Brush, f: Figure.Figure, t: number, move: Picture.Motion): boolean {
  const art = b.art
  const h = size(f.thing, paintSize).y
  const tint = f.tint === null ? null : paint(f.tint)
  switch (f.thing) {
    case 'fox': {
      const howl = move === 'howl' ? SkySightArt.frame(art, 'fox-howl') : null
      if (howl !== null) {
        // The painted fox already throws its head back: it hardly needs tipping.
        b.pose.turn *= 0.3
        return put(b, tint, howl, h)
      }
      return put(b, tint, art.fox, h)
    }
    case 'rabbit': {
      const sitting = SkySightArt.frame(art, 'rabbit')
      if (sitting === null) return false
      const leap = move === 'jump' && inAir(t) ? SkySightArt.frame(art, 'rabbit-jump') : null
      if (leap !== null) return put(b, tint, leap, poseHeight(leap, sitting, h))
      return put(b, tint, sitting, h)
    }
    case 'moon': {
      const moon = SkySightArt.frame(art, 'moon')
      if (moon === null) return false
      SkySights.brushPutHeight(b, moon, 0, -0.5 * h, h, 0.06 * Math.sin(0.8 * t))
      return true
    }
    case 'truck': return put(b, tint, SkySightArt.frame(art, 'truck'), h, 'truck-paint')
    case 'car': return put(b, tint, SkySightArt.frame(art, 'car'), h, 'car-paint')
    case 'flower':
      if (f.tint === null || f.tint === 'red') return put(b, tint, art.flowerRed, h, '')
      if (f.tint === 'blue') return put(b, tint, art.flowerBlue, h, '')
      return put(b, tint, SkySightArt.frame(art, 'flower'), h, 'flower-paint')
    case 'owl':
      SkySights.brushPutHeight(b, fract(0.23 * t) > 0.96 ? art.owlBlink : art.owl, 0, 0, h)
      return true
    case 'cow': return put(b, tint, SkySightArt.frame(art, 'cow'), h)
    case 'elephant': {
      const standing = SkySightArt.frame(art, 'elephant')
      if (standing === null) return false
      // The painted stomp lifts its own leg: the whole elephant tips back only a little.
      if (move === 'stomp') b.pose.turn *= 0.4
      const stomp = move === 'stomp' && stompRaised(t) ? SkySightArt.frame(art, 'elephant-stomp') : null
      if (stomp !== null) return put(b, tint, stomp, poseHeight(stomp, standing, h))
      return put(b, tint, standing, h)
    }
    case 'tiger': {
      const cub = f.size === 'small' ? SkySightArt.frame(art, 'tiger-cub') : null
      if (cub !== null) return put(b, tint, cub, h * 1.25)
      return put(b, tint, SkySightArt.frame(art, 'tiger'), h)
    }
    case 'doll': {
      const standing = SkySightArt.frame(art, 'doll')
      if (standing === null) return false
      const dance = move === 'dance' && fract(t / 1.6) < 0.5 ? SkySightArt.frame(art, 'doll-dance') : null
      if (dance !== null) return put(b, tint, dance, poseHeight(dance, standing, h), 'doll-dance-dress')
      return put(b, tint, standing, h, 'doll-dress')
    }
    case 'dragon': return put(b, tint, SkySightArt.frame(art, 'dragon'), h)
    case 'cat': return put(b, tint, SkySightArt.frame(art, 'cat'), h)
    case 'puppy': {
      const happy = SkySightArt.frame(art, 'puppy')
      if (happy === null) return false
      const cold = move === 'shiver' ? SkySightArt.frame(art, 'puppy-cold') : null
      if (cold !== null) return put(b, tint, cold, poseHeight(cold, happy, h))
      return put(b, tint, happy, h)
    }
    case 'dogs': return put(b, tint, SkySightArt.frame(art, 'dogs'), h)
    case 'horse': return put(b, tint, SkySightArt.frame(art, 'horse'), h)
    case 'robin': return put(b, tint, SkySightArt.frame(art, 'robin'), h)
    case 'worms': {
      const worms = SkySightArt.frame(art, 'worms')
      if (worms === null) return false
      SkySights.brushPutHeight(b, worms, 0, 0, h, 0.03 * Math.sin(3 * t))
      return true
    }
    case 'girl': return paintChild(b, tint, 'girl', 'girl-run', h, move)
    case 'boy': return paintChild(b, tint, 'boy', 'boy-run', h, move)
    case 'sister': return put(b, tint, SkySightArt.frame(art, 'big-sister'), h)
    case 'brother': return put(b, tint, SkySightArt.frame(art, 'big-brother'), h)
    case 'woman': return put(b, tint, SkySightArt.frame(art, 'woman'), h)
    case 'daddy': return put(b, tint, SkySightArt.frame(art, 'daddy'), h)
    case 'food': return put(b, tint, SkySightArt.frame(art, 'food'), h)
    case 'iceCream': return put(b, tint, SkySightArt.frame(art, 'ice-cream'), h)
    case 'igloo': return put(b, tint, SkySightArt.frame(art, 'igloo'), h)
    case 'water': return put(b, tint, SkySightArt.frame(art, 'water'), h)
    case 'book': return put(b, tint, SkySightArt.frame(art, 'book'), h)
    case 'blankBook': return put(b, tint, SkySightArt.frame(art, 'book-empty'), h)
    case 'boat': return put(b, tint, SkySightArt.frame(art, 'boat'), h, 'boat-paint')
    case 'kite': return put(b, tint, SkySightArt.frame(art, 'kite'), h, 'kite-paint')
    case 'cupcake': return put(b, tint, SkySightArt.frame(art, 'cupcake'), h, 'cupcake-paint')
    case 'butterfly': return put(b, tint, SkySightArt.frame(art, 'butterfly'), h, 'butterfly-paint')
    case 'pillow': return put(b, tint, SkySightArt.frame(art, 'pillow'), h, 'pillow-paint')
    case 'whale': {
      const whale = SkySightArt.frame(art, 'whale')
      if (whale === null) return false
      const spray = move === 'splash' ? SkySightArt.frame(art, 'whale-spray') : null
      if (spray !== null) return put(b, tint, spray, poseHeight(spray, whale, h))
      return put(b, tint, whale, h)
    }
    case 'goat': case 'snail': case 'popcorn': case 'pot': case 'shark': case 'starfish': case 'snowman': case 'bee': case 'king': case 'queen': case 'plate': case 'hay': case 'turtle': case 'stone':
    case 'rainbow': case 'castle': case 'carrot': case 'mushroom': case 'penguin': case 'iceberg': case 'crown': case 'dolphin': case 'wave': case 'squirrel': case 'acorn': case 'zebra': case 'bridge': case 'campfire': case 'tent': case 'lantern':
      // Swift's `art.frame(f.thing.rawValue)`: each of these is named as its case.
      return put(b, tint, SkySightArt.frame(art, f.thing), h)
    case 'box': return put(b, tint, art.box, h, '')
    case 'glass': return put(b, tint, SkySightArt.frame(art, 'glass'), h)
    case 'milk': return paintMilk(b, tint, h)
    case 'leaf':
      SkySights.brushPut(b, art.leaf, 0, -70, size('leaf', paintSize).x, -0.08 + 0.03 * Math.sin(1.2 * t), tint, 0.5)
      return true
    case 'bug':
      SkySights.brushPutHeight(b, art.ladybug, 0, 0, h)
      return true
    case 'bird': return put(b, tint, SkySightArt.frame(art, 'bird'), h)
    case 'nest': return put(b, tint, SkySightArt.frame(art, 'nest'), h)
    case 'branch': return put(b, tint, SkySightArt.frame(art, 'branch'), h)
    case 'frog': return put(b, tint, art.frog, h)
    case 'duck': return put(b, tint, art.duck, h)
    case 'pig': return put(b, tint, art.pig, h)
    case 'sheep':
      SkySights.brushPut(b, art.sheep, 0, 0, SkySights.Painted.sheepWidth)
      return true
    case 'log': return put(b, tint, art.log, h, '')
    case 'tub': return put(b, tint, art.tub, h, '')
  }
}

/** Swift's nested `put(_:height:layer:lightness:)`: a frame `height` tall, and over it its paint
 *  `layer` in the tint; with no layer named, the whole frame painted the tint; with one named that
 *  isn't painted (or "": none), as it is. False without the frame. */
function put(
  b: SkySights.Brush, tint: Color.Color | null, frame: SkyFrame.SkyFrame | null, height: number, layer: string | null = null,
  lightness = 0.8,
): boolean {
  if (frame === null) return false
  const coat = tint !== null && layer !== null ? SkySightArt.frame(b.art, layer) : null
  if (tint !== null && coat !== null) {
    SkySights.brushPutHeight(b, frame, 0, 0, height)
    // The paint layer is white, shaded: the tint multiplies it (its own lightness is the colour's),
    // and it's cut on its base's canvas, the same height ratio.
    SkySights.brushPutHeight(b, coat, 0, 0, height * coat.span.y / frame.span.y, 0, tint, 1)
    return true
  }
  if (tint !== null && layer === null) {
    SkySights.brushPutHeight(b, frame, 0, 0, height, 0, tint, lightness)
    return true
  }
  SkySights.brushPutHeight(b, frame, 0, 0, height)
  return true
}

/** Swift's nested `pose(_:of:height:)`: a second pose of `base` (delivered on a canvas like its own,
 *  at the same size) drawn to the scale `base` is at `height` tall: a raised trunk or arms make it
 *  taller, not the thing smaller. Its height. */
function poseHeight(frame: SkyFrame.SkyFrame, base: SkyFrame.SkyFrame, height: number): number {
  return height * frame.span.y / base.span.y
}

/** The girl or the boy, standing or (running or zooming) on the run. Swift builds the run frame's
 *  name as `name + "-run"`; here both names are given, so nothing is built per frame. */
function paintChild(
  b: SkySights.Brush, tint: Color.Color | null, name: string, runName: string, h: number, move: Picture.Motion,
): boolean {
  const standing = SkySightArt.frame(b.art, name)
  if (standing === null) return false
  const running = move === 'run' || move === 'zoom' ? SkySightArt.frame(b.art, runName) : null
  if (running !== null) return put(b, tint, running, poseHeight(running, standing, h))
  return put(b, tint, standing, h)
}

/** A glass of milk: the drink (painted the tint, juice when orange) behind the glass. */
function paintMilk(b: SkySights.Brush, tint: Color.Color | null, h: number): boolean {
  const glass = SkySightArt.frame(b.art, 'glass')
  const milk = SkySightArt.frame(b.art, 'milk')
  if (glass === null || milk === null) return false
  if (tint !== null) SkySights.brushPutHeight(b, milk, 0, 0, h * milk.span.y / glass.span.y, 0, tint, 0.85)
  else SkySights.brushPutHeight(b, milk, 0, 0, h * milk.span.y / glass.span.y)
  SkySights.brushPutHeight(b, glass, 0, 0, h)
  return true
}

// MARK: Toys

/** One of Level 1's toys with its feet at (x, y), moving as its look says (up in the sky, on a
 *  bench), painted when `art` is there. */
export function drawToy(
  r: Quads.Quads, look: ThingLook.ThingLook, x: number, y: number, s: number, alpha: number, t: number,
  art: MeadowArt.MeadowArt | null,
): void {
  const toy = toySize(look) * s
  const bench = look.bench ? 95 * s : 0
  const lift = toyLift(look) * s
  let rot = 0.06 * Math.sin(1.3 * t)
  let up = 0
  let sq = 0
  let dx = 0
  let speed = 0
  switch (look.move) {
    case 'still':
      break
    case 'spin':
      rot += t * ClueField.Tuning.spinTurns * TAU
      break
    case 'hop': {
      const u = fract(t / ClueField.Tuning.hopEvery)
      const air = sat((u - 0.06) / 0.88)
      up = 4 * air * (1 - air) * 0.45 * toy
      sq = 0.22 * Math.max(0, 1 - Math.min(u, 1 - u) / 0.06)
      break
    }
    case 'zoom':
      dx = 110 * s * zoomOffset(t)
      speed = 400 * zoomHeading(t)
      break
  }
  if (look.bench) ClueThing.drawBench(r, art, x, y, y - bench, 1.5 * toy, alpha)
  const grow = look.shape === 'star' ? 1.18 : 1
  const w = toy * (1 + sq) * grow
  const h = toy * (1 - sq) * grow
  const cy = y - lift - up - toy / 2 + (toy - h / grow) / 2
  const p = toyPose
  p.cx = x + dx
  p.cy = cy
  p.w = w
  p.h = h
  p.rot = rot
  p.sq = sq
  p.size = toy
  p.opening = 0
  p.t = t
  p.phase = 0
  p.zoomSpeed = speed
  p.alpha = alpha
  ClueThing.drawToy(r, look, p, art)
}

// MARK: Motion (the Swift `extension Motion`)

/** Where a thing doing `motion` is at `t` (seconds), for a thing `height` tall (its own units), into
 *  `out`: `travel` is how far it goes forward (`to`: towards its partner; `over`: across), `clear`
 *  how high it leaps over its partner. (Swift's `travel: 0, clear: 0` defaults sit before `out`, so
 *  they are spelt out.) */
export function pose(motion: Picture.Motion, t: number, height: number, travel: number, clear: number, out: Pose): Pose {
  const p = resetPose(out)
  const h = height
  switch (motion) {
    case 'still':
      break
    case 'hop': {
      const u = fract(t / 0.9)
      const air = sat((u - 0.06) / 0.88)
      p.dv = -4 * air * (1 - air) * 0.4 * h
      const land = Math.max(0, 1 - Math.min(u, 1 - u) / 0.06)
      p.ky = 1 - 0.14 * land
      p.kx = 1 + 0.12 * land
      break
    }
    case 'spin':
      p.turn = t * 0.45 * TAU
      p.pivot = 0.5 * h
      p.dv = -0.08 * h
      break
    case 'zoom':
      p.du = travel > 0 ? 0.5 * travel * (1 + zoomOffset(t)) : 110 * zoomOffset(t)
      p.turn = 0.05 * zoomHeading(t)
      // Going to something, it turns round to come back.
      p.flip = travel > 0 && zoomHeading(t) < -0.05
      break
    case 'wiggle':
      p.turn = 0.12 * Math.sin(3 * t)
      break
    case 'howl': {
      const u = fract(t / 2.4)
      const up = smoothstep(0, 0.2, u) * (1 - smoothstep(0.65, 0.85, u))
      p.turn = -0.3 * up
      p.ky = 1 + 0.06 * up
      break
    }
    case 'jump':
      jumpPose(p, t, h, travel, clear)
      break
    case 'drive': {
      const x = 0.5 - 0.5 * Math.cos(TAU * t / 3.2)
      p.du = (travel > 0 ? travel : 60) * x
      p.dv = -3 * Math.abs(Math.sin(17 * t))
      p.turn = 0.02 * Math.sin(17 * t)
      break
    }
    case 'stomp':
      stompPose(p, t, h)
      break
    case 'dance': {
      p.turn = 0.18 * Math.sin(4 * t)
      p.dv = -12 * Math.abs(Math.sin(4 * t))
      // Every so often a twirl right round.
      const w = fract(t / 3)
      p.kx = w > 0.8 ? Math.cos(TAU * (w - 0.8) / 0.2) : 1
      break
    }
    case 'sing':
      p.turn = 0.05 * Math.sin(2.5 * t)
      p.dv = -4 * Math.abs(Math.sin(5 * t))
      break
    case 'run': {
      const a = TAU * t / 2.4
      p.du = (travel > 0 ? travel : 60) * (0.5 - 0.5 * Math.cos(a))
      p.dv = -0.07 * h * Math.abs(Math.sin(9 * t))
      p.flip = Math.sin(a) < 0
      break
    }
    case 'around': {
      // Going right in front, coming back left behind it, smaller and higher.
      const a = TAU * t / 3.6
      p.du = travel * (0.5 - 0.5 * Math.cos(a))
      p.flip = Math.sin(a) < 0
      const far = Math.max(0, -Math.sin(a))
      p.dv = -0.3 * h * far - 3 * Math.abs(Math.sin(17 * t))
      p.kx = 1 - 0.2 * far
      p.ky = p.kx
      break
    }
    case 'bark': {
      const air = sat(fract(t / 0.8) / 0.3)
      p.dv = -0.1 * h * Math.sin(Math.PI * air)
      break
    }
    case 'shiver':
      p.du = 4 * Math.sin(50 * t)
      p.turn = 0.02 * Math.sin(37 * t)
      break
    case 'splash':
      p.dv = -0.08 * h * Math.abs(Math.sin(4 * t))
      p.ky = 1 + 0.08 * Math.sin(8 * t)
      p.kx = 1 - 0.05 * Math.sin(8 * t)
      break
    case 'look': {
      const u = fract(t / 1.8)
      p.turn = 0.28 * smoothstep(0.1, 0.3, u) * (1 - smoothstep(0.65, 0.85, u))
      break
    }
  }
  return p
}

/** `jump`: across and back over its partner (with `travel`), else straight up and down. */
function jumpPose(p: Pose, t: number, h: number, travel: number, clear: number): void {
  const u = fract(t / 2)
  if (travel > 0) {
    // Across and back, an arc over the partner each way, facing the way it goes.
    const x = 0.5 - 0.5 * Math.cos(TAU * u)
    const arc = Math.sin(Math.PI * sat((x - 0.1) / 0.8))
    p.du = travel * x
    p.dv = -arc * Math.max(clear, 0.5 * h)
    p.flip = u > 0.5
    p.turn = (u > 0.5 ? 1 : -1) * 0.25 * Math.cos(Math.PI * sat((x - 0.1) / 0.8)) * (arc > 0 ? 1 : 0)
    return
  }
  const air = Math.max(0, Math.sin(TAU * t / 1.2))
  p.dv = -air * 0.8 * h
}

/** `stomp`: lifting and tipping back, thumping down, then squashed as it lands. */
function stompPose(p: Pose, t: number, h: number): void {
  const u = fract(t / 1.3)
  if (u < 0.55) {
    const k = smoothstep(0, 0.55, u)
    p.turn = -0.14 * k
    p.dv = -0.06 * h * k
    return
  }
  if (u < 0.62) {
    const k = 1 - (u - 0.55) / 0.07
    p.turn = -0.14 * k
    p.dv = -0.06 * h * k
    return
  }
  const k = 1 - smoothstep(0.62, 0.8, u)
  p.ky = 1 - 0.1 * k
  p.kx = 1 + 0.08 * k
}

/** A zooming thing's offset, −1…1 (fast through the middle, a pause at either end). */
export function zoomOffset(t: number): number {
  const k = 1.6
  return Math.tanh(k * Math.sin(3.4 * t)) / Math.tanh(k)
}

/** Its speed, −1…1 (+: going right). */
export function zoomHeading(t: number): number {
  const k = 1.6
  const c = Math.sin(3.4 * t)
  return Math.cos(3.4 * t) * (1 - Math.tanh(k * c) * Math.tanh(k * c)) * k / Math.tanh(k) / 1.75
}

/** Going `around` something, it's behind it at `t`. */
export function aroundBehind(t: number): boolean {
  return Math.sin(TAU * t / 3.6) < 0
}

/** A jumper is off the ground at `t`. */
export function inAir(t: number): boolean {
  const x = 0.5 - 0.5 * Math.cos(TAU * fract(t / 2))
  return x > 0.12 && x < 0.88
}

/** A stomper has its foot up at `t`. */
export function stompRaised(t: number): boolean {
  return fract(t / 1.3) < 0.56
}

/** How hard the last stomp landed, 1 just as it lands … 0. */
export function stompHit(t: number): number {
  const u = fract(t / 1.3)
  return u >= 0.6 ? Math.max(0, 1 - (u - 0.6) / 0.25) : 0
}

// MARK: Private

/** Back to Swift's `Pose()`, in place. */
function resetPose(p: Pose): Pose {
  p.du = 0
  p.dv = 0
  p.turn = 0
  p.pivot = 0
  p.kx = 1
  p.ky = 1
  p.flip = false
  return p
}

function setVec(out: Vec2, x: number, y: number): Vec2 {
  out.x = x
  out.y = y
  return out
}

/** The music notes' violet, the splash's drops, the stomp's dust (each faded per draw). */
const NOTE = Color.rgb(110, 40, 170)
const DROP = Color.rgb(120, 190, 250)
const DUST = Color.rgb(255, 250, 240)

// Scratch records (Swift's value types), each used by one function only.
const sa: Vec2 = { x: 0, y: 0 }
const sb: Vec2 = { x: 0, y: 0 }
const topSize: Vec2 = { x: 0, y: 0 }
const paintSize: Vec2 = { x: 0, y: 0 }
const drawnSize: Vec2 = { x: 0, y: 0 }
const layoutFigures: Figures = makeFigures()
const drawnFigures: Figures = makeFigures()
const drawnLayout: Layout = makeLayout()
const extentLayout: Layout = makeLayout()
const extentHang: SkySights.Hang = { top: 0, hold: 0 }
const drawnPose: Pose = makePose()
const stillPose: Pose = makePose()
/** `drawThing`'s brush, made on its first use (it holds the renderer and the art). */
let thingBrush: SkySights.Brush | null = null
/** `drawToy`'s pose for `ClueThing.drawToy` (the Swift `ClueThing.Pose(…)` made per call). */
const toyPose: ClueThing.Pose = {
  cx: 0, cy: 0, w: 0, h: 0, rot: 0, sq: 0, size: 0, opening: 0, t: 0, phase: 0, zoomSpeed: 0, alpha: 1,
}
