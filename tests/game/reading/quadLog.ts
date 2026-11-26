// Reads back what a draw call submitted, for the turn's draw-order tests: each quad as the GPU will
// read it (shaderTypes.ts: centre, size, premultiplied colour, param, shape), in submission order.
import * as Quads from '../../../src/engine/render/quads'
import { QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'

export type LoggedQuad = {
  shape: number
  x: number
  y: number
  w: number
  h: number
  /** Premultiplied colour; `a` is 0 for additive quads. */
  r: number
  g: number
  b: number
  a: number
  param: number
}

/** The quads `draw` submits into a fresh headless frame in the screen view (glow layers off, so
 *  everything lands inline, in order). */
export function logQuads(draw: (r: Quads.Quads) => void): LoggedQuad[] {
  const q = Quads.create(null)
  q.glowLayersEnabled = false
  Quads.beginFrame(q)
  Quads.setView(q, 0, 0, 1440, 1080)
  draw(q)
  const out: LoggedQuad[] = []
  for (let i = 0; i < q.quadCount; i++) {
    const o = (QUADS_BASE + i * QUAD_VEC4S) * 4
    const d = q.data
    out.push({
      x: d[o + 4], y: d[o + 5], w: d[o + 6], h: d[o + 7], r: d[o + 8], g: d[o + 9], b: d[o + 10], a: d[o + 11],
      param: d[o + 14], shape: d[o + 15] & 0xff,
    })
  }
  Quads.endFrame(q)
  return out
}

/** The quad's colour is (R, G, B) bytes in proportion (premultiplied, any alpha, either blend). */
export function hasColour(q: LoggedQuad, R: number, G: number, B: number): boolean {
  const k = Math.max(q.r, q.g, q.b)
  if (!(k > 0)) return false
  const m = Math.max(R, G, B)
  return Math.abs(q.r / k - R / m) < 0.01 && Math.abs(q.g / k - G / m) < 0.01 && Math.abs(q.b / k - B / m) < 0.01
}

/** Indices of the quads that pass `test`. */
export function where(quads: readonly LoggedQuad[], test: (q: LoggedQuad) => boolean): number[] {
  const out: number[] = []
  quads.forEach((q, i) => {
    if (test(q)) out.push(i)
  })
  return out
}
