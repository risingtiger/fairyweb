// Port of FairyWings/Game/Climb/PerchLook.swift (PerchColor)
// SKELETON: signatures only
import type * as PerchKind from './perchKind'
import { notPorted } from '../notPorted'

/**
 * A perch's colour. Leaves come in green, yellow and red; flowers in red, pink, yellow, blue and
 * purple; puffs are white; branches brown.
 */
export type PerchColor = 'green' | 'yellow' | 'red' | 'pink' | 'blue' | 'purple' | 'white' | 'brown'

/**
 * Every colour, in the Swift declaration order (`PerchColor.allCases`; a colour's index here is its
 * Swift `rawValue`, which the atlas painter and the color orb's palettes index by).
 */
export const allPerchColors: readonly PerchColor[] = ['green', 'yellow', 'red', 'pink', 'blue', 'purple', 'white', 'brown']

/** The word for it in a sentence ("red"). */
export function word(_color: PerchColor): string {
  return notPorted('PerchColor.word')
}

/**
 * The colours each kind comes in (the art exists for exactly these). Returns a shared constant
 * array (the first entry is the kind's default colour): never edit it.
 */
export function choices(_kind: PerchKind.PerchKind): readonly PerchColor[] {
  return notPorted('PerchColor.choices')
}
