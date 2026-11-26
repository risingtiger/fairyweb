// Port of FairyWings/Game/Pool/Picture.swift (SkySight)

// The picture a reading phrase describes, or a near miss of it (one part different): what every
// level shows for her to find once she has read the phrase — a thing in the meadow's field, on a
// perch at a fork of the tall tree, on a cloud, hanging from a dandypuff (`SkySights` draws them,
// painted or from shapes).
//
// The first kinds are Level 3's own cartoons; `toy` is Level 1's toys; `one` and `two` are made of
// any of the `Thing`s, each maybe coloured (`Figure.tint`) and the first one doing something
// (`move`).

import * as Color from '../../engine/render/color'
import * as ThingLook from '../reading/thingLook'
import * as Figure from './figure'
import * as Picture from './picture'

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
  | { readonly kind: 'flowerAndBug' }
  | { readonly kind: 'dotOnLeaf' }
  | { readonly kind: 'dotOnHat' }
  | { readonly kind: 'owlInHat' }
  | { readonly kind: 'sheepInHat' }
  | { readonly kind: 'shipAndSheep' }
  | { readonly kind: 'shipAndBug' }
  | { readonly kind: 'ladybug' }
  | { readonly kind: 'pigInHat' }
  | { readonly kind: 'seated'; readonly critter: Critter; readonly seat: Seat }
  | { readonly kind: 'toy'; readonly look: ThingLook.ThingLook }
  | { readonly kind: 'one'; readonly figure: Figure.Figure }
  | {
    readonly kind: 'two'; readonly first: Figure.Figure; readonly relation: Picture.Relation; readonly second: Figure.Figure
  }

export type SkySight = {
  readonly kind: Kind
  /** Its colour where a sentence names one: the flower's petals, the dot, the ship, the ladybug's
   *  dots (null: none of it — no dot, no dots). `one` and `two` colour their figures. */
  readonly tint: Color.Color | null
  /** Its second thing is there: the flower's bug, the owl's hat, the ship's sheep, the pig's hat,
   *  the seat's animal, a `two`'s second figure. */
  readonly partner: boolean
  /** What it's doing (the first figure of a `two`; a toy moves as its look says). */
  readonly move: Picture.Motion
}

export const red = Color.rgb(232, 46, 60)
export const blue = Color.rgb(70, 132, 240)
export const pink = Color.rgb(255, 104, 190)
export const gold = Color.rgb(240, 186, 40)
export const black = Color.rgb(36, 28, 40)
export const yellow = Color.rgb(255, 214, 60)

/** The memberwise init. Load time. */
export function create(
  kind: Kind, tint: Color.Color | null = null, partner = true, move: Picture.Motion = 'still',
): SkySight {
  return { kind, tint, partner, move }
}

/** A toy (Level 1's). */
export function toy(look: ThingLook.ThingLook): SkySight {
  return create({ kind: 'toy', look })
}

/** One thing, maybe doing something. */
export function one(f: Figure.Figure, move: Picture.Motion = 'still'): SkySight {
  return create({ kind: 'one', figure: f }, null, true, move)
}

/** Two things, the first maybe doing something; `partner` false leaves the second out. */
export function two(a: Figure.Figure, r: Picture.Relation, b: Figure.Figure, move: Picture.Motion = 'still', partner = true): SkySight {
  return create({ kind: 'two', first: a, relation: r, second: b }, null, partner, move)
}

/** How many parts it differs from `other` in (a whole other thing counts as one). */
export function differences(sight: SkySight, other: SkySight): number {
  const moves = sight.move === other.move ? 0 : 1
  const a = sight.kind
  const b = other.kind
  if (a.kind === 'toy' && b.kind === 'toy') return Picture.differences(a.look, b.look)
  if (a.kind === 'one' && b.kind === 'one') return Figure.differences(a.figure, b.figure) + moves
  if (a.kind === 'two' && b.kind === 'two') {
    const second = sight.partner && other.partner
      ? Figure.differences(a.second, b.second)
      : (sight.partner === other.partner ? 0 : 1)
    return Figure.differences(a.first, b.first) + (a.relation === b.relation ? 0 : 1) + second + moves
  }
  if (!kindEquals(a, b)) return 1
  return (tintEquals(sight.tint, other.tint) ? 0 : 1) + (sight.partner === other.partner ? 0 : 1) + moves
}

/** The Swift `Equatable` equality (`==`): the same kind, tint, partner and move. */
export function equals(sight: SkySight, other: SkySight): boolean {
  return kindEquals(sight.kind, other.kind) && tintEquals(sight.tint, other.tint) && sight.partner === other.partner
    && sight.move === other.move
}

/** `Kind`'s synthesized `==`: the same case with equal payloads. */
function kindEquals(a: Kind, b: Kind): boolean {
  switch (a.kind) {
    case 'seated':
      return b.kind === 'seated' && a.critter === b.critter && a.seat === b.seat
    case 'toy':
      return b.kind === 'toy' && ThingLook.equals(a.look, b.look)
    case 'one':
      return b.kind === 'one' && Figure.equals(a.figure, b.figure)
    case 'two':
      return b.kind === 'two' && Figure.equals(a.first, b.first) && a.relation === b.relation
        && Figure.equals(a.second, b.second)
    default:
      return a.kind === b.kind
  }
}

/** `Color?`'s `==`: both none, or the same four components. */
function tintEquals(a: Color.Color | null, b: Color.Color | null): boolean {
  if (a === null || b === null) return a === b
  return a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a
}
