// Port of FairyWings/Engine/Text/StrokeFont.swift
import type { Vec2 } from '../core/math'

/**
 * A point spread along a glyph's strokes, with the stroke's direction there. Read only: `points`
 * hands out its cache, so copy the fields out (`x + p.position.x * h`), never change them.
 */
export type StrokePoint = {
  /**
   * Position in glyph units (re-centred: x about the glyph's middle, y −0.5 at the cap top, +0.5
   * on the baseline; multiply by the letter height for world units).
   */
  readonly position: Readonly<Vec2>
  /** Unit tangent of the stroke segment the point lies on. */
  readonly tangent: Readonly<Vec2>
}

/** One letter of the stroke font. */
export type Glyph = {
  /** The character it draws. */
  readonly character: string
  /** Its strokes as polylines, re-centred (see `StrokePoint.position`). */
  readonly strokes: readonly (readonly Readonly<Vec2>[])[]
  /** Advance width in letter heights: max(x extent, 0.18). */
  readonly width: number
  /**
   * Middle of the letter's body below the anchor: 0 for anything reaching the cap height, 0.21 for
   * x-height letters (0.078 for i and j, 0.06 for t).
   */
  readonly middle: number
  /** Lowest point below the anchor, at least 0.5 (0.82 for tails, 0.54 for Q). */
  readonly bottom: number
  /** How far the raw glyph was shifted left to centre it (glyph units). */
  readonly centreOffsetX: number
}

/** Where one letter of a laid-out word goes. */
export type GlyphPlacement = {
  readonly glyph: Glyph
  /** Centre x in letter heights, with the word centred on 0. */
  readonly x: number
  /** Advance width, letter heights. */
  readonly width: number
}

/**
 * The ball-and-stick alphabet from spec 7.2 (A–Z, a–z): straight sticks and round bowls, the
 * shapes children learn to print first. Every stroke point is exactly as the spec lists it.
 *
 * Glyph space: one unit tall, x right from 0, y down with 0 = cap top and 1 = baseline; x-height
 * at 0.42, descender tails to 1.32. Arcs are arc(cx, cy, rx, ry, from°, to°) with 0° = right and
 * 90° = down, n = max(2, ceil(|to − from| / 5)) steps.
 *
 * Use the one font (`shared`) and call `points` and `layout` at load time; both return cached or
 * freshly built arrays, so keep the results (and never change them: `points` hands out its cache).
 */
export type StrokeFont = {
  /** Private. */
  readonly glyphs: Map<string, Glyph>
  /** Private: character → spacing → points. */
  readonly pointCache: Map<string, Map<number, readonly StrokePoint[]>>
}

/** Spacing inside sentences, in letter heights (spec 7.2 / 7.5). */
export const Spacing = {
  /** Gap between letters of a word. */
  letter: 0.3,
  /** Gap between words. */
  word: 0.85,
  /** Line pitch, centre to centre. */
  line: 1.65,
  /** Points closer than this × spacing to an earlier point are skipped. */
  minSeparation: 0.55,
} as const

// MARK: - The alphabet (spec 7.2)

type Part =
  | { readonly kind: 'p'; readonly x: number; readonly y: number }
  | {
    readonly kind: 'arc'; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number
    readonly from: number; readonly to: number
  }

function p(x: number, y: number): Part {
  return { kind: 'p', x, y }
}

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Part {
  return { kind: 'arc', cx, cy, rx, ry, from, to }
}

const circle: Part[] = [arc(0.5, 0.5, 0.5, 0.5, -90, 270)]
function bowl(b: number): Part[] {
  return [p(0, 0), p(0.3, 0), arc(0.3, b / 2, 0.28, b / 2, -90, 90), p(0, b)]
}
const smallBowl: Part[] = [arc(0.27, 0.71, 0.27, 0.29, -90, 270)]
function hump(x0: number, w: number): Part[] {
  return [p(x0, 0.71), arc(x0 + w / 2, 0.71, w / 2, 0.29, 180, 360), p(x0 + w, 1)]
}
function dot(x: number): Part[] {
  return [arc(x, 0.2, 0.045, 0.045, 0, 360)]
}

const definitions: ReadonlyMap<string, Part[][]> = new Map<string, Part[][]>([
  ['A', [[p(0, 1), p(0.45, 0), p(0.9, 1)], [p(0.19, 0.62), p(0.71, 0.62)]]],
  ['B', [[p(0, 0), p(0, 1)],
    [p(0, 0), p(0.3, 0), arc(0.3, 0.24, 0.27, 0.24, -90, 90), p(0, 0.48)],
    [p(0, 0.48), p(0.33, 0.48), arc(0.33, 0.74, 0.29, 0.26, -90, 90), p(0, 1)]]],
  ['C', [[arc(0.5, 0.5, 0.5, 0.5, -42, -318)]]],
  ['D', [[p(0, 0), p(0, 1)], [p(0, 0), p(0.25, 0), arc(0.25, 0.5, 0.5, 0.5, -90, 90), p(0, 1)]]],
  ['E', [[p(0.56, 0), p(0, 0), p(0, 1), p(0.56, 1)], [p(0, 0.5), p(0.46, 0.5)]]],
  ['F', [[p(0.54, 0), p(0, 0), p(0, 1)], [p(0, 0.5), p(0.44, 0.5)]]],
  ['G', [[arc(0.5, 0.5, 0.5, 0.5, -40, -360), p(0.56, 0.5)]]],
  ['H', [[p(0, 0), p(0, 1)], [p(0.72, 0), p(0.72, 1)], [p(0, 0.5), p(0.72, 0.5)]]],
  ['I', [[p(0.22, 0), p(0.22, 1)], [p(0, 0), p(0.44, 0)], [p(0, 1), p(0.44, 1)]]],
  ['J', [[p(0.5, 0), p(0.5, 0.72), arc(0.26, 0.72, 0.24, 0.28, 0, 180)]]],
  ['K', [[p(0, 0), p(0, 1)], [p(0.64, 0), p(0, 0.58)], [p(0.2, 0.42), p(0.66, 1)]]],
  ['L', [[p(0, 0), p(0, 1), p(0.54, 1)]]],
  ['M', [[p(0, 1), p(0, 0), p(0.45, 0.62), p(0.9, 0), p(0.9, 1)]]],
  ['N', [[p(0, 1), p(0, 0), p(0.74, 1), p(0.74, 0)]]],
  ['O', [circle]],
  ['P', [bowl(0.52), [p(0, 0), p(0, 1)]]],
  ['Q', [circle, [p(0.6, 0.68), p(0.98, 1.04)]]],
  ['R', [bowl(0.52), [p(0, 0), p(0, 1)], [p(0.28, 0.52), p(0.64, 1)]]],
  ['S', [[arc(0.3, 0.25, 0.28, 0.25, -25, -270), arc(0.3, 0.75, 0.3, 0.25, -90, 155)]]],
  ['T', [[p(0, 0), p(0.72, 0)], [p(0.36, 0), p(0.36, 1)]]],
  ['U', [[p(0, 0), p(0, 0.64), arc(0.36, 0.64, 0.36, 0.36, 180, 0), p(0.72, 0)]]],
  ['V', [[p(0, 0), p(0.43, 1), p(0.86, 0)]]],
  ['W', [[p(0, 0), p(0.27, 1), p(0.55, 0.32), p(0.83, 1), p(1.1, 0)]]],
  ['X', [[p(0, 0), p(0.76, 1)], [p(0.76, 0), p(0, 1)]]],
  ['Y', [[p(0, 0), p(0.4, 0.5), p(0.8, 0)], [p(0.4, 0.5), p(0.4, 1)]]],
  ['Z', [[p(0, 0), p(0.72, 0), p(0, 1), p(0.72, 1)]]],

  ['a', [smallBowl, [p(0.54, 0.42), p(0.54, 1)]]],
  ['b', [[p(0, 0), p(0, 1)], smallBowl]],
  ['c', [[arc(0.28, 0.71, 0.28, 0.29, -45, -315)]]],
  ['d', [smallBowl, [p(0.54, 0), p(0.54, 1)]]],
  ['e', [[p(0.02, 0.71), p(0.56, 0.71), arc(0.28, 0.71, 0.28, 0.29, 0, -312)]]],
  ['f', [[arc(0.42, 0.2, 0.2, 0.2, -30, -180), p(0.22, 1)], [p(0, 0.42), p(0.46, 0.42)]]],
  ['g', [smallBowl, [p(0.54, 0.42), p(0.54, 1.12), arc(0.3, 1.12, 0.24, 0.2, 0, 160)]]],
  ['h', [[p(0, 0), p(0, 1)], hump(0, 0.54)]],
  ['i', [[p(0, 0.42), p(0, 1)], dot(0)]],
  ['j', [[p(0.3, 0.42), p(0.3, 1.12), arc(0.08, 1.12, 0.22, 0.2, 0, 160)], dot(0.3)]],
  ['k', [[p(0, 0), p(0, 1)], [p(0.48, 0.42), p(0, 0.78)], [p(0.17, 0.66), p(0.5, 1)]]],
  ['l', [[p(0, 0), p(0, 1)]]],
  ['m', [[p(0, 0.42), p(0, 1)], hump(0, 0.44), hump(0.44, 0.44)]],
  ['n', [[p(0, 0.42), p(0, 1)], hump(0, 0.54)]],
  ['o', [[arc(0.28, 0.71, 0.28, 0.29, -90, 270)]]],
  ['p', [[p(0, 0.42), p(0, 1.32)], smallBowl]],
  ['q', [smallBowl, [p(0.54, 0.42), p(0.54, 1.32)]]],
  ['r', [[p(0, 0.42), p(0, 1)], [p(0, 0.71), arc(0.25, 0.71, 0.25, 0.29, 180, 305)]]],
  ['s', [[arc(0.24, 0.565, 0.22, 0.145, -25, -270), arc(0.24, 0.855, 0.24, 0.145, -90, 155)]]],
  ['t', [[p(0.2, 0.12), p(0.2, 0.86), arc(0.34, 0.86, 0.14, 0.14, 180, 30)], [p(0, 0.42), p(0.42, 0.42)]]],
  ['u', [[p(0, 0.42), p(0, 0.72), arc(0.27, 0.72, 0.27, 0.28, 180, 0)], [p(0.54, 0.42), p(0.54, 1)]]],
  ['v', [[p(0, 0.42), p(0.3, 1), p(0.6, 0.42)]]],
  ['w', [[p(0, 0.42), p(0.2, 1), p(0.4, 0.6), p(0.6, 1), p(0.8, 0.42)]]],
  ['x', [[p(0, 0.42), p(0.54, 1)], [p(0.54, 0.42), p(0, 1)]]],
  ['y', [[p(0, 0.42), p(0.31, 1)], [p(0.62, 0.42), p(0.15, 1.32)]]],
  ['z', [[p(0, 0.42), p(0.52, 0.42), p(0, 1), p(0.52, 1)]]],

  // Punctuation a sentence may end a word with (the sign shows it; nobody reads it).
  ['?', [[arc(0.26, 0.26, 0.26, 0.24, 195, 450), p(0.26, 0.68)], [arc(0.26, 0.93, 0.05, 0.05, 0, 360)]]],
])

// MARK: - Building glyphs

/** A raw polyline point (glyph units, before re-centring). */
type Raw = readonly [number, number]

function arcPoints(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Raw[] {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 5))
  const out: Raw[] = []
  for (let i = 0; i <= n; i++) {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)])
  }
  return out
}

function polyline(parts: readonly Part[]): Raw[] {
  const out: Raw[] = []
  for (const part of parts) {
    if (part.kind === 'p') {
      out.push([part.x, part.y])
      continue
    }
    out.push(...arcPoints(part.cx, part.cy, part.rx, part.ry, part.from, part.to))
  }
  return out
}

function rawStrokes(c: string): Raw[][] {
  return (definitions.get(c) ?? []).map(polyline)
}

function build(c: string, strokes: readonly Part[][]): Glyph {
  const raw = strokes.map(polyline)
  const all = raw.flat()
  const minX = all.length === 0 ? 0 : Math.min(...all.map((q) => q[0]))
  const maxX = all.length === 0 ? 0 : Math.max(...all.map((q) => q[0]))
  const minY = all.length === 0 ? 0 : Math.min(...all.map((q) => q[1]))
  const maxY = all.length === 0 ? 1 : Math.max(...all.map((q) => q[1]))
  const centre = (minX + maxX) / 2
  const width = Math.max(maxX - minX, 0.18)
  const middle = (Math.max(minY, 0) + 1) / 2 - 0.5
  const bottom = Math.max(maxY, 1) - 0.5
  const centred = raw.map((stroke) => stroke.map((q) => ({ x: q[0] - centre, y: q[1] - 0.5 })))
  return { character: c, strokes: centred, width, middle, bottom, centreOffsetX: centre }
}

/** Builds every glyph. Use `shared` instead of making another. */
export function create(): StrokeFont {
  const glyphs = new Map<string, Glyph>()
  for (const [c, strokes] of definitions) glyphs.set(c, build(c, strokes))
  return { glyphs, pointCache: new Map() }
}

/** The one font. */
export const shared: StrokeFont = create()

/** The glyph for a letter, or null (spaces and most punctuation have none; "?" has one). */
export function glyph(font: StrokeFont, c: string): Glyph | null {
  return font.glyphs.get(c) ?? null
}

/** Every letter the font has, sorted. */
export function characters(font: StrokeFont): string[] {
  return [...font.glyphs.keys()].sort()
}

/**
 * Points spread evenly along the letter's strokes every `spacing` letter heights (spec 7.2): per
 * stroke, n = max(1, round(L / spacing)) segments → n + 1 points by arc length, skipping any point
 * closer than 0.55 × spacing to one already placed. Cached per (letter, spacing). Load time only.
 *
 * `spacing` is rounded to 32 bits first, as Swift's `Double(spacing)` of a `Float` is, so a stroke
 * whose length sits on a rounding edge gets Swift's point count (no glyph does at 0.07 or 0.12).
 */
export function points(font: StrokeFont, c: string, spacing: number): readonly StrokePoint[] {
  const hit = font.pointCache.get(c)?.get(spacing)
  if (hit !== undefined) return hit
  const g = font.glyphs.get(c)
  if (g === undefined) return []
  const s = Math.fround(spacing)
  const minDist2 = Spacing.minSeparation * s * (Spacing.minSeparation * s)
  const placed: Raw[] = []
  const out: StrokePoint[] = []
  for (const stroke of rawStrokes(c)) spreadAlong(stroke, s, minDist2, g.centreOffsetX, placed, out)
  let byspacing = font.pointCache.get(c)
  if (byspacing === undefined) {
    byspacing = new Map()
    font.pointCache.set(c, byspacing)
  }
  byspacing.set(spacing, out)
  return out
}

/** One stroke's share of `points`: appends to `placed` and `out`. */
function spreadAlong(stroke: Raw[], s: number, minDist2: number, centreOffsetX: number, placed: Raw[], out: StrokePoint[]): void {
  if (stroke.length < 2) return
  const cum = [0]
  for (let i = 1; i < stroke.length; i++) {
    const dx = stroke[i][0] - stroke[i - 1][0]
    const dy = stroke[i][1] - stroke[i - 1][1]
    cum.push(cum[i - 1] + Math.sqrt(dx * dx + dy * dy))
  }
  const length = cum[cum.length - 1]
  if (!(length > 0)) return
  const n = Math.max(1, Math.floor(length / s + 0.5))
  for (let j = 0; j <= n; j++) {
    const d = (length * j) / n
    const k = segmentReaching(cum, d)
    const a = stroke[k - 1]
    const b = stroke[k]
    const segLen = cum[k] - cum[k - 1]
    const t = segLen > 0 ? Math.min(Math.max((d - cum[k - 1]) / segLen, 0), 1) : 0
    const px = a[0] + (b[0] - a[0]) * t
    const py = a[1] + (b[1] - a[1]) * t
    if (tooClose(placed, px, py, minDist2)) continue
    placed.push([px, py])
    const tx = segLen > 0 ? (b[0] - a[0]) / segLen : 1
    const ty = segLen > 0 ? (b[1] - a[1]) / segLen : 0
    out.push({ position: { x: px - centreOffsetX, y: py - 0.5 }, tangent: { x: tx, y: ty } })
  }
}

/** The first segment with some length that reaches d (or the last one with length). */
function segmentReaching(cum: number[], d: number): number {
  let k = 1
  let lastWithLength = 1
  for (let i = 1; i < cum.length; i++) {
    if (!(cum[i] - cum[i - 1] > 0)) continue
    lastWithLength = i
    k = i
    if (cum[i] >= d) break
  }
  if (cum[k] < d) k = lastWithLength
  return k
}

function tooClose(placed: Raw[], px: number, py: number, minDist2: number): boolean {
  for (const q of placed) {
    const ex = q[0] - px
    const ey = q[1] - py
    if (ex * ex + ey * ey < minDist2) return true
  }
  return false
}

/**
 * Lays a word out on one line: letter centres in letter heights, word centred on 0, letters
 * `Spacing.letter` apart. Characters without a glyph are skipped. Load time only.
 */
export function layout(font: StrokeFont, word: string): GlyphPlacement[] {
  const gs = glyphsOf(font, word)
  const total = width(font, word)
  let x = -total / 2
  const out: GlyphPlacement[] = []
  for (const g of gs) {
    out.push({ glyph: g, x: x + g.width / 2, width: g.width })
    x += g.width + Spacing.letter
  }
  return out
}

/** A word's width in letter heights: Σ glyph widths + 0.3 × (letters − 1). */
export function width(font: StrokeFont, word: string): number {
  const gs = glyphsOf(font, word)
  if (gs.length === 0) return 0
  let sum = 0
  for (const g of gs) sum += g.width
  return sum + Spacing.letter * (gs.length - 1)
}

/** The word's glyphs in order, skipping characters the font lacks (Swift's `compactMap`). */
function glyphsOf(font: StrokeFont, word: string): Glyph[] {
  const out: Glyph[] = []
  for (const c of word) {
    const g = font.glyphs.get(c)
    if (g !== undefined) out.push(g)
  }
  return out
}
