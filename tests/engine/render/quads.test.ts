// Port of FairyWingsTests/RenderTests.swift (the batching and glow-layer tests, headless) plus the
// web renderer's own: instance data, batching by texture, views, gaps, glow bounds, dropping.
// The GPU tests (texture bytes, the additive blend) are pixel readbacks in the demo
// (`?demo=render`, `window.__readback`), reported in docs/engine/render.md.
import { describe, expect, test } from 'bun:test'
import type * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import {
  FLAGS_SHIFT, GAPS_BASE, QUAD_VEC4S, QUADS_BASE, VIEW_SHIFT, VIEW_VEC4S, VIEWS_BASE,
} from '../../../src/engine/render/shaderTypes'
import { Blend, QuadFlags, Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'

function smallTexture(i: number, repeatU = false): Texture.Texture {
  return Texture.create(null, `t${i}`, 4, 4, repeatU)
}

function makeRenderer(width = 64, height = 64): Quads.Quads {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, width, height)
  return r
}

/** The quad's 16 floats. */
function quadData(r: Quads.Quads, i: number): number[] {
  const o = (QUADS_BASE + i * QUAD_VEC4S) * 4
  return Array.from(r.data.subarray(o, o + 16))
}

function packed(r: Quads.Quads, i: number): { shape: number; view: number; flags: number } {
  const word = quadData(r, i)[15]!
  return { shape: word & 255, view: (word >> VIEW_SHIFT) & 255, flags: word >> FLAGS_SHIFT }
}

function viewData(r: Quads.Quads, i: number): number[] {
  const o = (VIEWS_BASE + i * VIEW_VEC4S) * 4
  return Array.from(r.data.subarray(o, o + 16))
}

/** A 2 × 1 sheet of 100 × 50 cells, pivot at the bottom centre. */
function makeSheet(texture: Texture.Texture): SpriteSheet.SpriteSheet {
  const frame = (name: string, x: number): SpriteSheet.Frame => ({
    name, x, y: 0, w: 100, h: 50, u0: x / 200, v0: 0, u1: (x + 100) / 200, v1: 1, headX: 0, headY: 0, sockets: [],
  })
  return {
    texture, cellW: 100, cellH: 50, pivotX: 50, pivotY: 50, pivotFractionX: 0.5, pivotFractionY: 1,
    frames: [frame('a', 0), frame('b', 100)], clips: new Map(), frameIndex: new Map(), socketNames: new Map(),
  }
}

describe('RenderTests (ported)', () => {
  test('a new texture starts a draw; shapes and view switches never split one', () => {
    // iOS: the ninth texture starts the second draw (8 slots per draw). The web binds one texture
    // per draw, so each of the nine textures starts its own.
    const r = makeRenderer()
    const textures = Array.from({ length: 9 }, (_, i) => smallTexture(i))
    Quads.beginFrame(r)
    textures.forEach((t, i) => {
      Quads.image(r, t, i, 0, 10, 10)
      Quads.shape(r, Shape.disc, 0, 0, 5, 5, Color.WHITE)
      Quads.setView(r, i, 0, 100, 100) // view switches are free
    })
    Quads.endFrame(r)
    expect(r.quadCount).toBe(18)
    expect(r.drawCount).toBe(9)
    expect(r.glowDrawCount).toBe(0)
  })

  test('the glow layer adds one pass and one composite quad', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.shape(r, Shape.disc, 0, 0, 50, 50, Color.WHITE)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 0, 0, 900, 900, Color.WHITE, 1, Blend.additive)
    Quads.shape(r, Shape.glow, 0, 0, 400, 400, Color.WHITE)
    Quads.endGlowLayer(r)
    Quads.shape(r, Shape.disc, 0, 0, 50, 50, Color.WHITE)
    // An empty glow layer costs nothing.
    Quads.beginGlowLayer(r)
    Quads.endGlowLayer(r)
    Quads.endFrame(r)
    expect(r.quadCount).toBe(5) // two discs, two glows and one composite
    expect(r.glowLayerCount).toBe(1)
    expect(r.glowDrawCount).toBe(1)
    expect(r.drawCount).toBe(3) // main before, glow pass, main after
  })

  test('the glow-layer fallback draws inline', () => {
    const r = makeRenderer()
    r.glowLayersEnabled = false
    Quads.beginFrame(r)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 0, 0, 900, 900, Color.WHITE, 1, Blend.additive)
    Quads.endGlowLayer(r)
    Quads.endFrame(r)
    expect(r.quadCount).toBe(1)
    expect(r.glowLayerCount).toBe(0)
    expect(r.drawCount).toBe(1)
  })
})

describe('batching', () => {
  test('runs of one texture stay one draw across shapes, views and blends', () => {
    const r = makeRenderer()
    const a = smallTexture(0)
    Quads.beginFrame(r)
    Quads.shape(r, Shape.star, 0, 0, 5, 5, Color.WHITE) // shapes first: the batch has no texture yet
    Quads.image(r, a, 0, 0, 10, 10)
    Quads.shape(r, Shape.glow, 0, 0, 5, 5, Color.WHITE, 1, Blend.additive)
    Quads.setViewStyle(r, 0, 0, 100, 100, { ...Quads.PLAIN_STYLE, saturation: 0.5 })
    Quads.image(r, a, 0, 0, 10, 10, 0, 0, 1, 1, Color.WHITE, 1, Blend.additive)
    Quads.endFrame(r)
    expect(r.drawCount).toBe(1)
    expect(r.batchTexture[0]).toBe(a)
  })

  test('A B A is three draws, in submission order', () => {
    const r = makeRenderer()
    const a = smallTexture(0)
    const b = smallTexture(1)
    Quads.beginFrame(r)
    Quads.image(r, a, 0, 0, 10, 10)
    Quads.image(r, b, 0, 0, 10, 10)
    Quads.image(r, a, 0, 0, 10, 10)
    Quads.endFrame(r)
    expect(r.drawCount).toBe(3)
    expect([0, 1, 2].map((i) => r.batchTexture[i])).toEqual([a, b, a])
    expect([0, 1, 2].map((i) => r.batchStart[i])).toEqual([0, 1, 2])
  })

  test('out of batches, textured quads are lost but shapes still land in the last batch', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    for (let i = 0; i < Quads.Tuning.maxBatches + 4; i++) Quads.image(r, smallTexture(i), 0, 0, 1, 1)
    Quads.shape(r, Shape.disc, 0, 0, 1, 1, Color.WHITE)
    Quads.endFrame(r)
    expect(r.drawCount).toBe(Quads.Tuning.maxBatches)
    expect(r.quadCount).toBe(Quads.Tuning.maxBatches + 1)
    expect(r.lostQuads).toBe(4)
  })

  test('wrapU needs a texture that repeats in U', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    expect(() => Quads.image(r, smallTexture(0), 0, 0, 1, 1, 0, 0, 2, 1, Color.WHITE, 1, Blend.alpha, 0, 0, true)).toThrow()
    Quads.image(r, smallTexture(1, true), 0, 0, 1, 1, 0, 0, 2, 1, Color.WHITE, 1, Blend.alpha, 0, 0, true)
    Quads.endFrame(r)
    expect(r.quadCount).toBe(1)
  })
})

describe('quad dropping', () => {
  test('quads past 16 384 are dropped and counted, and the count resets next frame', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    for (let i = 0; i < Quads.Tuning.maxQuads + 10; i++) Quads.shape(r, Shape.glow, 0, 0, 1, 1, Color.WHITE)
    Quads.endFrame(r)
    expect(r.quadCount).toBe(Quads.Tuning.maxQuads)
    expect(r.droppedQuads).toBe(10)
    expect(r.drawCount).toBe(1)
    Quads.beginFrame(r)
    Quads.endFrame(r)
    expect(r.droppedQuads).toBe(0)
  })
})

describe('instance data', () => {
  test('a shape: centre relative to the view, premultiplied colour, param, packed word', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.setView(r, 1000, -300, 1440, 1080)
    Quads.shape(r, Shape.ring, 1010, -280, 40, 30, Color.rgba(255, 0, 0, 0.5), 0.5, Blend.alpha, 0.1, 0.25)
    Quads.shape(r, Shape.glow, 0, 0, 1, 1, Color.rgba(0, 255, 0, 1), 1, Blend.additive)
    const q = quadData(r, 0)
    expect(q.slice(4, 8)).toEqual([10, 20, 40, 30])
    expect(q[8]).toBeCloseTo(0.25)
    expect(q.slice(9, 11)).toEqual([0, 0])
    expect(q[11]).toBeCloseTo(0.25)
    expect(q[12]).toBeCloseTo(0.25)
    expect(q[14]).toBeCloseTo(0.1)
    expect(packed(r, 0)).toEqual({ shape: Shape.ring, view: 1, flags: 0 })
    const additive = quadData(r, 1)
    expect(additive.slice(8, 12)).toEqual([0, 1, 0, 0]) // additive: colour kept, alpha 0
  })

  test('orb and island extras', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.orb(r, 0, 0, 100, Color.rgb(0, 0, 255), 0.5, Color.rgba(255, 255, 0, 0.5), 0.5, 0.3, 0.6)
    Quads.shape(r, Shape.orb, 0, 0, 100, 100, Color.rgba(255, 0, 0, 1))
    Quads.shape(r, Shape.island, 0, 0, 400, 100, Color.WHITE, 1, Blend.alpha, 2.5)
    const orb = quadData(r, 0)
    expect(orb.slice(0, 4).map((v) => +v.toFixed(4))).toEqual([0.25, 0.25, 0, 0.3])
    expect(orb[14]).toBeCloseTo(0.6)
    expect(orb[11]).toBeCloseTo(0.5)
    const viaShape = quadData(r, 1)
    expect(viaShape.slice(0, 4).map((v) => +v.toFixed(4))).toEqual([1, 0.3, 0.3, 0.4]) // core 30 % toward white, ratio 0.4
    expect(viaShape[14]).toBeCloseTo(0.2)
    const island = quadData(r, 2)
    expect(island.slice(0, 4)).toEqual([4, 3, 0, 0]) // aspect, seed rounded half away from zero
    expect(island[14]).toBe(0)
  })

  test('sprites sit on their pivot; flipX mirrors; rotation and skew move the centre like the quad', () => {
    const r = makeRenderer()
    const sheet = makeSheet(smallTexture(0))
    Quads.beginFrame(r)
    Quads.setView(r, 0, 0, 1440, 1080)
    Quads.sprite(r, sheet, 1, 100, 200, 2)
    Quads.sprite(r, sheet, 0, 100, 200, 2, true)
    Quads.spriteScaled(r, sheet, 0, 0, 0, 1, 1, Color.WHITE, 1, Blend.alpha, Math.PI / 2, 0.5, 0, 0.25)
    Quads.sprite(r, sheet, 7, 0, 0) // no such frame: nothing
    expect(r.quadCount).toBe(3)
    const a = quadData(r, 0)
    expect(a.slice(0, 4)).toEqual([0.5, 0, 1, 1])
    expect(a.slice(4, 8)).toEqual([100, 150, 200, 100]) // half a cell (×2) above the feet
    const flipped = quadData(r, 1)
    expect(flipped[6]).toBe(-200)
    const turned = quadData(r, 2)
    // Offset (0, −25), sheared by 0.5 → (−12.5, −25), turned 90° clockwise → (25, −12.5).
    expect(turned[4]).toBeCloseTo(25)
    expect(turned[5]).toBeCloseTo(-12.5)
    expect(turned[13]).toBeCloseTo(0.5)
    expect(turned[14]).toBeCloseTo(0.25) // the hue turn replaces the flash
    expect(packed(r, 2).flags).toBe(QuadFlags.hue)
  })

  test('imagePaint and flash', () => {
    const r = makeRenderer()
    const t = smallTexture(0)
    Quads.beginFrame(r)
    Quads.imagePaint(r, t, 0, 0, 10, 10, 0, 0, 1, 1, Color.rgba(255, 128, 0, 1), 0.5, 0.6)
    Quads.image(r, t, 0, 0, 10, 10, 0, 0, 1, 1, Color.WHITE, 1, Blend.alpha, 0, 0.7)
    expect(packed(r, 0).flags).toBe(QuadFlags.paint)
    expect(quadData(r, 0)[14]).toBeCloseTo(0.6)
    expect(quadData(r, 0)[11]).toBeCloseTo(0.5)
    expect(quadData(r, 1)[14]).toBeCloseTo(0.7)
  })

  test('skins draw their picture instead, keeping only the alpha', () => {
    const r = makeRenderer()
    const t = smallTexture(0)
    Quads.setSkin(r, Shape.heart, { texture: t, u0: 0.5, v0: 0, u1: 1, v1: 0.5, w: 1.2, h: 1.1 })
    Quads.beginFrame(r)
    Quads.shape(r, Shape.heart, 0, 0, 100, 100, Color.rgba(255, 0, 0, 0.5), 0.5, Blend.additive)
    Quads.setSkin(r, Shape.heart, null)
    Quads.shape(r, Shape.heart, 0, 0, 100, 100, Color.WHITE)
    const skinned = quadData(r, 0)
    expect(packed(r, 0).shape).toBe(Shape.texture)
    expect(skinned.slice(0, 8).map((v) => +v.toFixed(4))).toEqual([0.5, 0, 1, 0.5, 0, 0, 120, 110])
    expect(skinned.slice(8, 12)).toEqual([0.25, 0.25, 0.25, 0.25]) // white at alpha 0.25, alpha-blended
    expect(packed(r, 1).shape).toBe(Shape.heart)
    expect(r.batchTexture[0]).toBe(t)
  })
})

describe('views', () => {
  test('the frame starts on the screen view; setView writes scale and style', () => {
    const r = makeRenderer(2000, 1000)
    Quads.beginFrame(r)
    expect(Quads.screenWidth(r)).toBe(2160)
    expect(r.viewWidth).toBe(2160)
    Quads.setViewStyle(r, 5, 6, 1600, 1080, {
      saturation: 0.82, hazeColor: Color.rgb(170, 205, 245), hazeAmount: 0.26, topFade: 0.2, imageHeight: 800,
      raggedWidth: 120, raggedOverhang: 60,
    })
    Quads.image(r, smallTexture(0), 0, 0, 1, 1)
    const v = viewData(r, 1)
    expect(v[0]).toBeCloseTo(2 / 1600)
    expect(v[1]).toBeCloseTo(-2 / 1080)
    expect(v.slice(2, 4).map((x) => +x.toFixed(4))).toEqual([800, 0.2])
    expect(v.slice(4, 8).map((x) => +x.toFixed(4))).toEqual([+(170 / 255).toFixed(4), +(205 / 255).toFixed(4), +(245 / 255).toFixed(4), 0.26])
    expect(v[8]).toBeCloseTo(0.82)
    expect(v[10]).toBe(0)
    expect(packed(r, 0)).toEqual({ shape: Shape.texture, view: 1, flags: QuadFlags.styled })
    expect(r.viewCount).toBe(2)
  })

  test('a 49th view reuses the 48th', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    for (let i = 1; i < 60; i++) Quads.setView(r, i, 0, 100, 100)
    Quads.shape(r, Shape.disc, 0, 0, 1, 1, Color.WHITE)
    Quads.endFrame(r)
    expect(r.viewCount).toBe(Quads.Tuning.maxViews)
    expect(packed(r, 0).view).toBe(Quads.Tuning.maxViews - 1)
    expect(r.drawCount).toBe(1)
  })

  test('gaps: relative to the view, seeded by their own position, at most 16 across views', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    const gaps = [{ left: 1250, right: 1390 }, { left: -1950, right: -1800 }]
    Quads.setViewGaps(r, 1000, 0, 1440, 1080, Quads.PLAIN_STYLE, gaps, 2)
    Quads.image(r, smallTexture(0), 0, 0, 1, 1)
    const g0 = Array.from(r.data.subarray(GAPS_BASE * 4, GAPS_BASE * 4 + 8))
    expect(g0.slice(0, 3)).toEqual([250, 390, 179 % 113]) // round(1250 / 7) = 179
    expect(g0.slice(4, 7)).toEqual([-2950, -2800, -(279 % 113)]) // round(-278.57) = -279, remainder keeps the sign
    const v = viewData(r, 1)
    expect(v.slice(9, 11)).toEqual([0, 2])
    expect(packed(r, 0).flags & QuadFlags.styled).toBe(QuadFlags.styled) // gaps alone make a view styled
    const many = Array.from({ length: 20 }, (_, i) => ({ left: i * 1000, right: i * 1000 + 100 }))
    Quads.setViewGaps(r, 0, 0, 1440, 1080, Quads.PLAIN_STYLE, many, 20)
    expect(viewData(r, 2).slice(9, 11)).toEqual([2, 14])
    Quads.setViewGaps(r, 0, 0, 1440, 1080, Quads.PLAIN_STYLE, many, 20)
    expect(viewData(r, 3).slice(9, 11)).toEqual([0, 0]) // none left: no gaps, start 0
  })
})

describe('glow layer', () => {
  test('the composite covers only the layer’s rotated bounds plus two glow pixels', () => {
    const r = makeRenderer(1440, 1080)
    Quads.beginFrame(r) // glow targets 720 × 540
    Quads.setView(r, 0, 0, 1440, 1080)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, -360, -270, 144, 108, Color.WHITE) // clip (−0.5, 0.5) ± (0.1, 0.1)
    Quads.endGlowLayer(r)
    const c = quadData(r, 1)
    const padX = 4 / 720
    const padY = 4 / 540
    expect(c[4]).toBeCloseTo(-0.5)
    expect(c[5]).toBeCloseTo(0.5)
    expect(c[6]).toBeCloseTo((0.2 + 2 * padX) * 1.002, 6)
    expect(c[7]).toBeCloseTo((0.2 + 2 * padY) * 1.002, 6)
    expect(packed(r, 1).flags).toBe(QuadFlags.fullScreen)
    expect(r.batchTexture[2]).toBe(r.glowTextures[0]!)
    expect(r.glowCompositeArea).toBeCloseTo(((0.2 + 2 * padX) * (0.2 + 2 * padY)) / 4)
    Quads.endFrame(r)
    expect(r.glowLayerCount).toBe(1)
  })

  test('a rotated, skewed quad grows the bounds by its bounding box', () => {
    const r = makeRenderer(1440, 1080)
    Quads.beginFrame(r)
    Quads.setView(r, 0, 0, 1440, 1080)
    Quads.beginGlowLayer(r)
    Quads.quad(r, Shape.glow, 0, 0, 100, 50, Math.PI / 4, 1, 0, 0, 0, 0, Color.WHITE)
    Quads.endGlowLayer(r)
    // half (50, 25), skewed hx = 75; turned 45°: ext = (75 + 25) / √2 each way.
    const ext = 100 / Math.SQRT2
    const c = quadData(r, 1)
    expect(c[6]).toBeCloseTo((2 * ext * (2 / 1440) + 8 / 720) * 1.002, 6)
    expect(c[7]).toBeCloseTo((2 * ext * (2 / 1080) + 8 / 540) * 1.002, 6)
  })

  test('an off-screen layer costs nothing; a third layer and an open layer', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.setView(r, 0, 0, 1440, 1080)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 5000, 0, 10, 10, Color.WHITE) // far off to the right
    Quads.endGlowLayer(r)
    expect(r.glowLayersUsed).toBe(0)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 0, 0, 10, 10, Color.WHITE)
    Quads.endGlowLayer(r)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 0, 0, 10, 10, Color.WHITE)
    Quads.endGlowLayer(r)
    Quads.beginGlowLayer(r) // a third: inline
    expect(r.target).toBe(0)
    Quads.shape(r, Shape.glow, 0, 0, 10, 10, Color.WHITE)
    Quads.endGlowLayer(r)
    Quads.endFrame(r)
    expect(r.glowLayerCount).toBe(2)
    expect(r.quadCount).toBe(6) // four glows and two composites
    Quads.beginFrame(r)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 0, 0, 10, 10, Color.WHITE)
    Quads.endFrame(r) // closes the layer itself
    expect(r.glowLayerCount).toBe(1)
    expect(r.quadCount).toBe(2)
  })

  test('glow layers stay out of the main pass draw count, composites join the run after', () => {
    const r = makeRenderer()
    const sheet = makeSheet(smallTexture(0))
    Quads.beginFrame(r)
    Quads.sprite(r, sheet, 0, 0, 0)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, 0, 0, 900, 900, Color.WHITE, 1, Blend.additive)
    Quads.endGlowLayer(r)
    Quads.shape(r, Shape.sparkle, 0, 0, 9, 9, Color.WHITE)
    Quads.sprite(r, sheet, 0, 0, 0)
    Quads.endFrame(r)
    // main: [sprite] [composite, sparkle] [sprite]; glow: [glow]
    expect(r.drawCount).toBe(4)
    expect(r.glowDrawCount).toBe(1)
  })
})

describe('details mutation testing probed', () => {
  test('sprite frames are scaled to a padded texture’s content', () => {
    const r = makeRenderer()
    const sheet = makeSheet(Texture.create(null, 'padded', 200, 50, false, 200 / 204, 50 / 52))
    Quads.beginFrame(r)
    Quads.sprite(r, sheet, 1, 0, 0)
    const q = quadData(r, 0)
    expect(q[0]).toBeCloseTo(0.5 * 200 / 204, 6)
    expect(q[2]).toBeCloseTo(200 / 204, 6)
    expect(q[3]).toBeCloseTo(50 / 52, 6)
  })

  test('haze alone makes a view styled', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.setViewStyle(r, 0, 0, 100, 100, { ...Quads.PLAIN_STYLE, hazeAmount: 0.1 })
    Quads.image(r, smallTexture(0), 0, 0, 1, 1)
    Quads.setViewStyle(r, 0, 0, 100, 100, Quads.PLAIN_STYLE)
    Quads.image(r, smallTexture(0), 0, 0, 1, 1)
    expect(packed(r, 0).flags).toBe(QuadFlags.styled)
    expect(packed(r, 1).flags).toBe(0)
  })

  test('the orb shape’s core is the colour 30 % toward white in every channel', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.shape(r, Shape.orb, 0, 0, 10, 10, Color.rgba(51, 102, 153, 0.5))
    const q = quadData(r, 0)
    const core = [0.2, 0.4, 0.6].map((c) => (c + (1 - c) * 0.3) * 0.5)
    expect(q[0]).toBeCloseTo(core[0]!, 6)
    expect(q[1]).toBeCloseTo(core[1]!, 6)
    expect(q[2]).toBeCloseTo(core[2]!, 6)
  })

  test('a gap seed rounds half away from zero, also when negative', () => {
    const r = makeRenderer()
    Quads.beginFrame(r)
    Quads.setViewGaps(r, 0, 0, 1440, 1080, Quads.PLAIN_STYLE, [{ left: -171.5, right: 0 }, { left: 171.5, right: 300 }], 2)
    expect(r.data[GAPS_BASE * 4 + 2]).toBe(-25) // -24.5 → -25 (Math.round would give -24)
    expect(r.data[GAPS_BASE * 4 + 6]).toBe(25)
  })
})

