// Port of FairyWings/Game/Battle/SpellMagic.swift
// SKELETON: signatures only
// The boss's spell magic (docs/level4/DESIGN.md §9), all in **screen space** (x right from the
// screen's middle, y down, 1080 tall), so it sits over everything. Its classes are their own
// modules: `SpellTrail` → spellTrail.ts, `SpellOrb` → spellOrb.ts, `RuneGlyphs` → runeGlyphs.ts.
// Each draws from the `boss-things` atlas, or from shapes when there's no art (the tests).
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

// MARK: - Lightning

/** Crackling lightning from `from` to `to`: a zigzag (new with each `seed`, a UInt32) of a coloured
 *  glow and a white-hot core, `segments` long. Frame path. */
export function drawLightning(
  _r: Quads.Quads, _fromX: number, _fromY: number, _toX: number, _toY: number, _glow: number, _core: number, _jag: number,
  _segments: number, _seed: number, _color: Color.Color, _alpha = 1,
): void {
  return notPorted('drawLightning')
}

// MARK: - The thread to her

/** A faint thread of light from Crystal to the orb, so it's plain the orb is hers: a rippling strand
 *  with little lights running up it to the orb. Frame path. */
export function drawSpellThread(_r: Quads.Quads, _fromX: number, _fromY: number, _toX: number, _toY: number, _time: number): void {
  return notPorted('drawSpellThread')
}

/** The thread's look. */
export const SpellThread = {
  segments: 28,
  /** How far it ripples either way; its soft glow and white core, how thick and how strong. */
  ripple: 16,
  glow: 26,
  glowAlpha: 0.3,
  core: 2.5,
  coreAlpha: 0.4,
  color: Color.rgb(205, 175, 255),
  /** The little lights running up it: how many, how fast (trips a second), how big. */
  lights: 5,
  lightSpeed: 0.3,
  lightSize: 44,
} as const

// MARK: - The storm of runes

/** The whole screen lighting up (`u` 0 … 1 building to the explosion): a wash of light, rays
 *  turning from the middle, rings of ancient runes turning opposite ways, lightning from the orb
 *  all round. Frame path. */
export function drawRuneStorm(
  _r: Quads.Quads, _art: BattleArt.BossThings | null, _orbX: number, _orbY: number, _u: number, _time: number,
): void {
  return notPorted('drawRuneStorm')
}

/** One of the storm's rune rings: radius (screen units), how many runes, their size, spin (rad/s). */
export type StormRing = { readonly radius: number; readonly n: number; readonly size: number; readonly spin: number }

/** The storm's rune rings (kept here so a frame doesn't make the list again). */
export const SpellStorm = {
  rings: [
    { radius: 230, n: 8, size: 74, spin: 0.7 },
    { radius: 420, n: 12, size: 90, spin: -0.45 },
    { radius: 640, n: 16, size: 104, spin: 0.3 },
  ] as readonly StormRing[],
} as const
