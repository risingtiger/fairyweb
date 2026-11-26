// Port of FairyWings/Game/Clouds/SkyCritters.swift
// Also the file's `Collection.randomElement(using:)` extension, as `randomElement`.
import { closed } from '../../engine/core/closedRange'
import { approach, clamp, f32, f32Add, f32Sub, fract, lerp, sat, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import * as CloudsArt from './cloudsArt'
import * as CloudCourse from './cloudCourse'
import * as SkyAtlas from './skyAtlas'
import * as SkyFrame from './skyFrame'
import * as SkyFrameView from './skyFrameView'
import * as SkyScenery from './skyScenery'
import type * as SteppingCloud from './steppingCloud'

/** The kinds, in the atlas's naming (`<name>-1`: wings up/open, `<name>-2`: down/folded). */
export type Kind = {
  name: string
  /** Row units per atlas pixel. */
  scale: number
  /** Wing beats per second. */
  flapRate: number
  /** Flies this fast along its arc, units/s. */
  speed: number
  /** Can sit on a cloud (wings folded). */
  rests: boolean
  /** Flutters up and down this much as it goes (butterflies), units. */
  flutter: number
}

const kinds: readonly Kind[] = [
  { name: 'bird-red', scale: 0.32, flapRate: 6, speed: 470, rests: false, flutter: 20 },
  { name: 'butterfly-blue', scale: 0.22, flapRate: 7, speed: 290, rests: true, flutter: 60 },
  { name: 'bird-yellow', scale: 0.3, flapRate: 6.5, speed: 500, rests: false, flutter: 20 },
  { name: 'moth-green', scale: 0.24, flapRate: 5, speed: 260, rests: true, flutter: 50 },
  { name: 'bird-lilac', scale: 0.32, flapRate: 5.5, speed: 450, rests: false, flutter: 20 },
  { name: 'butterfly-purple', scale: 0.22, flapRate: 7, speed: 290, rests: true, flutter: 60 },
  { name: 'ladybug-fly', scale: 0.17, flapRate: 13, speed: 300, rests: false, flutter: 30 },
  { name: 'moth-peach', scale: 0.22, flapRate: 5, speed: 260, rests: true, flutter: 50 },
]

/** Tunables. */
export const Tuning = {
  kinds,
  /** How many there are (at most this many in the sky at once). */
  count: 4,
  /** Out of sight this long between arcs, seconds (the first ones come in staggered). */
  away: closed(3, 9),
  firstIn: 2.5,
  /** An arc is flown this far ahead of the camera, rows. */
  depth: closed(1.6, 4.2),
  /**
   * It starts and ends this far off the side of the screen, and its two bends sit between these
   * heights (screen units; −540 is the top edge, so some go up off the top).
   */
  offside: 160,
  ends: closed(-360, 240),
  bends: closed(-820, 160),
  /** The chance a resting kind sits on a cloud ahead instead (that many clouds ahead). */
  restChance: 0.3,
  restAhead: closed(2, 4),
  /** When she lands on its cloud, a resting one takes off if she's this close. */
  scareWithin: 330,
  /** It fades in and out at this rate (per second); an arc ends early this near the camera. */
  fadeRate: 1.5,
  nearest: 0.4,
  seed: 919,
} as const

export type Mode = 'away' | 'arc' | 'rest'

/** One critter (a Swift struct kept in an array: updated in place). */
export type Critter = {
  kind: number
  depth: number
  x: number
  y: number
  prevX: number
  prevY: number
  vx: number
  vy: number
  phase: number
  flap: number
  facing: number
  mode: Mode
  modeTime: number
  /** Away: seconds until the next arc. Arc: its four control points (row units) and length. */
  wait: number
  p0: Vec2
  p1: Vec2
  p2: Vec2
  p3: Vec2
  arcFor: number
  /** How much it shows (fading in and out). */
  shown: number
  /** The cloud it sits on (resting; −1: none). */
  cloud: number
}

/**
 * The life of the cloud level (docs/level3/DESIGN.md §6): just a few little birds, butterflies,
 * moths and ladybugs. Each flies one long, sweeping arc right across the view at some depth ahead
 * of the camera — in from off one side, often up off the top and back down again, out the other
 * side — then stays out of sight a while before the next. Now and then a butterfly or moth sits on
 * a stepping cloud ahead with its wings folded, and takes off in an arc when she lands there.
 * While the sounds fly (`calm`) they fade away and stay out of the way.
 */
export type SkyCritters = {
  readonly atlas: SkyAtlas.SkyAtlas | null
  /** Read only. */
  critters: Critter[]
  /** Indices into `critters`, deepest first (sorted each step, no allocation). Read only. */
  order: number[]
  /** The sounds are flying: everyone fades away and no new arcs start. Starts false. */
  calm: boolean
  /** Frames per kind: up/open, down/folded (null: the atlas lacks them). */
  frames: (readonly [SkyFrame.SkyFrame, SkyFrame.SkyFrame] | null)[]
  rng: Rng.Rng
  course: CloudCourse.CloudCourse
  nextKind: number
  calmFade: number
}

/** Swift's `TAU` (`2 * Float.pi`; Swift's `Float.pi` is rounded down, so this is 6.283185, not `f32(2π)`). */
const FLOAT_TAU = 6.2831850051879883

/** Swift's `rng.range(a, b)` in `Float`. */
function range32(rng: Rng.Rng, a: number, b: number): number {
  return f32(a + f32(f32(b - a) * Rng.next(rng)))
}

/** Swift's `approach` in `Float`, at `rate` per second over `dt` (a ramp whose ends change things). */
function approach32(v: number, target: number, rate: number, dt: number): number {
  const m = f32(f32(rate) * f32(dt))
  if (v < target) return Math.min(f32(v + m), target)
  return Math.max(f32(v - m), target)
}

function createCritter(): Critter {
  return {
    kind: 0, depth: 0, x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, phase: 0, flap: 0, facing: 1, mode: 'away',
    modeTime: 0, wait: 0, p0: { x: 0, y: 0 }, p1: { x: 0, y: 0 }, p2: { x: 0, y: 0 }, p3: { x: 0, y: 0 }, arcFor: 1,
    shown: 0, cloud: -1,
  }
}

/** Load time. */
export function create(atlas: SkyAtlas.SkyAtlas | null, course: CloudCourse.CloudCourse, cameraDepth: number): SkyCritters {
  const frames = Tuning.kinds.map((k) => {
    if (atlas === null) return null
    const up = SkyAtlas.frame(atlas, `${k.name}-1`)
    const down = SkyAtlas.frame(atlas, `${k.name}-2`)
    return up === null || down === null ? null : ([up, down] as const)
  })
  const c: SkyCritters = {
    atlas, critters: [], order: [], calm: false, frames, rng: Rng.create(Tuning.seed), course, nextKind: 0, calmFade: 0,
  }
  for (let i = 0; i < Tuning.count; i++) {
    const k = createCritter()
    k.kind = i % Tuning.kinds.length
    k.depth = cameraDepth + Tuning.depth.upperBound
    k.wait = f32(f32(0.5 + f32(Tuning.firstIn * i)) + range32(c.rng, 0, 1.5))
    k.phase = range32(c.rng, 0, FLOAT_TAU)
    k.flap = Rng.next(c.rng)
    c.critters.push(k)
    c.order.push(i)
  }
  c.nextKind = Tuning.count % Tuning.kinds.length
  return c
}

// MARK: What she does

/** She landed on `cloud` at x: critters sitting near her there take off. */
export function herLanding(c: SkyCritters, cloud: SteppingCloud.SteppingCloud, px: number, sky: SkyFrameView.SkyFrameView): void {
  for (let i = 0; i < c.critters.length; i++) {
    const k = c.critters[i]
    if (k.mode === 'rest' && k.cloud === cloud.index && Math.abs(k.x - px) < Tuning.scareWithin) {
      k.facing = k.x >= px ? 1 : -1
      startArc(c, k, sky, k.x, k.y, k.facing)
    }
  }
}

// MARK: Step

const bez = { x: 0, y: 0 }

/** One step: arcs flown, the ones out of sight come back in. */
export function update(c: SkyCritters, dt: number, sky: SkyFrameView.SkyFrameView): void {
  c.calmFade = approach(c.calmFade, c.calm ? 1 : 0, Tuning.fadeRate * dt)
  for (let i = 0; i < c.critters.length; i++) stepCritter(c, c.critters[i], dt, sky)
  // Deepest first (insertion sort: few and nearly sorted).
  const order = c.order
  for (let i = 1; i < order.length; i++) {
    const k = order[i]
    const d = c.critters[k].depth
    let j = i - 1
    while (j >= 0 && c.critters[order[j]].depth < d) {
      order[j + 1] = order[j]
      j -= 1
    }
    order[j + 1] = k
  }
}

function stepCritter(c: SkyCritters, k: Critter, dt: number, sky: SkyFrameView.SkyFrameView): void {
  const kind = Tuning.kinds[k.kind]
  k.prevX = k.x
  k.prevY = k.y
  k.modeTime = f32Add(k.modeTime, dt)
  k.phase += dt
  if (k.mode === 'away') {
    k.shown = 0
    k.wait = f32Sub(k.wait, dt)
    if (k.wait <= 0 && !c.calm) comeBack(c, k, sky)
  } else if (k.mode === 'rest') {
    // Wings folded, a flutter now and then; gone once the camera reaches its cloud.
    k.flap = fract(k.flap + (Math.sin(0.7 * k.phase) > 0.85 ? kind.flapRate : 0.4) * dt)
    k.shown = approach32(k.shown, 1, Tuning.fadeRate, dt)
    if (k.depth - sky.depth < Tuning.nearest + 0.2) goAway(c, k)
  } else {
    const u = sat(k.modeTime / k.arcFor)
    bezier(k.p0, k.p1, k.p2, k.p3, u, bez)
    k.x = bez.x
    k.y = bez.y + kind.flutter * Math.sin(4.5 * k.phase) * Math.sin(Math.PI * u)
    k.flap = fract(k.flap + kind.flapRate * dt)
    k.shown = approach32(k.shown, k.depth - sky.depth < Tuning.nearest ? 0 : 1, Tuning.fadeRate, dt)
    if (u >= 1 || (k.shown <= 0 && k.modeTime > 1)) goAway(c, k)
  }
  if (dt > 0 && k.mode !== 'away') {
    k.vx = (k.x - k.prevX) / dt
    k.vy = (k.y - k.prevY) / dt
    if (Math.abs(k.vx) > 8) k.facing = k.vx > 0 ? 1 : -1
  }
}

/** Out of sight for a while. */
function goAway(c: SkyCritters, k: Critter): void {
  k.mode = 'away'
  k.modeTime = 0
  k.shown = 0
  k.cloud = -1
  k.wait = range32(c.rng, Tuning.away.lowerBound, Tuning.away.upperBound)
}

const start = { x: 0, y: 0 }

/** Back in, as the next kind: sitting on a cloud ahead, or flying an arc across the view. */
function comeBack(c: SkyCritters, k: Critter, sky: SkyFrameView.SkyFrameView): void {
  k.kind = c.nextKind
  c.nextKind = (c.nextKind + 1) % Tuning.kinds.length
  const kind = Tuning.kinds[k.kind]
  const rng = c.rng
  k.phase = range32(rng, 0, FLOAT_TAU)
  k.flap = Rng.next(rng)
  const ahead = Math.ceil(sky.depth) + Rng.int(rng, Tuning.restAhead.upperBound - Tuning.restAhead.lowerBound + 1)
    + Tuning.restAhead.lowerBound
  if (kind.rests && Rng.chance(rng, f32(Tuning.restChance))) {
    const cloud = CloudCourse.first(c.course, ahead)
    if (cloud !== null) {
      k.mode = 'rest'
      k.modeTime = 0
      k.cloud = cloud.index
      k.depth = cloud.row
      k.x = cloud.x + f32(f32(Rng.next(rng) * 2 - 1) * f32(cloud.halfWalk * f32(0.8)))
      k.y = cloud.y - cloud.standIn * 0.5
      k.prevX = k.x
      k.prevY = k.y
      k.facing = Rng.sign(rng)
      return
    }
  }
  k.depth = sky.depth + range32(rng, f32(Tuning.depth.lowerBound), f32(Tuning.depth.upperBound))
  const side = Rng.sign(rng)
  const edge = sky.screenWidth / 2 + Tuning.offside
  SkyFrameView.row(sky, side * edge, range32(rng, Tuning.ends.lowerBound, Tuning.ends.upperBound), k.depth, start)
  startArc(c, k, sky, start.x, start.y, -side)
  k.prevX = k.x
  k.prevY = k.y
}

const s0 = { x: 0, y: 0 }

/**
 * An arc from (fromX, fromY) (row units, at its depth) right across the view toward `side` (−1
 * left, +1 right) and off it, bending up (maybe off the top) and down on the way.
 */
function startArc(c: SkyCritters, k: Critter, sky: SkyFrameView.SkyFrameView, fromX: number, fromY: number, side: number): void {
  const rng = c.rng
  const edge = sky.screenWidth / 2 + Tuning.offside
  SkyFrameView.screen(sky, fromX, fromY, k.depth, s0)
  const endX = side * edge
  const endY = range32(rng, Tuning.ends.lowerBound, Tuning.ends.upperBound)
  const b1x = lerp(s0.x, endX, range32(rng, f32(0.2), f32(0.45)))
  const b1y = range32(rng, Tuning.bends.lowerBound, Tuning.bends.upperBound)
  const b2x = lerp(s0.x, endX, range32(rng, f32(0.55), f32(0.8)))
  const b2y = range32(rng, Tuning.bends.lowerBound, Tuning.bends.upperBound)
  k.p0.x = fromX
  k.p0.y = fromY
  SkyFrameView.row(sky, b1x, b1y, k.depth, k.p1)
  SkyFrameView.row(sky, b2x, b2y, k.depth, k.p2)
  SkyFrameView.row(sky, endX, endY, k.depth, k.p3)
  const length = distance(k.p0, k.p1) + distance(k.p1, k.p2) + distance(k.p2, k.p3)
  k.arcFor = f32(Math.max(2, (0.85 * length) / Tuning.kinds[k.kind].speed))
  k.mode = 'arc'
  k.modeTime = 0
  k.cloud = -1
  k.x = fromX
  k.y = fromY
}

function bezier(a: Vec2, b: Vec2, c: Vec2, d: Vec2, u: number, out: Vec2): Vec2 {
  const v = 1 - u
  const ka = v * v * v
  const kb = 3 * v * v * u
  const kc = 3 * v * u * u
  const kd = u * u * u
  out.x = a.x * ka + b.x * kb + c.x * kc + d.x * kd
  out.y = a.y * ka + b.y * kb + c.y * kc + d.y * kd
  return out
}

function distance(a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  return Math.sqrt(dx * dx + dy * dy)
}

// MARK: Drawing

const flipped = SkyFrame.create(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
const at = { x: 0, y: 0 }

/** Critter `i` (screen view). Frame path. */
export function draw(c: SkyCritters, r: Quads.Quads, i: number, view: SkyFrameView.SkyFrameView, alpha: number): void {
  const atlas = c.atlas
  if (atlas === null) return
  const k = c.critters[i]
  const pair = c.frames[k.kind]
  if (k.mode === 'away' || pair === null) return
  const delta = k.depth - view.depth
  const show = SkyScenery.presence(delta) * k.shown * (1 - c.calmFade)
  if (!(show > 0.01)) return
  const kind = Tuning.kinds[k.kind]
  // Resting: wings folded, opening only in the odd flutter.
  const up = k.mode === 'rest' ? Math.sin(0.7 * k.phase) > 0.85 && k.flap < 0.5 : k.flap < 0.5
  let f = up ? pair[0] : pair[1]
  if (k.facing < 0) f = SkyFrame.mirrored(f, flipped)
  const s = SkyFrameView.scale(view, k.depth)
  const bob = k.mode === 'rest' ? 0 : 6 * Math.sin(TAU * k.flap)
  SkyFrameView.screen(view, lerp(k.prevX, k.x, alpha), lerp(k.prevY, k.y, alpha) + bob, k.depth, at)
  const tilt = k.mode === 'rest' ? 0 : clamp(k.vy * 0.0012, -0.35, 0.35) * k.facing
  CloudsArt.skyFrame(r, atlas.texture, f, at.x, at.y, kind.scale * s, Color.WHITE, show, 0, tilt, SkyScenery.haze(delta))
}

/** A random element of `items` from `rng` (deterministic, unlike the system generator); null when empty. */
export function randomElement<T>(items: readonly T[], rng: Rng.Rng): T | null {
  if (items.length === 0) return null
  return items[Rng.int(rng, items.length)]
}
