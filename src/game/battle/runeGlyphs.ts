// Port of FairyWings/Game/Battle/SpellMagic.swift (RuneGlyphs)
// SKELETON: signatures only
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

/** One straight stroke of a rune, from (ax, ay) to (bx, by) in its unit box (Swift's `SIMD4`
 *  `seg(a, b, c, d)`: x, y, z, w). */
export type Stroke = { readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number }

function seg(ax: number, ay: number, bx: number, by: number): Stroke {
  return { ax, ay, bx, by }
}

/** Twelve made-up ancient runes as straight strokes in a unit box (x and y −0.5 … 0.5): what's
 *  drawn until `rune-1` … `rune-12` are painted. */
export const count = 12

export const strokes: readonly (readonly Stroke[])[] = [
  [seg(-0.2, -0.5, -0.2, 0.5), seg(-0.2, -0.1, 0.3, -0.5), seg(-0.2, 0.2, 0.3, -0.2)],
  [seg(-0.25, -0.5, -0.25, 0.5), seg(-0.25, -0.5, 0.25, 0), seg(0.25, 0, 0.25, 0.5)],
  [seg(0, -0.5, 0, 0.5), seg(0, -0.15, 0.35, -0.35), seg(0, -0.15, -0.35, -0.35)],
  [seg(-0.3, -0.5, 0.3, 0.5), seg(0.3, -0.5, -0.3, 0.5)],
  [seg(-0.25, -0.5, -0.25, 0.5), seg(-0.25, -0.5, 0.3, -0.2), seg(0.3, -0.2, -0.25, 0.05), seg(-0.25, 0.05, 0.3, 0.5)],
  [seg(0, -0.5, 0.35, 0), seg(0.35, 0, 0, 0.5), seg(0, 0.5, -0.35, 0), seg(-0.35, 0, 0, -0.5)],
  [seg(0, -0.5, 0, 0.5), seg(-0.35, -0.2, 0.35, 0.2), seg(0.35, -0.2, -0.35, 0.2)],
  [seg(-0.3, -0.5, 0.3, -0.1), seg(0.3, -0.1, -0.3, 0.3), seg(-0.3, 0.3, 0.1, 0.5)],
  [seg(-0.3, -0.5, -0.3, 0.5), seg(0.3, -0.5, 0.3, 0.5), seg(-0.3, -0.5, 0.3, 0.5), seg(0.3, -0.5, -0.3, 0.5)],
  [seg(0, -0.5, -0.35, 0.05), seg(-0.35, 0.05, 0.35, 0.05), seg(0.35, 0.05, 0, -0.5), seg(0, 0.05, 0, 0.5)],
  [seg(-0.3, 0.5, 0, -0.5), seg(0, -0.5, 0.3, 0.5), seg(-0.15, 0, 0.15, 0)],
  [seg(0, -0.5, 0, 0.5), seg(0, -0.5, 0.35, -0.2), seg(0, -0.1, 0.35, 0.2), seg(0, 0.5, -0.3, 0.2)],
]

/** Rune `i` (any number: it wraps), `size` tall, in `color` (its glow; the strokes are white) faded
 *  by `alpha` (Swift's `color.a`), with a glow behind it. Frame path. */
export function draw(
  _r: Quads.Quads, _art: BattleArt.BossThings | null, _i: number, _x: number, _y: number, _size: number, _rotation: number,
  _color: Color.Color, _alpha: number,
): void {
  return notPorted('RuneGlyphs.draw')
}
