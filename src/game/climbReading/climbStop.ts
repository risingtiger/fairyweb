// Port of FairyWings/Game/ClimbReading/ClimbSentences.swift (ClimbStop)
import type * as PerchLook from '../climb/perchLook'

/**
 * One reading stop: the perches its fork brings in, in slot order (empty: the last stop, whose line
 * sends her up to the wings).
 */
export type ClimbStop = {
  readonly looks: readonly PerchLook.PerchLook[]
}

/** Swift `init(_ looks:)`. Load time. */
export function create(looks: readonly PerchLook.PerchLook[]): ClimbStop {
  return { looks }
}

/** The final stop has no candidates (its sentence sends her to the wings). */
export function isFinal(stop: ClimbStop): boolean {
  return stop.looks.length === 0
}
