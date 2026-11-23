// Port of FairyWings/Game/ClimbReading/ClimbSentences.swift (ClimbStop)
// SKELETON: signatures only
import type * as PerchLook from '../climb/perchLook'
import { notPorted } from '../notPorted'

/**
 * One reading stop: the perches its fork brings in, in slot order (empty: the last stop, whose line
 * sends her up to the wings).
 */
export type ClimbStop = {
  readonly looks: readonly PerchLook.PerchLook[]
}

/** Swift `init(_ looks:)`. Load time. */
export function create(_looks: readonly PerchLook.PerchLook[]): ClimbStop {
  return notPorted('ClimbStop.create')
}

/** The final stop has no candidates (its sentence sends her to the wings). */
export function isFinal(_stop: ClimbStop): boolean {
  return notPorted('ClimbStop.isFinal')
}
