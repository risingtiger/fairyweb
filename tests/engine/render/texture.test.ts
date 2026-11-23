// The web-only texture facts: sizes from the KTX2 key/value data, the content scale Quads applies
// to texture coordinates, and disposal.
import { describe, expect, test } from 'bun:test'
import * as Color from '../../../src/engine/render/color'
import * as Ktx2Header from '../../../src/engine/render/ktx2Header'
import * as Quads from '../../../src/engine/render/quads'
import { QUADS_BASE } from '../../../src/engine/render/shaderTypes'
import { Blend } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'

/** A minimal KTX2 header (80 bytes + one level index entry) with the given key/value pairs. */
function ktx2(width: number, height: number, pairs: [string, string][]): ArrayBuffer {
  const entries = pairs.map(([k, v]) => {
    const text = new TextEncoder().encode(`${k}\0${v}\0`)
    const out = new Uint8Array(4 + Math.ceil(text.length / 4) * 4)
    new DataView(out.buffer).setUint32(0, text.length, true)
    out.set(text, 4)
    return out
  })
  const kvLength = entries.reduce((n, e) => n + e.length, 0)
  const bytes = new Uint8Array(104 + kvLength)
  bytes.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  view.setUint32(20, width, true)
  view.setUint32(24, height, true)
  view.setUint32(56, 104, true)
  view.setUint32(60, kvLength, true)
  let at = 104
  for (const e of entries) {
    bytes.set(e, at)
    at += e.length
  }
  return bytes.buffer
}

describe('KTX2 sizes', () => {
  test('padded file: the original size from fairyweb.size', () => {
    const s = Ktx2Header.readSizes(ktx2(624, 572, [['KTXwriter', 'x'], ['fairyweb.size', '622x569']]), 'pip-wings')
    expect(s).toEqual({ fileWidth: 624, fileHeight: 572, width: 622, height: 569 })
  })

  test('a missing or malformed size, a broken key/value block, or not KTX2: an Error', () => {
    expect(() => Ktx2Header.readSizes(ktx2(64, 32, []), 'plain')).toThrow('fairyweb.size')
    expect(() => Ktx2Header.readSizes(ktx2(64, 32, [['fairyweb.size', '64by32']]), 'bad')).toThrow('fairyweb.size')
    expect(() => Ktx2Header.readSizes(ktx2(64, 32, [['fairyweb.size', '68x32']]), 'big')).toThrow('larger')
    const broken = ktx2(64, 32, [['fairyweb.size', '64x32']])
    new DataView(broken).setUint32(104, 9999, true)
    expect(() => Ktx2Header.readSizes(broken, 'broken')).toThrow('malformed')
    expect(() => Ktx2Header.readSizes(new ArrayBuffer(100), 'junk')).toThrow('not a KTX2')
  })
})

describe('content scale and disposal', () => {
  test('texture coordinates are scaled to the part of the file the image fills', () => {
    const r = Quads.create(null)
    const t = Texture.create(null, 'padded', 622, 569, false, 622 / 624, 569 / 572)
    Quads.beginFrame(r)
    Quads.image(r, t, 0, 0, 10, 10, 0.5, 0.25, 1, 1)
    Quads.imagePaint(r, t, 0, 0, 10, 10, 0, 0, 1, 1, Color.WHITE, 1, 0.5)
    Quads.quad(r, 0, 0, 0, 10, 10, 0, 0, 0, 0, 1, 1, Color.WHITE, 1, Blend.alpha, 0, t)
    for (let i = 0; i < 3; i++) {
      const o = (QUADS_BASE + i * 4) * 4
      expect(r.data[o + 2]).toBeCloseTo(622 / 624)
      expect(r.data[o + 3]).toBeCloseTo(569 / 572)
    }
    expect(r.data[QUADS_BASE * 4]).toBeCloseTo(0.5 * 622 / 624)
  })

  test('drawing a disposed texture is an Error', () => {
    const r = Quads.create(null)
    const t = Texture.create(null, 'gone', 4, 4)
    Texture.dispose(t)
    Quads.beginFrame(r)
    expect(() => Quads.image(r, t, 0, 0, 1, 1)).toThrow()
  })
})
