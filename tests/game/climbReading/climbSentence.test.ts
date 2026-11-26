// The climb's reading data (FairyWings/Game/ClimbReading/ClimbSentences.swift: ClimbSentence,
// ClimbStop, ClimbSentences): the data cases of FairyWingsTests/ClimbReadingTests.swift. The last
// lines themselves (`ClimbSentences.finals`) are spelt out by another branch, and the phrases'
// named colours need `WordPick.letters`: those cases are `test.todo` until they land.
import { expect, test } from 'bun:test'
import * as PerchColor from '../../../src/game/climb/perchColor'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as ClimbSentence from '../../../src/game/climbReading/climbSentence'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as ClimbStop from '../../../src/game/climbReading/climbStop'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as WordPick from '../../../src/game/reading/wordPick'

const wordPickReady = (() => {
  try {
    WordPick.letters('Red')
    return true
  } catch {
    return false
  }
})()
const phraseTest = wordPickReady ? test : test.todo
const finalsTest = ClimbSentences.finals.length === 4 ? test : test.todo

test('the data keeps every rule', () => {
  expect(ClimbSentences.problems()).toEqual([])
  expect(ClimbSentences.stops.length).toBe(5)
  expect(ClimbSentences.forkLooks().length).toBe(4) // four forks, then the last stop
  ClimbSentences.stops.forEach((stop, n) => {
    expect(ClimbStop.isFinal(stop)).toBe(n === 4) // only the last stop is final
    for (const look of stop.looks) expect(PerchLook.isValid(look)).toBe(true)
    expect(stop.looks.every((l) => l.extra === 'none')).toBe(true) // nothing on the perches but the pictures
  })
  // Each fork's looks as one sentence's set, copied (Swift's arrays are values).
  const forks = ClimbSentences.forkLooks()
  forks.forEach((f, n) => expect(f).toEqual([ClimbSentences.stops[n].looks.slice()]))
  expect(forks[0][0]).not.toBe(ClimbSentences.stops[0].looks)
})

test('the stops', () => {
  const stops = ClimbSentences.stops
  expect(stops[0].looks.map(PerchLook.name)).toEqual(['yellow flower', 'yellow flower', 'yellow flower'])
  expect(stops[1].looks.map(PerchLook.name)).toEqual(['big green leaf', 'green leaf', 'big yellow flower'])
  expect(stops[2].looks.map(PerchLook.name)).toEqual(['green leaf', 'green leaf', 'yellow flower'])
  expect(stops[3].looks.map(PerchLook.name)).toEqual(['branch', 'branch'])
  expect(stops[4].looks).toEqual([])
  expect(ClimbStop.isFinal(stops[4])).toBe(true)
  expect(ClimbStop.create([]).looks).toEqual([])
})

test('the rules catch bad data', () => {
  const fork = ClimbSentences.stops[0]
  const finalFirst = [ClimbStop.create([]), fork]
  expect(ClimbSentences.problems(finalFirst).some((p) => p.includes('only the last stop is final'))).toBe(true)
  const one = [ClimbStop.create([PerchLook.create('leaf')]), ClimbStop.create([])]
  expect(ClimbSentences.problems(one).some((p) => p.includes('1 perches'))).toBe(true)
  const four = [ClimbStop.create([0, 1, 2, 3].map(() => PerchLook.create('leaf'))), ClimbStop.create([])]
  expect(ClimbSentences.problems(four).some((p) => p.includes('4 perches'))).toBe(true)
  const noArt = [ClimbStop.create([PerchLook.create('puff', 'red', true), PerchLook.create('leaf')]), ClimbStop.create([])]
  expect(ClimbSentences.problems(noArt).some((p) => p.includes('no art'))).toBe(true)
  expect(ClimbSentences.problems([fork, ClimbStop.create([])])).toEqual([])
})

test('a final line made from its marked text', () => {
  const f = ClimbSentence.createFinal('Fly [U]p And G[e]t The W[ing]s', "fly up to Pip's wings")
  expect([f.id, f.text, f.hint]).toEqual(['fly-up-and-get-the-wings', 'Fly Up And Get The Wings', "fly up to Pip's wings"])
  expect(f.words).toEqual(['Fly', 'Up', 'And', 'Get', 'The', 'Wings'])
  expect(f.pieces.map((p) => p.text)).toEqual(['U', 'e', 'ing'])
  expect([ClimbSentence.isFinal(f), f.target, ClimbSentence.targetLook(f), ClimbSentence.targetPicture(f), f.namedColor])
    .toEqual([true, null, null, null, null])
  expect(f.pictures).toEqual([])
})

finalsTest('the last lines (needs ClimbSentences.finals, on fill/turn)', () => {
  const finals = ClimbSentences.finals
  expect(finals.map((f) => f.id)).toEqual(['fly-up-and-get-the-wings', 'zip-up-to-the-top', 'flap-up-to-the-wings',
    'rush-up-and-grab-the-wings'])
  for (const f of finals) {
    expect(ClimbSentence.isFinal(f)).toBe(true)
    expect(ClimbSentences.sentence(f.id)?.text).toBe(f.text)
    expect(Phrases.phrase(f.id)).toBeNull() // the last lines aren't in the reading pool
  }
  expect(ClimbSentences.sentence('a-big-pink-ball')).toBeNull()
})

/** Any phrase of the pool can be read at any fork: its picture on the right perch, its near misses on the others. */
phraseTest('every phrase can be read at every fork (needs WordPick.letters)', () => {
  const settings = PhraseSettings.create(false, 1)
  for (const phrase of Phrases.all) {
    const c = PhrasePool.choice(phrase, settings, 'wholeSentence', PhrasePool.fewGaps)
    ClimbSentences.stops.forEach((stop) => {
      if (ClimbStop.isFinal(stop)) return
      stop.looks.forEach((_, t) => {
        const s = ClimbSentence.create(c, stop.looks, t)
        expect([s.text, s.hint, s.target]).toEqual([c.words.join(' '), phrase.hint, t])
        expect(s.words).toEqual(c.words)
        expect(s.pieces).toEqual(c.pieces)
        expect(ClimbSentence.isFinal(s)).toBe(false)
        expect(ClimbSentence.targetLook(s)).toEqual(stop.looks[t])
        expect(s.pictures.length).toBe(stop.looks.length)
        expect(ClimbSentence.targetPicture(s)).toEqual(phrase.picture)
        const decoys = s.pictures.filter((_, i) => i !== t)
        for (const p of decoys) expect(p).not.toEqual(phrase.picture)
        expect(decoys).toEqual(phrase.decoys.slice(0, decoys.length)) // the phrase's near misses, in order
      })
    })
  }
})

phraseTest('the phrase names the orb’s colour (needs WordPick.letters)', () => {
  const settings = PhraseSettings.create(false, 1)
  const looks = ClimbSentences.stops[0].looks
  const named = (id: string): PerchColor.PerchColor | null => {
    const c = PhrasePool.choiceForId(id, settings)
    return c === null ? null : ClimbSentence.create(c, looks, 0).namedColor
  }
  expect(named('a-red-flower')).toBe('red')
  expect(named('a-flower-that-is-red')).toBe('red')
  expect(named('hop-on-the-pink-flower')).toBe('pink')
  expect(named('a-blue-car-zooms-to-the-moon')).toBe('blue')
  expect(named('a-big-leaf')).toBeNull()
  expect(named('a-duck-in-a-tub')).toBeNull()
})
