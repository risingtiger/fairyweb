// Port of FairyWings/Game/Reading/Sentences.swift (ThingShape)
// SKELETON: signatures only

import { notPorted } from '../notPorted'

/** A clue thing's shape (Swift `enum ThingShape: Int, CaseIterable`, in declaration order). */
export type ThingShape = 'ball' | 'box' | 'star' | 'moon' | 'fish'
export const allThingShapes: readonly ThingShape[] = ['ball', 'box', 'star', 'moon', 'fish']

/** The word for it ("ball"). */
export function word(_shape: ThingShape): string {
  return notPorted('ThingShape.word')
}
