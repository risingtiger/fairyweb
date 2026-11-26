// Reads back what a headless `Quads` frame holds, and turns the Swift golden harness's recorded
// calls (tests/game/fx/swift-golden/Stubs.swift) into what `Quads` writes for the same arguments,
// so the two compare quad by quad.
//
// A quad is its 16 numbers as the GPU gets them — `u0 v0 u1 v1 x y w h` (centre and size; the view
// is centred on 0, 0), the premultiplied colour (alpha 0 when additive: Swift's straight colour and
// the port's colour × alpha meet here), `rotation skew param shape` — and whether it went through
// a glow layer. The layers' composite quads are read apart (`composites`), and the Swift side's are
// worked out from its calls with the iOS renderer's own rules (`endGlowLayer`: at most two layers,
// an empty or off-screen layer gives its slot back, the rectangle is the layer's quads' rotated
// bounds plus two glow-layer pixels, clipped to the screen).
import * as Quads from '../../../src/engine/render/quads'
import { FLAGS_SHIFT, QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'
import { QuadFlags, Shape } from '../../../src/engine/render/shape'

export type Quad = { glow: boolean; values: number[] }
/** A glow layer's composite: its rectangle's centre and size in clip space (−1…1). */
export type Composite = { x: number; y: number; w: number; h: number }
export type Frame = { quads: Quad[]; composites: Composite[]; marks: number[] }

/** The iPad Pro 12.9's drawable, and its half-resolution glow layer. */
const DRAWABLE_W = 2732
const DRAWABLE_H = 2048
const GLOW_W = Math.ceil(DRAWABLE_W * Quads.Tuning.glowScale)
const GLOW_H = Math.ceil(DRAWABLE_H * Quads.Tuning.glowScale)
const VIEW_W = (1080 * DRAWABLE_W) / DRAWABLE_H

export function headless(): Quads.Quads {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, DRAWABLE_W, DRAWABLE_H)
  return r
}

/** Starts a frame with the plain screen view centred on (0, 0), so quad centres are world points. */
export function begin(r: Quads.Quads): void {
  Quads.beginFrame(r)
  Quads.setView(r, 0, 0, VIEW_W, 1080)
}

/** The frame's quads; `rawMarks` (quad counts taken while drawing) come back as indices into
 *  `quads`. */
export function read(r: Quads.Quads, rawMarks: number[] = []): Frame {
  const quads: Quad[] = []
  const composites: Composite[] = []
  const marks = rawMarks.map(() => -1)
  let b = 0
  for (let q = 0; q <= r.quadCount; q++) {
    rawMarks.forEach((m, i) => {
      if (m === q) marks[i] = quads.length
    })
    if (q === r.quadCount) break
    while (b + 1 < r.batchesUsed && r.batchStart[b + 1] <= q) b++
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    const values = Array.from(r.data.subarray(o, o + 16))
    const packed = values[15]
    const flags = Math.floor(packed / (1 << FLAGS_SHIFT))
    values[15] = packed & 0xff
    if (values[15] === Shape.texture && flags & QuadFlags.fullScreen) {
      composites.push({ x: values[4], y: values[5], w: values[6], h: values[7] })
      continue
    }
    quads.push({ glow: r.batchTarget[b] !== 0, values })
  }
  return { quads, composites, marks }
}

export type SwiftFrame = { quads: Quad[]; atlas: number[][]; composites: Composite[]; effectsAt: number }

/** The Swift calls as `Quads` would write them. `atlas` calls (the painted door) come back apart;
 *  `effectsAt` is where the `[9]` marker (Effects.draw begins) fell, −1 without one. */
export function fromSwift(calls: number[][]): SwiftFrame {
  const quads: Quad[] = []
  const atlas: number[][] = []
  const glow = glowLayers()
  let effectsAt = -1
  for (const c of calls) {
    if (c[0] === 2) glow.begin()
    else if (c[0] === 3) glow.end()
    else if (c[0] === 4) atlas.push(c)
    else if (c[0] === 9) effectsAt = quads.length
    else {
      const values = c[0] === 1 ? orbQuad(c) : shapeQuad(c)
      quads.push({ glow: glow.add(values), values })
    }
  }
  return { quads, atlas, composites: glow.composites, effectsAt }
}

type GlowLayers = { composites: Composite[]; begin: () => void; add: (v: number[]) => boolean; end: () => void }

/** iOS `QuadRenderer`'s glow-layer bookkeeping, replayed over recorded calls. */
function glowLayers(): GlowLayers {
  let used = 0
  let target = 0
  let count = 0
  let minX = 0
  let minY = 0
  let maxX = 0
  let maxY = 0
  const composites: Composite[] = []
  const sx = 2 / VIEW_W
  const sy = -2 / 1080
  return {
    composites,
    begin: () => {
      if (target !== 0 || used >= Quads.Tuning.maxGlowLayers) return
      target = used + 1
      count = 0
      minX = Infinity
      minY = Infinity
      maxX = -Infinity
      maxY = -Infinity
    },
    // True when the quad goes into the open layer (its bounds grow it).
    add: (v) => {
      if (target === 0) return false
      count++
      const halfY = 0.5 * Math.abs(v[7])
      const hx = 0.5 * Math.abs(v[6]) + Math.abs(v[13]) * halfY
      const rotation = v[12]
      const c = Math.abs(Math.cos(rotation))
      const s = Math.abs(Math.sin(rotation))
      const ex = (rotation !== 0 ? hx * c + halfY * s : hx) * Math.abs(sx)
      const ey = (rotation !== 0 ? hx * s + halfY * c : halfY) * Math.abs(sy)
      minX = Math.min(minX, v[4] * sx - ex)
      minY = Math.min(minY, v[5] * sy - ey)
      maxX = Math.max(maxX, v[4] * sx + ex)
      maxY = Math.max(maxY, v[5] * sy + ey)
      return true
    },
    end: () => {
      if (target === 0) return
      target = 0
      used++
      const loX = Math.max(minX - 4 / GLOW_W, -1)
      const loY = Math.max(minY - 4 / GLOW_H, -1)
      const hiX = Math.min(maxX + 4 / GLOW_W, 1)
      const hiY = Math.min(maxY + 4 / GLOW_H, 1)
      if (count === 0 || hiX <= loX || hiY <= loY) {
        used--
        return
      }
      composites.push({ x: (loX + hiX) / 2, y: (loY + hiY) / 2, w: (hiX - loX) * 1.002, h: (hiY - loY) * 1.002 })
    },
  }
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

/** The indices of particle quads in a frame: `particles` quads after the motes from `effectsAt`
 *  (the world pool, one quad per particle), and the last `big` quads of the first glow layer (the
 *  ceremony's burst pool, drawn last inside it). */
export function particleQuads(quads: Quad[], effectsAt: number, motes: number, particles: number, big: number): Set<number> {
  const out = new Set<number>()
  if (effectsAt >= 0) for (let i = 0; i < particles; i++) out.add(effectsAt + motes + i)
  if (big === 0) return out
  let end = quads.findIndex((q) => q.glow)
  while (end >= 0 && end < quads.length && quads[end].glow) end++
  for (let i = end - big; i < end; i++) out.add(i)
  return out
}

/** Within `tolerance` of Swift's value relatively, plus 10 × `tolerance` absolutely: Swift's 32-bit
 *  floats lose about 1e-4 of a unit on positions made from big numbers that nearly cancel (a comet
 *  at −400 + 401.2). */
export function close(a: number, b: number, tolerance: number): boolean {
  return Math.abs(a - b) <= tolerance * (10 + Math.abs(b))
}

/** Null when the frames match (every value `close`), else where they first differ. A quad's centre
 *  (values 4 and 5) may also be off by up to `positionBound` world units: particles move by
 *  `x += vx·dt` every step, which iOS adds in 32-bit floats (one rounding of up to an ulp per step)
 *  and the engine's pool in doubles, so after n steps they can sit n ulps apart. */
export function compare(got: Quad[], want: Quad[], tolerance: number, positionBound = 0): string | null {
  if (got.length !== want.length) return `${got.length} quads, Swift drew ${want.length}`
  for (let i = 0; i < got.length; i++) {
    const g = got[i]
    const w = want[i]
    if (g.glow !== w.glow) return `quad ${i} (shape ${w.values[15]}): glow ${g.glow}, Swift ${w.glow}`
    for (let k = 0; k < 16; k++) {
      const moved = (k === 4 || k === 5) && Math.abs(g.values[k] - w.values[k]) <= positionBound
      if (!moved && !close(g.values[k], w.values[k], tolerance)) {
        return `quad ${i} (shape ${w.values[15]}) value ${k}: ${g.values[k]}, Swift ${w.values[k]}`
      }
    }
  }
  return null
}

/** Null when the glow layers' composites match in number and rectangle, else how they differ. */
export function compareComposites(got: Composite[], want: Composite[], tolerance: number): string | null {
  if (got.length !== want.length) return `${got.length} glow composites, Swift ${want.length}`
  for (let i = 0; i < got.length; i++) {
    const g = got[i]
    const w = want[i]
    const same = close(g.x, w.x, tolerance) && close(g.y, w.y, tolerance) && close(g.w, w.w, tolerance)
      && close(g.h, w.h, tolerance)
    if (!same) return `composite ${i}: ${JSON.stringify(g)}, Swift ${JSON.stringify(w)}`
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
