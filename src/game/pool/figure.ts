// Port of FairyWings/Game/Pool/Picture.swift (Figure)
// SKELETON: signatures only

import { notPorted } from '../notPorted'
import type * as ThingColor from '../reading/thingColor'
import type * as Picture from './picture'

export type Size = 'small' | 'normal' | 'big'

/** One of the things a picture is made of, in a colour (null: as painted) and a size. A Swift value
 *  type; pictures share figures read only. */
export type Figure = {
  thing: Picture.Thing
  tint: ThingColor.ThingColor | null
  size: Size
}

export function create(_thing: Picture.Thing, _tint: ThingColor.ThingColor | null = null, _size: Size = 'normal'): Figure {
  return notPorted('Figure.create')
}

/** A size's scale on the thing's usual size (small 0.58, normal 1, big 1.3). */
export function scale(_size: Size): number {
  return notPorted('Figure.Size.scale')
}

/** A whole other thing counts as one part; otherwise its colour and its size. */
export function differences(_f: Figure, _other: Figure): number {
  return notPorted('Figure.differences')
}
