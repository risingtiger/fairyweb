// Stands in for game/clouds/cloudsArt in drawCalls.ts: records `atlasPart` (the golden's rows).
import type * as Color from '../../../../src/engine/render/color'
import type * as SkyFrame from '../../../../src/game/clouds/skyFrame'
import { calls } from './recorder'

export function folder(name: string): string {
  return `sprites/${name}`
}

export function atlasPart(
  _r: unknown, _texture: unknown, f: SkyFrame.SkyFrame, x: number, y: number, width: number, height: number | null = null,
  rotation = 0, color: Color.Color, alpha = 1, flash = 0, paint: Color.Color | null = null, paintAlpha = 1, lightness = 0.8,
): void {
  const p = paint === null ? [-1, -1, -1, -1] : [paint.r, paint.g, paint.b, paint.a * paintAlpha]
  calls.push(['atlasPart', f.u0, f.v0, f.u1, f.v1, x, y, width, height ?? -1, rotation, color.r, color.g, color.b,
    color.a * alpha, flash, ...p, lightness])
}
