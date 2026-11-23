// Port of FairyWings/Game/Climb/PerchLook.swift (PerchKind)
// SKELETON: signatures only
import { notPorted } from '../notPorted'

/**
 * What kind of thing a perch is (Level 2, "the tall tree"): the four things Crystal flies between
 * on her way up. `leaf`: a giant leaf floating on the air. `puff`: a giant dandelion puffball, its
 * stem hanging below. `flower`: a giant flower, its stem hanging below. `branch`: a branch reaching
 * in from off the side of the screen; it never moves.
 */
export type PerchKind = 'leaf' | 'puff' | 'flower' | 'branch'

/** Every kind, in the Swift declaration order (`PerchKind.allCases`). */
export const allPerchKinds: readonly PerchKind[] = ['leaf', 'puff', 'flower', 'branch']

/** The word for it in a sentence ("leaf"). */
export function word(_kind: PerchKind): string {
  return notPorted('PerchKind.word')
}

/** Floating perches drift about; branches stay put. */
export function floats(_kind: PerchKind): boolean {
  return notPorted('PerchKind.floats')
}
