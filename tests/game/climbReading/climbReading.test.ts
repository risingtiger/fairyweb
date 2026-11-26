// Port of FairyWingsTests/ClimbReadingTests.swift, the stops themselves (the data cases are in
// climbSentence.test.ts): starting stops, a whole stop (DESIGN §6.2), the grown-up's skip and ok,
// the candidates, the orb, the confirmation and the stars, on a fake stage (climbReadingHarness.ts).
import { describe, expect, test } from 'bun:test'
import * as StarFace from '../../../src/game/actors/starFace'
import * as ClimbReading from '../../../src/game/climbReading/climbReading'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as ClueChallenge from '../../../src/game/climbReading/clueChallenge'
import * as GuideOrb from '../../../src/game/climbReading/guideOrb'
import * as Controls from '../../../src/game/config/controls'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as InputState from '../../../src/engine/input/inputState'
import {
  arriveAll, climbReadingHarness, decoys, held, playQuickly, readCurrentWord, readEverything, run, sentence, step, stop,
  tap, tapAim, target, until,
} from './climbReadingHarness'

const near = (a: number, b: number, eps: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps)
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

describe('ClimbReadingTests: starting stops', () => {
  test('only the next stop begins, and only once', () => {
    const h = climbReadingHarness()
    const r = h.reading
    expect(ClimbReading.nextStop(r)).toBe(0)
    expect(ClimbReading.landedOnStop(r, 1)).toBe(false) // stop 1 waits for stop 0
    expect(ClimbReading.active(r)).toBeNull()
    expect(ClimbReading.landedOnStop(r, 0)).toBe(true)
    expect(r.activeStop).toBe(0)
    expect(ClimbReading.phase(r)).toBe('arrive')
    expect(h.stage.holds).toEqual([true]) // she's held for reading
    expect(ClimbReading.holding(r)).toBe(true)
    expect(ClimbReading.landedOnStop(r, 0)).toBe(false) // landing there again does nothing
    expect(ClimbReading.landedOnStop(r, 1)).toBe(false)
    expect(h.events.sentences).toEqual([{ id: sentence(h, 0).id, locked: false }])
    expect(h.events.stars.at(-1)).toEqual({ count: 0, goal: sentence(h, 0).words.length })
    expect(ClimbReading.active(r)?.sentence.id).toBe(sentence(h, 0).id)
  })

  test('each climb picks its phrases from the pool', () => {
    const seen = new Set<string>()
    const finals = new Set<string>()
    const slots = new Set<number>()
    for (let seed = 1; seed <= 30; seed++) {
      const h = climbReadingHarness({ seed })
      expect(h.reading.picks.length).toBe(4)
      expect(new Set(h.reading.picks.map((p) => p.phrase.id)).size).toBe(4) // four different phrases
      for (let n = 0; n < 4; n++) {
        const s = sentence(h, n)
        expect(s.id).toBe(PhraseChoice.id(h.reading.picks[n]))
        expect(h.reading.targets[n]).toBeGreaterThanOrEqual(0)
        expect(h.reading.targets[n]).toBeLessThan(ClimbSentences.stops[n].looks.length)
        expect(s.target).toBe(h.reading.targets[n])
        expect([...s.looks]).toEqual([...ClimbSentences.stops[n].looks])
        expect(s.pictures[s.target!]).toEqual(PhraseChoice.sight(h.reading.picks[n]))
        seen.add(s.id)
        slots.add(h.reading.targets[n])
      }
      expect(sentence(h, 4).target).toBeNull()
      expect(ClimbSentences.finals.some((f) => f.id === sentence(h, 4).id)).toBe(true)
      finals.add(sentence(h, 4).id)
    }
    expect(seen.size).toBeGreaterThan(40) // the climbs read many phrases
    expect([...slots].sort()).toEqual([0, 1, 2]) // the right perch can be any of them
    expect(finals.size).toBeGreaterThan(1) // the last line changes too
  })

  test('a phrase switched off before its stop is swapped', () => {
    const h = climbReadingHarness()
    const before = h.reading.picks[1]
    playQuickly(h, 0)
    PhraseSettings.setUsed(h.pool, false, before.phrase.id)
    ClimbReading.landedOnStop(h.reading, 1)
    expect(h.reading.picks[1].phrase.id).not.toBe(before.phrase.id)
    expect(new Set(h.reading.picks.map((p) => p.phrase.id)).size).toBe(4) // not one the climb reads at another fork
    expect(ClimbReading.active(h.reading)?.sentence.id).toBe(PhraseChoice.id(h.reading.picks[1]))
    expect(h.events.sentences.at(-1)?.id).toBe(PhraseChoice.id(h.reading.picks[1]))
  })
})

describe('ClimbReadingTests: a whole stop', () => {
  test('a stop from landing to done, reading every word', () => {
    const h = climbReadingHarness({ only: ['a-red-flower'] })
    const c = stop(h, 0)
    const read = sentence(h, 0)
    const goal = read.words.length
    ClimbReading.landedOnStop(h.reading, 0)
    expect(SentenceSign.visible(h.reading.sign)).toBe(false) // nothing up while the camera settles
    run(h, 0.6)
    expect(c.phase).toBe('arrive')
    run(h, 0.15)
    expect(c.phase).toBe('toss') // Twinkle tosses the sentence after 0.7 s
    expect(SentenceSign.visible(h.reading.sign)).toBe(true)
    expect(h.sound.count('toss')).toBe(1)
    expect(h.events.sentences.at(-1)).toEqual({ id: read.id, locked: true })
    expect(until(h, 3, () => c.phase === 'read')).toBe(true)
    expect(ClueChallenge.talking(c)).toBe(false)
    expect(ClueChallenge.canSkipReading(c)).toBe(true)

    // Word by word ("A", "Red", "Flower", or "A", "Flower", "That", "Is", "Red").
    readCurrentWord(h)
    expect(c.phase).toBe('wordCheer')
    expect(h.sound.count('star')).toBe(1) // a word read chimes
    run(h, 1.2)
    expect(h.events.stars.at(-1)).toEqual({ count: 1, goal }) // its star joins Twinkle's swirl after 1.1 s
    expect(StarOrbs.swirling(h.reading.starOrbs)).toBe(1)
    readEverything(h)
    expect(c.phase).toBe('allRead')
    expect(ClueChallenge.stars(c)).toBe(goal)
    expect(h.events.stars.at(-1)).toEqual({ count: goal, goal })
    expect(ClueChallenge.canSkipReading(c)).toBe(false)
    expect(h.stage.brought.length).toBe(0) // no candidates while reading

    // A short cheer, then the words dissolve. No orb: nothing will show her the way.
    run(h, 0.35)
    expect(c.phase).toBe('allRead')
    run(h, 0.1)
    expect(c.phase).toBe('dissolve')
    expect(h.reading.sign.shown).toBe(false)
    expect(h.reading.orb.mode).toBe('hidden')
    expect(held(h.stage)).toBe(true) // still held while the words fade

    // The candidates come in, the view looks up, she's let go.
    expect(until(h, 2, () => c.phase === 'arrivals')).toBe(true)
    expect(h.stage.brought.length).toBe(1)
    const b = h.stage.brought[0]
    expect(b.stop).toBe(0)
    expect([...b.looks]).toEqual([...ClimbSentences.stops[0].looks])
    expect(b.target).toBe(h.reading.targets[0])
    expect([...b.pictures]).toEqual([...read.pictures])
    expect(b.pictures[h.reading.targets[0]]).toEqual(Phrases.phrase('a-red-flower')!.picture) // the red flower on the right perch
    expect(h.stage.lookUps).toEqual([180])
    expect(h.stage.holds).toEqual([true, false])
    expect(ClimbReading.holding(h.reading)).toBe(false)

    // Once every candidate is in, she chooses from what she read: still no orb.
    arriveAll(h.stage)
    run(h, 0.15)
    expect(c.phase).toBe('arrivals')
    run(h, 0.1)
    expect(c.phase).toBe('choose')
    run(h, 2)
    expect(GuideOrb.shown(h.reading.orb)).toBe(false) // the orb doesn't give the answer away
    const t = target(h.stage)!

    // She lands on the right one: now the orb appears over it and dives in.
    ClimbReading.landed(h.reading, t)
    expect(c.phase).toBe('resolve')
    expect(h.reading.orb.color).toBe('red') // the orb takes the colour the sentence names
    expect(h.stage.dismissed).toEqual([0])
    expect(h.stage.lookUps).toEqual([180, 0])
    expect(until(h, 0.5, () => GuideOrb.shown(h.reading.orb))).toBe(true) // it pops out over the perch
    near(h.reading.orb.position.x, t.x, 1)
    near(h.reading.orb.position.y, t.y - 170, 17) // about 170 above it
    expect(until(h, 2, () => ClueChallenge.isDone(c))).toBe(true)
    expect(h.events.finished).toEqual([0])
    expect(h.reading.activeStop).toBeNull()
    expect(ClimbReading.nextStop(h.reading)).toBe(1)
    expect(GuideOrb.shown(h.reading.orb)).toBe(false) // the orb dived into the perch
    expect(t.glowValue).toBe(0) // the wash is over
  })

  test('the grown-up can skip the reading', () => {
    const h = climbReadingHarness()
    const c = stop(h, 2)
    for (let n = 0; n < 2; n++) playQuickly(h, n)
    ClimbReading.landedOnStop(h.reading, 2)
    step(h)
    expect(ClimbReading.canSkipReading(h.reading)).toBe(true) // even before the toss
    ClimbReading.skipReading(h.reading)
    step(h)
    expect(c.phase).toBe('toss') // the sentence goes up at once
    expect(until(h, 3, () => c.phase === 'allRead')).toBe(true)
    const goal = sentence(h, 2).words.length
    expect(ClueChallenge.stars(c)).toBe(goal)
    expect(h.events.stars.at(-1)).toEqual({ count: goal, goal })
    expect(h.reading.turn.skipped).toBe(true)
    expect(ClimbReading.canSkipReading(h.reading)).toBe(false)
    expect(until(h, 3, () => c.phase === 'arrivals')).toBe(true)

    // Part way through the reading of the next stop.
    playQuickly(h, 2)
    ClimbReading.landedOnStop(h.reading, 3)
    const d = stop(h, 3)
    expect(until(h, 4, () => d.phase === 'read')).toBe(true)
    readCurrentWord(h)
    until(h, 3, () => d.phase === 'read')
    expect(h.reading.turn.currentWord).toBe(1)
    ClimbReading.skipReading(h.reading)
    step(h)
    expect(d.phase).toBe('allRead')
    expect(ClueChallenge.stars(d)).toBe(sentence(h, 3).words.length)
    expect(h.reading.starOrbs.count).toBe(sum([0, 1, 2, 3].map((n) => sentence(h, n).words.length)))
  })

  test('she chooses once every candidate has arrived, with no orb showing the way', () => {
    const h = climbReadingHarness()
    const c = stop(h, 0)
    ClimbReading.landedOnStop(h.reading, 0)
    ClimbReading.skipReading(h.reading)
    expect(until(h, 10, () => c.phase === 'arrivals')).toBe(true)
    const row = h.stage.candidates
    row[0].isArrived = true
    row[2].isArrived = true
    run(h, 3)
    expect(c.phase).toBe('arrivals') // one is still on its way
    expect(c.allArrived).toBe(false)
    row[1].isArrived = true
    step(h)
    expect(c.allArrived).toBe(true)
    run(h, 0.45)
    expect(c.phase).toBe('choose')
    expect(h.reading.orb.mode).toBe('hidden') // nothing shows her the way
  })

  test('a wrong landing crumbles and the orb stays hidden', () => {
    const h = climbReadingHarness()
    const c = stop(h, 1)
    playQuickly(h, 0)
    ClimbReading.landedOnStop(h.reading, 1)
    ClimbReading.skipReading(h.reading)
    expect(until(h, 10, () => c.phase === 'arrivals')).toBe(true)
    arriveAll(h.stage)
    expect(until(h, 3, () => c.phase === 'choose')).toBe(true)
    const t = target(h.stage)!
    const slot = h.reading.targets[1] === 0 ? 1 : 0
    const decoy = h.stage.candidates[slot]
    expect(decoy.lookValue).toEqual(ClimbSentences.stops[1].looks[slot])
    expect(decoy).not.toBe(t)
    h.sound.clear()

    ClimbReading.landed(h.reading, decoy)
    step(h)
    expect(c.phase).toBe('choose') // a wrong one doesn't end the stop
    expect(c.wrongPicks).toBe(1)
    expect(h.star.expression).toBe(StarFace.StarFace.curious) // Twinkle looks puzzled
    expect(GuideOrb.shown(h.reading.orb)).toBe(false) // no orb comes to help
    expect(h.stage.dismissed).toEqual([0]) // only stop 0's decoys were dismissed
    expect(t.glowValue).toBe(0)
    expect(t.isGone).toBe(false)
    expect(h.sound.count('collect')).toBe(0) // no confirmation

    // The world breaks it and drops her back; telling the challenge twice counts once.
    decoy.isGone = true
    ClimbReading.candidateBroke(h.reading, decoy)
    ClimbReading.landed(h.reading, decoy)
    expect(c.wrongPicks).toBe(1)
    run(h, 1.7)
    expect(c.phase).toBe('choose')
    expect(GuideOrb.shown(h.reading.orb)).toBe(false)

    // The right one still ends it.
    ClimbReading.landed(h.reading, t)
    expect(until(h, 0.5, () => GuideOrb.shown(h.reading.orb))).toBe(true) // now the orb appears
    expect(until(h, 2, () => ClueChallenge.isDone(c))).toBe(true)
    expect(h.events.finished).toEqual([0, 1])
  })

  test('the right landing pulses, dismisses the decoys and finishes', () => {
    const h = climbReadingHarness()
    const c = stop(h, 0)
    ClimbReading.landedOnStop(h.reading, 0)
    ClimbReading.skipReading(h.reading)
    expect(until(h, 10, () => c.phase === 'arrivals')).toBe(true)
    arriveAll(h.stage)
    expect(until(h, 3, () => c.phase === 'choose')).toBe(true)
    const t = target(h.stage)!
    h.sound.clear()

    ClimbReading.landed(h.reading, t)
    expect(h.sound.count('star')).toBe(1)
    expect(h.sound.count('collect')).toBe(1)
    expect(h.reading.pulse.active).toBe(true)
    expect(h.reading.orb.mode).toBe('forming') // the orb gathers over the perch
    expect(decoys(h.stage).every((d) => d.isGone)).toBe(true) // the decoys go away
    expect(t.isGone).toBe(false)
    step(h)
    expect(h.star.expression).toBe(StarFace.StarFace.spin) // Twinkle spins…
    expect(until(h, 0.5, () => h.reading.orb.mode === 'beckoning')).toBe(true) // it pops and hovers a moment
    expect(until(h, 1, () => h.reading.orb.mode === 'diving')).toBe(true) // then dives in
    expect(until(h, 0.7, () => !GuideOrb.shown(h.reading.orb))).toBe(true) // the orb has sunk into the perch
    expect(t.washes).toBe(3) // three washes of glow in 1.2 s
    expect(t.brightest).toBeGreaterThan(0.99)
    expect(t.glowValue).toBe(0)
    expect(h.reading.pulse.washes).toBe(3)
    expect(until(h, 0.5, () => ClueChallenge.isDone(c))).toBe(true)
    expect(h.star.expression).toBe(StarFace.StarFace.cheer) // …then cheers
    expect(h.events.finished).toEqual([0])
    run(h, 1)
    expect(h.reading.pulse.active).toBe(false) // the last ring has faded
    // Landing on it again after the stop is over does nothing.
    ClimbReading.landed(h.reading, t)
    expect(h.events.finished).toEqual([0])
  })

  test('the final stop finishes after the dissolve, with no orb or candidates', () => {
    const h = climbReadingHarness()
    for (let n = 0; n < 4; n++) playQuickly(h, n)
    expect(h.events.finished).toEqual([0, 1, 2, 3])
    const c = stop(h, 4)
    expect(ClueChallenge.isFinal(c)).toBe(true)
    ClimbReading.landedOnStop(h.reading, 4)
    expect(h.stage.holds.at(-1)).toBe(true)
    ClimbReading.skipReading(h.reading)
    expect(until(h, 6, () => c.phase === 'dissolve')).toBe(true)
    expect(h.reading.orb.mode).toBe('hidden') // no orb gathers
    expect(ClueChallenge.isDone(c)).toBe(false)
    run(h, 0.35)
    expect(c.phase).toBe('dissolve')
    expect(until(h, 0.2, () => ClueChallenge.isDone(c))).toBe(true) // done as the words finish fading
    expect(h.events.finished).toEqual([0, 1, 2, 3, 4])
    expect(h.stage.brought.length).toBe(4) // no candidates for the last stop
    expect(h.stage.holds.at(-1)).toBe(false) // she's let go to fly to the wings
    expect(h.stage.lookUps.at(-1)).toBe(0)
    expect(ClimbReading.allDone(h.reading)).toBe(true)
    run(h, 2)
    expect(h.reading.orb.mode).toBe('hidden')
    expect(SentenceSign.visible(h.reading.sign)).toBe(false)
  })

  test('stars are counted per stop and the swirl grows', () => {
    // Short phrases: a climb's stars all fit in the swirl (`StarOrbs.Tuning.capacity`).
    const h = climbReadingHarness({ only: ['a-fish-that-shines', 'a-glass-of-milk', 'a-box-that-spins', 'a-big-leaf'] })
    const goals = [0, 1, 2, 3, 4].map((n) => sentence(h, n).words.length)
    expect(sum(goals)).toBeLessThanOrEqual(StarOrbs.Tuning.capacity)
    for (let n = 0; n < 5; n++) {
      ClimbReading.landedOnStop(h.reading, n)
      expect(h.events.stars.at(-1)).toEqual({ count: 0, goal: goals[n] }) // stop n starts with none of its stars
      expect(h.events.sentences.at(-1)?.id).toBe(sentence(h, n).id)
      ClimbReading.skipReading(h.reading)
      until(h, 4, () => stop(h, n).phase === 'allRead')
      expect(h.events.stars.at(-1)).toEqual({ count: goals[n], goal: goals[n] })
      expect(h.reading.starOrbs.count).toBe(sum(goals.slice(0, n + 1))) // every star so far swirls round Twinkle
      until(h, 10, () => stop(h, n).phase === 'arrivals' || ClueChallenge.isDone(stop(h, n)))
      if (!ClueChallenge.isDone(stop(h, n))) {
        arriveAll(h.stage)
        until(h, 5, () => stop(h, n).phase === 'choose')
        const t = target(h.stage)
        if (t !== null) ClimbReading.landed(h.reading, t)
        until(h, 5, () => ClueChallenge.isDone(stop(h, n)))
      }
    }
    expect(h.reading.starOrbs.count).toBe(sum(goals))
    expect(ClimbReading.allDone(h.reading)).toBe(true)
  })
})

describe('ClimbReadingTests: the grown-up\'s ok, her wand, the rainbow', () => {
  test('a typed ok counts only while reading, and swallows the K', () => {
    const h = climbReadingHarness({ only: ['a-red-flower'] }) // "A …": a one-letter first word
    const c = stop(h, 0)
    ClimbReading.landedOnStop(h.reading, 0)
    ClimbReading.grownUpOk(h.reading) // before the toss: thrown away
    expect(until(h, 4, () => c.phase === 'read')).toBe(true)
    tap(h, 0)
    expect(c.phase).toBe('read') // the early ok didn't carry over
    expect(h.reading.reader.lit).toBe(0)
    // Typed before this word began: doesn't count.
    InputState.typeLetter(h.input, 'o'.charCodeAt(0), h.now - 30)
    InputState.typeLetter(h.input, 'k'.charCodeAt(0), h.now - 29.9)
    step(h)
    expect(c.phase).toBe('read')
    // Typed now: counts, and the K doesn't also cast a spell.
    InputState.typeLetter(h.input, 'o'.charCodeAt(0), h.now)
    InputState.set(h.input, Controls.Action.cast, true, InputState.InputSource.script, 1, h.now)
    InputState.typeLetter(h.input, 'k'.charCodeAt(0), h.now + 0.001)
    step(h)
    InputState.set(h.input, Controls.Action.cast, false, InputState.InputSource.script, 1, h.now)
    expect(c.phase).toBe('wordCheer') // a one-letter word is read by its sound
    expect(InputState.take(h.input, Controls.Action.cast, h.now, 1000)).toBe(false) // the ok swallowed the K press
  })

  test('her wand points at the lit letter and the stream flows', () => {
    const h = climbReadingHarness()
    const c = stop(h, 0)
    ClimbReading.landedOnStop(h.reading, 0)
    expect(until(h, 4, () => c.phase === 'read')).toBe(true)
    const aim = tapAim(h, 0)
    step(h, 60, aim)
    expect(h.reading.reader.lit).toBe(0)
    expect(h.reading.stream.reach).toBeGreaterThan(0.99) // the stream reached the letter
    expect(h.reading.reader.hasPointAt).toBe(true)
    expect(h.star.avoid).not.toBeNull() // Twinkle keeps out from under the sentence
    ClimbReading.skipReading(h.reading)
    until(h, 10, () => c.phase === 'arrivals')
    expect(h.star.avoid).toBeNull() // …and is free again once it has gone
    expect(h.reading.stream.reach).toBe(0)
  })

  test('a sentence with no colour makes a rainbow orb', () => {
    const h = climbReadingHarness({ only: ['a-big-leaf'] })
    playQuickly(h, 0)
    ClimbReading.landedOnStop(h.reading, 1)
    ClimbReading.skipReading(h.reading)
    expect(until(h, 10, () => stop(h, 1).phase === 'arrivals')).toBe(true)
    arriveAll(h.stage)
    expect(until(h, 3, () => stop(h, 1).phase === 'choose')).toBe(true)
    const t = target(h.stage)
    if (t !== null) ClimbReading.landed(h.reading, t)
    expect(until(h, 0.5, () => GuideOrb.shown(h.reading.orb))).toBe(true)
    expect(h.reading.orb.color).toBeNull() // "A Big Leaf" names no colour
  })
})
