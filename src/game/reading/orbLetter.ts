// Port of FairyWings/Game/Reading/OrbLetter.swift
// SKELETON: signatures only

// (`OrbGlyphs`, the file's other type with methods, is its own module, `reading/orbGlyphs.ts`.)

import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Rng from '../../engine/core/rng'
import type * as Swarm from '../../engine/fx/swarm'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as StrokeFont from '../../engine/text/strokeFont'
import { notPorted } from '../notPorted'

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
  // + private state (per-orb light, coreLight, sizeFactor; previousAnchor, previousScale)
}

export function create(): OrbLetter {
  return notPorted('OrbLetter.create')
}

/** Orbs in this letter. */
export function orbCount(_letter: OrbLetter): number {
  return notPorted('OrbLetter.orbCount')
}

/** The letter shown (a space for an empty letter). */
export function character(_letter: OrbLetter): string {
  return notPorted('OrbLetter.character')
}

/** The glyph's metrics (zero width for an empty letter). */
export function width(_letter: OrbLetter): number {
  return notPorted('OrbLetter.width')
}

export function middle(_letter: OrbLetter): number {
  return notPorted('OrbLetter.middle')
}

/** 0.5 for an empty letter. */
export function bottom(_letter: OrbLetter): number {
  return notPorted('OrbLetter.bottom')
}

/** Shows the one-character string `c` (load time: when a sentence is set). Picks this letter's
 *  colours from `rng` (the sentence's shared generator, seed 31), advanced in place. */
export function set(_letter: OrbLetter, _c: string, _rng: Rng.Rng): void {
  return notPorted('OrbLetter.set')
}

/** Clears the letter (no orbs). */
export function clear(_letter: OrbLetter): void {
  return notPorted('OrbLetter.clear')
}

/** Remembers this step's anchor and scale for interpolation. Call before moving the anchor. */
export function beginStep(_letter: OrbLetter): void {
  return notPorted('OrbLetter.beginStep')
}

/** One step: the flash fades and the flock moves. */
export function update(_letter: OrbLetter, _dt: number, _t: number): void {
  return notPorted('OrbLetter.update')
}

/** The anchor between the last two steps, into `out`. */
export function anchor(_letter: OrbLetter, _alpha: number, _out: Vec2): Vec2 {
  return notPorted('OrbLetter.anchor')
}

/** The letter height between the last two steps. */
export function scale(_letter: OrbLetter, _alpha: number): number {
  return notPorted('OrbLetter.scale')
}

/** Draws every orb as one orb quad (alpha-blended halo + additive core), then, while the letter is
 *  lit, its occasional sparkles. `t` is the sign's clock. */
export function draw(_letter: OrbLetter, _r: Quads.Quads, _alpha: number, _t: number): void {
  return notPorted('OrbLetter.draw')
}
