// Stands in for game/reading/meadowArt in drawCalls.ts: its names, a placeholder art (only its
// presence matters: the toys' drawing is ClueThing's, recorded) and Swift's `SkyFrame.markPoint`.
import type { Vec2 } from '../../../../src/engine/core/math'
import type * as SkyFrame from '../../../../src/game/clouds/skyFrame'

export const atlas = 'meadow-things'
export const folder = 'sprites/meadow-things'

export function create(a: unknown): object | null {
  return a === null ? null : { stub: true }
}

export function markPoint(
  f: SkyFrame.SkyFrame, x: number, y: number, width: number, height: number | null, rotation: number, out: Vec2,
): Vec2 {
  if (!f.hasMark) {
    out.x = x
    out.y = y
    return out
  }
  const sx = width / f.span.x
  const sy = height === null ? sx : height / f.span.y
  const ox = (f.mark.x - f.anchor.x) * sx
  const oy = (f.mark.y - f.anchor.y) * sy
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  out.x = x + ox * c - oy * s
  out.y = y + ox * s + oy * c
  return out
}
