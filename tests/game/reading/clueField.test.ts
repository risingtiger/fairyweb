// Port of the `ClueFieldTests` in FairyWingsTests/SpectacleTests.swift: the meadow's clue things.
// The Swift cases lay a field out for every phrase of the pool (`Phrases.all`, `PhraseChoice`,
// `PhraseWords`, `PhraseSettings`: other packages' bodies and data, not ported yet), so they are
// written as todos naming what they need; the rules they check that do not need the pool run here
// on fields laid out by hand (what `start` would do: things 430–600 apart, the target among them).
import { expect, test } from 'bun:test'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import { toySight } from './fixtures'

const dt = 1 / 120

/** A field of nine things from x = 600, 500 apart, the target 4th, without the pool. */
function handField(): ClueField.ClueField {
  const f = ClueField.create()
  const decoys = [toySight('ball', 'red'), toySight('box', 'green'), toySight('star', 'yellow')]
  for (let k = 0; k < ClueField.Tuning.count; k++) {
    const target = k === 3
    const thing = ClueThing.create(target ? toySight('box', 'green', { move: 'spin' }) : decoys[k % 3], 600 + 500 * k,
      k * 0.6, target)
    f.things.push(thing)
    if (target) f.target = thing
  }
  f.targetIndex = 3
  f.decoys = decoys
  f.started = true
  return f
}

test.todo('the layout is deterministic (needs pool/phrases data, pool/phraseChoice, pool/phraseWords)', () => {})
test.todo('layout rules (needs pool/phrases data, pool/phraseChoice, pool/phraseWords)', () => {})
test.todo('sentence zero layout (needs pool/phrases data, pool/phraseChoice)', () => {})
test.todo('every thing stays in the lower half of the screen, for every phrase (needs pool/phrases data, ' +
  'pool/skySightsFigures)', () => {})

test('in front picks the nearest thing ahead', () => {
  const f = handField() // nothing high
  const a = f.things[0]
  const b = f.things[1]
  // Facing right, just left of the first thing.
  expect(ClueField.inFront(f, a.x - 130, 0, 1)).toBe(a)
  // Facing away from it, nothing (the next one is far behind her back).
  expect(ClueField.inFront(f, a.x - 130, 0, -1)).toBeNull()
  // Between the two, facing right: the second.
  expect(ClueField.inFront(f, b.x - 200, 0, 1)).toBe(b)
  // Far away: nothing.
  expect(ClueField.inFront(f, a.x - 1000, 0, 1)).toBeNull()
  // Standing on it (a little past its middle): still counts (50 behind + half width).
  expect(ClueField.inFront(f, a.x + 20, 0, 1)).toBe(a)
  // A thing that's gone doesn't count.
  ClueThing.vanish(a)
  expect(ClueField.inFront(f, a.x - 130, 0, 1)).not.toBe(a)
})

test('high things float well above the others', () => {
  const f = handField()
  const a = ClueThing.create(toySight('ball', 'orange', { high: true }), 600, 0.3)
  f.things[0] = a
  const low = ClueThing.create(toySight('ball', 'orange'), 0, a.phase)
  expect(ClueThing.hover(a) - ClueThing.hover(low)).toBeGreaterThan(100) // clearly higher than one that isn't
  expect(ClueField.inFront(f, a.x - 100, -280, 1)).toBe(a) // she can jump to catch it
})

test('every toy look stays in the lower half of the screen, opened too', () => {
  const middle = 335 // -Camera.Tuning.restY
  const looks = [
    toySight('ball', 'red', { high: true }), toySight('star', 'pink', { high: true, big: true }),
    toySight('star', 'yellow', { move: 'hop' }), toySight('box', 'red', { big: true, move: 'hop' }),
    toySight('star', 'pink', { bench: true }), toySight('ball', 'green', { big: true, bench: true }),
    toySight('fish', 'pink', { move: 'zoom' }),
  ]
  for (const s of looks) {
    const thing = ClueThing.create(s, 0, 1.1)
    let highest = 0
    for (let i = 0; i < 240; i++) {
      highest = Math.max(highest, -ClueThing.centreYAt(thing, i / 120, 0) + ClueThing.size(thing) / 2)
    }
    expect(highest).toBeLessThan(middle)
    ClueThing.open(thing)
    for (let i = 0; i < 1.4 * 120; i++) ClueThing.update(thing, dt)
    expect(-thing.centreY + ClueThing.size(thing) / 2).toBeLessThan(middle)
  }
})

test('nope, open and vanish', () => {
  // (Swift also checks the zap reaches `Effects`' particles: fx/effects is not ported yet.)
  const f = handField()
  const wrong = f.things[0]
  ClueField.catchWrong(f, wrong, wrong.x - 130)
  expect(wrong.state).toBe('nope')
  for (let i = 0; i < Math.trunc(0.71 * 120); i++) ClueField.update(f, dt, -10_000)
  expect(wrong.state).toBe('rest') // nope lasts 0.7 s

  const target = f.target
  if (target === null) throw new Error('no target')
  ClueField.catchRight(f, target)
  expect(target.state).toBe('open')
  for (const t of f.things) if (t !== target) expect(t.state).toBe('gone') // the others vanish in a poof
  for (let i = 0; i < Math.trunc(1.3 * 120); i++) ClueField.update(f, dt, -10_000)
  expect(ClueThing.isOpened(target)).toBe(false)
  for (let i = 0; i < Math.trunc(0.11 * 120); i++) ClueField.update(f, dt, -10_000)
  expect(ClueThing.isOpened(target)).toBe(true) // opening lasts 1.4 s
  expect(target.centreY).toBeLessThan(-30 - 110 - 40) // it lifts as it opens (as far as there's room)
  const at = ClueField.burst(f, target)
  expect(at.x).toBe(target.x)
  expect(target.state).toBe('gone')
  expect(ClueField.inFront(f, target.x - 130, 0, 1)).toBeNull()
})

test('things left behind the wall come round again', () => {
  const f = handField()
  const target = f.target
  if (target === null) throw new Error('no target')
  const targetSight = target.sight
  const furthest = Math.max(...f.things.map((t) => t.x))
  const wall = target.x + 401
  ClueField.update(f, dt, wall) // everything up to the target is now behind the wall
  expect(target.x).toBeGreaterThan(furthest) // the target came round ahead
  expect(target.sight).toBe(targetSight) // keeping its look
  expect(target.isTarget).toBe(true)
  for (const t of f.things) expect(t.x).toBeGreaterThanOrEqual(wall - 400) // nothing left behind the wall
  expect(new Set(f.things.map((t) => t.x)).size).toBe(9)
  // Recycled things land whole-number gaps (430…600) past the furthest.
  for (const t of f.things) expect(t.homeX).toBe(Math.round(t.homeX))
})

test('hop and spin', () => {
  const hopper = ClueThing.create(toySight('star', 'yellow', { move: 'hop' }), 0, 0)
  const hop = { lift: 0, squash: 0 }
  let maxLift = 0
  for (let i = 0; i < 108; i++) maxLift = Math.max(maxLift, ClueThing.hop(hopper, i / 120, hop).lift)
  // As high as it can hop and stay in the lower half.
  expect(Math.abs(maxLift - (ClueField.Tuning.ceiling - ClueField.Tuning.bob - 30 - 150))).toBeLessThanOrEqual(1)
  expect(ClueThing.hop(hopper, 0, hop).lift).toBe(0)
  expect(Math.abs(ClueThing.hop(hopper, 0, hop).squash - 1)).toBeLessThanOrEqual(0.001) // landing squash at the start
  const still = ClueThing.create(toySight('ball', 'red'), 0, 1)
  expect(ClueThing.hop(still, 0.4, hop).lift).toBe(0)
  expect(Math.abs(still.centreY - (-30 - 75 + Math.sin(1) * 10))).toBeLessThanOrEqual(0.001)
})

test('the reach fields follow the clock and the state (Swift computes them)', () => {
  const zoomer = ClueThing.create(toySight('fish', 'pink', { move: 'zoom' }), 1000, 0.4)
  const zoom = { offset: 0, speed: 0 }
  for (let i = 0; i < 50; i++) ClueThing.update(zoomer, dt)
  expect(zoomer.x).toBeCloseTo(1000 + ClueThing.zoom(zoomer, zoomer.time, zoom).offset, 9)
  expect(zoomer.centreY).toBeCloseTo(ClueThing.centreYAt(zoomer, zoomer.time, zoomer.stateTime), 9)
  expect(zoomer.halfWidth).toBe(75)
  expect(zoomer.isActive).toBe(true)
  ClueThing.open(zoomer)
  expect(zoomer.isActive).toBe(false)
  // Opening, it keeps zooming (only a hop stops) and starts to lift.
  for (let i = 0; i < 60; i++) ClueThing.update(zoomer, dt)
  expect(zoomer.x).toBeCloseTo(1000 + ClueThing.zoom(zoomer, zoomer.time, zoom).offset, 9)
  expect(zoomer.centreY).toBeCloseTo(ClueThing.centreYAt(zoomer, zoomer.time, zoomer.stateTime), 9)
})
