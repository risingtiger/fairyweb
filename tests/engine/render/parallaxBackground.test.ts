// FairyWings/Engine/Render/ParallaxBackground.swift: views per layer, world-anchored u in double
// precision, gaps near the view, the drawBeneath slot, and the meadow's layers (Meadow.swift).
import { describe, expect, test } from 'bun:test'
import * as Color from '../../../src/engine/render/color'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import * as ParallaxLayer from '../../../src/engine/render/parallaxLayer'
import * as Quads from '../../../src/engine/render/quads'
import { GAPS_BASE, QUAD_VEC4S, QUADS_BASE, VIEW_VEC4S, VIEWS_BASE } from '../../../src/engine/render/shaderTypes'
import { Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'

const FOG = Color.rgb(170, 205, 245)

function meadow(): ParallaxLayer.ParallaxLayer[] {
  const t = (name: string): Texture.Texture => Texture.create(null, name, 2172, 724, true)
  return [
    ParallaxLayer.create(t('sky'), 1080 / 724, -875, 0.04, 0.05),
    ParallaxLayer.create(t('hills'), 1.15, -705, 0.22, 0.2, 0.82, FOG, 0.26),
    ParallaxLayer.create(t('forest'), 1.61, -950, 0.5, 0.45, 0.88, FOG, 0.14, 110),
    ParallaxLayer.create(t('ground'), 1.474, -366 * 1.474, 1, 1, 1, Color.WHITE, 0, 0, true),
  ]
}

function quad(r: Quads.Quads, i: number): number[] {
  const o = (QUADS_BASE + i * QUAD_VEC4S) * 4
  return Array.from(r.data.subarray(o, o + 16))
}

function view(r: Quads.Quads, i: number): number[] {
  const o = (VIEWS_BASE + i * VIEW_VEC4S) * 4
  return Array.from(r.data.subarray(o, o + 16))
}

describe('ParallaxBackground', () => {
  test('a layer needs a texture that repeats in U', () => {
    expect(() => ParallaxLayer.create(Texture.create(null, 'x', 4, 4), 1, 0, 1, 1)).toThrow()
  })

  test('one quad per layer, world-anchored u, drawBeneath between back and ground, ends on the camera', () => {
    const r = Quads.create(null)
    const bg = ParallaxBackground.create(meadow())
    const camera = { x: 12345.5, y: -500, width: 1440, height: 1080 }
    const holes = [{ left: 12000, right: 12140 }, { left: 30000, right: 30100 }, { left: 13200, right: 13300 }]
    let beneathView = -1
    const beneath = (q: Quads.Quads): void => {
      beneathView = q.viewCount - 1
      Quads.shape(q, Shape.fade, 0, 0, 10, 10, Color.WHITE)
    }
    Quads.beginFrame(r)
    ParallaxBackground.draw(bg, r, camera, holes, beneath)
    expect(r.quadCount).toBe(5)
    expect(r.viewCount).toBe(7) // screen, 3 back layers, camera, ground, camera
    expect(beneathView).toBe(4)
    expect(r.viewWidth).toBe(1440)

    // Each layer is centred on its own view: x = camera.x × factorX, y = restY + (camera.y − restY) × factorY.
    const layers = bg.layers
    for (let i = 0; i < 4; i++) {
      const layer = layers[i]!
      const q = quad(r, i === 3 ? 4 : i)
      const cx = camera.x * layer.factorX
      const x0 = cx - 1440 / 2
      const tile = ParallaxLayer.tileWidth(layer)
      const u0 = x0 / tile - Math.floor(x0 / tile)
      expect(q[0]).toBeCloseTo(u0, 5)
      expect(q[2]! - q[0]!).toBeCloseTo(1440 / tile, 5)
      expect(q[4]).toBe(0)
      const cy = -335 + (camera.y + 335) * layer.factorY
      expect(q[5]).toBeCloseTo(layer.top + ParallaxLayer.height(layer) / 2 - cy, 3)
      expect(q.slice(6, 8).map((v) => +v.toFixed(3))).toEqual([1440, +ParallaxLayer.height(layer).toFixed(3)])
    }
    // The forest's top fade is 110 texels of 724; hills and forest are hazed and desaturated.
    expect(view(r, 3)[3]).toBeCloseTo(110 / 724)
    expect(view(r, 2)[8]).toBeCloseTo(0.82)
    expect(view(r, 2)[7]).toBeCloseTo(0.26)
    // The ground: only the gaps within 200 of the view, relative to its centre.
    const ground = view(r, 5)
    expect(ground.slice(9, 11)).toEqual([0, 2])
    const g = Array.from(r.data.subarray(GAPS_BASE * 4, GAPS_BASE * 4 + 8))
    expect(g[0]).toBeCloseTo(12000 - camera.x)
    expect(g[4]).toBeCloseTo(13200 - camera.x)
  })

  test('u stays small and exact far along the meadow', () => {
    const r = Quads.create(null)
    const bg = ParallaxBackground.create(meadow().slice(3))
    Quads.beginFrame(r)
    ParallaxBackground.drawGround(bg, r, { x: 9_876_543.25, y: -335, width: 1440, height: 1080 }, [])
    const q = quad(r, 0)
    const tile = 2172 * 1.474
    const x0 = 9_876_543.25 - 720
    expect(q[0]).toBeGreaterThanOrEqual(0)
    expect(q[0]).toBeLessThan(1)
    expect(q[0]).toBeCloseTo(x0 / tile - Math.floor(x0 / tile), 6)
  })

  test('drawBack and drawGround split the stack', () => {
    const r = Quads.create(null)
    const bg = ParallaxBackground.create(meadow())
    const camera = { x: 0, y: -335, width: 1440, height: 1080 }
    Quads.beginFrame(r)
    ParallaxBackground.drawBack(bg, r, camera)
    expect(r.quadCount).toBe(3)
    ParallaxBackground.drawGround(bg, r, camera, [{ left: 100, right: 200 }])
    expect(r.quadCount).toBe(4)
    Quads.endFrame(r)
    expect(r.drawCount).toBe(4) // four textures
  })
})

describe('gap margin', () => {
  test('gaps within 200 units of the view are sent, farther ones are not', () => {
    const r = Quads.create(null)
    const bg = ParallaxBackground.create(meadow().slice(3))
    const camera = { x: 0, y: -335, width: 1440, height: 1080 }
    // The view spans −720…720; the margin reaches −920 and 920.
    const holes = [
      { left: 919, right: 1000 }, { left: 921, right: 1000 }, { left: -1000, right: -919 }, { left: -1000, right: -921 },
    ]
    Quads.beginFrame(r)
    ParallaxBackground.drawGround(bg, r, camera, holes)
    expect(view(r, 1).slice(9, 11)).toEqual([0, 2])
    expect(r.data[GAPS_BASE * 4]).toBe(919)
    expect(r.data[GAPS_BASE * 4 + 5]).toBe(-919)
  })
})

