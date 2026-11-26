// Stands in for engine/render/quads in drawCalls.ts: records shapes (the golden's `shape` rows).
import type * as Color from '../../../../src/engine/render/color'
import { calls } from './recorder'

export type Quads = { readonly stub: true }

export function create(): Quads {
  return { stub: true }
}

export function shape(
  _r: Quads, shape: number, x: number, y: number, w: number, h: number, color: Color.Color, alpha = 1, blend = 0, param = 0,
  rotation = 0,
): void {
  calls.push(['shape', shape, x, y, w, h, color.r, color.g, color.b, color.a * alpha, blend, param, rotation])
}

export function setView(): void {}

export function screenWidth(): number {
  return 1440
}
