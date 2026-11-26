// Port of FairyWings/Game/Battle/SpellMagic.swift (RuneGlyphs)
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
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
  r: Quads.Quads, art: BattleArt.BossThings | null, i: number, x: number, y: number, size: number, rotation: number,
  color: Color.Color, alpha: number,
): void {
  const k = i % count
  if (art !== null && art.runes.length > 0) {
    CloudsArt.atlasPart(r, art.texture, art.runes[k % art.runes.length], x, y, size, null, rotation, Color.WHITE, alpha)
    return
  }
  Quads.shape(r, Shape.glow, x, y, size * 1.7, size * 1.7, color, 0.45 * alpha, Blend.additive, 0.5)
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  const thick = Math.max(3, 0.09 * size)
  for (const seg of strokes[k]) {
    const ax = seg.ax * size
    const ay = seg.ay * size
    const bx = seg.bx * size
    const by = seg.by * size
    const dx = bx - ax
    const dy = by - ay
    const len = Math.sqrt(dx * dx + dy * dy)
    const mx = (ax + bx) / 2
    const my = (ay + by) / 2
    Quads.shape(r, Shape.box, x + mx * c - my * s, y + mx * s + my * c, len + thick, thick, Color.WHITE, alpha, Blend.alpha, 1,
      Math.atan2(dy, dx) + rotation)
  }
}
