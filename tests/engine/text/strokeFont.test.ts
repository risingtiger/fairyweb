// Port of FairyWingsTests/StrokeFontTests.swift (the spec's metrics and point counts), plus every
// glyph's strokes point for point and its sampled points at two spacings, and word layouts, as the
// Swift StrokeFont makes them (golden.json).
import { describe, expect, test } from 'bun:test'
import * as StrokeFont from '../../../src/engine/text/strokeFont'
import { near } from '../core/near'
import golden from './golden.json'

const font = StrokeFont.shared

/** Width, middle and bottom for every letter, straight from the spec's metrics table. */
const metrics: Record<string, [number, number, number]> = {
  A: [0.900, 0, 0.5], B: [0.620, 0, 0.5], C: [0.872, 0, 0.5], D: [0.750, 0, 0.5],
  E: [0.560, 0, 0.5], F: [0.540, 0, 0.5], G: [1.000, 0, 0.5], H: [0.720, 0, 0.5],
  I: [0.440, 0, 0.5], J: [0.480, 0, 0.5], K: [0.660, 0, 0.5], L: [0.540, 0, 0.5],
  M: [0.900, 0, 0.5], N: [0.740, 0, 0.5], O: [1.000, 0, 0.5], P: [0.580, 0, 0.5],
  Q: [1.000, 0, 0.54], R: [0.640, 0, 0.5], S: [0.580, 0, 0.5], T: [0.720, 0, 0.5],
  U: [0.720, 0, 0.5], V: [0.860, 0, 0.5], W: [1.100, 0, 0.5], X: [0.760, 0, 0.5],
  Y: [0.800, 0, 0.5], Z: [0.720, 0, 0.5],
  a: [0.540, 0.21, 0.5], b: [0.540, 0, 0.5], c: [0.478, 0.21, 0.5], d: [0.540, 0, 0.5],
  e: [0.560, 0.21, 0.5], f: [0.593, 0, 0.5], g: [0.540, 0.21, 0.82], h: [0.540, 0, 0.5],
  i: [0.180, 0.078, 0.5], j: [0.472, 0.078, 0.82], k: [0.500, 0, 0.5], l: [0.180, 0, 0.5],
  m: [0.880, 0.21, 0.5], n: [0.540, 0.21, 0.5], o: [0.560, 0.21, 0.5], p: [0.540, 0.21, 0.82],
  q: [0.540, 0.21, 0.82], r: [0.393, 0.21, 0.5], s: [0.460, 0.21, 0.5], t: [0.461, 0.06, 0.5],
  u: [0.540, 0.21, 0.5], v: [0.600, 0.21, 0.5], w: [0.800, 0.21, 0.5], x: [0.540, 0.21, 0.5],
  y: [0.620, 0.21, 0.82], z: [0.520, 0.21, 0.5],
}

/** Stroke points at spacing 0.07, from the spec's orb-count list (7.3). */
const pointCounts: Record<string, number> = {
  A: 37, B: 49, C: 35, D: 44, E: 38, F: 29, G: 47, H: 39, I: 27, J: 23, K: 38,
  L: 23, M: 51, N: 47, O: 45, P: 35, Q: 52, R: 44, S: 34, T: 25, U: 35, V: 31,
  W: 51, X: 37, Y: 26, Z: 39,
  a: 30, b: 36, c: 20, d: 36, e: 30, f: 27, g: 41, h: 30, i: 13, j: 23, k: 31,
  l: 15, m: 38, n: 24, o: 26, p: 35, q: 35, r: 15, s: 25, t: 23, u: 24, v: 19,
  w: 29, x: 24, y: 25, z: 25,
}

function glyphOf(c: string): StrokeFont.Glyph {
  const g = StrokeFont.glyph(font, c)
  if (g === null) throw new Error(`missing ${c}`)
  return g
}

describe('StrokeFontTests', () => {
  test('the seven named letters match the spec', () => {
    for (const c of 'ABgNWai') {
      const g = glyphOf(c)
      const m = metrics[c]
      near(g.width, m[0], 0.0015, `width of ${c}`)
      near(g.middle, m[1], 0.0015, `middle of ${c}`)
      near(g.bottom, m[2], 0.0015, `bottom of ${c}`)
      expect([c, StrokeFont.points(font, c, 0.07).length]).toEqual([c, pointCounts[c]])
    }
  })

  test('every letter matches the metrics table', () => {
    expect(StrokeFont.characters(font).length).toBe(53) // the alphabet twice, and a question mark
    expect(StrokeFont.glyph(font, '?')).not.toBeNull()
    for (const [c, m] of Object.entries(metrics)) {
      const g = glyphOf(c)
      near(g.width, m[0], 0.0015, `width of ${c}`)
      near(g.middle, m[1], 0.0015, `middle of ${c}`)
      near(g.bottom, m[2], 0.0015, `bottom of ${c}`)
    }
  })

  test('every letter has the spec point count', () => {
    for (const [c, n] of Object.entries(pointCounts)) expect([c, StrokeFont.points(font, c, 0.07).length]).toEqual([c, n])
  })

  test('points are re-centred and tangents are unit', () => {
    const pts = StrokeFont.points(font, 'A', 0.07)
    const xs = pts.map((p) => p.position.x)
    const ys = pts.map((p) => p.position.y)
    near(Math.min(...xs) + Math.max(...xs), 0, 0.01)
    near(Math.min(...ys), -0.5, 0.05) // the apex itself falls between samples
    near(Math.max(...ys), 0.5, 0.001)
    for (const p of pts) near(Math.hypot(p.tangent.x, p.tangent.y), 1, 0.001)
  })

  test('layout centres the word with letter gaps', () => {
    const placed = StrokeFont.layout(font, 'Big')
    expect(placed.length).toBe(3)
    const width = StrokeFont.width(font, 'Big')
    near(width, 0.62 + 0.18 + 0.54 + 2 * 0.3, 0.002)
    near(placed[0].x - placed[0].width / 2, -width / 2, 0.0001)
    near(placed[1].x - placed[0].x, 0.62 / 2 + 0.3 + 0.18 / 2, 0.002)
    near(placed[2].x + placed[2].width / 2, width / 2, 0.0001)
  })
})

describe('StrokeFont against the Swift engine', () => {
  const glyphs = golden.strokeFont.glyphs as Record<string, {
    width: number; middle: number; bottom: number; centreOffsetX: number; strokes: number[][][]; points: Record<string, number[][]>
  }>

  test('the same characters, sorted', () => {
    expect(StrokeFont.characters(font)).toEqual(golden.strokeFont.characters)
  })

  test('every glyph: metrics, centre offset and every stroke point', () => {
    for (const [c, e] of Object.entries(glyphs)) {
      const g = glyphOf(c)
      expect(g.character).toBe(c)
      near(g.width, e.width, 1e-6, `width of ${c}`)
      near(g.middle, e.middle, 1e-6, `middle of ${c}`)
      near(g.bottom, e.bottom, 1e-6, `bottom of ${c}`)
      near(g.centreOffsetX, e.centreOffsetX, 1e-12, `centre of ${c}`)
      expect(g.strokes.map((s) => s.length)).toEqual(e.strokes.map((s) => s.length))
      g.strokes.forEach((stroke, i) =>
        stroke.forEach((p, k) => {
          near(p.x, e.strokes[i][k][0], 1e-6, `${c} stroke ${i} point ${k} x`)
          near(p.y, e.strokes[i][k][1], 1e-6, `${c} stroke ${i} point ${k} y`)
        }))
    }
  })

  test('every glyph sampled at 0.07 and 0.12: positions and tangents', () => {
    for (const [c, e] of Object.entries(glyphs)) {
      for (const [key, spacing] of [['0.07', 0.07], ['0.12', 0.12]] as const) {
        const pts = StrokeFont.points(font, c, spacing)
        const want = e.points[key]
        expect([c, key, pts.length]).toEqual([c, key, want.length])
        pts.forEach((p, i) => {
          const [x, y, tx, ty] = want[i]
          near(p.position.x, x, 1e-6, `${c}@${key} #${i} x`)
          near(p.position.y, y, 1e-6, `${c}@${key} #${i} y`)
          near(p.tangent.x, tx, 1e-6, `${c}@${key} #${i} tx`)
          near(p.tangent.y, ty, 1e-6, `${c}@${key} #${i} ty`)
        })
      }
    }
  })

  test('layouts and widths, unknown characters skipped', () => {
    for (const l of golden.strokeFont.layouts) {
      near(StrokeFont.width(font, l.word), l.width, 1e-6, `width of "${l.word}"`)
      const placed = StrokeFont.layout(font, l.word)
      expect(placed.map((p) => p.glyph.character)).toEqual(l.placed.map((p) => String(p[0])))
      placed.forEach((p, i) => {
        near(p.x, Number(l.placed[i][1]), 1e-6, `"${l.word}" x ${i}`)
        near(p.width, Number(l.placed[i][2]), 1e-6, `"${l.word}" width ${i}`)
      })
    }
    expect(StrokeFont.points(font, ' ', 0.07).length).toBe(golden.strokeFont.unknown)
    expect(StrokeFont.glyph(font, ' ')).toBeNull()
  })

  test('points are cached per letter and spacing', () => {
    const a = StrokeFont.points(font, 'q', 0.09)
    expect(StrokeFont.points(font, 'q', 0.09)).toBe(a)
    expect(StrokeFont.points(font, 'q', 0.1)).not.toBe(a)
    expect(font.pointCache.get(' ')).toBeUndefined() // a letter without a glyph is not cached, as in Swift
  })

  test('spacing rounds to 32 bits first, as Swift does', () => {
    expect(StrokeFont.points(font, 'O', 0.07)).toEqual(StrokeFont.points(StrokeFont.create(), 'O', Math.fround(0.07)))
  })

  test('the spacing constants', () => {
    expect(StrokeFont.Spacing).toEqual({ letter: 0.3, word: 0.85, line: 1.65, minSeparation: 0.55 })
  })
})
