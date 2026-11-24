// Port of FairyWings/Game/Pool/Picture.swift (Figure)

import type * as ThingColor from '../reading/thingColor'
import type * as Picture from './picture'

export type Size = 'small' | 'normal' | 'big'

/** One of the things a picture is made of, in a colour (null: as painted) and a size. A Swift value
 *  type; pictures share figures read only. */
export type Figure = {
  readonly thing: Picture.Thing
  readonly tint: ThingColor.ThingColor | null
  readonly size: Size
}

export function create(thing: Picture.Thing, tint: ThingColor.ThingColor | null = null, size: Size = 'normal'): Figure {
  return { thing, tint, size }
}

/** A size's scale on the thing's usual size (small 0.58, normal 1, big 1.3). */
export function scale(size: Size): number {
  switch (size) {
    case 'small':
      return 0.58
    case 'normal':
      return 1
    case 'big':
      return 1.3
  }
}

/** A whole other thing counts as one part; otherwise its colour and its size. */
export function differences(f: Figure, other: Figure): number {
  if (f.thing !== other.thing) return 1
  return (f.tint === other.tint ? 0 : 1) + (f.size === other.size ? 0 : 1)
}

/** The Swift `Equatable` equality (`==`): the same thing, colour and size. */
export function equals(a: Figure, b: Figure): boolean {
  return a.thing === b.thing && a.tint === b.tint && a.size === b.size
}
