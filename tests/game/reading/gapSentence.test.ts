// Port of the GapSentence cases of FairyWingsTests/CloudsTests.swift (the caught pieces whooshing
// off and back, dragging them into the gaps), plus state-machine checks of our own: the
// pick-the-word way, the skip, filling from afar, the tray's layout. (Its frames are measured in
// turnAllocation.test.ts.)
//
// The sentence is a SentenceSign and the pieces are OrbLetters (the sign package); the ported cases
// parse their sentence with MarkedSentence (the pool package). Until those bodies land the cases
// are `test.todo`, each naming what it waits for.
import { expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { lerp, type Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import { Shape } from '../../../src/engine/render/shape'
import * as StrokeFont from '../../../src/engine/text/strokeFont'
import * as Controls from '../../../src/game/config/controls'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import { floatStep } from './floatSteps'
import { hasColour, logQuads, where } from './quadLog'

const dt = GameLoop.dt
const NEEDS_SIGN = 'needs SentenceSign, OrbLetter (sign)'
const NEEDS = 'needs SentenceSign, OrbLetter (sign), MarkedSentence (pool)'

// MARK: Helpers

/** Steps the challenge (the Swift tests' `step`), keeping its clock. */
type Driver = {
  g: GapSentence.GapSentence
  now: number
  step: (seconds: number, aim?: Pointer.PointerAim | null) => void
  /** Her finger presses `from`, slides to `to` and lifts. */
  drag: (from: Readonly<Vec2>, to: Readonly<Vec2>) => void
}

function driver(g: GapSentence.GapSentence, input: InputState.InputState | null = null): Driver {
  const d: Driver = {
    g,
    now: 0,
    step: (seconds, aim = null) => {
      for (let k = 0; k < Math.max(1, Math.trunc(seconds / dt)); k++) {
        d.now += dt
        GapSentence.update(g, dt, d.now, aim, input, 1440)
      }
    },
    drag: (from, to) => {
      const at = d.now + 0.001
      const n = 30
      for (let k = 0; k <= n; k++) {
        const x = lerp(from.x, to.x, k / n)
        const y = lerp(from.y, to.y, k / n)
        d.step(dt, { x, y, pressX: from.x, pressY: from.y, pressed: true, pressedAt: at })
      }
      d.step(dt)
    },
  }
  return d
}

function right(g: GapSentence.GapSentence): Vec2 {
  const p = { x: NaN, y: NaN }
  expect(GapSentence.rightTile(g, p)).toBe(true)
  return p
}

function wrong(g: GapSentence.GapSentence): Vec2 {
  const p = { x: NaN, y: NaN }
  expect(GapSentence.wrongTile(g, p)).toBe(true)
  return p
}

function dropAt(g: GapSentence.GapSentence): Vec2 {
  const p = { x: NaN, y: NaN }
  expect(GapSentence.dropPoint(g, p)).toBe(true)
  return p
}

/** "A Hat On An Owl" missing the H, the n and the Ow (pieces as `MarkedSentence` gives them). */
const WORDS = ['A', 'Hat', 'On', 'An', 'Owl']
const PIECES: MarkedSentence.GapPiece[] = [
  { word: 1, first: 0, text: 'H' }, { word: 2, first: 1, text: 'n' }, { word: 4, first: 0, text: 'Ow' },
]

/** A challenge with every piece caught and the sentence up and settled: filling it in. */
function filling(words = WORDS, pieces = PIECES): Driver {
  const g = GapSentence.create()
  GapSentence.start(g, words, pieces, true, 0)
  pieces.forEach((p, k) => GapSentence.add(g, p.text, k * 200 - 200, -300, 200))
  const d = driver(g)
  d.step(1)
  GapSentence.showSentence(g, 0, -170)
  d.step(4)
  return d
}

// MARK: Runs today

test('Tuning keeps the Swift values', () => {
  const T = GapSentence.Tuning
  expect([T.trayHeight, T.trayY, T.trayGap, T.awayFor, T.awayTo, T.toTrayFor]).toEqual([80, -46, 1.1, 0.7, 1500, 0.9])
  expect(T.awayFrom).toEqual({ x: 0, y: 200 })
  expect([T.dragLift, T.dragFollow, T.dragGrow, T.grabReach, T.grabAtLeast, T.dropReach]).toEqual([70, 28, 1.25, 0.6, 60, 0.9])
  expect([T.snapFor, T.shakeFor, T.shakeBy, T.backFor, T.signTop, T.signHeight]).toEqual([0.28, 0.45, 16, 0.4, 100, 100])
  expect([T.sweepEvery, T.sweepRate, T.cheerFor, T.smallOrbs, T.smallGlow]).toEqual([3.5, 16, 2.6, 0.5, 0.35])
  expect([T.strokeSpacing, T.strokeWidth, T.strokeAlpha, T.draggedGold, T.maxPieces, T.maxLetters]).toEqual([0.035, 0.09, 0.9, 0.45, 8, 10])
  expect([T.wordGap, T.wordStagger, T.wordStroke, T.plateAlpha, T.slotAlpha, T.slotPulse]).toEqual([2.2, 34, 0.13, 0.78, 0.5, 0.15])
  expect(T.wordDrift).toEqual({ x: 22, y: 12 })
  expect(T.platePad).toEqual({ x: 0.75, y: 0.55 })
})

// MARK: Ported from CloudsTests.swift

test.todo(`caught pieces whoosh off the screen and come back small and crisp with the sentence (${NEEDS})`, () => {
  const g = GapSentence.create()
  const clue = MarkedSentence.create('A [H]at O[n] An [Ow]l')
  const pieces = MarkedSentence.piecesGrouped(clue, true)
  GapSentence.start(g, clue.words, pieces, true, 0)
  pieces.forEach((p, k) => GapSentence.add(g, p.text, k * 300 - 300, -260, 260))
  for (let k = 0; k < Math.trunc(1 / dt); k++) GapSentence.update(g, dt, 0, null, null, 1440)
  expect(GapSentence.tileCount(g)).toBe(3)
  expect(SentenceSign.visible(g.sign)).toBe(false) // the sentence waits
  expect(GapSentence.trayReady(g)).toBe(false) // the caught pieces are off the screen, out of the way
  expect(GapSentence.rightTile(g, { x: 0, y: 0 })).toBe(false)
  GapSentence.showSentence(g, 0, -170)
  for (let k = 0; k < Math.trunc(4 / dt); k++) GapSentence.update(g, dt, 0, null, null, 1440)
  expect(SentenceSign.visible(g.sign)).toBe(true)
  expect(GapSentence.trayReady(g)).toBe(true) // back with the sentence, in the tray
  const p = right(g)
  expect(Math.abs(p.y - GapSentence.Tuning.trayY)).toBeLessThanOrEqual(30) // just above the middle of the screen
  expect(Math.abs(p.x)).toBeLessThan(400)
})

test.todo(`dragged pieces fill their gaps and the grown-up confirms the whole sentence (${NEEDS})`, () => {
  const g = GapSentence.create()
  const clue = MarkedSentence.create('A [H]at O[n] An [Ow]l')
  const pieces = MarkedSentence.piecesGrouped(clue, true)
  GapSentence.start(g, clue.words, pieces, true, 0)
  expect(SentenceSign.isBlank(g.sign, SentenceSign.firstLetter(g.sign, 1))).toBe(true) // the H of Hat is missing
  pieces.forEach((p, k) => GapSentence.add(g, p.text, k * 200 - 200, -300, 200))
  const d = driver(g)
  d.step(1)
  GapSentence.showSentence(g, 0, -170)
  d.step(4)
  expect(g.phase).toBe('filling')
  expect(GapSentence.wanted(g)).toBe('H') // the first gap is underlined
  expect(g.sign.focusFirst).toBe(SentenceSign.firstLetter(g.sign, 1))
  expect(g.sign.focusCount).toBe(1) // only the missing letter, not the word

  // A wrong piece dropped on the gap shakes and flies back.
  d.drag(wrong(g), dropAt(g))
  expect(g.wrongPicks).toBe(1)
  expect(g.filled).toBe(0)
  expect(GapSentence.trayReady(g)).toBe(false) // shaking, then flying back
  d.step(1.2)
  expect(GapSentence.trayReady(g)).toBe(true) // back in the tray
  // The right one let go far from the gap just flies back (not a wrong pick).
  d.drag(right(g), { x: -600, y: 300 })
  d.step(1)
  expect(g.wrongPicks).toBe(1)
  expect(g.filled).toBe(0)
  // The right one dropped on the gap snaps in; the underline moves on.
  d.drag(right(g), dropAt(g))
  expect(g.filled).toBe(1)
  d.step(0.5)
  expect(SentenceSign.isBlank(g.sign, SentenceSign.firstLetter(g.sign, 1))).toBe(false) // H snapped into Hat
  expect(GapSentence.wanted(g)).toBe('n') // the underline moves on
  for (let k = 0; k < 2; k++) {
    d.step(0.6)
    d.drag(right(g), dropAt(g))
    d.step(0.5)
  }
  expect(GapSentence.gapsLeft(g)).toBe(0)
  expect(g.phase).toBe('reading') // whole: she reads it all
  d.step(3)
  expect(g.phase).toBe('reading') // until the grown-up says so
  GapSentence.grownUpOk(g)
  expect(g.phase).toBe('cheering')
  d.step(GapSentence.Tuning.cheerFor + 0.1)
  expect(GapSentence.isDone(g)).toBe(true)
  expect(SentenceSign.visible(g.sign)).toBe(true) // the sentence stays up while she chooses
})

// MARK: State machine (ours)

test.todo(`a new challenge collects; the sentence rises, then she fills it (${NEEDS_SIGN})`, () => {
  const g = GapSentence.create()
  expect(g.phase).toBe('idle')
  expect(GapSentence.sentenceUp(g)).toBe(false)
  expect(g.sign.drawsShade).toBe(false)
  expect(g.sign.topInset).toBe(GapSentence.Tuning.signTop)
  expect(g.sign.maxLetterHeight).toBe(GapSentence.Tuning.signHeight)
  GapSentence.start(g, WORDS, PIECES, false, 0)
  expect(g.phase).toBe('collecting')
  expect(g.sign.blankOutline).toBe(false)
  expect(GapSentence.gapCount(g)).toBe(3)
  expect(GapSentence.gapsLeft(g)).toBe(3)
  expect(GapSentence.wanted(g)).toBeNull()
  GapSentence.showSentence(g, 0, -170) // nothing caught yet: it rises all the same
  expect(g.phase).toBe('rising')
  expect(GapSentence.sentenceUp(g)).toBe(true)
  GapSentence.showSentence(g, 0, -170) // only once
  expect(g.phase).toBe('rising')
  const d = driver(g)
  d.step(4)
  expect(g.phase).toBe('filling')
  expect(g.current).toBe(0)
  expect(GapSentence.wanted(g)).toBe('H')
})

test.todo(`a caught piece flies 1500 units out from the whoosh point, or straight to the tray once the sentence is up (${NEEDS_SIGN})`, () => {
  const g = GapSentence.create()
  GapSentence.start(g, WORDS, PIECES, true, 0)
  GapSentence.add(g, 'H', 300, -100, 200)
  const t = g.tiles[0]!
  expect(t.mode).toBe('away')
  expect(Math.hypot(t.off.x - GapSentence.Tuning.awayFrom.x, t.off.y - GapSentence.Tuning.awayFrom.y)).toBeCloseTo(1500, 6)
  expect(Math.sign(t.off.x)).toBe(1)
  expect(t.off.y).toBeLessThan(GapSentence.Tuning.awayFrom.y)
  GapSentence.showSentence(g, 0, -170)
  GapSentence.add(g, 'n', 0, 0, 200)
  expect(g.tiles[1]!.mode).toBe('coming')
  expect(GapSentence.tileCount(g)).toBe(2)
  // No more than eight pieces, and none while it is idle.
  for (let k = 0; k < 10; k++) GapSentence.add(g, 'x', 0, 0, 80)
  expect(GapSentence.tileCount(g)).toBe(GapSentence.Tuning.maxPieces)
  const idle = GapSentence.create()
  GapSentence.add(idle, 'H', 0, 0, 80)
  expect(GapSentence.tileCount(idle)).toBe(0)
})

test.todo(`the tray lays its pieces out in a centred row, ${'1.1'} letter heights apart (${NEEDS_SIGN})`, () => {
  const d = filling()
  const g = d.g
  const H = GapSentence.Tuning.trayHeight
  const widths = PIECES.map((p) => StrokeFont.width(StrokeFont.shared, p.text) * H)
  const total = widths.reduce((a, b) => a + b, 0) + GapSentence.Tuning.trayGap * H * (widths.length - 1)
  let x = -total / 2
  PIECES.forEach((_p, k) => {
    expect(g.tiles[k]!.slotX).toBeCloseTo(x + widths[k]! / 2, 6)
    x += widths[k]! + GapSentence.Tuning.trayGap * H
  })
})

test.todo(`picking up a piece, dropping it, filling: the story hears each (${NEEDS_SIGN})`, () => {
  const d = filling()
  const g = d.g
  const heard: string[] = []
  const fills: { word: number; at: Vec2 }[] = []
  g.onGrab = () => heard.push('grab')
  g.onPick = (ok) => heard.push(ok ? 'right' : 'wrong')
  g.onFill = (word, at) => fills.push({ word, at })
  d.drag(wrong(g), dropAt(g))
  d.step(1.2)
  d.drag(right(g), dropAt(g))
  d.step(0.5)
  expect(heard).toEqual(['grab', 'wrong', 'grab', 'right'])
  expect(fills.length).toBe(1)
  expect(fills[0]!.word).toBe(1)
  const slot = SentenceSign.slot(g.sign, SentenceSign.firstLetter(g.sign, 1), { x: 0, y: 0 })
  expect(fills[0]!.at).toEqual(slot)
})

test.todo(`while dragged, a piece is the wand's point (${NEEDS_SIGN})`, () => {
  const d = filling()
  const g = d.g
  const from = right(g)
  expect(GapSentence.pickedPoint(g, { x: 0, y: 0 })).toBe(false)
  const aim: Pointer.PointerAim = { x: from.x, y: from.y, pressX: from.x, pressY: from.y, pressed: true, pressedAt: d.now + 0.001 }
  d.step(dt, aim)
  expect(GapSentence.isDragging(g)).toBe(true)
  aim.x = 0
  aim.y = 100
  d.step(1, aim)
  const p = { x: 0, y: 0 }
  expect(GapSentence.pickedPoint(g, p)).toBe(true)
  expect(p.x).toBeCloseTo(0, 0)
  expect(p.y).toBeCloseTo(100 - GapSentence.Tuning.dragLift, 0) // it rides above her finger
  d.step(dt)
  expect(GapSentence.isDragging(g)).toBe(false) // lifted: dropped
})

test.todo(`from afar: the underlined gap, or every gap of its word, gets its piece (${NEEDS_SIGN})`, () => {
  const pieces: MarkedSentence.GapPiece[] = [
    { word: 1, first: 0, text: 'H' }, { word: 1, first: 2, text: 't' }, { word: 4, first: 0, text: 'Ow' },
  ]
  const d = filling(WORDS, pieces)
  const g = d.g
  expect(GapSentence.fillCurrent(g)).toBe(true)
  expect(g.filled).toBe(1)
  d.step(0.5)
  expect(GapSentence.wanted(g)).toBe('t')
  expect(GapSentence.fillWord(g)).toBe(true) // the t of Hat (the H is in)
  expect(g.filled).toBe(2)
  d.step(0.5)
  expect(GapSentence.wanted(g)).toBe('Ow')
  expect(GapSentence.fillWord(g)).toBe(true)
  d.step(0.5)
  expect(g.phase).toBe('reading')
  expect(GapSentence.fillCurrent(g)).toBe(false) // nothing left to fill
  expect(GapSentence.fillWord(g)).toBe(false)
  expect(GapSentence.fillCurrent(GapSentence.create())).toBe(false)
})

test.todo(`whole, a typed "ok" makes it cheer; the cheer ends after 2.6 s (${NEEDS_SIGN})`, () => {
  const input = InputState.create(Controls.ACTION_COUNT)
  const d = filling()
  const g = d.g
  const live = driver(g, input)
  live.now = d.now
  for (let k = 0; k < PIECES.length; k++) {
    GapSentence.fillCurrent(g)
    live.step(0.5)
  }
  expect(GapSentence.awaitingRead(g)).toBe(true)
  InputState.typeLetter(input, 'o'.charCodeAt(0), live.now + 0.01)
  InputState.typeLetter(input, 'k'.charCodeAt(0), live.now + 0.02)
  live.now += 0.03
  live.step(dt)
  expect(g.phase).toBe('cheering')
  live.step(GapSentence.Tuning.cheerFor - 0.1)
  expect(g.phase).toBe('cheering')
  live.step(0.2)
  expect(g.phase).toBe('done')
  GapSentence.grownUpOk(g) // only while she reads it all
  expect(g.phase).toBe('done')
})

test.todo(`the skip fills every gap and cheers; finishing swirls it away (${NEEDS_SIGN})`, () => {
  const g = GapSentence.create()
  GapSentence.start(g, WORDS, PIECES, true, 0)
  GapSentence.skip(g) // collecting: nothing to skip yet
  expect(g.phase).toBe('collecting')
  const d = filling()
  GapSentence.skip(d.g)
  expect(GapSentence.gapsLeft(d.g)).toBe(0)
  expect(d.g.phase).toBe('cheering')
  expect(d.g.current).toBe(-1)
  expect(d.g.sign.focusWord).toBe(-1)
  for (let n = 0; n < SentenceSign.firstLetter(d.g.sign, 4) + 3; n++) expect(SentenceSign.isBlank(d.g.sign, n)).toBe(false)
  GapSentence.finish(d.g)
  expect(d.g.phase).toBe('idle')
  expect(d.g.sign.shown).toBe(false)
  expect(d.g.tiles.every((t) => !t.used || t.gone)).toBe(true)
})

test.todo(`pick the word: three words float up, nothing underlined; the right one in, it cheers at once (${NEEDS_SIGN})`, () => {
  const g = GapSentence.create()
  const words = ['Ice', 'Cream', 'Is', 'Soooo', 'Yummy!']
  GapSentence.startPick(g, words, 3, ['Stop', 'Soooo', 'Dogs'], 0)
  expect(g.wholeWord).toBe(true)
  expect(GapSentence.gapCount(g)).toBe(1)
  expect(GapSentence.tileCount(g)).toBe(3) // three words to pick from
  expect(g.sign.blankOutline).toBe(false) // no outline gives the word away
  expect(g.tiles.slice(0, 3).map((t) => t.at)).toEqual([{ x: -500, y: 700 }, { x: 0, y: 700 }, { x: 500, y: 700 }])
  expect(g.tiles[0]!.mode).toBe('away')
  const d = driver(g)
  GapSentence.showSentence(g, 0, -170)
  d.step(4)
  expect(g.phase).toBe('filling')
  expect(g.sign.focusWord).toBe(-1) // nothing underlined
  expect(GapSentence.wanted(g)).toBe('Soooo')
  expect(GapSentence.trayReady(g)).toBe(true)
  d.drag(wrong(g), dropAt(g))
  expect(g.wrongPicks).toBe(1)
  d.step(1.2)
  d.drag(right(g), dropAt(g))
  d.step(0.5)
  expect(GapSentence.gapsLeft(g)).toBe(0)
  expect(g.phase).toBe('cheering') // no reading it all, no ✓
  // The missing word is the sign's own letters (punctuation left out): "Yummy!" missing is "Yummy".
  const h = GapSentence.create()
  GapSentence.startPick(h, words, 9, ['Yummy', 'Yucky', 'Yes'], 0)
  GapSentence.showSentence(h, 0, -170)
  driver(h).step(4)
  expect(GapSentence.wanted(h)).toBe('Yummy') // an out-of-range word is the last
})

// MARK: Timers, pinned to the step (iOS counts them in Float; floatSteps.ts)

test.todo(`after the ✓ it cheers for 312 steps (${NEEDS_SIGN})`, () => {
  expect(floatStep(GapSentence.Tuning.cheerFor)).toBe(312) // Float: 312 steps of 1/120 reach 2.6
  const d = filling()
  for (let k = 0; k < PIECES.length; k++) {
    GapSentence.fillCurrent(d.g)
    d.step(0.5)
  }
  GapSentence.grownUpOk(d.g)
  for (let k = 1; k < 312; k++) {
    d.step(dt)
    expect(d.g.phase).toBe('cheering')
  }
  d.step(dt)
  expect(d.g.phase).toBe('done')
})

test.todo(`a wrong piece shakes for 54 steps and is back in the tray on the 103rd (${NEEDS_SIGN})`, () => {
  // Float: the shake reaches 0.45 on its 55th step; the flight back, from −0.45, reaches 0.4 on its 103rd.
  expect([floatStep(GapSentence.Tuning.shakeFor), floatStep(GapSentence.Tuning.backFor, false, -GapSentence.Tuning.shakeFor)])
    .toEqual([55, 103])
  const d = filling()
  const g = d.g
  const from = wrong(g)
  const to = dropAt(g)
  const i = g.tiles.findIndex((t) => t.used && t.mode === 'tray' && t.text !== GapSentence.wanted(g))
  const tile = g.tiles[i]
  const L = g.letters[i * GapSentence.Tuning.maxLetters]
  // Drag it onto the gap, then let go: the letting-go step is step 1.
  const at = d.now + 0.001
  for (let k = 0; k <= 30; k++) {
    d.step(dt, { x: from.x + (to.x - from.x) * k / 30, y: from.y + (to.y - from.y) * k / 30, pressX: from.x, pressY: from.y,
      pressed: true, pressedAt: at })
  }
  const offset = (): number => L.swarm.anchor.x - (tile.at.x + tile.xs[0] * tile.height)
  d.step(dt)
  expect(g.wrongPicks).toBe(1)
  expect(tile.mode).toBe('back')
  for (let k = 2; k <= 54; k++) d.step(dt)
  expect(offset()).not.toBe(0) // still shaking on step 54
  d.step(dt)
  expect(offset()).toBe(0) // still on step 55
  for (let k = 56; k < 103; k++) {
    d.step(dt)
    expect(tile.mode).toBe('back')
  }
  d.step(dt)
  expect(tile.mode).toBe('tray')
})

// MARK: Behaviour pinned

test.todo(`a word confirmed from afar gets every gap it still has (${NEEDS_SIGN})`, () => {
  const pieces: MarkedSentence.GapPiece[] = [
    { word: 1, first: 0, text: 'H' }, { word: 1, first: 2, text: 't' }, { word: 4, first: 0, text: 'Ow' },
  ]
  const d = filling(WORDS, pieces)
  expect(GapSentence.fillWord(d.g)).toBe(true)
  expect(d.g.filled).toBe(2) // the H and the t of Hat at once
  d.step(0.5)
  expect(GapSentence.wanted(d.g)).toBe('Ow')
})

test.todo(`pick the word floats at most eight words, spaced for all it was given (${NEEDS_SIGN})`, () => {
  const g = GapSentence.create()
  const choices = ['Stop', 'Soooo', 'Dogs', 'Cat', 'Sun', 'Red', 'Big', 'Hat', 'Fox', 'Cup']
  GapSentence.startPick(g, ['Ice', 'Cream', 'Is', 'Soooo', 'Yummy'], 3, choices, 0)
  expect(GapSentence.tileCount(g)).toBe(GapSentence.Tuning.maxPieces)
  expect(g.tiles.map((t) => t.text)).toEqual(choices.slice(0, 8))
  expect(g.tiles.map((t) => t.at.x)).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k - 4.5) * 500))
})

// MARK: Draw order (as the Swift draws)

test.todo(`the piece being dragged is drawn last, on its gold glow (${NEEDS_SIGN})`, () => {
  const d = filling()
  const g = d.g
  const from = right(g)
  const aim: Pointer.PointerAim = { x: from.x, y: from.y, pressX: from.x, pressY: from.y, pressed: true, pressedAt: d.now + 0.001 }
  d.step(dt, aim)
  aim.y += 200
  d.step(0.5, aim)
  expect(GapSentence.isDragging(g)).toBe(true)
  const all = logQuads((r) => GapSentence.draw(g, r, 0.5))
  const glow = where(all, (q) => q.shape === Shape.glow && q.a === 0 && hasColour(q, 255, 210, 90))
  expect(glow.length).toBe(1)
  const trayDot = GapSentence.Tuning.strokeWidth * GapSentence.Tuning.trayHeight
  const trayDots = where(all, (q) => q.shape === Shape.disc && Math.abs(q.w - trayDot) < 0.5)
  expect(trayDots.length).toBeGreaterThan(0)
  expect(Math.max(...trayDots)).toBeLessThan(glow[0]) // the pieces in the tray first
  expect(all.slice(glow[0] + 1).some((q) => q.shape === Shape.disc && q.w > trayDot + 0.5)).toBe(true) // then its own line
})

test.todo(`pick the word: the slot, then each word's dark plate, its glow, then its line (${NEEDS_SIGN})`, () => {
  const g = GapSentence.create()
  GapSentence.startPick(g, ['Ice', 'Cream', 'Is', 'Soooo', 'Yummy'], 3, ['Stop', 'Soooo', 'Dogs'], 0)
  const d = driver(g)
  GapSentence.showSentence(g, 0, -170)
  d.step(4)
  const all = logQuads((r) => GapSentence.draw(g, r, 0.5))
  const slot = where(all, (q) => q.shape === Shape.box && hasColour(q, 255, 236, 255))
  const plates = where(all, (q) => q.shape === Shape.box && hasColour(q, 36, 14, 70))
  expect(slot.length).toBe(1)
  expect(plates.length).toBe(3)
  expect(slot[0]).toBeLessThan(plates[0])
  expect(all[slot[0] + 1].shape).toBe(Shape.glow) // the slot's glow with it
  expect(Math.min(...where(all, (q) => q.shape === Shape.orb))).toBeGreaterThan(slot[0] + 1) // under the sentence's letters
  for (const p of plates) {
    expect(all[p + 1].shape).toBe(Shape.glow)
    expect(hasColour(all[p + 1], 255, 220, 250)).toBe(true)
    expect(all[p + 2].shape).toBe(Shape.disc)
  }
})

test.todo(`a timer that lands exactly on its limit ends: the cheer, a piece's flight back (${NEEDS_SIGN})`, () => {
  // One step as long as the limit lands on it exactly (Float), pinning Swift's `>=`.
  const d = filling()
  const g = d.g
  const from = right(g)
  d.step(dt, { x: from.x, y: from.y, pressX: from.x, pressY: from.y, pressed: true, pressedAt: d.now + 0.001 })
  expect(GapSentence.isDragging(g)).toBe(true)
  const i = g.dragging
  GapSentence.update(g, GapSentence.Tuning.backFor, d.now, null, null, 1440) // let go away from the gap
  expect(g.tiles[i].mode).toBe('tray') // back on the step its 0.4 s are up
  for (let k = 0; k < PIECES.length; k++) {
    GapSentence.fillCurrent(g)
    d.step(0.5)
  }
  GapSentence.grownUpOk(g)
  GapSentence.update(g, GapSentence.Tuning.cheerFor, d.now, null, null, 1440)
  expect(g.phase).toBe('done')
})
