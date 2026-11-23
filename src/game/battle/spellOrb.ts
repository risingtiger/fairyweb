// Port of FairyWings/Game/Battle/SpellMagic.swift (SpellOrb)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

/**
 * The sparkly white orb of light (screen space): it grows with each letter she gets, runes turning
 * round it and little sparks arcing off it like mini lightning; with the whole word it pulses with
 * lightning (`charge`).
 */
export type SpellOrb = {
  /** Where it is, screen units: write `at.x`/`at.y`, never assign another record. */
  readonly at: Vec2
  /** How full: 0 (no letters yet) … 1 (the whole word). Read only: change it with `set`. */
  level: number
  /** 0 … 1: pulsing with lightning once she has the whole word. */
  charge: number
  /** 0 … 1: how far the storm has swollen it. */
  storm: number
  // + private state (radiusNow, pop, time, fadeIn)
}

export const Tuning = {
  /** Its radius, screen units: with no letters yet, with the whole word, at the height of the storm. */
  smallest: 34,
  largest: 118,
  stormed: 175,
  /** How quickly it swells to a new size (radius units/s), and how far each letter's pop goes. */
  swell: 120,
  pop: 0.3,
  /** Runes round it: the most, how far out (× its radius), how big (× its radius). */
  runes: 8,
  runeOrbit: 1.65,
  runeSize: 0.5,
  /** Arcs of mini lightning: at first, at its fullest, and when it's charged; each lasts this long. */
  arcsLeast: 2,
  arcsMost: 6,
  arcsCharged: 12,
  arcEvery: 0.07,
} as const

export function create(): SpellOrb {
  return notPorted('SpellOrb.create')
}

/** Its radius now. */
export function radius(_o: SpellOrb): number {
  return notPorted('SpellOrb.radius')
}

/** How full it is now (clamped 0 … 1), with a pop. (Swift `set(level:)`.) */
export function set(_o: SpellOrb, _level: number): void {
  return notPorted('SpellOrb.set')
}

/** It burst: small again, for the next word. */
export function spent(_o: SpellOrb): void {
  return notPorted('SpellOrb.spent')
}

export function update(_o: SpellOrb, _dt: number): void {
  return notPorted('SpellOrb.update')
}

/** Screen view. Frame path. */
export function draw(_o: SpellOrb, _r: Quads.Quads, _art: BattleArt.BossThings | null, _alpha: number): void {
  return notPorted('SpellOrb.draw')
}
