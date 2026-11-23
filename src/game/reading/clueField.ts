// Port of FairyWings/Game/Reading/ClueThings.swift (ClueField)
// SKELETON: signatures only

// The row of clue things she searches (spec 9.1): nine out at once, 430 to 600 apart, the target 4th
// to 6th; things left far behind the wall come round again ahead of her with the next decoy look, so
// she can never lose the right one. The layout is deterministic (seed 0xba11).

import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Effects from '../fx/effects'
import { notPorted } from '../notPorted'
import type * as PhraseChoice from '../pool/phraseChoice'
import type * as SkySightArt from '../pool/skySightArt'
import type * as ClueThing from './clueThing'
import type * as MeadowArt from './meadowArt'

/** Tunables (spec 9.1). */
export const Tuning = {
  /** Across, world units. */
  normalSize: 150,
  bigSize: 220,
  /** A picture (anything but a toy) is at most this tall and this wide, world units. */
  pictureHeight: 250,
  pictureWidth: 360,
  /** Bottom above the grass, world units ("high" ones float well above the others). */
  hover: 30,
  highHover: 400,
  /** No thing's top ever rises higher than this above the grass, world units: the camera at rest
   *  has the middle of the screen 335 above the grass, so they all stay in the lower half, clear of
   *  the sentence. Their bob, ± world units. */
  ceiling: 315,
  bob: 10,
  /** Hop height at most (units; less when the ceiling is near), period (s), and the landing squash
   *  share of the cycle. */
  hopHeight: 130,
  hopEvery: 0.9,
  hopSquash: 0.12,
  /** Spin, turns per second. */
  spinTurns: 0.45,
  /** Zooming: this far either side of where it stands, world units, its to-and-fro going round at
   *  this rate (radians/s). */
  zoomReach: 130,
  zoomRate: 3.4,
  /** One on a bench sits this far above the grass (bottom), world units. */
  benchHover: 95,
  /** Random whole-number gap between neighbours, world units. */
  gapMin: 430,
  gapMax: 600,
  /** Things out at once. */
  count: 9,
  /** The target's index: a random whole number in this range. */
  targetIndex: closed(3, 5),
  /** Shaking "no", seconds; opening, seconds. */
  nopeFor: 0.7,
  openFor: 1.4,
  /** A thing this far behind the left wall is recycled ahead, world units. */
  recycleBehind: 400,
  /** The field's random seed. */
  seed: 0xba11,
  /** Reach check from her chest (spec 4.9): ahead, behind, height, height per half width. */
  reach: 220,
  behind: 50,
  height: 200,
  heightPerWidth: 0.4,
  /** Her chest is this far above her feet, world units. */
  chest: 160,
  /** The burst colour when the right thing bursts (spec 8.3 opening). */
  burstColor: Color.rgb(196, 120, 255),
} as const

export type ClueField = {
  /** The things (always `Tuning.count` of them once started). Read only. */
  readonly things: ClueThing.ClueThing[]
  /** True once `start` has laid the field out. Read only. */
  started: boolean
  /** The phrase the field was laid out for. Read only. */
  phrase: PhraseChoice.PhraseChoice | null
  /** The thing the wings hide in. Read only. */
  target: ClueThing.ClueThing | null
  /** Index of the target in the layout order (3...5). Read only. */
  targetIndex: number
  /** Effects for poofs, stomps, zaps and bursts (optional, so tests can run without). */
  readonly effects: Effects.Effects | null
  /** The painted toys and the reading pool's other pictures (null: drawn from shader shapes). */
  readonly art: MeadowArt.MeadowArt | null
  readonly sightArt: SkySightArt.SkySightArt | null
  // + private state (rng, the shuffled decoys, nextDecoy, lastDt)
}

export function create(
  _effects: Effects.Effects | null = null, _art: MeadowArt.MeadowArt | null = null, _sightArt: SkySightArt.SkySightArt | null = null,
): ClueField {
  return notPorted('ClueField.create')
}

/** Lays the field out from `fromX` for `phrase` (spec 9.1): decoy looks (all its near misses)
 *  shuffled; things at x, x + gap, …; the target at index 3 to 5; every other thing the next decoy,
 *  cycling. Event time. */
export function start(_field: ClueField, _phrase: PhraseChoice.PhraseChoice, _fromX: number): void {
  return notPorted('ClueField.start')
}

/** One step. Things more than 400 units behind the left wall (`wallX`) come round again past the
 *  furthest one, with the next decoy look (the target keeps its own). */
export function update(_field: ClueField, _dt: number, _wallX: number): void {
  return notPorted('ClueField.update')
}

/** The nearest active thing in front of her (spec 9.3): from her chest (x, feetY − 160), facing ±1,
 *  220 ahead, 50 behind, 200 + 0.4 × half width vertically. Pass her feet. */
export function inFront(_field: ClueField, _x: number, _y: number, _facing: number): ClueThing.ClueThing | null {
  return notPorted('ClueField.inFront')
}

// MARK: Interactions (the visual parts; sounds, Twinkle and hurting her are the quest's)

/** The wand bops it: a wobble and a stomp effect at its centre (sound `stomp` 0.6, rate 1.3). */
export function bop(_field: ClueField, _thing: ClueThing.ClueThing): void {
  return notPorted('ClueField.bop')
}

/** Caught the wrong one: it shakes "no" and zaps from its near side toward her (feet x). */
export function catchWrong(_field: ClueField, _thing: ClueThing.ClueThing, _playerX: number): void {
  return notPorted('ClueField.catchWrong')
}

/** Caught the right one: it opens, the collect effect plays at it, and every other active thing
 *  vanishes in a poof (sound `collect`). */
export function catchRight(_field: ClueField, _thing: ClueThing.ClueThing): void {
  return notPorted('ClueField.catchRight')
}

/** The opened thing bursts (spec 8.3): it vanishes with the collect effect and an earn burst in
 *  rgb(196, 120, 255) (sound `star`). Returns where (a new Vec2), for the wings to emerge. Event
 *  time. */
export function burst(_field: ClueField, _thing: ClueThing.ClueThing): Vec2 {
  return notPorted('ClueField.burst')
}

/** Draws every thing in the world camera view. */
export function draw(_field: ClueField, _r: Quads.Quads, _alpha = 1): void {
  return notPorted('ClueField.draw')
}
