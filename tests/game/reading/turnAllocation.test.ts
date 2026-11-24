// Nothing the turn runs every frame allocates (docs/PORTING.md §4): every per-frame phase of
// ReadingTurn, GapSentence and PhonicsChallenge, stepped and drawn, each in windows of 10 000 frames
// (the quietest of three after a warm-up), with the events of that phase left in (launches, taps,
// the ✓). A phase that lasts less than a measurement (the toss, the rise, the cheers, the dissolve)
// is stepped with a finer clock so it lasts all of it: the per-frame code is the same at any step
// length. Every case first shows its windows see one small object a frame (allocationProbe.ts).
//
// The turn draws through the sign, fx and actors packages, so until their bodies land each case is
// `test.todo`, naming what it waits for.
import { expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import * as ReadingCast from '../../../src/game/climbReading/readingCast'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Effects from '../../../src/game/fx/effects'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import type * as Story from '../../../src/game/quest/story'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import type * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as PhonicsChallenge from '../../../src/game/reading/phonicsChallenge'
import * as ReadingTurn from '../../../src/game/reading/readingTurn'
import { leaking, measure } from './allocationProbe'

const dt = GameLoop.dt
const NEEDS_FLY = 'needs OrbLetter, OrbGlyphs (sign), WandStream (fx)'
const NEEDS_GAPS = 'needs SentenceSign, OrbLetter (sign)'
const NEEDS_TURN = 'needs SentenceSign, ReadAlong, OrbLetter, WordPick (sign), WandStream, StarOrbs, Effects (fx), '
  + 'Player, Sidekick (actors), MarkedSentence (pool), PhonicsSettings (world)'

/** Frames a window. */
const WINDOW = 10_000
/** Frames both measurements take (the real one and the control): a slowed phase lasts this long. */
const SPAN = 2 * (600 + 3 * WINDOW) + 2000

/** A step length that makes something lasting `seconds` outlast both measurements (twice over). */
function fine(seconds: number): number {
  return seconds / (2 * SPAN)
}

/** The quietest window of `frame` is 0; that of the same frames plus a small object each is not. */
function expectNoAllocation(frame: (i: number) => void): void {
  expect(Math.min(...measure(frame, WINDOW))).toBe(0)
  expect(Math.min(...measure(leaking(frame), WINDOW))).toBeGreaterThan(0)
}

function press(x: number, y: number, at: number): Pointer.PointerAim {
  return { x, y, pressX: x, pressY: y, pressed: true, pressedAt: at }
}

// MARK: PhonicsChallenge

test.todo(`a round of sounds (launches, taps, the ✓'s bursts, sounds rushing past, the next round) allocates nothing (${NEEDS_FLY})`, () => {
  const r = Quads.create(null)
  const ch = PhonicsChallenge.create()
  const aim = press(0, 0, 0)
  const t = { x: 0, y: 0 }
  let now = 0
  let rounds = 0
  PhonicsChallenge.startRound(ch, 2, 0)
  const frame = (i: number): void => {
    now += dt
    if (ch.phase === 'finished') {
      rounds += 1
      PhonicsChallenge.startRound(ch, i % 3, now)
    }
    // Every 1.5 s she taps a sound worth tapping; every 4 s the grown-up says ok.
    if (i % 180 === 0 && PhonicsChallenge.tapCandidate(ch, t)) {
      aim.pressX = t.x
      aim.pressY = t.y
      aim.pressedAt = now
    }
    if (i % 480 === 479) PhonicsChallenge.grownUpOk(ch)
    PhonicsChallenge.update(ch, dt, now, aim, null, 200, 420)
    Quads.beginFrame(r)
    PhonicsChallenge.draw(ch, r, 0.5)
    Quads.endFrame(r)
  }
  expectNoAllocation(frame)
  expect(rounds).toBeGreaterThan(5)
}, 120_000)

test.todo(`a sentence's pieces flying and coming round again allocate nothing (${NEEDS_FLY})`, () => {
  const r = Quads.create(null)
  const ch = PhonicsChallenge.create()
  let now = 0
  PhonicsChallenge.startPieces(ch, ['sh', 'i', 'B', 'oo', 'ing'], 0)
  const frame = (): void => {
    now += dt
    PhonicsChallenge.update(ch, dt, now, null, null, 200, 420)
    Quads.beginFrame(r)
    PhonicsChallenge.draw(ch, r, 0.5)
    Quads.endFrame(r)
  }
  expectNoAllocation(frame)
  expect(ch.missed).toBeGreaterThan(50)
}, 120_000)

// MARK: GapSentence

const WORDS = ['A', 'Hat', 'On', 'An', 'Owl']
const PIECES: MarkedSentence.GapPiece[] = [
  { word: 1, first: 0, text: 'H' }, { word: 2, first: 1, text: 'n' }, { word: 4, first: 0, text: 'Ow' },
]

type GapsRig = { g: GapSentence.GapSentence; r: Quads.Quads; now: number }

function gapsFrame(rig: GapsRig, aim: Pointer.PointerAim | null, step = dt): void {
  rig.now += step
  GapSentence.update(rig.g, step, rig.now, aim, null, 1440)
  Quads.beginFrame(rig.r)
  GapSentence.draw(rig.g, rig.r, 0.5)
  Quads.endFrame(rig.r)
}

/** Every piece caught, whooshing off (collecting). */
function collecting(): GapsRig {
  const rig: GapsRig = { g: GapSentence.create(), r: Quads.create(null), now: 0 }
  GapSentence.start(rig.g, WORDS, PIECES, true, 0)
  PIECES.forEach((p, k) => GapSentence.add(rig.g, p.text, k * 200 - 200, -300, 200))
  return rig
}

/** Caught, risen, settled: filling in. */
function filling(): GapsRig {
  const rig = collecting()
  for (let k = 0; k < 120; k++) gapsFrame(rig, null)
  GapSentence.showSentence(rig.g, 0, -170)
  while (rig.g.phase !== 'filling') gapsFrame(rig, null)
  for (let k = 0; k < 120; k++) gapsFrame(rig, null)
  return rig
}

/** Whole, waiting to be read. */
function readingAll(): GapsRig {
  const rig = filling()
  while (rig.g.phase === 'filling') {
    GapSentence.fillCurrent(rig.g)
    for (let k = 0; k < 60; k++) gapsFrame(rig, null)
  }
  expect(rig.g.phase).toBe('reading')
  return rig
}

test.todo(`collecting (the caught pieces whooshing off and waiting) allocates nothing (${NEEDS_GAPS})`, () => {
  const rig = collecting()
  expectNoAllocation(() => gapsFrame(rig, null))
  expect(rig.g.phase).toBe('collecting')
}, 120_000)

test.todo(`rising (the sentence flying up, the pieces coming back to the tray) allocates nothing (${NEEDS_GAPS})`, () => {
  const rig = collecting()
  for (let k = 0; k < 120; k++) gapsFrame(rig, null)
  GapSentence.showSentence(rig.g, 0, -170)
  const step = fine(2.2) // the eleven letters settle 2.17 s after the toss
  expectNoAllocation(() => gapsFrame(rig, null, step))
  expect(rig.g.phase).toBe('rising')
}, 120_000)

test.todo(`filling in, a piece dragged about (the tray bobbing, the gold glow), allocates nothing (${NEEDS_GAPS})`, () => {
  const rig = filling()
  const from = { x: 0, y: 0 }
  expect(GapSentence.rightTile(rig.g, from)).toBe(true)
  const aim = press(from.x, from.y, rig.now + 0.001)
  const frame = (i: number): void => {
    aim.x = from.x + 300 * Math.sin(i * 0.01)
    aim.y = from.y + 260 + 40 * Math.cos(i * 0.013)
    gapsFrame(rig, aim)
  }
  expectNoAllocation(frame)
  expect(GapSentence.isDragging(rig.g)).toBe(true)
}, 120_000)

test.todo(`filling in, wrong pieces dropped on the gap over and over (shaking, flying back) allocates nothing (${NEEDS_GAPS})`, () => {
  const rig = filling()
  const at = { x: 0, y: 0 }
  const to = { x: 0, y: 0 }
  const aim = press(0, 0, 0)
  let held = false
  // Every 120 steps: a wrong piece picked up, dragged onto the gap in 20 steps and let go.
  const frame = (i: number): void => {
    const k = i % 120
    if (k === 0 && GapSentence.wrongTile(rig.g, at) && GapSentence.dropPoint(rig.g, to)) {
      aim.pressX = at.x
      aim.pressY = at.y
      aim.pressedAt = rig.now + 0.001
      held = true
    }
    if (k > 22) held = false
    aim.x = at.x + (to.x - at.x) * Math.min(1, k / 20)
    aim.y = at.y + (to.y - at.y) * Math.min(1, k / 20)
    gapsFrame(rig, held ? aim : null)
  }
  expectNoAllocation(frame)
  expect(rig.g.wrongPicks).toBeGreaterThan(100)
  expect(rig.g.filled).toBe(0)
}, 120_000)

test.todo(`whole, reading it all (the glint sweeping along it), allocates nothing (${NEEDS_GAPS})`, () => {
  const rig = readingAll()
  expectNoAllocation(() => gapsFrame(rig, null))
  expect(rig.g.phase).toBe('reading')
}, 120_000)

test.todo(`cheering, then done, allocates nothing (${NEEDS_GAPS})`, () => {
  const rig = readingAll()
  GapSentence.grownUpOk(rig.g)
  const step = fine(GapSentence.Tuning.cheerFor)
  expectNoAllocation(() => gapsFrame(rig, null, step))
  expect(rig.g.phase).toBe('cheering')
  const done = readingAll()
  GapSentence.grownUpOk(done.g)
  while (done.g.phase === 'cheering') gapsFrame(done, null)
  expectNoAllocation(() => gapsFrame(done, null))
  expect(done.g.phase).toBe('done')
}, 120_000)

test.todo(`pick the word: the three words floating, one dragged about, allocate nothing (${NEEDS_GAPS})`, () => {
  const rig: GapsRig = { g: GapSentence.create(), r: Quads.create(null), now: 0 }
  GapSentence.startPick(rig.g, ['Ice', 'Cream', 'Is', 'Soooo', 'Yummy'], 3, ['Stop', 'Soooo', 'Dogs'], 0)
  GapSentence.showSentence(rig.g, 0, -170)
  while (rig.g.phase !== 'filling') gapsFrame(rig, null)
  for (let k = 0; k < 120; k++) gapsFrame(rig, null)
  const from = { x: 0, y: 0 }
  expect(GapSentence.wrongTile(rig.g, from)).toBe(true)
  const aim = press(from.x, from.y, rig.now + 0.001)
  const frame = (i: number): void => {
    aim.x = from.x + 300 * Math.sin(i * 0.01)
    aim.y = from.y + 200
    gapsFrame(rig, aim)
  }
  expectNoAllocation(frame)
  expect(GapSentence.isDragging(rig.g)).toBe(true)
}, 120_000)

// MARK: ReadingTurn

const TURN_WORDS = ['A', 'Big', 'Pink', 'Ball']
const TURN_PIECES: MarkedSentence.GapPiece[] = [{ word: 1, first: 1, text: 'i' }, { word: 3, first: 0, text: 'B' }]

type TurnRig = { turn: ReadingTurn.ReadingTurn; r: Quads.Quads; view: Story.QuestView; now: number }

/** A silent turn (no sound player: recording the sounds would allocate), tossed the given way. */
function tossedTurn(mode: PhonicsSettings.ReadingMode): TurnRig {
  const cast = ReadingCast.create(Player.create(), Sidekick.create(), Effects.create(), null)
  const turn = ReadingTurn.create(cast)
  const settings = PhonicsSettings.create(false)
  PhonicsSettings.setMode(settings, mode)
  ReadingTurn.setSettings(turn, settings)
  const t: TurnRig = { turn, r: Quads.create(null), view: { x: 0, y: 0, width: 1440, height: 1080 }, now: 0 }
  turnFrame(t, null)
  ReadingTurn.prepare(turn, 'a-big-pink-ball', TURN_WORDS, TURN_PIECES)
  ReadingTurn.toss(turn, t.view)
  return t
}

/** One step and one frame of the turn and its star orbs (the game draws those round Twinkle). */
function turnFrame(t: TurnRig, aim: Pointer.PointerAim | null, step = dt): void {
  t.now += step
  ReadingTurn.update(t.turn, step, t.now, t.view, aim, null)
  Quads.beginFrame(t.r)
  StarOrbs.draw(t.turn.starOrbs, t.r, 0.5, 'back')
  ReadingTurn.drawScreen(t.turn, t.r, 0.5)
  StarOrbs.draw(t.turn.starOrbs, t.r, 0.5, 'front')
  Quads.endFrame(t.r)
}

/** Steps until `done` holds (each step after `each`), at most 30 s. */
function until(t: TurnRig, done: () => boolean, each: () => void = () => {}): void {
  for (let k = 0; k < 3600 && !done(); k++) {
    each()
    turnFrame(t, null)
  }
  expect(done()).toBe(true)
}

/** The gaps way, every letter caught and the sentence settled: filling in. */
function fillingTurn(mode: PhonicsSettings.ReadingMode = 'fillGaps'): TurnRig {
  const t = tossedTurn(mode)
  until(t, () => t.turn.phase === 'fill', () => ReadingTurn.confirm(t.turn, 'letters'))
  for (let k = 0; k < 120; k++) turnFrame(t, null)
  return t
}

/** Drags a tray piece (the right one, or a wrong one) about the screen for the whole measurement. */
function expectDragAllocatesNothing(t: TurnRig, right: boolean): void {
  const from = { x: 0, y: 0 }
  expect(right ? GapSentence.rightTile(t.turn.gaps, from) : GapSentence.wrongTile(t.turn.gaps, from)).toBe(true)
  const aim = press(from.x, from.y, t.now + 0.001)
  const frame = (i: number): void => {
    aim.x = from.x + 300 * Math.sin(i * 0.01)
    aim.y = from.y + 300
    turnFrame(t, aim)
  }
  expectNoAllocation(frame)
  expect(t.turn.phase).toBe('fill')
  expect(t.turn.hasPickedPoint).toBe(true)
}

test.todo(`the toss (the whole sentence flying up, the burst, Twinkle kept clear) allocates nothing (${NEEDS_TURN})`, () => {
  const t = tossedTurn('wholeSentence')
  const step = fine(1.5) // four words settle 1.61 s after the toss
  expectNoAllocation(() => turnFrame(t, null, step))
  expect(t.turn.phase).toBe('toss')
}, 120_000)

test.todo(`reading a word (her finger moving, the wand up, the stream flowing) allocates nothing (${NEEDS_TURN})`, () => {
  const t = tossedTurn('wholeSentence')
  until(t, () => t.turn.phase === 'read')
  const aim = press(0, 220, t.now + 0.001)
  const frame = (i: number): void => {
    aim.x = 400 * Math.sin(i * 0.01)
    turnFrame(t, aim)
  }
  expectNoAllocation(frame)
  expect(t.turn.phase).toBe('read')
}, 120_000)

test.todo(`a word's cheer (it hops, its star orb waits, then joins the swirl) allocates nothing (${NEEDS_TURN})`, () => {
  const t = tossedTurn('wholeSentence')
  until(t, () => t.turn.phase === 'read')
  ReadingTurn.confirm(t.turn, 'word')
  turnFrame(t, null)
  expect(t.turn.phase).toBe('wordCheer')
  const step = fine(ReadingQuest.Tuning.wordCheerFor)
  expectNoAllocation(() => turnFrame(t, null, step))
  expect(t.turn.phase).toBe('wordCheer')
}, 120_000)

test.todo(`the gaps way's letters flying (launches, one picked, the shade up) allocate nothing (${NEEDS_TURN})`, () => {
  const t = tossedTurn('fillGaps')
  const aim = press(0, 0, 0)
  const at = { x: 0, y: 0 }
  const frame = (i: number): void => {
    if (i % 240 === 0 && PhonicsChallenge.tapCandidate(t.turn.flying, at)) {
      aim.pressX = at.x
      aim.pressY = at.y
      aim.pressedAt = t.now + 0.001
    }
    turnFrame(t, aim)
  }
  expectNoAllocation(frame)
  expect(t.turn.phase).toBe('fly')
  expect(t.turn.flying.sent).toBeGreaterThan(50)
}, 120_000)

test.todo(`the sentence with gaps rising allocates nothing (${NEEDS_TURN})`, () => {
  const t = tossedTurn('fillGaps')
  until(t, () => t.turn.phase === 'rise', () => ReadingTurn.confirm(t.turn, 'letters'))
  const step = fine(1.5) // four words settle 1.61 s after the toss
  expectNoAllocation(() => turnFrame(t, null, step))
  expect(t.turn.phase).toBe('rise')
}, 120_000)

test.todo(`filling the gaps, a letter dragged about, allocates nothing (${NEEDS_TURN})`, () => {
  expectDragAllocatesNothing(fillingTurn(), true)
}, 120_000)

test.todo(`whole, reading it all until the ✓ (the glint sweeping), allocates nothing (${NEEDS_TURN})`, () => {
  const t = fillingTurn()
  until(t, () => t.turn.phase === 'readAll', () => ReadingTurn.confirm(t.turn, 'letters'))
  expectNoAllocation(() => turnFrame(t, null))
  expect(t.turn.phase).toBe('readAll')
}, 120_000)

test.todo(`pick the word, a word dragged about, allocates nothing (${NEEDS_TURN})`, () => {
  expectDragAllocatesNothing(fillingTurn('pickWord'), false)
}, 120_000)

test.todo(`all read (the cheer, the swirl), the words dissolving, then done, allocate nothing (${NEEDS_TURN})`, () => {
  const cheer = tossedTurn('wholeSentence')
  until(cheer, () => cheer.turn.phase === 'read')
  ReadingTurn.confirm(cheer.turn, 'sentence')
  turnFrame(cheer, null)
  expect(cheer.turn.phase).toBe('allRead')
  expectNoAllocation(() => turnFrame(cheer, null, fine(ReadingTurn.Tuning.allReadFor)))
  expect(cheer.turn.phase).toBe('allRead')
  until(cheer, () => cheer.turn.phase === 'dissolve')
  expectNoAllocation(() => turnFrame(cheer, null, fine(ReadingTurn.Tuning.dissolveFor)))
  expect(cheer.turn.phase).toBe('dissolve')
  until(cheer, () => cheer.turn.phase === 'done')
  expectNoAllocation(() => turnFrame(cheer, null))
  expect(cheer.turn.phase).toBe('done')
}, 240_000)

