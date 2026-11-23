// Port of FairyWings/Game/Pool/Picture.swift (SkySight)
// SKELETON: signatures only

// The picture a reading phrase describes, or a near miss of it (one part different): what every
// level shows for her to find once she has read the phrase — a thing in the meadow's field, on a
// perch at a fork of the tall tree, on a cloud, hanging from a dandypuff (`SkySights` draws them,
// painted or from shapes).
//
// The first kinds are Level 3's own cartoons; `toy` is Level 1's toys; `one` and `two` are made of
// any of the `Thing`s, each maybe coloured (`Figure.tint`) and the first one doing something
// (`move`).

import * as Color from '../../engine/render/color'
import { notPorted } from '../notPorted'
import type * as ThingLook from '../reading/thingLook'
import type * as Figure from './figure'
import type * as Picture from './picture'

/** Who sits on a log or in a tub or a box. */
export type Critter = 'frog' | 'duck' | 'fox'

/** What it sits on or in. */
export type Seat = 'log' | 'tub' | 'box'

/** What the picture is (Swift `SkySight.Kind`, an enum with payloads).
 *  - `pigInHat`: a pig standing; its second thing is its hat.
 *  - `seated`: an animal on a log, or in a tub or a box; its second thing is the animal (without
 *    it, the seat stands empty).
 *  - `toy`: one of Level 1's toys, with all its parts (its colour, size, move and add-ons are the
 *    look's).
 *  - `one`: one thing on its own.
 *  - `two`: two things: `first` `relation` `second` ("a cow on a box": cow, on, box). Without its
 *    partner the first is on its own. */
export type Kind =
  | { kind: 'flowerAndBug' }
  | { kind: 'dotOnLeaf' }
  | { kind: 'dotOnHat' }
  | { kind: 'owlInHat' }
  | { kind: 'sheepInHat' }
  | { kind: 'shipAndSheep' }
  | { kind: 'shipAndBug' }
  | { kind: 'ladybug' }
  | { kind: 'pigInHat' }
  | { kind: 'seated'; critter: Critter; seat: Seat }
  | { kind: 'toy'; look: ThingLook.ThingLook }
  | { kind: 'one'; figure: Figure.Figure }
  | { kind: 'two'; first: Figure.Figure; relation: Picture.Relation; second: Figure.Figure }

export type SkySight = {
  kind: Kind
  /** Its colour where a sentence names one: the flower's petals, the dot, the ship, the ladybug's
   *  dots (null: none of it — no dot, no dots). `one` and `two` colour their figures. */
  tint: Color.Color | null
  /** Its second thing is there: the flower's bug, the owl's hat, the ship's sheep, the pig's hat,
   *  the seat's animal, a `two`'s second figure. */
  partner: boolean
  /** What it's doing (the first figure of a `two`; a toy moves as its look says). */
  move: Picture.Motion
}

export const red = Color.rgb(232, 46, 60)
export const blue = Color.rgb(70, 132, 240)
export const pink = Color.rgb(255, 104, 190)
export const gold = Color.rgb(240, 186, 40)
export const black = Color.rgb(36, 28, 40)
export const yellow = Color.rgb(255, 214, 60)

/** The memberwise init. Load time. */
export function create(
  _kind: Kind, _tint: Color.Color | null = null, _partner = true, _move: Picture.Motion = 'still',
): SkySight {
  return notPorted('SkySight.create')
}

/** A toy (Level 1's). */
export function toy(_look: ThingLook.ThingLook): SkySight {
  return notPorted('SkySight.toy')
}

/** One thing, maybe doing something. */
export function one(_f: Figure.Figure, _move: Picture.Motion = 'still'): SkySight {
  return notPorted('SkySight.one')
}

/** Two things, the first maybe doing something; `partner` false leaves the second out. */
export function two(_a: Figure.Figure, _r: Picture.Relation, _b: Figure.Figure, _move: Picture.Motion = 'still', _partner = true): SkySight {
  return notPorted('SkySight.two')
}

/** How many parts it differs from `other` in (a whole other thing counts as one). */
export function differences(_sight: SkySight, _other: SkySight): number {
  return notPorted('SkySight.differences')
}
