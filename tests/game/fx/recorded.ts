// Reads back what a headless `Quads` frame holds, and turns the Swift golden harness's recorded
// calls (tests/game/fx/swift-golden/Stubs.swift) into what `Quads` writes for the same arguments,
// so the two compare quad by quad.
//
// A quad is its 16 numbers as the GPU gets them — `u0 v0 u1 v1 x y w h` (centre and size; the view
// is centred on 0, 0), the premultiplied colour (alpha 0 when additive: Swift's straight colour and
// the port's colour × alpha meet here), `rotation skew param shape` — and whether it went through
// a glow layer. The layers' composite quads are left out (counted).
import * as Quads from '../../../src/engine/render/quads'
import { FLAGS_SHIFT, QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'
import { QuadFlags, Shape } from '../../../src/engine/render/shape'

export type Quad = { glow: boolean; values: number[] }
export type Frame = { quads: Quad[]; composites: number }

export function headless(): Quads.Quads {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2732, 2048)
  return r
}

/** Starts a frame with the plain screen view centred on (0, 0), so quad centres are world points. */
export function begin(r: Quads.Quads): void {
  Quads.beginFrame(r)
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
}

export function read(r: Quads.Quads): Frame {
  const quads: Quad[] = []
  let composites = 0
  let b = 0
  for (let q = 0; q < r.quadCount; q++) {
    while (b + 1 < r.batchesUsed && r.batchStart[b + 1] <= q) b++
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    const values = Array.from(r.data.subarray(o, o + 16))
    const packed = values[15]
    const flags = Math.floor(packed / (1 << FLAGS_SHIFT))
    values[15] = packed & 0xff
    if (values[15] === Shape.texture && flags & QuadFlags.fullScreen) {
      composites++
      continue
    }
    quads.push({ glow: r.batchTarget[b] !== 0, values })
  }
  return { quads, composites }
}

/** The Swift calls as `Quads` would write them. `atlas` calls (the painted door) come back apart. */
export function fromSwift(calls: number[][]): { quads: Quad[]; atlas: number[][]; layers: number } {
  const quads: Quad[] = []
  const atlas: number[][] = []
  let glow = false
  let layers = 0
  for (const c of calls) {
    if (c[0] === 2) {
      glow = true
      layers++
    } else if (c[0] === 3) {
      glow = false
    } else if (c[0] === 4) {
      atlas.push(c)
    } else if (c[0] === 1) {
      quads.push({ glow, values: orbQuad(c) })
    } else {
      quads.push({ glow, values: shapeQuad(c) })
    }
  }
  return { quads, atlas, layers }
}

function premultiplied(r: number, g: number, b: number, a: number, blend: number): number[] {
  return [r * a, g * a, b * a, blend === 1 ? 0 : a]
}

/** `Quads.shape` (the shape-orb's core is its colour 30 % toward white, its ratio the param or 0.4). */
function shapeQuad(c: number[]): number[] {
  const [, shape, x, y, w, h, r, g, b, a, blend, param, rotation] = c
  const colour = premultiplied(r, g, b, a, blend)
  if (shape === Shape.orb) {
    const core = [(r + (1 - r) * 0.3) * a, (g + (1 - g) * 0.3) * a, (b + (1 - b) * 0.3) * a, param > 0 ? param : 0.4]
    return [...core, x, y, w, h, ...colour, rotation, 0, 0.2, shape]
  }
  return [0, 0, 0, 0, x, y, w, h, ...colour, rotation, 0, param, shape]
}

/** `Quads.orb`: the core premultiplied and its ratio in the uv slots, the falloff as the param. */
function orbQuad(c: number[]): number[] {
  const [, x, y, size, hr, hg, hb, ha, cr, cg, cb, ca, ratio, falloff, blend] = c
  return [cr * ca, cg * ca, cb * ca, ratio, x, y, size, size, ...premultiplied(hr, hg, hb, ha, blend), 0, 0, falloff,
    Shape.orb]
}

/** Within `tolerance` of Swift's value relatively, plus 10 × `tolerance` absolutely: Swift's 32-bit
 *  floats lose about 1e-4 of a unit on positions made from big numbers that nearly cancel (a comet
 *  at −400 + 401.2). */
export function close(a: number, b: number, tolerance: number): boolean {
  return Math.abs(a - b) <= tolerance * (10 + Math.abs(b))
}

/** Null when the frames match (every value `close`), else where they first differ. */
export function compare(got: Quad[], want: Quad[], tolerance: number): string | null {
  if (got.length !== want.length) return `${got.length} quads, Swift drew ${want.length}`
  for (let i = 0; i < got.length; i++) {
    const g = got[i]
    const w = want[i]
    if (g.glow !== w.glow) return `quad ${i} (shape ${w.values[15]}): glow ${g.glow}, Swift ${w.glow}`
    for (let k = 0; k < 16; k++) {
      const a = g.values[k]
      const b = w.values[k]
      if (!close(a, b, tolerance)) {
        return `quad ${i} (shape ${w.values[15]}) value ${k}: ${a}, Swift ${b}`
      }
    }
  }
  return null
}

/** The largest difference over matching frames, in units of `close`'s scale (for the report). */
export function worst(got: Quad[], want: Quad[]): number {
  let m = 0
  for (let i = 0; i < Math.min(got.length, want.length); i++) {
    for (let k = 0; k < 16; k++) {
      const b = want[i].values[k]
      m = Math.max(m, Math.abs(got[i].values[k] - b) / (10 + Math.abs(b)))
    }
  }
  return m
}
