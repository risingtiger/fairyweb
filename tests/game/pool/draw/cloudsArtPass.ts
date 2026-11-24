// Stands in for game/clouds/cloudsArt in allocation.ts: Swift's `atlasPart`, line for line, onto the
// real (headless) renderer, so the measured frame goes all the way into Quads.
import * as Color from '../../../../src/engine/render/color'
import * as Quads from '../../../../src/engine/render/quads'
import { Blend } from '../../../../src/engine/render/shape'
import type * as Texture from '../../../../src/engine/render/texture'
import type * as SkyFrame from '../../../../src/game/clouds/skyFrame'

export function folder(name: string): string {
  return `sprites/${name}`
}

export function atlasPart(
  r: Quads.Quads, texture: Texture.Texture, f: SkyFrame.SkyFrame, x: number, y: number, width: number,
  height: number | null = null, rotation = 0, color: Color.Color = Color.WHITE, alpha = 1, flash = 0,
  paint: Color.Color | null = null, paintAlpha = 1, lightness = 0.8,
): void {
  const sx = width / f.span.x
  const sy = height === null ? sx : height / f.span.y
  const ox = (f.w / 2 - f.anchor.x) * sx
  const oy = (f.h / 2 - f.anchor.y) * sy
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  if (paint !== null) {
    Quads.imagePaint(r, texture, x + ox * c - oy * s, y + ox * s + oy * c, f.w * sx, f.h * sy, f.u0, f.v0, f.u1, f.v1, paint,
      paintAlpha * color.a * alpha, lightness, rotation)
    return
  }
  Quads.image(r, texture, x + ox * c - oy * s, y + ox * s + oy * c, f.w * sx, f.h * sy, f.u0, f.v0, f.u1, f.v1, color, alpha,
    Blend.alpha, rotation, flash)
}
