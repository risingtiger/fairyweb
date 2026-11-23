// Port of FairyWings/Game/Reading/Sentences.swift
// SKELETON: signatures only

// The meadow's toys (spec 7.1): what a toy looks like (`ThingLook`, its own module with
// `ThingShape` and `ThingColor`), and the rules for the near misses that each get exactly one part
// of a phrase wrong.

import { notPorted } from '../notPorted'
import type * as ThingLook from './thingLook'

/** How a clue thing moves: standing still, hopping, spinning, or zooming to and fro. */
export type ThingMove = 'still' | 'hop' | 'spin' | 'zoom'
export const allThingMoves: readonly ThingMove[] = ['still', 'hop', 'spin', 'zoom']

/** The near misses (spec 7.1), each getting exactly one part of the sentence wrong, in order:
 *  1. the target with each other shape;
 *  2. if the sentence names a colour: the target in the colours 2 and 4 places along the list;
 *  3. if it moves: the target standing still, and with each other movement;
 *  4. for each flag it has (big, high, sparkles, dots, hat, grin, tooth, chick, dish, bench): the
 *     target without it.
 *  When no colour is named, decoy i (from 0) is repainted 3 (i + 1) places along from the target's
 *  colour, so the field is colourful but colour is never the clue. Load time. */
export function nearMisses(_target: ThingLook.ThingLook, _namesColor: boolean): ThingLook.ThingLook[] {
  return notPorted('Sentences.nearMisses')
}

/** The grown-up's hint (spec 7.1): "the [big ]<colour> <shape>" then, comma-separated, any of
 *  hopping, spinning, zooming, sparkling, high in the sky, with dots, with a hat, with a grin, with
 *  a tooth, with a chick on top, in a dish, on a bench. E.g. "the big red box, hopping". */
export function describe(_look: ThingLook.ThingLook): string {
  return notPorted('Sentences.describe')
}
