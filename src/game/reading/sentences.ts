// Port of FairyWings/Game/Reading/Sentences.swift

// The meadow's toys (spec 7.1): what a toy looks like (`ThingLook`, its own module with
// `ThingShape` and `ThingColor`), and the rules for the near misses that each get exactly one part
// of a phrase wrong.
//
// The meadow's rules for its toys: the near misses a toy phrase's picture brings (each one part
// wrong) and the grown-up's hint. The toy phrases themselves are in the reading pool
// (`Phrases.toys`).

import * as ThingColor from './thingColor'
import * as ThingLook from './thingLook'
import * as ThingShape from './thingShape'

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
export function nearMisses(target: ThingLook.ThingLook, namesColor: boolean): ThingLook.ThingLook[] {
  const out: ThingLook.ThingLook[] = []
  for (const shape of ThingShape.allThingShapes) {
    if (shape !== target.shape) out.push(ThingLook.withShape(target, shape))
  }
  if (namesColor) {
    out.push(ThingLook.withColor(target, ThingColor.stepped(target.color, 2)))
    out.push(ThingLook.withColor(target, ThingColor.stepped(target.color, 4)))
  }
  if (target.move !== 'still') pushOtherMoves(out, target)
  if (target.big) out.push({ ...target, big: false })
  if (target.high) out.push({ ...target, high: false })
  if (target.sparkles) out.push({ ...target, sparkles: false })
  if (target.dots) out.push({ ...target, dots: false })
  if (target.hat) out.push({ ...target, hat: false })
  if (target.grin) out.push({ ...target, grin: false })
  if (target.tooth) out.push({ ...target, tooth: false })
  if (target.chick) out.push({ ...target, chick: false })
  if (target.dish) out.push({ ...target, dish: false })
  if (target.bench) out.push({ ...target, bench: false })
  if (!namesColor) repaint(out, target.color)
  return out
}

/** The grown-up's hint (spec 7.1): "the [big ]<colour> <shape>" then, comma-separated, any of
 *  hopping, spinning, zooming, sparkling, high in the sky, with dots, with a hat, with a grin, with
 *  a tooth, with a chick on top, in a dish, on a bench. E.g. "the big red box, hopping". */
export function describe(look: ThingLook.ThingLook): string {
  const parts = ['the ' + ThingLook.name(look)]
  if (look.move === 'hop') parts.push('hopping')
  if (look.move === 'spin') parts.push('spinning')
  if (look.move === 'zoom') parts.push('zooming')
  if (look.sparkles) parts.push('sparkling')
  if (look.high) parts.push('high in the sky')
  if (look.dots) parts.push('with dots')
  if (look.hat) parts.push('with a hat')
  if (look.grin) parts.push('with a grin')
  if (look.tooth) parts.push('with a tooth')
  if (look.chick) parts.push('with a chick on top')
  if (look.dish) parts.push('in a dish')
  if (look.bench) parts.push('on a bench')
  return parts.join(', ')
}

/** The target standing still and with each other movement. */
function pushOtherMoves(out: ThingLook.ThingLook[], target: ThingLook.ThingLook): void {
  for (const move of allThingMoves) {
    if (move !== target.move) out.push(ThingLook.withMove(target, move))
  }
}

/** Decoy i (from 0) repainted 3 (i + 1) places along from the target's colour (each is its own
 *  record, so it is changed in place as Swift changes its copy). */
function repaint(decoys: ThingLook.ThingLook[], color: ThingColor.ThingColor): void {
  for (let i = 0; i < decoys.length; i++) decoys[i].color = ThingColor.stepped(color, 3 * (i + 1))
}
