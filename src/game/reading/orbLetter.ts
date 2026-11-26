// Port of FairyWings/Game/Reading/OrbLetter.swift

// (`OrbGlyphs`, the file's other type with methods, is its own module, `reading/orbGlyphs.ts`.)

import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Swarm from '../../engine/fx/swarm'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as StrokeFont from '../../engine/text/strokeFont'
import * as OrbGlyphs from './orbGlyphs'

/** Where one glyph's orbs sit (spec 7.3, lightened): the stroke font's points plus a few neighbours
 *  beside them so strokes look full rather than beaded. Built once per glyph and cached
 *  (`OrbGlyphs.layout`); shared, read only.
 *
 *  The old game sampled points every 0.07 letter heights and added a neighbour beside 55 % of them
 *  (A = 60 orbs, B = 78). The native game draws fewer: points every 0.08 letter heights, close enough
 *  that each stroke reads as one line, and a neighbour hugging the stroke beside 25 % of them, never
 *  more than 56 per letter. Each orb is one quad (`orb` draws the halo and the core together), so a
 *  25-letter sentence stays under the 1 200-orb budget. */
export type OrbGlyph = {
  /** The letter (one character). */
  readonly character: string
  /** Its stroke-font glyph (width, middle, bottom). */
  readonly glyph: StrokeFont.Glyph
  /** Orb slots in letter heights, re-centred like the glyph (y −0.5 cap top … +0.5 baseline). */
  readonly slots: readonly Readonly<Vec2>[]
  /** How many of `slots` are stroke points (the rest are neighbours beside them). */
  readonly strokePoints: number
}

/** Look tunables (spec 7.3). */
export const Tuning = {
  /** The eight pastel lights: pink, violet, blue, cyan, mint, gold, peach, white. */
  lights: [
    Color.rgb(255, 110, 210), Color.rgb(176, 110, 255), Color.rgb(100, 170, 255), Color.rgb(90, 228, 255),
    Color.rgb(110, 248, 190), Color.rgb(255, 214, 96), Color.rgb(255, 152, 118), Color.rgb(255, 240, 255),
  ] as readonly Color.Color[],
  /** A lit letter's halos move toward this gold. */
  gold: Color.rgb(255, 210, 80),
  /** …and its cores toward this pale gold. */
  paleGold: Color.rgb(255, 248, 220),
  /** A lit letter keeps this much of its own colours (gold = highlight × 0.75). */
  goldAmount: 0.75,
  /** Chance an orb takes the letter's favourite light (or the next one). */
  favouriteChance: 0.4,
  /** Orb size factor range. */
  sizeFactor: closed(0.75, 1.25),
  /** Flash fades this much per second. */
  flashDecay: 1.6,
  /** Halo diameter as a fraction of the letter height. */
  halo: 0.5,
  /** Halo opacity at rest (spec 0.46) and its falloff (spec 0.2). With 60 % of the old orbs the
   *  halos must be a little denser and softer so neighbours still merge into one glowing string
   *  instead of separate beads. */
  haloAlpha: 0.56,
  haloFalloff: -0.5,
  /** Core diameter as a fraction of the letter height. */
  core: 0.2,
  /** A highlighted letter's orbs grow by this fraction. */
  highlightGrow: 0.12,
  /** Sparkles appear when the twinkle sine passes this (rare, brief). */
  sparkleAt: 0.985,
} as const

/** One letter of the sentence drawn as a little flock of glowing orbs (spec 7.3): white, pink, blue
 *  and violet pastel lights sprung to the letter's strokes, wobbling gently, turning gold when lit,
 *  flashing when popped, swirling apart when the sign hides.
 *
 *  The letter owns its `Swarm`; the sentence sign moves its anchor, scale and tuning every step and
 *  sets `opacity`, `flash` and `highlight`. Drawing is one orb quad per orb (halo and core together),
 *  plus a few twinkling sparkles only while the letter is lit. */
export type OrbLetter = {
  /** The flock (capacity `OrbGlyphs.Tuning.maxOrbs`). */
  readonly swarm: Swarm.Swarm
  /** The glyph shown (null = an empty letter that draws nothing). Read only. */
  layout: OrbGlyph | null
  /** 0…1: how much of the letter shows. */
  opacity: number
  /** Extra brightness (decays at 1.6/s). */
  flash: number
  /** 0…1: turning gold. */
  highlight: number
  /** The orbs' size (1: as usual) and how much their halos glow (1: as usual). Small letters read
   *  better with smaller orbs and fainter halos. */
  orbScale: number
  glow: number
  /** Private: each orb's halo light and core light (shared constants from `Tuning.lights` and
   *  `CORE_LIGHTS`), its size factor; the anchor and scale before this step. */
  readonly light: Color.Color[]
  readonly coreLight: Color.Color[]
  readonly sizeFactor: Float64Array
  readonly previousAnchor: Vec2
  previousScale: number
}


/** Each light's core colour (`light.whitened(0.3)`), made once. */
const CORE_LIGHTS: readonly Color.Color[] = Tuning.lights.map((c) => Color.whitened(c, 0.3))

const haloScratch = Color.rgb(0, 0, 0)
const coreScratch = Color.rgb(0, 0, 0)
const positionScratch: Vec2 = { x: 0, y: 0 }

export function create(): OrbLetter {
  const max = OrbGlyphs.Tuning.maxOrbs
  return {
    swarm: Swarm.create(max),
    layout: null,
    opacity: 0,
    flash: 0,
    highlight: 0,
    orbScale: 1,
    glow: 1,
    light: Array.from({ length: max }, () => Color.WHITE),
    coreLight: Array.from({ length: max }, () => Color.WHITE),
    sizeFactor: new Float64Array(max).fill(1),
    previousAnchor: { x: 0, y: 0 },
    previousScale: 1,
  }
}

/** Orbs in this letter. */
export function orbCount(letter: OrbLetter): number {
  return letter.swarm.count
}

/** The letter shown (a space for an empty letter). */
export function character(letter: OrbLetter): string {
  return letter.layout?.character ?? ' '
}

/** The glyph's metrics (zero width for an empty letter). */
export function width(letter: OrbLetter): number {
  return letter.layout?.glyph.width ?? 0
}

export function middle(letter: OrbLetter): number {
  return letter.layout?.glyph.middle ?? 0
}

/** 0.5 for an empty letter. */
export function bottom(letter: OrbLetter): number {
  return letter.layout?.glyph.bottom ?? 0.5
}

const NO_SLOTS: readonly Readonly<Vec2>[] = []

/** Shows the one-character string `c` (load time: when a sentence is set). Picks this letter's
 *  colours from `rng` (the sentence's shared generator, seed 31), advanced in place. */
export function set(letter: OrbLetter, c: string, rng: Rng.Rng): void {
  letter.layout = OrbGlyphs.layout(c)
  Swarm.setFormation(letter.swarm, letter.layout?.slots ?? NO_SLOTS)
  const lights = Tuning.lights.length
  const favourite = Rng.int(rng, lights)
  for (let i = 0; i < letter.swarm.count; i++) {
    const k = Rng.next(rng) < Tuning.favouriteChance
      ? (favourite + (Rng.next(rng) < 0.5 ? 0 : 1)) % lights
      : Rng.int(rng, lights)
    letter.light[i] = Tuning.lights[k]
    letter.coreLight[i] = CORE_LIGHTS[k]
    letter.sizeFactor[i] = Rng.range(rng, Tuning.sizeFactor.lowerBound, Tuning.sizeFactor.upperBound)
  }
  letter.opacity = 0
  letter.flash = 0
  letter.highlight = 0
}

/** Clears the letter (no orbs). */
export function clear(letter: OrbLetter): void {
  letter.layout = null
  Swarm.setFormation(letter.swarm, NO_SLOTS)
}

/** Remembers this step's anchor and scale for interpolation. Call before moving the anchor. */
export function beginStep(letter: OrbLetter): void {
  letter.previousAnchor.x = letter.swarm.anchor.x
  letter.previousAnchor.y = letter.swarm.anchor.y
  letter.previousScale = letter.swarm.scale
}

/** One step: the flash fades and the flock moves. */
export function update(letter: OrbLetter, dt: number, t: number): void {
  letter.flash = Math.max(0, letter.flash - Tuning.flashDecay * dt)
  Swarm.update(letter.swarm, dt, t)
}

/** The anchor between the last two steps, into `out`. */
export function anchor(letter: OrbLetter, alpha: number, out: Vec2): Vec2 {
  const a = letter.previousAnchor
  const b = letter.swarm.anchor
  out.x = a.x + (b.x - a.x) * alpha
  out.y = a.y + (b.y - a.y) * alpha
  return out
}

/** The letter height between the last two steps. */
export function scale(letter: OrbLetter, alpha: number): number {
  return letter.previousScale + (letter.swarm.scale - letter.previousScale) * alpha
}

/** Draws every orb as one orb quad (alpha-blended halo + additive core), then, while the letter is
 *  lit, its occasional sparkles. `t` is the sign's clock. */
export function draw(letter: OrbLetter, r: Quads.Quads, alpha: number, t: number): void {
  const swarm = letter.swarm
  if (!(letter.opacity > 0.001) || swarm.count <= 0) return
  const h = scale(letter, alpha)
  const hl = letter.highlight
  const grow = (1 + Tuning.highlightGrow * hl) * letter.orbScale
  const gold = hl * Tuning.goldAmount
  for (let i = 0; i < swarm.count; i++) drawOrb(letter, r, i, h, hl, grow, gold, alpha, t)
  // Sparkles only on the lit letter (the brief keeps the resting sentence calm and cheap).
  if (!(hl > 0.02)) return
  drawSparkles(letter, r, h, hl, alpha, t)
}

function drawOrb(
  letter: OrbLetter, r: Quads.Quads, i: number, h: number, hl: number, grow: number, gold: number, alpha: number,
  t: number,
): void {
  const sd = letter.swarm.seed[i]
  const tw = 0.5 + 0.5 * Math.sin(t * (1.2 + 2 * sd) + 40 * sd)
  const wob = 0.3 * (tw - 0.5)
  const sf = letter.sizeFactor[i]
  const flash = letter.flash
  const haloSize = h * Tuning.halo * sf * (1 + 0.3 * wob) * grow
  const coreSize = h * Tuning.core * sf * (0.97 + 0.35 * wob + 0.5 * flash) * grow
  const haloAlpha = letter.opacity * letter.glow * Math.min(1, Tuning.haloAlpha + 0.2 * wob + 0.3 * flash + 0.2 * hl)
  const coreAlpha = letter.opacity * Math.min(1, 0.85 + 0.3 * wob + flash)
  let halo = letter.light[i]
  let core = letter.coreLight[i]
  if (gold > 0) {
    halo = Color.lerpInto(haloScratch, halo, Tuning.gold, gold)
    core = Color.lerpInto(coreScratch, core, Tuning.paleGold, gold)
  }
  const p = Swarm.position(letter.swarm, i, alpha, positionScratch)
  // The lights are opaque, so `alpha` here is Swift's `withAlpha`.
  Quads.orb(r, p.x, p.y, haloSize, halo, haloAlpha, core, coreAlpha, coreSize / Math.max(haloSize, 0.001),
    Tuning.haloFalloff)
}

function drawSparkles(letter: OrbLetter, r: Quads.Quads, h: number, hl: number, alpha: number, t: number): void {
  const swarm = letter.swarm
  const shine = letter.opacity * Math.min(1, 2 * hl)
  for (let i = 0; i < swarm.count; i++) {
    const sd = swarm.seed[i]
    const s = Math.sin(t * (1.1 + 1.3 * sd) + 90 * sd)
    if (!(s >= Tuning.sparkleAt)) continue
    const p = Swarm.position(swarm, i, alpha, positionScratch)
    const size = (h * 0.3 * (s - Tuning.sparkleAt)) / (1 - Tuning.sparkleAt)
    Quads.shape(r, Shape.sparkle, p.x, p.y, size, size, Color.WHITE, 0.6 * shine, Blend.additive, 0, 2 * t + 6 * sd)
  }
}
