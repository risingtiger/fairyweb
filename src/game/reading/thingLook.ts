// Port of FairyWings/Game/Reading/Sentences.swift (ThingLook)
// SKELETON: signatures only
// The `differences(from:)` extension Pool/Picture.swift adds to it is in `pool/picture.ts`.

import { notPorted } from '../notPorted'
import type * as Sentences from './sentences'
import type * as ThingColor from './thingColor'
import type * as ThingShape from './thingShape'

/** Everything that makes one clue thing look the way it does (spec 7.1 "A look"). A Swift value
 *  type: never share one record where Swift copied (`withShape` & co. make new ones). */
export type ThingLook = {
  shape: ThingShape.ThingShape
  color: ThingColor.ThingColor
  /** 270 units across instead of 150. */
  big: boolean
  move: Sentences.ThingMove
  /** Floating 400 units up: out of reach from the grass, she jumps to catch it. */
  high: boolean
  sparkles: boolean
  dots: boolean
  hat: boolean
  grin: boolean
  /** One big front tooth. */
  tooth: boolean
  /** A little yellow chick sitting on top. */
  chick: boolean
  /** Sitting in a dish. */
  dish: boolean
  /** Sitting on a bench on the grass. */
  bench: boolean
}

/** What `create` takes besides the shape and colour: the flags and `move` it changes. Load time. */
export type ThingLookFields = Partial<Omit<ThingLook, 'shape' | 'color'>>

/** The labelled memberwise init: every flag false and `move` 'still' unless `changes` says
 *  otherwise (`ThingLook(shape: .ball, color: .pink, big: true)` →
 *  `create('ball', 'pink', { big: true })`). Load time. */
export function create(
  _shape: ThingShape.ThingShape, _color: ThingColor.ThingColor, _changes: ThingLookFields = {},
): ThingLook {
  return notPorted('ThingLook.create')
}

/** The same look with a different shape (a new record). */
export function withShape(_look: ThingLook, _shape: ThingShape.ThingShape): ThingLook {
  return notPorted('ThingLook.withShape')
}

/** The same look in a different colour (a new record). */
export function withColor(_look: ThingLook, _color: ThingColor.ThingColor): ThingLook {
  return notPorted('ThingLook.withColor')
}

/** The same look moving differently (a new record). */
export function withMove(_look: ThingLook, _move: Sentences.ThingMove): ThingLook {
  return notPorted('ThingLook.withMove')
}

/** The flag words in the order the spec's table and hints list them (move, sparkles, high, dots,
 *  hat, grin, then tooth, chick, dish, bench), e.g. ["spinning", "hat"]. */
export function flagWords(_look: ThingLook): string[] {
  return notPorted('ThingLook.flagWords')
}

/** "[big ]<colour> <shape>", e.g. "big pink ball". */
export function name(_look: ThingLook): string {
  return notPorted('ThingLook.name')
}

/** As the spec's table writes a target: "red box, dots". */
export function targetText(_look: ThingLook): string {
  return notPorted('ThingLook.targetText')
}

/** As the spec's table writes a decoy: "red ball (dots)". */
export function decoyText(_look: ThingLook): string {
  return notPorted('ThingLook.decoyText')
}

