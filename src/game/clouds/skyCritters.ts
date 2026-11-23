// Port of FairyWings/Game/Clouds/SkyCritters.swift
// SKELETON: signatures only
// Also the file's `Collection.randomElement(using:)` extension, as `randomElement`.
import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Rng from '../../engine/core/rng'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as CloudCourse from './cloudCourse'
import type * as SkyAtlas from './skyAtlas'
import type * as SkyFrameView from './skyFrameView'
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
  // + private state (frames per kind, rng, course, nextKind, calmFade)
}

/** Load time. */
export function create(_atlas: SkyAtlas.SkyAtlas | null, _course: CloudCourse.CloudCourse, _cameraDepth: number): SkyCritters {
  return notPorted('SkyCritters.create')
}

/** She landed on `cloud` at x: critters sitting near her there take off. */
export function herLanding(_c: SkyCritters, _cloud: SteppingCloud.SteppingCloud, _px: number, _sky: SkyFrameView.SkyFrameView): void {
  return notPorted('SkyCritters.herLanding')
}

/** One step: arcs flown, the ones out of sight come back in. */
export function update(_c: SkyCritters, _dt: number, _sky: SkyFrameView.SkyFrameView): void {
  return notPorted('SkyCritters.update')
}

/** Critter `i` (screen view). Frame path. */
export function draw(_c: SkyCritters, _r: Quads.Quads, _i: number, _view: SkyFrameView.SkyFrameView, _alpha: number): void {
  return notPorted('SkyCritters.draw')
}

/** A random element of `items` from `rng` (deterministic, unlike the system generator); null when empty. */
export function randomElement<T>(_items: readonly T[], _rng: Rng.Rng): T | null {
  return notPorted('SkyCritters.randomElement')
}
