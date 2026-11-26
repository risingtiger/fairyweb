// Port of FairyWings/Game/Climb/PerchLook.swift (PerchExtra)
import type * as PerchKind from './perchKind'

/**
 * Something sitting on a perch that a sentence can name. `bug`: a ladybug (on a leaf or a flower).
 * `nest`: a bird's nest with eggs (on a branch). `bird`: a little bluebird (on a branch).
 */
export type PerchExtra = 'none' | 'bug' | 'nest' | 'bird'

/** Every extra, in the Swift declaration order (`PerchExtra.allCases`). */
export const allPerchExtras: readonly PerchExtra[] = ['none', 'bug', 'nest', 'bird']

/** The word for it in a sentence ("bug"; empty for none). */
export function word(extra: PerchExtra): string {
  return extra === 'none' ? '' : extra
}

/** True if this extra can sit on that kind of perch. */
export function fits(extra: PerchExtra, kind: PerchKind.PerchKind): boolean {
  switch (extra) {
    case 'none': return true
    case 'bug': return kind === 'leaf' || kind === 'flower'
    case 'nest':
    case 'bird': return kind === 'branch'
  }
}
