// Port of FairyWings/Game/Reading/Sentences.swift (ThingLook)
// The `differences(from:)` extension Pool/Picture.swift adds to it is in `pool/picture.ts`.

import type * as Sentences from './sentences'
import * as ThingColor from './thingColor'
import * as ThingShape from './thingShape'

/** Everything that makes one clue thing look the way it does (spec 7.1 "A look"). A Swift value
 *  type: never share one record where Swift copied (`withShape` & co. make new ones). */
export type ThingLook = {
  readonly shape: ThingShape.ThingShape
  readonly color: ThingColor.ThingColor
  /** 270 units across instead of 150. */
  readonly big: boolean
  readonly move: Sentences.ThingMove
  /** Floating 400 units up: out of reach from the grass, she jumps to catch it. */
  readonly high: boolean
  readonly sparkles: boolean
  readonly dots: boolean
  readonly hat: boolean
  readonly grin: boolean
  /** One big front tooth. */
  readonly tooth: boolean
  /** A little yellow chick sitting on top. */
  readonly chick: boolean
  /** Sitting in a dish. */
  readonly dish: boolean
  /** Sitting on a bench on the grass. */
  readonly bench: boolean
}

/** What `create` takes besides the shape and colour: the flags and `move` it changes. Load time. */
export type ThingLookFields = Partial<Omit<ThingLook, 'shape' | 'color'>>

/** The labelled memberwise init: every flag false and `move` 'still' unless `changes` says
 *  otherwise (`ThingLook(shape: .ball, color: .pink, big: true)` →
 *  `create('ball', 'pink', { big: true })`). Load time. */
export function create(
  shape: ThingShape.ThingShape, color: ThingColor.ThingColor, changes: ThingLookFields = {},
): ThingLook {
  return {
    shape,
    color,
    big: changes.big ?? false,
    move: changes.move ?? 'still',
    high: changes.high ?? false,
    sparkles: changes.sparkles ?? false,
    dots: changes.dots ?? false,
    hat: changes.hat ?? false,
    grin: changes.grin ?? false,
    tooth: changes.tooth ?? false,
    chick: changes.chick ?? false,
    dish: changes.dish ?? false,
    bench: changes.bench ?? false,
  }
}

/** The same look with a different shape (a new record). */
export function withShape(look: ThingLook, shape: ThingShape.ThingShape): ThingLook {
  return { ...look, shape }
}

/** The same look in a different colour (a new record). */
export function withColor(look: ThingLook, color: ThingColor.ThingColor): ThingLook {
  return { ...look, color }
}

/** The same look moving differently (a new record). */
export function withMove(look: ThingLook, move: Sentences.ThingMove): ThingLook {
  return { ...look, move }
}

/** The flag words in the order the spec's table and hints list them (move, sparkles, high, dots,
 *  hat, grin, then tooth, chick, dish, bench), e.g. ["spinning", "hat"]. */
export function flagWords(look: ThingLook): string[] {
  const w: string[] = []
  const moving = moveWord(look.move)
  if (moving !== null) w.push(moving)
  if (look.sparkles) w.push('sparkles')
  if (look.high) w.push('high')
  if (look.dots) w.push('dots')
  if (look.hat) w.push('hat')
  if (look.grin) w.push('grin')
  if (look.tooth) w.push('tooth')
  if (look.chick) w.push('chick')
  if (look.dish) w.push('dish')
  if (look.bench) w.push('bench')
  return w
}

/** "[big ]<colour> <shape>", e.g. "big pink ball". */
export function name(look: ThingLook): string {
  return (look.big ? 'big ' : '') + ThingColor.word(look.color) + ' ' + ThingShape.word(look.shape)
}

/** As the spec's table writes a target: "red box, dots". */
export function targetText(look: ThingLook): string {
  return [name(look), ...flagWords(look)].join(', ')
}

/** As the spec's table writes a decoy: "red ball (dots)". */
export function decoyText(look: ThingLook): string {
  const f = flagWords(look)
  return f.length === 0 ? name(look) : name(look) + ' (' + f.join(', ') + ')'
}

/** The Swift `Hashable` equality (`==`): every field the same. */
export function equals(a: ThingLook, b: ThingLook): boolean {
  return a.shape === b.shape && a.color === b.color && a.big === b.big && a.move === b.move && a.high === b.high
    && a.sparkles === b.sparkles && a.dots === b.dots && a.hat === b.hat && a.grin === b.grin && a.tooth === b.tooth
    && a.chick === b.chick && a.dish === b.dish && a.bench === b.bench
}

/** `flagWords`' word for a move ("hopping", "spinning", "zooming"); null standing still. */
function moveWord(move: Sentences.ThingMove): string | null {
  switch (move) {
    case 'hop':
      return 'hopping'
    case 'spin':
      return 'spinning'
    case 'zoom':
      return 'zooming'
    case 'still':
      return null
  }
}
