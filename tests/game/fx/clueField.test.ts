// Port of FairyWingsTests/SpectacleTests.swift, its `ClueFieldTests` class (the clue things the
// wings hide in, spec 9). ClueField and ClueThing belong to the reading package and the phrases to
// the pool package; their bodies are still skeletons, so every test is written against their
// declared signatures and marked todo until they land. The Swift's allocation test that also draws
// a clue field is the last one here.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as Camera from '../../../src/engine/render/camera'
import * as Quads from '../../../src/engine/render/quads'
import * as Effects from '../../../src/game/fx/effects'
import * as Party from '../../../src/game/fx/party'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as PhraseWords from '../../../src/game/pool/phraseWords'
import * as Phrases from '../../../src/game/pool/phrases'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import * as SkySight from '../../../src/game/pool/skySight'
import * as ThingLook from '../../../src/game/reading/thingLook'
import { ceremony, DT } from './timelines'

const NEEDS = 'needs reading/clueField, reading/clueThing and the pool package'

/** Every phrase of the reading pool (the meadow can read any of them), in its first word order. */
function phrases(): PhraseChoice.PhraseChoice[] {
  const settings = PhraseSettings.create(false, 1)
  return Phrases.all.map((phrase) => {
    const words = Phrase.words(phrase, 0)
    return PhraseChoice.create(phrase, 0, words, PhraseWords.pieces(words, PhrasePool.fewGaps, null, settings.rng))
  })
}

const xs = (f: ClueField.ClueField): number[] => f.things.map((t) => t.x)
const lookOf = (s: SkySight.SkySight): ThingLook.ThingLook | null => (s.kind.kind === 'toy' ? s.kind.look : null)

test.todo(`the layout is deterministic (${NEEDS})`, () => {
  for (const s of phrases()) {
    const a = ClueField.create()
    const b = ClueField.create()
    ClueField.start(a, s, 600)
    ClueField.start(b, s, 600)
    expect(xs(a)).toEqual(xs(b))
    expect(a.things.map((t) => t.sight)).toEqual(b.things.map((t) => t.sight))
    expect(a.things.map((t) => t.phase)).toEqual(b.things.map((t) => t.phase))
    // Starting again gives the same layout too (the seed restarts).
    ClueField.start(a, s, 600)
    expect(xs(a)).toEqual(xs(b))
  }
})

test.todo(`the layout rules (${NEEDS})`, () => {
  for (const s of phrases()) {
    const f = ClueField.create()
    ClueField.start(f, s, 600)
    expect(f.things.length).toBe(9)
    expect(f.things[0].homeX).toBe(600)
    for (let i = 1; i < 9; i++) {
      const gap = f.things[i].homeX - f.things[i - 1].homeX
      expect(gap >= 430 && gap <= 600).toBe(true)
      expect(gap).toBe(Math.round(gap)) // whole-number gaps
    }
    // The target is the 4th to 6th thing (index 3...5): 3 to 5 decoys come first.
    expect(f.targetIndex >= 3 && f.targetIndex <= 5).toBe(true)
    expect(f.things[f.targetIndex]).toBe(f.target!)
    f.things.forEach((t, i) => {
      expect(t.isTarget).toBe(i === f.targetIndex)
      if (t.isTarget) expect(t.sight).toEqual(s.phrase.picture)
      else expect(s.phrase.decoys.some((d) => Bun.deepEquals(d, t.sight))).toBe(true)
      // A toy is a toy; any other picture has no toy look.
      expect(ClueThing.look(t)).toEqual(lookOf(t.sight))
    })
    // Decoys cycle through the shuffled list: every decoy shows up before any repeats.
    const decoys = f.things.filter((t) => !t.isTarget).map((t) => t.sight)
    const shown = decoys.slice(0, Math.min(s.phrase.decoys.length, decoys.length))
    shown.forEach((a, i) => {
      for (const b of shown.slice(i + 1)) expect(Bun.deepEquals(a, b)).toBe(false) // a near miss repeated too soon
    })
  }
})

test.todo(`sentence zero's layout (${NEEDS})`, () => {
  const all = phrases()
  const f = ClueField.create()
  ClueField.start(f, all[0], 600)
  // Pinned so a change to the layout rules (or the RNG) shows up.
  const snapshot = f.things.map((t) => Math.trunc(t.x))
  const again = ClueField.create()
  ClueField.start(again, all[0], 600)
  expect(again.things.map((t) => Math.trunc(t.x))).toEqual(snapshot)
  expect(f.target?.sight).toEqual(all[0].phrase.picture)
  expect(ClueThing.look(f.target!)).toEqual(ThingLook.create('ball', 'pink', { big: true }))
})

test.todo(`in front picks the nearest thing ahead (${NEEDS})`, () => {
  const f = ClueField.create()
  ClueField.start(f, phrases()[2], 600) // "A Box That Spins": nothing high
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

test.todo(`high things float well above the others (${NEEDS})`, () => {
  const f = ClueField.create()
  ClueField.start(f, phrases()[8], 600) // "A Ball Up In The Sky": all but one decoy is high
  const a = f.things.find((t) => ClueThing.look(t)?.high === true)!
  const low = ClueThing.create(SkySight.toy(ThingLook.create('ball', 'orange')), 0, a.phase)
  expect(ClueThing.hover(a) - ClueThing.hover(low)).toBeGreaterThan(100) // clearly higher than one that isn't
  expect(ClueField.inFront(f, a.x - 100, -280, 1)).toBe(a) // she can jump to catch it
})

/** The camera at rest has the middle of the screen 335 above the grass: no thing ever rises past it
 *  (bobbing, hopping or opening), so none floats up behind the sentence. */
test.todo(`every thing stays in the lower half of the screen (${NEEDS})`, () => {
  const middle = -Camera.Tuning.restY
  for (const sentence of phrases()) {
    const f = ClueField.create()
    ClueField.start(f, sentence, 600)
    for (const thing of f.things) {
      let highest = 0
      for (let i = 0; i < 240; i++) highest = Math.max(highest, -ClueThing.centreYAt(thing, i / 120, 0) + ClueThing.size(thing) / 2)
      expect(highest).toBeLessThan(middle)
    }
    const target = f.target!
    ClueField.catchRight(f, target)
    for (let i = 0; i < Math.trunc(1.4 * 120); i++) ClueField.update(f, 1 / 120, -10_000)
    expect(-target.centreY + ClueThing.size(target) / 2).toBeLessThan(middle) // opened
  }
})

test.todo(`nope, open and vanish (${NEEDS})`, () => {
  const effects = Effects.create()
  const f = ClueField.create(effects)
  ClueField.start(f, phrases()[0], 600)
  const wrong = f.things[0]
  ClueField.catchWrong(f, wrong, wrong.x - 130)
  expect(wrong.state).toBe('nope')
  expect(effects.particles.count).toBeGreaterThan(0) // zap
  for (let i = 0; i < Math.trunc(0.71 * 120); i++) ClueField.update(f, 1 / 120, -10_000)
  expect(wrong.state).toBe('rest') // nope lasts 0.7 s
  const target = f.target!
  ClueField.catchRight(f, target)
  expect(target.state).toBe('open')
  for (const t of f.things) if (t !== target) expect(t.state).toBe('gone') // the others vanish in a poof
  for (let i = 0; i < Math.trunc(1.3 * 120); i++) ClueField.update(f, 1 / 120, -10_000)
  expect(ClueThing.isOpened(target)).toBe(false)
  for (let i = 0; i < Math.trunc(0.11 * 120); i++) ClueField.update(f, 1 / 120, -10_000)
  expect(ClueThing.isOpened(target)).toBe(true) // opening lasts 1.4 s
  expect(target.centreY).toBeLessThan(-30 - 110 - 40) // it lifts as it opens (as far as there's room)
  ClueField.burst(f, target)
  expect(target.state).toBe('gone')
  expect(ClueField.inFront(f, target.x - 130, 0, 1)).toBeNull()
})

test.todo(`things left behind the wall come round again (${NEEDS})`, () => {
  const all = phrases()
  const f = ClueField.create()
  ClueField.start(f, all[0], 600)
  const target = f.target!
  const furthest = Math.max(...f.things.map((t) => t.x))
  const wall = target.x + 401
  ClueField.update(f, 1 / 120, wall) // everything up to the target is now behind the wall
  expect(target.x).toBeGreaterThan(furthest) // the target came round ahead
  expect(target.sight).toEqual(all[0].phrase.picture) // keeping its look
  expect(target.isTarget).toBe(true)
  for (const t of f.things) expect(t.x).toBeGreaterThanOrEqual(wall - 400) // nothing left behind the wall
  expect(new Set(f.things.map((t) => t.x)).size).toBe(9)
})

test.todo(`hop and spin (${NEEDS})`, () => {
  const hop: ClueThing.Hop = { lift: 0, squash: 0 }
  const hopper = ClueThing.create(SkySight.toy(ThingLook.create('star', 'yellow', { move: 'hop' })), 0, 0)
  let maxLift = 0
  for (let i = 0; i < 108; i++) maxLift = Math.max(maxLift, ClueThing.hop(hopper, i / 120, hop).lift)
  // As high as it can hop and stay in the lower half.
  expect(Math.abs(maxLift - (ClueField.Tuning.ceiling - ClueField.Tuning.bob - 30 - 150))).toBeLessThanOrEqual(1)
  expect(ClueThing.hop(hopper, 0, hop).lift).toBe(0)
  expect(ClueThing.hop(hopper, 0, hop).squash).toBeCloseTo(1, 3) // landing squash at the cycle's start
  const still = ClueThing.create(SkySight.toy(ThingLook.create('ball', 'red')), 0, 1)
  expect(ClueThing.hop(still, 0.4, hop).lift).toBe(0)
  expect(still.centreY).toBeCloseTo(-30 - 75 + Math.sin(1) * 10, 3)
})

/** SpectacleTests' allocation test with its clue field: a ceremony + party + effects + field
 *  frame allocates nothing once warmed up (spectacle.test.ts and allocation.test.ts measure the
 *  rest without the field). */
test.todo(`a spectacle frame with a clue field does not allocate (${NEEDS})`, () => {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 64, 48)
  const show = ceremony()
  const effects = Effects.create()
  const party = Party.create(effects)
  const field = ClueField.create(effects)
  const settings = PhraseSettings.create(false, 1)
  ClueField.start(field, PhrasePool.choice(Phrases.all[19], settings, 'wholeSentence', PhrasePool.fewGaps), 600)
  const view: Camera.CameraView = { x: 1000, y: -400, width: 1440, height: 1080 }
  show.start()
  Party.start(party)
  let i = 0
  const frame = (): void => {
    Quads.beginFrame(r)
    show.frame(r, i++)
    Party.update(party, DT, view)
    ClueField.update(field, DT, -10_000)
    Party.drawBehind(party, r, view)
    ClueField.draw(field, r)
    Effects.draw(effects, r)
    Party.drawFront(party, r, view)
    Quads.endFrame(r)
  }
  for (let k = 0; k < 300; k++) frame()
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let k = 0; k < 2000; k++) frame()
    windows.push(heapStats().heapCapacity - before)
  }
  expect(Math.min(...windows)).toBe(0)
})
