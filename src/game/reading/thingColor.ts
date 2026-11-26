// Port of FairyWings/Game/Reading/Sentences.swift (ThingColor)

/** A clue thing's toy colour, in the order the decoy rules step through (spec 7.1). Swift
 *  `enum ThingColor: Int, CaseIterable`: the raw value is the index in `allThingColors`. */
export type ThingColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange' | 'pink'
export const allThingColors: readonly ThingColor[] = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink']

/** The word for it ("pink"). */
export function word(color: ThingColor): string {
  switch (color) {
    case 'red':
      return 'red'
    case 'blue':
      return 'blue'
    case 'green':
      return 'green'
    case 'yellow':
      return 'yellow'
    case 'purple':
      return 'purple'
    case 'orange':
      return 'orange'
    case 'pink':
      return 'pink'
  }
}

/** `steps` places further along the colour list, wrapping (negative steps go back). */
export function stepped(color: ThingColor, steps: number): ThingColor {
  const n = allThingColors.length
  const rawValue = allThingColors.indexOf(color)
  return allThingColors[(((rawValue + steps) % n) + n) % n] ?? color
}
