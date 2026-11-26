// Port of FairyWings/Game/Reading/ClueThings.swift (ClueField)

// The row of clue things she searches (spec 9.1): nine out at once, 430 to 600 apart, the target 4th
// to 6th; things left far behind the wall come round again ahead of her with the next decoy look, so
// she can never lose the right one. The layout is deterministic (seed 0xba11).

import { closed } from '../../engine/core/closedRange'
import { TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Reach from '../../engine/physics/reach'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import * as Effects from '../fx/effects'
import * as PhraseChoice from '../pool/phraseChoice'
import * as SkySight from '../pool/skySight'
import type * as SkySightArt from '../pool/skySightArt'
import * as ThingLook from './thingLook'
import * as ClueThing from './clueThing'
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
  /** The painted toys and the reading pool's other pictures. Null: a toy draws only its shadow and halo
   *  (Swift's shader stand-ins are not ported), a picture SkySights' own way. */
  readonly art: MeadowArt.MeadowArt | null
  readonly sightArt: SkySightArt.SkySightArt | null

  // Private state.
  readonly rng: Rng.Rng
  decoys: SkySight.SkySight[]
  nextDecoy: number
  lastDt: number
}

export function create(
  effects: Effects.Effects | null = null, art: MeadowArt.MeadowArt | null = null,
  sightArt: SkySightArt.SkySightArt | null = null,
): ClueField {
  return {
    things: [], started: false, phrase: null, target: null, targetIndex: 0, effects, art, sightArt,
    rng: Rng.create(Tuning.seed), decoys: [], nextDecoy: 0, lastDt: 1 / 120,
  }
}

/** Lays the field out from `fromX` for `phrase` (spec 9.1): decoy looks (all its near misses)
 *  shuffled; things at x, x + gap, …; the target at index 3 to 5; every other thing the next decoy,
 *  cycling. Event time. */
export function start(field: ClueField, phrase: PhraseChoice.PhraseChoice, fromX: number): void {
  field.phrase = phrase
  Rng.seed(field.rng, Tuning.seed)
  field.decoys = phrase.phrase.decoys.slice()
  for (let i = field.decoys.length - 1; i > 0; i--) {
    const j = Rng.int(field.rng, i + 1)
    const swap = field.decoys[i]
    field.decoys[i] = field.decoys[j]
    field.decoys[j] = swap
  }
  field.nextDecoy = 0
  const span = Tuning.targetIndex.upperBound - Tuning.targetIndex.lowerBound + 1
  field.targetIndex = Tuning.targetIndex.lowerBound + Rng.int(field.rng, span)
  field.things.length = 0
  let px = fromX
  for (let k = 0; k < Tuning.count; k++) {
    if (k > 0) px += nextGap(field)
    const phase = Rng.range(field.rng, 0, TAU)
    const isTarget = k === field.targetIndex
    const thing = ClueThing.create(isTarget ? PhraseChoice.sight(phrase) : takeDecoy(field), px, phase, isTarget)
    if (isTarget) field.target = thing
    field.things.push(thing)
  }
  field.started = true
}

function nextGap(field: ClueField): number {
  return Tuning.gapMin + Rng.int(field.rng, Tuning.gapMax - Tuning.gapMin + 1)
}

/** The fallback look with no near misses and no phrase: a red ball (made on first use). */
let redBall: SkySight.SkySight | null = null

function takeDecoy(field: ClueField): SkySight.SkySight {
  if (field.decoys.length === 0) {
    if (field.phrase !== null) return PhraseChoice.sight(field.phrase)
    redBall ??= SkySight.toy(ThingLook.create('ball', 'red'))
    return redBall
  }
  const look = field.decoys[field.nextDecoy % field.decoys.length]
  field.nextDecoy += 1
  return look
}

/** One step. Things more than 400 units behind the left wall (`wallX`) come round again past the
 *  furthest one, with the next decoy look (the target keeps its own). */
export function update(field: ClueField, dt: number, wallX: number): void {
  if (!field.started) return
  field.lastDt = dt
  const things = field.things
  for (let i = 0; i < things.length; i++) ClueThing.update(things[i], dt)
  for (let i = 0; i < things.length; i++) {
    const thing = things[i]
    if (!thing.isActive || !(thing.homeX < wallX - Tuning.recycleBehind)) continue
    recycle(field, thing)
  }
}

/** Sends `thing` round again past the furthest thing still there. */
function recycle(field: ClueField, thing: ClueThing.ClueThing): void {
  let furthest = -Number.MAX_VALUE
  for (const other of field.things) {
    if (other.state !== 'gone') furthest = Math.max(furthest, other.homeX)
  }
  ClueThing.reset(thing, thing.isTarget ? thing.sight : takeDecoy(field), furthest + nextGap(field), thing.isTarget)
}

/** The nearest active thing in front of her (spec 9.3): from her chest (x, feetY − 160), facing ±1,
 *  220 ahead, 50 behind, 200 + 0.4 × half width vertically. Pass her feet. */
export function inFront(field: ClueField, x: number, y: number, facing: number): ClueThing.ClueThing | null {
  if (!field.started) return null
  const i = Reach.nearestInFront(field.things, x, y - Tuning.chest, facing, Tuning.reach, Tuning.behind, Tuning.height,
    Tuning.heightPerWidth)
  return i === null ? null : field.things[i]
}

// MARK: Interactions (the visual parts; sounds, Twinkle and hurting her are the quest's)

/** The wand bops it: a wobble and a stomp effect at its centre (sound `stomp` 0.6, rate 1.3). */
export function bop(field: ClueField, thing: ClueThing.ClueThing): void {
  if (!thing.isActive) return
  ClueThing.bonk(thing)
  if (field.effects !== null) Effects.stomp(field.effects, thing.x, thing.centreY)
}

/** Caught the wrong one: it shakes "no" and zaps from its near side toward her (feet x). */
export function catchWrong(field: ClueField, thing: ClueThing.ClueThing, playerX: number): void {
  if (!thing.isActive) return
  ClueThing.nope(thing)
  const toward = playerX < thing.x ? -1 : 1
  if (field.effects !== null) Effects.zap(field.effects, thing.x + toward * thing.halfWidth, thing.centreY, toward)
}

/** Caught the right one: it opens, the collect effect plays at it, and every other active thing
 *  vanishes in a poof (sound `collect`). */
export function catchRight(field: ClueField, thing: ClueThing.ClueThing): void {
  if (!thing.isActive) return
  ClueThing.open(thing)
  if (field.effects !== null) Effects.collect(field.effects, thing.x, thing.centreY)
  for (const other of field.things) {
    if (other === thing || !other.isActive) continue
    ClueThing.vanish(other)
    if (field.effects !== null) Effects.poof(field.effects, other.x, other.centreY)
  }
}

/** The opened thing bursts (spec 8.3): it vanishes with the collect effect and an earn burst in
 *  rgb(196, 120, 255) (sound `star`). Returns where (a new Vec2), for the wings to emerge. Event
 *  time. */
export function burst(field: ClueField, thing: ClueThing.ClueThing): Vec2 {
  const p = { x: thing.x, y: thing.centreY }
  ClueThing.vanish(thing)
  if (field.effects !== null) {
    Effects.collect(field.effects, p.x, p.y)
    Effects.earnBurst(field.effects, p.x, p.y, Tuning.burstColor)
  }
  return p
}

/** Draws every thing in the world camera view. */
export function draw(field: ClueField, r: Quads.Quads, alpha = 1): void {
  if (!field.started) return
  const back = (1 - alpha) * field.lastDt
  const things = field.things
  for (let i = 0; i < things.length; i++) ClueThing.draw(things[i], r, back, field.art, field.sightArt)
}
