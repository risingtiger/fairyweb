// Port of FairyWings/Game/Reading/OrbLetter.swift (OrbGlyphs)
// SKELETON: signatures only

// The orb layouts of every letter, built on first use and kept.

import { closed } from '../../engine/core/closedRange'
import { notPorted } from '../notPorted'
import type * as OrbLetter from './orbLetter'

/** Layout tunables. */
export const Tuning = {
  /** Distance between stroke points, letter heights (a little wider than the spec's 0.07). */
  spacing: 0.08,
  /** Chance that a stroke point gets a neighbour beside it (the spec's 0.55, lightened). */
  neighbourChance: 0.25,
  /** Neighbour offset across the stroke, letter heights (± this range): close to the line. */
  across: closed(0.012, 0.028),
  /** Neighbour offset along the stroke, letter heights (±). */
  along: 0.02,
  /** Never more orbs than this in one letter. */
  maxOrbs: 56,
} as const

/** The layout for the one-character string `c`, or null for characters the font has no glyph for.
 *  Cached: the same record every time (load time on first use; a lookup after). */
export function layout(_c: string): OrbLetter.OrbGlyph | null {
  return notPorted('OrbGlyphs.layout')
}
