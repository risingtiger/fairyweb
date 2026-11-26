// Port of FairyWings/Game/Battle/SpellMagic.swift (SpellOrb)
import { approach, f32, f32Add, fract, lerp, sat, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as BattleArt from './battleArt'
import * as RuneGlyphs from './runeGlyphs'
import * as SpellMagic from './spellMagic'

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
  // Private state.
  radiusNow: number
  pop: number
  time: number
  /** Spent: it has burst (it fades back in small for the next word). */
  fadeIn: number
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
  return { at: { x: 0, y: 0 }, level: 0, charge: 0, storm: 0, radiusNow: Tuning.smallest, pop: 0, time: 0, fadeIn: 1 }
}

function wanted(o: SpellOrb): number {
  return lerp(lerp(Tuning.smallest, Tuning.largest, o.level), Tuning.stormed, o.storm)
}

/** Its radius now. */
export function radius(o: SpellOrb): number {
  return o.radiusNow * (1 + Tuning.pop * o.pop + 0.05 * Math.sin(5 * o.time) + 0.1 * o.charge * Math.sin(14 * o.time))
}

/** How full it is now (clamped 0 … 1), with a pop. (Swift `set(level:)`.) */
export function set(o: SpellOrb, level: number): void {
  o.level = sat(level)
  o.pop = 1
}

/** It burst: small again, for the next word. */
export function spent(o: SpellOrb): void {
  o.level = 0
  o.charge = 0
  o.storm = 0
  o.radiusNow = Tuning.smallest
  o.fadeIn = 0
}

export function update(o: SpellOrb, dt: number): void {
  o.time = f32Add(o.time, dt)
  o.pop = Math.max(0, o.pop - 2.6 * dt)
  o.fadeIn = Math.min(1, f32(o.fadeIn + f32(f32(0.8) * f32(dt))))
  o.radiusNow = approach(o.radiusNow, wanted(o), Tuning.swell * dt)
}

const HALO = Color.rgb(190, 150, 255)
const BODY = Color.rgb(250, 244, 255)
const RIM = Color.rgb(220, 200, 255)
const GOLD = Color.rgb(255, 225, 150)
const PULSE = Color.rgb(230, 210, 255)

/** Screen view. Frame path. */
export function draw(o: SpellOrb, r: Quads.Quads, art: BattleArt.BossThings | null, alpha: number): void {
  const a = f32(alpha * o.fadeIn)
  if (!(a > f32(0.01))) return
  const R = radius(o)
  const t = o.time
  const shimmer = 0.85 + 0.15 * Math.sin(9 * t)
  // The halo round it, and the soft violet behind.
  Quads.shape(r, Shape.glow, o.at.x, o.at.y, R * 6, R * 6, HALO, 0.55 * a, Blend.additive, 0.3)
  Quads.shape(r, Shape.glow, o.at.x, o.at.y, R * 3.4, R * 3.4, Color.WHITE, 0.75 * a * shimmer, Blend.additive, 0.4)
  if (art !== null && art.orbs.length > 0) {
    CloudsArt.atlasPart(r, art.texture, art.orbs[Math.trunc(f32(t * 8)) % art.orbs.length], o.at.x, o.at.y, 2.4 * R, null,
      0.5 * t, Color.WHITE, a)
  } else {
    Quads.shape(r, Shape.disc, o.at.x, o.at.y, R * 2, R * 2, BODY, a, Blend.alpha, 0.75)
    // Slow swirls of pale violet inside it.
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * TAU + 1.3 * t
      Quads.shape(r, Shape.glow, o.at.x + Math.cos(ang) * R * 0.42, o.at.y + Math.sin(ang) * R * 0.42, R * 1.15, R * 0.6, HALO,
        0.6 * a, Blend.alpha, 0.3, ang + 1.1)
    }
    Quads.shape(r, Shape.ring, o.at.x, o.at.y, R * 2.2, R * 2.2, RIM, 0.85 * a, Blend.alpha, 0.06)
  }
  // Sparkles twinkling on it.
  for (let i = 0; i < 10; i++) {
    const ang = 2.4 * i + 0.6 * t
    const d = R * (0.3 + 0.75 * fract(0.37 * i))
    const tw = 0.5 + 0.5 * Math.sin(7 * t + 2.1 * i)
    const s = (24 + 0.45 * R) * tw
    Quads.shape(r, Shape.sparkle, o.at.x + Math.cos(ang) * d, o.at.y + Math.sin(ang) * d, s, s, i % 2 === 0 ? Color.WHITE : GOLD, a,
      Blend.alpha, 0, 1.5 * t + i)
  }
  drawRunes(o, r, art, R, a)
  drawArcs(o, r, R, a)
  if (!(o.charge > f32(0.01))) return
  // Pulses going out of it.
  for (let k = 0; k < 3; k++) {
    const u = fract(1.6 * t + k / 3)
    const w = R * (2 + 3.5 * u)
    Quads.shape(r, Shape.ring, o.at.x, o.at.y, w, w, PULSE, o.charge * a * (1 - u), Blend.additive, 0.05)
  }
}

const RUNE = Color.rgb(200, 170, 255)

function drawRunes(o: SpellOrb, r: Quads.Quads, art: BattleArt.BossThings | null, R: number, alpha: number): void {
  // One more rune with each bit of the word, from two at the start.
  const n = 2 + Math.trunc(f32((Tuning.runes - 2) * Math.max(o.level, o.charge)))
  const size = Math.max(38, Tuning.runeSize * R)
  const orbit = R * Tuning.runeOrbit + 16
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + 0.8 * o.time
    const tw = 0.75 + 0.25 * Math.sin(3 * o.time + i)
    RuneGlyphs.draw(r, art, i * 5, o.at.x + Math.cos(ang) * orbit, o.at.y + Math.sin(ang) * orbit, size, ang + Math.PI / 2, RUNE,
      alpha * tw)
  }
}

const rng = Rng.create(0)
const ARC = Color.rgb(190, 150, 255)

function drawArcs(o: SpellOrb, r: Quads.Quads, R: number, alpha: number): void {
  const charged = o.charge > f32(0.01)
  const n = charged ? Tuning.arcsCharged : Tuning.arcsLeast + Math.trunc(f32((Tuning.arcsMost - Tuning.arcsLeast) * o.level))
  const tick = Math.trunc(f32(o.time / f32(Tuning.arcEvery)))
  for (let i = 0; i < n; i++) {
    Rng.seed(rng, Math.imul(tick, 131) + Math.imul(i, 977) + 17)
    const ang = Rng.range(rng, 0, TAU)
    const reach = R * Rng.range(rng, 1.5, 2.3 + 1.6 * o.charge)
    const fromX = o.at.x + Math.cos(ang) * R * 0.9
    const fromY = o.at.y + Math.sin(ang) * R * 0.9
    const bend = ang + Rng.spread(rng, 0.5)
    const toX = o.at.x + Math.cos(bend) * reach
    const toY = o.at.y + Math.sin(bend) * reach
    SpellMagic.drawLightning(r, fromX, fromY, toX, toY, 22 + 16 * o.charge, 3 + 2 * o.charge, 20 + 40 * o.charge, 4, tick + i, ARC,
      alpha * (0.7 + 0.3 * o.charge))
  }
}
