// Port of FairyWings/Game/Reading/Sentences.swift (ThingColor)
// SKELETON: signatures only

import { notPorted } from '../notPorted'

/** A clue thing's toy colour, in the order the decoy rules step through (spec 7.1). Swift
 *  `enum ThingColor: Int, CaseIterable`: the raw value is the index in `allThingColors`. */
export type ThingColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange' | 'pink'
export const allThingColors: readonly ThingColor[] = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink']

/** The word for it ("pink"). */
export function word(_color: ThingColor): string {
  return notPorted('ThingColor.word')
}

/** `steps` places further along the colour list, wrapping (negative steps go back). */
export function stepped(_color: ThingColor, _steps: number): ThingColor {
  return notPorted('ThingColor.stepped')
}
