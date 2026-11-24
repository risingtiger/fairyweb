// Port of the PhonicsChallenge cases of FairyWingsTests/CloudsTests.swift ("Sounds and wings", the
// grown-up's skip), plus state-machine checks of our own: the pieces' bookkeeping, catching from
// afar, stopping, and a frame that allocates nothing.
//
// Every case runs the challenge, which draws its letters through OrbLetter/OrbGlyphs (the sign
// package), streams through WandStream (fx) and places its sounds with SkyDepth.scale (clouds):
// until those bodies land they are `test.todo`, each naming what it waits for.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as SkyDepth from '../../../src/game/clouds/skyDepth'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsChallenge from '../../../src/game/reading/phonicsChallenge'

const dt = GameLoop.dt
const NEEDS = 'needs OrbLetter, OrbGlyphs (sign), WandStream (fx), SkyDepth.scale (clouds)'

// MARK: Helpers

type Recorder = { picked: number; collected: number; missed: number; sounds: string[]; heights: number[] }

/** Hears the challenge's events (the Swift test's `PhonicsRecorder`). */
function record(ch: PhonicsChallenge.PhonicsChallenge): Recorder {
  const rec: Recorder = { picked: 0, collected: 0, missed: 0, sounds: [], heights: [] }
  ch.events = {
    phonicsPicked: () => {
      rec.picked += 1
    },
    phonicsCollected: (sound, _x, _y, height) => {
      rec.collected += 1
      rec.sounds.push(sound)
      rec.heights.push(height)
    },
    phonicsMissed: () => {
      rec.missed += 1
    },
  }
  return rec
}

/** A finger pressing (x, y) at `at`. */
function press(x: number, y: number, at: number): Pointer.PointerAim {
  return { x, y, pressX: x, pressY: y, pressed: true, pressedAt: at }
}

/** Steps until a sound is worth tapping (at most `limit` steps); its middle, or null. */
function untilCandidate(ch: PhonicsChallenge.PhonicsChallenge, clock: { now: number }, tipX = 0, tipY = 0, limit = 2000): Vec2 | null {
  const t = { x: 0, y: 0 }
  for (let k = 0; k < limit; k++) {
    clock.now += dt
    PhonicsChallenge.update(ch, dt, clock.now, null, null, tipX, tipY)
    if (PhonicsChallenge.tapCandidate(ch, t)) return t
  }
  return null
}

function run(ch: PhonicsChallenge.PhonicsChallenge, seconds: number, clock: { now: number }): void {
  for (let k = 0; k < Math.trunc(seconds / dt); k++) {
    clock.now += dt
    PhonicsChallenge.update(ch, dt, clock.now, null, null, 0, 0)
  }
}

// MARK: Runs today

test('Tuning keeps the Swift values', () => {
  const T = PhonicsChallenge.Tuning
  expect([T.perRound, T.every, T.fromDelta, T.goneDelta, T.speed, T.pickedSlow, T.letterHeight]).toEqual([20, 2.4, 9, 0.2, 1.8, 0.45, 330])
  expect(T.lanes).toEqual([{ x: 0, y: -330 }, { x: -540, y: -215 }, { x: 540, y: -215 }])
  expect(T.laneStarts).toEqual([0, -300, 300])
  expect([T.clearance, T.slide, T.streamStopWide, T.streamStopTall]).toEqual([0.3, 1600, 0.6, 0.8])
  expect([T.fadeIn.lowerBound, T.fadeIn.upperBound, T.fadeOut.lowerBound, T.fadeOut.upperBound]).toEqual([7.5, 9, 0.2, 0.55])
  expect([T.strokeSpacing, T.strokeWidth, T.strokeAlpha, T.pickedGold, T.tapReach, T.grace]).toEqual([0.035, 0.085, 0.8, 0.55, 95, 0.9])
  expect([T.stiffness, T.damping, T.maxLetters, T.slots, T.seed]).toEqual([34, 0.75, 3, 5, 2026])
  expect(T.sounds.map((l) => l.length)).toEqual([19, 21, 21])
})

// MARK: Ported from CloudsTests.swift

test.todo(`a tapped sound confirmed by the grown-up becomes an orb (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  PhonicsChallenge.startRound(ch, 0, 0)
  const clock = { now: 0 }
  const t = untilCandidate(ch, clock)
  expect(t).not.toBeNull()
  if (t === null) return
  PhonicsChallenge.grownUpOk(ch)
  expect(ch.collected).toBe(0) // nothing picked: the ✓ does nothing
  PhonicsChallenge.update(ch, dt, clock.now, press(t.x, t.y, clock.now), null, 0, 0)
  expect(PhonicsChallenge.hasPicked(ch)).toBe(true)
  expect(events.picked).toBe(1)
  expect(ch.hasPickedPoint).toBe(true) // her wand's stream points at it
  PhonicsChallenge.grownUpOk(ch)
  expect(ch.collected).toBe(1)
  expect(events.collected).toBe(1)
  expect(PhonicsChallenge.hasPicked(ch)).toBe(false)
})

test.todo(`every sound counts once it has flown or been collected (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startRound(ch, 2, 0)
  let now = 0
  for (let k = 0; k < Math.trunc(80 / dt) && ch.phase !== 'finished'; k++) {
    now += dt
    PhonicsChallenge.update(ch, dt, now, null, null, 0, 0)
  }
  expect(ch.phase).toBe('finished')
  expect(ch.sent).toBe(PhonicsChallenge.Tuning.perRound)
  expect(ch.missed).toBe(PhonicsChallenge.Tuning.perRound) // none tapped: all rushed past
})

test.todo(`the game's mix plays each round (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startRound(ch, 0, 0)
  run(ch, 4, { now: 0 })
  expect(PhonicsChallenge.Tuning.sounds[0]).toContain(PhonicsChallenge.lastLaunched(ch) ?? '?')
})

test.todo(`flying sounds never cover each other (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startRound(ch, 2, 0)
  let now = 0
  let worst = 0
  for (let k = 0; k < Math.trunc(70 / dt) && ch.phase !== 'finished'; k++) {
    now += dt
    PhonicsChallenge.update(ch, dt, now, null, null, 0, 0)
    worst = Math.max(worst, PhonicsChallenge.worstOverlap(ch))
  }
  expect(worst).toBeLessThan(0.12) // the most any two visible sounds overlap (fraction of the smaller)
})

test.todo(`the wand stream stops short of the letters (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startRound(ch, 0, 0)
  const clock = { now: 0 }
  const tip = { x: 200, y: 420 }
  const t = untilCandidate(ch, clock, tip.x, tip.y)
  expect(t).not.toBeNull()
  if (t === null) return
  PhonicsChallenge.update(ch, dt, clock.now, press(t.x, t.y, clock.now), null, tip.x, tip.y)
  expect(ch.hasPickedPoint && ch.hasStreamEnd).toBe(true)
  const middle = ch.pickedPoint
  const end = ch.streamEnd
  const gap = Math.hypot(end.x - middle.x, end.y - middle.y)
  // The stream ends at the edge of the letters' cloud, not on them.
  expect(gap).toBeGreaterThan(0.5 * PhonicsChallenge.Tuning.letterHeight * SkyDepth.scale(1.8))
  expect(end.y).toBeLessThan(tip.y)
})

test.todo(`a flying piece's letters are lined up (${NEEDS})`, () => {
  // Tall and short letters together: they still share one baseline.
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startPieces(ch, ['sh', 'th', 'ck', 'ing', 'oa'], 0)
  let now = 0
  let worst = 0
  for (let k = 0; k < Math.trunc(12 / dt); k++) {
    now += dt
    PhonicsChallenge.update(ch, dt, now, null, null, 0, 0)
    worst = Math.max(worst, PhonicsChallenge.worstBaselineSpread(ch))
  }
  expect(worst).toBeLessThan(0.01)
})

test.todo(`the grown-up can skip a challenge (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  PhonicsChallenge.startRound(ch, 0, 0)
  PhonicsChallenge.update(ch, dt, 0, null, null, 0, 0)
  PhonicsChallenge.skip(ch)
  expect(ch.phase).toBe('finished')
  expect(events.collected).toBe(PhonicsChallenge.Tuning.perRound) // every sound still to come is collected
})

// MARK: State machine (ours)

test.todo(`a new challenge runs from idle; reset and stop end it (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  expect(ch.phase).toBe('idle')
  expect(PhonicsChallenge.running(ch)).toBe(false)
  expect(PhonicsChallenge.lastLaunched(ch)).toBeNull()
  PhonicsChallenge.startRound(ch, 1, 0)
  expect(PhonicsChallenge.running(ch)).toBe(true)
  expect(ch.round).toBe(1)
  expect(ch.piecesMode).toBe(false)
  run(ch, 0.4 + dt, { now: 0 }) // the first sound leaves 0.4 s in
  expect(ch.sent).toBe(1)
  expect(PhonicsChallenge.Tuning.sounds[1]).toContain(PhonicsChallenge.lastLaunched(ch) ?? '?')
  run(ch, PhonicsChallenge.Tuning.every + 2 * dt, { now: 1 })
  expect(ch.sent).toBe(2) // then one every 2.4 s
  PhonicsChallenge.stop(ch)
  expect(ch.phase).toBe('idle')
  expect(ch.items.every((it) => !it.used)).toBe(true)
  expect(ch.hasPickedPoint || ch.hasStreamEnd).toBe(false)
  run(ch, 5, { now: 2 })
  expect(ch.sent).toBe(2) // nothing more comes
  PhonicsChallenge.startRound(ch, 0, 3)
  PhonicsChallenge.reset(ch)
  expect(ch.phase).toBe('idle')
})

test.todo(`each sound flies a different lane from the last, and never the same sound twice running (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startRound(ch, 0, 0)
  let now = 0
  let lastLane = -1
  let lastSound = ''
  let sent = 0
  for (let k = 0; k < Math.trunc(40 / dt); k++) {
    now += dt
    PhonicsChallenge.update(ch, dt, now, null, null, 0, 0)
    if (ch.sent === sent) continue
    sent = ch.sent
    const s = PhonicsChallenge.lastLaunched(ch) ?? ''
    expect(s).not.toBe(lastSound)
    expect(ch.lastLane).not.toBe(lastLane)
    lastLane = ch.lastLane
    lastSound = s
  }
  expect(sent).toBeGreaterThan(10)
})

test.todo(`a sentence's pieces each fly until caught: a missed one comes round again (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  PhonicsChallenge.startPieces(ch, ['i', 'B'], 0)
  expect(ch.piecesMode).toBe(true)
  expect(PhonicsChallenge.piecesLeft(ch)).toBe(2)
  const clock = { now: 0 }
  run(ch, 0.5, clock)
  expect(PhonicsChallenge.piecesLeft(ch)).toBe(1) // one in the air
  run(ch, 12, clock) // neither tapped: they rush past and come round again
  expect(events.missed).toBeGreaterThanOrEqual(2)
  expect(ch.phase).toBe('running')
  expect(ch.sent).toBeGreaterThan(2)
  // Caught from afar, both: the challenge is over once none is left in the air.
  expect(PhonicsChallenge.catchPiece(ch, 'i')).toBe(true)
  expect(PhonicsChallenge.catchPiece(ch, 'B')).toBe(true)
  expect(PhonicsChallenge.catchPiece(ch, 'B')).toBe(false) // none left
  expect(PhonicsChallenge.catchPiece(ch, 'zz')).toBe(false) // not a piece
  expect(events.sounds.slice().sort()).toEqual(['B', 'i'])
  PhonicsChallenge.update(ch, dt, clock.now, null, null, 0, 0)
  expect(ch.phase).toBe('finished')
  expect(ch.collected).toBe(2)
})

test.todo(`a piece caught before it has flown is handed over from the horizon (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  PhonicsChallenge.startPieces(ch, ['sh', 'ee'], 0)
  expect(PhonicsChallenge.confirmNearest(ch)).toBe(true) // nothing in the air: the next still to come
  expect(PhonicsChallenge.piecesLeft(ch)).toBe(1)
  expect(events.sounds).toEqual(['sh'])
  expect(events.heights[0]).toBeCloseTo(PhonicsChallenge.Tuning.letterHeight * SkyDepth.scale(PhonicsChallenge.Tuning.fromDelta), 6)
  const round = PhonicsChallenge.create()
  PhonicsChallenge.startRound(round, 0, 0)
  expect(PhonicsChallenge.confirmNearest(round)).toBe(false) // a round: nothing to catch yet
  expect(PhonicsChallenge.confirmNearest(PhonicsChallenge.create())).toBe(false) // not running
})

test.todo(`the grown-up's ✓ still counts just after a picked sound rushed past (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  PhonicsChallenge.startRound(ch, 0, 0)
  const clock = { now: 0 }
  const t = untilCandidate(ch, clock)
  expect(t).not.toBeNull()
  if (t === null) return
  PhonicsChallenge.update(ch, dt, clock.now, press(t.x, t.y, clock.now), null, 0, 0)
  const i = ch.picked
  expect(i).toBeGreaterThanOrEqual(0)
  for (let k = 0; k < 4000 && !ch.items[i]!.passed; k++) {
    clock.now += dt
    PhonicsChallenge.update(ch, dt, clock.now, null, null, 0, 0)
  }
  expect(ch.items[i]!.passed).toBe(true)
  expect(ch.missed).toBe(events.missed)
  expect(ch.hasPickedPoint).toBe(false) // rushed past: the wand lets go
  const missed = ch.missed
  PhonicsChallenge.grownUpOk(ch)
  expect(ch.collected).toBe(1)
  expect(ch.missed).toBe(missed - 1) // it counts as caught, not missed
})

test.todo(`a typed "ok" confirms the picked sound (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  const input = InputState.create(Controls.ACTION_COUNT)
  PhonicsChallenge.startRound(ch, 0, 0)
  const clock = { now: 0 }
  const t = untilCandidate(ch, clock)
  expect(t).not.toBeNull()
  if (t === null) return
  PhonicsChallenge.update(ch, dt, clock.now, press(t.x, t.y, clock.now), input, 0, 0)
  InputState.typeLetter(input, 'o'.charCodeAt(0), clock.now + 0.01)
  InputState.typeLetter(input, 'k'.charCodeAt(0), clock.now + 0.02)
  clock.now += 0.03
  PhonicsChallenge.update(ch, dt, clock.now, null, input, 0, 0)
  expect(events.collected).toBe(1)
  expect(input.typedCount).toBe(0) // forgotten once it counted
})

test.todo(`skipping a sentence's pieces collects those to come and those in the air (${NEEDS})`, () => {
  const ch = PhonicsChallenge.create()
  const events = record(ch)
  PhonicsChallenge.startPieces(ch, ['a', 'b', 'c'], 0)
  run(ch, 3, { now: 0 }) // two in the air, one to come
  PhonicsChallenge.skip(ch)
  expect(events.sounds.slice().sort()).toEqual(['a', 'b', 'c'])
  expect(ch.collected).toBe(3)
  expect(PhonicsChallenge.piecesLeft(ch)).toBe(0)
  expect(ch.phase).toBe('finished')
  expect(ch.picked).toBe(-1)
})

// MARK: Frame cost (docs/PORTING.md §4)

test.todo(`a running challenge's step and draw allocate nothing (${NEEDS})`, () => {
  const r = Quads.create(null)
  const ch = PhonicsChallenge.create()
  PhonicsChallenge.startRound(ch, 2, 0)
  const aim = press(0, -200, 0.5)
  let now = 0
  const frame = (): void => {
    now += dt
    aim.x = 100 * Math.sin(now)
    PhonicsChallenge.update(ch, dt, now, aim, null, 200, 420)
    Quads.beginFrame(r)
    PhonicsChallenge.draw(ch, r, 0.5)
    Quads.endFrame(r)
  }
  for (let k = 0; k < 900; k++) frame() // warm up, with sounds in the air
  const t = { x: 0, y: 0 }
  while (!PhonicsChallenge.tapCandidate(ch, t)) frame()
  aim.pressX = t.x
  aim.pressY = t.y
  aim.pressedAt = now + dt // a new press: one sound picked (its ring, the stream's stop)
  frame()
  expect(PhonicsChallenge.hasPicked(ch)).toBe(true)
  // A launch lays out letters (event time); measure the steps between two launches.
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    const sent = ch.sent
    while (ch.sent === sent) frame()
    for (let k = 0; k < 10; k++) frame()
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let k = 0; k < 250; k++) frame()
    windows.push(heapStats().heapCapacity - before)
  }
  expect(Math.min(...windows)).toBe(0)
}, 60_000)
