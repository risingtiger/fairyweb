// Port of FairyWings/Game/Climb/PerchLook.swift (PerchKind)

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
export function word(kind: PerchKind): string {
  return kind
}

/** Floating perches drift about; branches stay put. */
export function floats(kind: PerchKind): boolean {
  return kind !== 'branch'
}
