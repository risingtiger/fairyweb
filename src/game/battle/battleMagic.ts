// Port of FairyWings/Game/Battle/BattleMagic.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Glide from '../clouds/glide'
import * as TwinkleFairy from '../clouds/twinkleFairy'
import type * as Effects from '../fx/effects'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

/**
 * The magic thrown in the dragon fights (docs/level4/DESIGN.md §4): Crystal's zap (purple
 * lightning crackling from her wand tip to the dragon, a dazzling burst of light in its middle),
 * her fizzle (a few sparks when she's too far away), Twinkle's golden star (`magic-star`, bursting
 * with `magic`) and Pip's glowing seed (green, bursting into leaves and sparkles). Shots fly, and
 * `arrivals` says which arrived this step, so the story can make the dragon flinch.
 */
export type BattleMagic = {
  /** In flight. Read only. */
  readonly shots: Shot[]
  readonly bolts: Bolt[]
  readonly bursts: Burst[]
  /** The shots that reached their target this step (their kinds; emptied every step). Read only. */
  readonly arrivals: Kind[]
  // + private state (effects, battle, the magic and star sheets and their frames, time)
}

/** Tunables (world units: the stage's). */
export const Tuning = {
  /** The zap's lightning shows this long, seconds, its zigzag changing this often. */
  boltFor: 0.55,
  crackleEvery: 0.05,
  /** Its thickness (the purple glow round it, its white-hot core) and its jag. */
  boltWidth: 120,
  coreWidth: 26,
  jag: 70,
  /** The burst of light it makes, seconds and size. */
  burstFor: 0.9,
  burstSize: 900,
  /** Twinkle's star and Pip's seed fly this long, the seed arcing this high. */
  starFlight: 0.55,
  seedFlight: 0.8,
  seedArc: 260,
  /** Twinkle's magic is drawn at her scale. */
  magicScale: TwinkleFairy.Tuning.scale * 1.3,
} as const

export type Kind = 'star' | 'seed'

/** A thrown star or seed (a Swift struct). */
export type Shot = {
  kind: Kind
  glide: Glide.Glide
  time: number
}

/** The zap's lightning (a Swift struct). */
export type Bolt = {
  from: Vec2
  to: Vec2
  time: number
  /** Her wand tier's accent (a shared constant). */
  glow: Color.Color
}

/** `Burst.Look`. */
export type BurstLook = 'zap' | 'star' | 'seed' | 'fizzle'

/** A burst of light where magic landed (a Swift struct). */
export type Burst = {
  look: BurstLook
  at: Vec2
  time: number
  glow: Color.Color
  size: number
}

export function create(
  _effects: Effects.Effects, _battle: BattleArt.BattleThings | null, _magic: SpriteSheet.SpriteSheet | null,
  _star: SpriteSheet.SpriteSheet | null,
): BattleMagic {
  return notPorted('BattleMagic.create')
}

/** A shot or a bolt is still showing. */
export function busy(_m: BattleMagic): boolean {
  return notPorted('BattleMagic.busy')
}

/** Crystal's zap hits: lightning from her wand tip to `to`, a dazzling burst there. `glow` is her
 *  wand tier's (a shared constant, kept). Event time. */
export function zap(_m: BattleMagic, _fromX: number, _fromY: number, _toX: number, _toY: number, _glow: Color.Color): void {
  return notPorted('BattleMagic.zap')
}

/** Too far away: a few sparks pop off her wand tip and nothing more. Event time. */
export function fizzle(_m: BattleMagic, _atX: number, _atY: number, _glow: Color.Color): void {
  return notPorted('BattleMagic.fizzle')
}

/** Twinkle throws her golden star from `from` at `to`. Event time. */
export function throwStar(_m: BattleMagic, _fromX: number, _fromY: number, _toX: number, _toY: number): void {
  return notPorted('BattleMagic.throwStar')
}

/** Pip throws his magic seed from `from` at `to`, on an arc. Event time. */
export function throwSeed(_m: BattleMagic, _fromX: number, _fromY: number, _toX: number, _toY: number): void {
  return notPorted('BattleMagic.throwSeed')
}

/** One step: shots fly (arrivals burst), bolts and bursts age and go. Frame path. */
export function update(_m: BattleMagic, _dt: number): void {
  return notPorted('BattleMagic.update')
}

/** Shots, then bolts, then bursts. Frame path. */
export function draw(_m: BattleMagic, _r: Quads.Quads): void {
  return notPorted('BattleMagic.draw')
}

/** A wand's length, world units (a painted one's visible length, the topper about 0.78 along it). */
export function wandLength(_painted: boolean, _size: number): number {
  return notPorted('wandLength')
}

/** Draws Crystal's wand `tier` with its grip at `grip`, pointing `angle` radians (0: right), `size`
 *  times its usual length; `glow` 0 … 1 lights its topper. The painted wand when it's there. Frame path. */
export function drawWand(
  _r: Quads.Quads, _battle: BattleArt.BattleThings | null, _tier: number, _gripX: number, _gripY: number, _angle: number,
  _size: number, _glow: number, _time: number, _alpha = 1,
): void {
  return notPorted('drawWand')
}
