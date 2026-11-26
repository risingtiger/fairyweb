// Port of FairyWingsTests/ReadingTests.swift: the read-along rules (spec 7.6), the sign's layout and
// hit testing (spec 7.5), the lighter orb letters (≤ 56 orbs a letter, ≤ 1 200 a sentence). The
// wand stream's and the star orbs' cases need fx/wandStream and fx/starOrbs (other packages: todos);
// the reading frame's cost is measured in allocation.test.ts.
import { beforeEach, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { lerp, type Vec2 } from '../../../src/engine/core/math'
import * as StrokeFont from '../../../src/engine/text/strokeFont'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as WandStream from '../../../src/game/fx/wandStream'
import * as Phrases from '../../../src/game/pool/phrases'
import * as AABB from '../../../src/engine/physics/aabb'
import * as OrbGlyphs from '../../../src/game/reading/orbGlyphs'
import * as ReadAlong from '../../../src/game/reading/readAlong'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'

const dt = GameLoop.dt

// MARK: Helpers

/** "A Big Pink Ball" tossed and settled on a 1440-wide (4:3) screen. */
function makeSign(words: string[] = ['A', 'Big', 'Pink', 'Ball'], width = 1440): SentenceSign.SentenceSign {
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, words)
  SentenceSign.update(sign, dt, width)
  SentenceSign.toss(sign, 0, 480)
  while (!SentenceSign.settled(sign)) SentenceSign.update(sign, dt, width)
  return sign
}

let pressClock = 100
beforeEach(() => {
  pressClock = 100
})

function slotOf(sign: SentenceSign.SentenceSign, n: number): Vec2 {
  return SentenceSign.slot(sign, n, { x: 0, y: 0 })
}

function start(sign: SentenceSign.SentenceSign, n: number): Vec2 {
  const p = slotOf(sign, n)
  return { x: p.x, y: p.y + 0.2 * sign.letterHeight }
}

/** A fresh press that starts and stays on letter `n` (a tap). */
function tap(sign: SentenceSign.SentenceSign, n: number): ReadAlong.Aim {
  pressClock += 1
  const p = start(sign, n)
  return ReadAlong.createAim(p.x, p.y, true, p.x, p.y, pressClock)
}

/** Slides a finger from `from` to letter `to` over a few steps, then lifts it. */
function swipe(reader: ReadAlong.ReadAlong, from: Vec2, to: number, steps = 12): void {
  pressClock += 1
  const end = start(reader.sign, to)
  for (let k = 0; k <= steps; k++) {
    const u = k / steps
    ReadAlong.update(reader, ReadAlong.createAim(lerp(from.x, end.x, u), lerp(from.y, end.y, u), true, from.x, from.y,
      pressClock))
  }
  ReadAlong.update(reader, null)
}

function targetOf(reader: ReadAlong.ReadAlong): Vec2 | null {
  const out = { x: 0, y: 0 }
  return ReadAlong.target(reader, out) ? out : null
}

// MARK: Read-along (spec 7.6)

test('only the current letter is underlined, then the whole word', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 1) // "Big": letters 1, 2, 3
  expect(sign.focusWord).toBe(1)
  expect(sign.focusFirst).toBe(1) // the underline is under B only
  expect(sign.focusCount).toBe(1)
  ReadAlong.update(reader, tap(sign, 1))
  expect(ReadAlong.confirm(reader)).toBe('sound')
  expect(sign.focusFirst).toBe(2) // it moves on to i
  ReadAlong.update(reader, tap(sign, 2))
  ReadAlong.confirm(reader)
  ReadAlong.update(reader, tap(sign, 3))
  ReadAlong.confirm(reader)
  expect(reader.step).toBe('word')
  expect(sign.focusFirst).toBe(-1) // every sound said: the underline grows to the whole word
  expect(sign.focusWord).toBe(1)
})

test.todo('letters that sound as one are read as one when the grown-up chooses (needs config/phonicsSettings)', () => {
  const sign = makeSign(['The', 'Sheep', 'Sing'])
  const settings = PhonicsSettings.create()
  const reader = ReadAlong.create(sign)
  reader.settings = settings
  ReadAlong.begin(reader, 1)
  expect(reader.soundCount).toBe(5) // every letter on its own by default
  PhonicsSettings.setGroupSounds(settings, true)
  ReadAlong.begin(reader, 1) // "Sheep": sh, ee, p
  expect(reader.soundCount).toBe(3)
  expect(sign.focusFirst).toBe(3)
  expect(sign.focusCount).toBe(2) // s and h underlined together
  ReadAlong.update(reader, tap(sign, 4)) // the h lights the whole sound
  expect(reader.lit).toBe(3)
  expect(sign.lit).toBe(3)
  expect(sign.litCount).toBe(2)
  expect(ReadAlong.confirm(reader)).toBe('sound')
  expect(sign.focusFirst).toBe(5)
  expect(sign.focusCount).toBe(2) // then e and e
  ReadAlong.update(reader, tap(sign, 5))
  ReadAlong.confirm(reader)
  expect(sign.focusFirst).toBe(7)
  expect(sign.focusCount).toBe(1) // then p
  ReadAlong.update(reader, tap(sign, 7))
  ReadAlong.confirm(reader)
  expect(reader.step).toBe('word')
  ReadAlong.begin(reader, 2) // "Sing": s, ing
  expect(reader.soundCount).toBe(2) // the longest match wins: ing
  expect(PhonicsSettings.sounds('Quick', true).map((s) => s.count)).toEqual([2, 1, 2])
  expect(PhonicsSettings.sounds('Quick', false).length).toBe(5)
})

test('only the current letter can light', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 1)
  expect(reader.step).toBe('sounds')
  expect(ReadAlong.currentLetter(reader)).toBe(1)
  ReadAlong.update(reader, tap(sign, 2)) // jump ahead to "i"
  expect(reader.lit).toBe(-1)
  expect(reader.tapped).toBe(false)
  ReadAlong.update(reader, tap(sign, 6)) // a letter of another word
  expect(reader.lit).toBe(-1)
  expect(ReadAlong.confirm(reader)).toBe('none') // an ok with nothing lit doesn't count
  expect(reader.letter).toBe(0) // can't jump ahead
  ReadAlong.update(reader, tap(sign, 1))
  expect(reader.lit).toBe(1)
  expect(sign.lit).toBe(1)
  expect(targetOf(reader)).toEqual(SentenceSign.letterTarget(sign, 1, { x: 0, y: 0 }))
})

test('a wrong letter puts the lit one out', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 1)
  ReadAlong.update(reader, tap(sign, 1))
  expect(reader.lit).toBe(1)
  ReadAlong.update(reader, tap(sign, 3))
  expect(reader.lit).toBe(-1)
  expect(reader.tapped).toBe(false)
  expect(targetOf(reader)).toBeNull()
  expect(ReadAlong.confirm(reader)).toBe('none')
})

test('the lit letter stays lit, and touching nothing changes nothing', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 1)
  ReadAlong.update(reader, tap(sign, 1))
  ReadAlong.update(reader, null) // finger lifted
  expect(reader.lit).toBe(1)
  pressClock += 1 // a press in the empty sky below
  ReadAlong.update(reader, ReadAlong.createAim(0, 400, true, 0, 400, pressClock))
  expect(reader.lit).toBe(1)
  for (let i = 0; i < 50; i++) ReadAlong.update(reader, null)
  expect(reader.lit).toBe(1)
  expect(reader.tapped).toBe(true)
})

test('a quick tap that ended between steps still counts', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 1)
  pressClock += 1
  const p = start(sign, 1)
  // The finger already lifted somewhere else, but the press began on the B.
  ReadAlong.update(reader, ReadAlong.createAim(600, 400, false, p.x, p.y, pressClock))
  expect(reader.lit).toBe(1)
})

test('an ok before the tap does not count or carry over', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 1)
  expect(ReadAlong.confirm(reader)).toBe('none')
  expect(reader.letter).toBe(0)
  ReadAlong.update(reader, tap(sign, 1))
  expect(reader.letter).toBe(0) // the early ok was thrown away
  expect(ReadAlong.confirm(reader)).toBe('sound')
  expect(reader.letter).toBe(1)
  expect(reader.lit).toBe(-1) // the next letter must be tapped
  expect(ReadAlong.confirm(reader)).toBe('none') // an ok counts once
})

test('sounds, then a swipe, then the word', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  const found: number[] = []
  const swiped: number[] = []
  reader.found = (n) => found.push(n)
  reader.swiped = (w) => swiped.push(w)
  ReadAlong.begin(reader, 1)
  for (const [k, n] of [1, 2, 3].entries()) {
    ReadAlong.update(reader, tap(sign, n))
    ReadAlong.update(reader, null)
    expect(reader.soundsSaid).toBe(k)
    expect(ReadAlong.confirm(reader)).toBe('sound')
  }
  expect(found).toEqual([1, 2, 3])
  expect(reader.step).toBe('word')
  expect(sign.hintOn).toBe(true)
  expect(ReadAlong.confirm(reader)).toBe('none') // no swipe yet
  expect(reader.step).toBe('word')

  // A swipe starting on the second letter does nothing.
  swipe(reader, start(sign, 2), 3)
  expect(reader.swipes).toBe(0)
  // Nor does one starting in the sky before the word.
  const s0 = start(sign, 0)
  swipe(reader, { x: s0.x, y: s0.y + 300 }, 3)
  expect(reader.swipes).toBe(0)
  expect(ReadAlong.confirm(reader)).toBe('none')

  // From the first letter to the last: every letter pops, the word shimmers.
  swipe(reader, start(sign, 1), 3)
  expect(reader.swipes).toBe(1)
  expect(swiped).toEqual([1])
  for (let n = 1; n <= 3; n++) expect(SentenceSign.letter(sign, n).flash).toBeGreaterThan(0.5)
  // Swiping again is fine.
  swipe(reader, start(sign, 1), 3)
  expect(reader.swipes).toBe(2)
  expect(ReadAlong.confirm(reader)).toBe('word')
  expect(reader.step).toBe('off')
  expect(reader.lit).toBe(-1)
  expect(sign.focusWord).toBe(-1)
})

test('a swipe needs the finger down on the first letter again', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 2) // "Pink": 4…7
  for (let n = 4; n <= 7; n++) {
    ReadAlong.update(reader, tap(sign, n))
    ReadAlong.confirm(reader)
  }
  expect(reader.step).toBe('word')
  // Press on P, slide to k, then (same press) back and forth: one swipe only.
  pressClock += 1
  const s = start(sign, 4)
  for (const n of [4, 5, 6, 7, 5, 4, 6, 7]) {
    const p = start(sign, n)
    ReadAlong.update(reader, ReadAlong.createAim(p.x, p.y, true, s.x, s.y, pressClock))
    expect(reader.lit).toBe(n) // the letter under the finger lights
  }
  expect(reader.swipes).toBe(1)
})

test('a one-letter word is done by its sound', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  ReadAlong.begin(reader, 0) // "A"
  ReadAlong.update(reader, tap(sign, 0))
  expect(reader.lit).toBe(0)
  expect(ReadAlong.confirm(reader)).toBe('word')
  expect(reader.step).toBe('off')
})

test('stop and off', () => {
  const sign = makeSign()
  const reader = ReadAlong.create(sign)
  expect(ReadAlong.confirm(reader)).toBe('none')
  ReadAlong.update(reader, tap(sign, 0))
  expect(reader.lit).toBe(-1) // nothing lights while off
  ReadAlong.begin(reader, 3)
  expect(sign.focusWord).toBe(3)
  ReadAlong.stop(reader)
  expect(reader.step).toBe('off')
  expect(sign.focusWord).toBe(-1)
})

// MARK: Sign layout (spec 7.5)

test('"A Big Pink Ball" fits one line on a 4:3 screen', () => {
  const sign = makeSign()
  expect(sign.wordCount).toBe(4)
  expect(sign.letterCount).toBe(12)
  expect(sign.lineCount).toBe(1)
  // Line width in letter heights: A .9; Big 1.94; Pink 2.7; Ball 2.42; 3 word gaps of 0.85.
  const line = 0.9 + 1.94 + 2.7 + 2.42 + 3 * 0.85
  const H = (0.86 * 1440) / line
  expect(Math.abs(sign.letterHeight - H)).toBeLessThanOrEqual(0.05)
  expect(Math.abs(sign.top - (-390 + H / 2))).toBeLessThanOrEqual(0.01)
  const middles = [-4.805, -2.535, 0.635, 4.045]
  for (const [w, m] of middles.entries()) {
    const mid = SentenceSign.wordMiddle(sign, w, { x: 0, y: 0 })
    expect(Math.abs(mid.x - m * H)).toBeLessThanOrEqual(0.1)
    expect(Math.abs(mid.y - sign.top)).toBeLessThanOrEqual(0.001)
  }
  expect(Math.abs(sign.left - (-line / 2) * H)).toBeLessThanOrEqual(0.1)
  expect(Math.abs(sign.right - (line / 2) * H)).toBeLessThanOrEqual(0.1)
  expect(Math.abs(sign.bottom - (sign.lastLineY + 0.82 * H))).toBeLessThanOrEqual(0.01) // the g's tail counts
  expect(Math.abs(slotOf(sign, 0).x - -4.805 * H)).toBeLessThanOrEqual(0.1)
})

test('the letter height is capped at 130', () => {
  const sign = makeSign(undefined, 1920)
  expect(sign.lineCount).toBe(1)
  expect(sign.letterHeight).toBe(130)
  expect(Math.abs(SentenceSign.wordMiddle(sign, 2, { x: 0, y: 0 }).x - 0.635 * 130)).toBeLessThanOrEqual(0.1)
  expect(SentenceSign.tallest(1)).toBeCloseTo(344.5, 2)
  expect(SentenceSign.tallest(2)).toBeCloseTo(130, 2)
  // The spec writes 80.6 for three lines, but its own formula gives 130 × 2.65 / 4.3 = 80.12.
  expect(Math.abs(SentenceSign.tallest(3) - 80.12)).toBeLessThanOrEqual(0.01)
})

test('long sentences wrap and shrink', () => {
  const words = ['A', 'Big', 'Ball', 'That', 'Hops', 'Up', 'And', 'Down']
  const width = 1440
  const sign = makeSign(words, width)
  // One line would give 49-unit letters; two lines (…That | Hops Up And Down) give 92; three would
  // be capped at 80.1, not 10 % better, so two it is.
  expect(sign.lineCount).toBe(2)
  const secondLine = 3.18 + 1.56 + 2.58 + 3.55 + 3 * 0.85
  expect(Math.abs(sign.letterHeight - (0.86 * width) / secondLine)).toBeLessThanOrEqual(0.2)
  expect(SentenceSign.line(sign, 3)).toBe(0)
  expect(SentenceSign.line(sign, 4)).toBe(1)
  // Every letter fits the room; lines hold consecutive words; line 2 sits 1.65 H lower.
  const r = AABB.create(0, 0, 0, 0)
  for (let n = 0; n < sign.letterCount; n++) {
    SentenceSign.letterRect(sign, n, r)
    expect(r.minX).toBeGreaterThanOrEqual(-0.43 * width - 0.5)
    expect(r.maxX).toBeLessThanOrEqual(0.43 * width + 0.5)
  }
  for (let w = 1; w < sign.wordCount; w++) {
    expect(SentenceSign.line(sign, w)).toBeGreaterThanOrEqual(SentenceSign.line(sign, w - 1))
  }
  expect(Math.abs(sign.lastLineY - sign.top - 1.65 * sign.letterHeight)).toBeLessThanOrEqual(0.01)

  // A narrow screen: three lines, never taller than two full-size lines together.
  const narrow = makeSign(words, 700)
  expect(narrow.lineCount).toBe(3)
  expect(narrow.letterHeight).toBeLessThanOrEqual(SentenceSign.tallest(3))
  for (let n = 0; n < narrow.letterCount; n++) {
    SentenceSign.letterRect(narrow, n, r)
    expect(r.minX).toBeGreaterThanOrEqual(-0.43 * 700 - 0.5)
    expect(r.maxX).toBeLessThanOrEqual(0.43 * 700 + 0.5)
  }
  // The layout follows the view width.
  SentenceSign.update(narrow, dt, 1920)
  expect(narrow.lineCount).toBe(2)
})

test('hit testing', () => {
  const sign = makeSign()
  const H = sign.letterHeight
  for (let n = 0; n < sign.letterCount; n++) {
    const p = slotOf(sign, n)
    expect(SentenceSign.letterAt(sign, p.x, p.y)).toBe(n)
    expect(SentenceSign.letterAt(sign, p.x, p.y + 1.2 * H)).toBe(n) // generous below
    expect(SentenceSign.letterAt(sign, p.x, p.y - 0.85 * H)).toBe(n)
  }
  const first = slotOf(sign, 0)
  const last = slotOf(sign, sign.letterCount - 1)
  expect(SentenceSign.letterAt(sign, first.x, first.y + 1.3 * H)).toBe(-1)
  expect(SentenceSign.letterAt(sign, first.x, first.y - 0.95 * H)).toBe(-1)
  expect(SentenceSign.letterAt(sign, first.x - 0.65 * H, first.y)).toBe(0)
  expect(SentenceSign.letterAt(sign, first.x - 0.75 * H, first.y)).toBe(-1)
  expect(SentenceSign.letterAt(sign, last.x + 0.75 * H, last.y)).toBe(-1)
  SentenceSign.hide(sign)
  expect(SentenceSign.letterAt(sign, first.x, first.y)).toBe(-1) // nothing to touch once hidden
})

test('the toss settles and hiding fades', () => {
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, ['A', 'Big', 'Pink', 'Ball'])
  expect(sign.tossed).toBe(false)
  SentenceSign.update(sign, dt, 1440)
  SentenceSign.toss(sign, 0, 480)
  let t = 0
  while (!SentenceSign.settled(sign)) {
    SentenceSign.update(sign, dt, 1440)
    t += dt
  }
  expect(Math.abs(t - (0.07 * 11 + 1.15 + 0.25))).toBeLessThanOrEqual(0.02)
  // Every letter has gathered close to its slot.
  for (let i = 0; i < 120; i++) SentenceSign.update(sign, dt, 1440)
  for (let n = 0; n < sign.letterCount; n++) {
    const a = SentenceSign.letter(sign, n).swarm.anchor
    const s = slotOf(sign, n)
    expect(Math.hypot(a.x - s.x, a.y - s.y)).toBeLessThan(0.2 * sign.letterHeight)
  }
  expect(sign.presence).toBe(1)
  SentenceSign.celebrate(sign, 1)
  SentenceSign.celebrateAll(sign)
  SentenceSign.hide(sign)
  for (let i = 0; i < 120; i++) SentenceSign.update(sign, dt, 1440)
  expect(sign.presence).toBe(0)
  expect(SentenceSign.visible(sign)).toBe(false)
  expect(sign.particles.count).toBeLessThanOrEqual(sign.particles.capacity)
})

// MARK: Orb counts (~70 % of the old density, ≤ 56 a letter, ≤ 1 200 a sentence)

/** The old game's orbs per letter (spec 7.3). */
const oldOrbs: Record<string, number> = {
  A: 60, B: 78, C: 52, D: 67, E: 64, F: 47, G: 73, H: 64, I: 44, J: 34, K: 55, L: 35, M: 76, N: 83, O: 69, P: 54,
  Q: 81, R: 69, S: 50, T: 37, U: 52, V: 43, W: 81, X: 51, Y: 41, Z: 62,
  a: 47, b: 53, c: 32, d: 58, e: 48, f: 43, g: 65, h: 43, i: 20, j: 38, k: 44, l: 23, m: 56, n: 33, o: 42, p: 50,
  q: 54, r: 23, s: 39, t: 35, u: 37, v: 32, w: 47, x: 32, y: 40, z: 37,
}

/** Every sentence of spec 7.1. */
const specSentences = [
  'A Big Pink Ball', 'A Red Box With Dots', 'A Box That Spins', 'A Ball With A Hat', 'I Am A Star That Hops',
  'A Box With A Grin', 'A Red Star That Spins', 'A Green Ball With Dots', 'A Ball Up In The Sky',
  'I Am A Big Red Star', 'A Big Box With A Hat', 'A Pink Star With A Hat', 'A Red Ball With A Grin',
  'A Pink Box That Sparkles', 'A Green Star With A Grin', 'A Big Red Box That Hops', 'A Box In The Sky With Dots',
  'A Ball With Dots And A Hat', 'A Box That Jumps Up And Down', 'A Star With A Hat That Spins',
  'A Big Ball That Hops Up And Down', 'A Star In The Sky That Sparkles', 'A Star With A Grin In The Sky',
  'A Red Box With A Hat And A Grin',
]

test('orb letters are about seventy percent of the old density', () => {
  let made = 0
  let old = 0
  for (const c of StrokeFont.characters(StrokeFont.shared)) {
    if (!/\p{L}/u.test(c)) continue
    const layout = OrbGlyphs.layout(c)
    expect(layout).not.toBeNull()
    const n = layout?.slots.length ?? 0
    expect(n).toBeLessThanOrEqual(OrbGlyphs.Tuning.maxOrbs)
    expect(n).toBeGreaterThanOrEqual(10) // too thin to read
    const o = oldOrbs[c]
    expect(o).toBeDefined()
    // Thin letters (i, l, r…) keep a little more so they still read as strokes.
    expect(n).toBeLessThanOrEqual(0.95 * o)
    made += n
    old += o
  }
  const ratio = made / old
  expect(Math.abs(ratio - 0.7)).toBeLessThanOrEqual(0.06)
  // Same layout every time (seeded per glyph).
  expect(OrbGlyphs.layout('B')?.slots).toEqual(OrbGlyphs.layout('B')?.slots ?? [])
})

test('every spec sentence stays inside the orb budget', () => {
  const sign = SentenceSign.create()
  for (const s of specSentences) {
    SentenceSign.setSentence(sign, s.split(' '))
    expect(SentenceSign.orbCount(sign)).toBeLessThanOrEqual(1200)
  }
})

// (Until the pool's data is ported, golden.test.ts runs the same check over the pool's sentences
// read from the Swift source.)
test.todo('every sentence of the reading pool stays inside the orb budget (needs pool/phrases data, ' +
  'climbReading/climbSentences finals)', () => {
  const sign = SentenceSign.create()
  let most = 0
  const texts = [...specSentences, ...Phrases.all.flatMap((p) => p.variants), ...ClimbSentences.finals.map((f) => f.text)]
  expect(texts.length).toBeGreaterThan(specSentences.length + 200)
  for (const s of texts) {
    SentenceSign.setSentence(sign, s.split(' '))
    expect(SentenceSign.orbCount(sign)).toBeLessThanOrEqual(1200)
    most = Math.max(most, SentenceSign.orbCount(sign))
  }
  expect(most).toBeGreaterThan(500) // still a full sentence of light
})

test.todo('the wand stream reaches out, splashes and lets go (needs fx/wandStream)', () => {
  const stream = WandStream.create()
  const target = { x: -200, y: -300 }
  expect(WandStream.active(stream)).toBe(false)
  for (let i = 0; i < 18; i++) WandStream.update(stream, dt, -500, 300, target)
  expect(WandStream.active(stream)).toBe(true)
  expect(Math.abs(stream.reach - (18 * dt) / 0.3)).toBeLessThanOrEqual(0.01)
  for (let i = 0; i < 30; i++) WandStream.update(stream, dt, -500, 300, target)
  expect(stream.reach).toBe(1)
  const before = stream.particles.count
  expect(before).toBeGreaterThan(6) // the splash and some shed glints
  WandStream.update(stream, dt, -500, 300, null)
  expect(WandStream.active(stream)).toBe(false)
  expect(stream.reach).toBe(0)
  expect(stream.particles.count).toBeGreaterThan(before + 30) // the lights turn into sparkles
})

test.todo('star orbs pop, wait and swirl (needs fx/starOrbs)', () => {
  const orbs = StarOrbs.create()
  const p = { x: 0, y: 0 }
  const distance = (i: number, x: number, y: number): number => {
    StarOrbs.position(orbs, i, 1, p)
    return Math.hypot(p.x - x, p.y - y)
  }
  StarOrbs.pop(orbs, 0, -100, 0, 0)
  expect(orbs.count).toBe(1)
  expect(StarOrbs.waiting(orbs)).toBe(true)
  for (let i = 0; i < 240; i++) StarOrbs.update(orbs, dt, 500, 300)
  expect(distance(0, 0, 0)).toBeLessThan(20) // waits bobbing at home
  StarOrbs.roundUp(orbs)
  expect(StarOrbs.waiting(orbs)).toBe(false)
  StarOrbs.pop(orbs, 100, -100, 100, 0)
  StarOrbs.pop(orbs, 200, -100, 200, 0) // the waiting one is rounded up first
  expect(orbs.count).toBe(3)
  expect(StarOrbs.swirling(orbs)).toBe(2)
  StarOrbs.roundUp(orbs)
  for (let i = 0; i < 600; i++) StarOrbs.update(orbs, dt, 500, 300)
  for (let i = 0; i < orbs.count; i++) expect(distance(i, 500, 300)).toBeLessThan(320) // swirls round Twinkle
  StarOrbs.escort(orbs, -800, -200, 300, 2)
  for (let i = 0; i < 600; i++) StarOrbs.update(orbs, dt, 500, 300)
  for (let i = 0; i < orbs.count; i++) expect(distance(i, -800, -200)).toBeLessThan(distance(i, 500, 300)) // follows the escort
  StarOrbs.clearEscort(orbs)
  StarOrbs.fling(orbs, -800, -200, 2000)
  StarOrbs.update(orbs, dt, 500, 300)
  StarOrbs.clear(orbs)
  expect(orbs.count).toBe(0)
})
