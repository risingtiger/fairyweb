// Port of FairyWings/Game/Reading/Sentences.swift (ThingShape)

/** A clue thing's shape (Swift `enum ThingShape: Int, CaseIterable`, in declaration order). */
export type ThingShape = 'ball' | 'box' | 'star' | 'moon' | 'fish'
export const allThingShapes: readonly ThingShape[] = ['ball', 'box', 'star', 'moon', 'fish']

/** The word for it ("ball"). */
export function word(shape: ThingShape): string {
  switch (shape) {
    case 'ball':
      return 'ball'
    case 'box':
      return 'box'
    case 'star':
      return 'star'
    case 'moon':
      return 'moon'
    case 'fish':
      return 'fish'
  }
}
