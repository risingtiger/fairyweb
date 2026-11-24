// Port of FairyWingsTests/PickWordTests.swift: the pick-the-word way's words. Every case lays out
// every sentence of the reading pool (`Phrases.all`, `PhrasePool.choice`, `PhraseSettings`,
// `ClimbSentences.finals`) or runs a whole level (`StoryHarness`, `ClimbReadingHarness`,
// `CloudsHarness`, `AutoFiller`): other packages' bodies and data, not ported yet, so they are todos
// naming what they need. WordPick's own rules are checked here on hand-made sentences, and
// golden.test.ts compares its picks with the real Swift's over the pool's sentences.
import { expect, test } from 'bun:test'
import * as Rng from '../../../src/engine/core/rng'
import * as GapRules from '../../../src/game/reading/gapRules'
import * as WordPick from '../../../src/game/reading/wordPick'

test.todo('every sentence asks for one of its words among three different ones (needs pool/phrases data, ' +
  'pool/phrasePool, pool/phraseSettings, climbReading/climbSentences finals)', () => {})
test.todo('the right word is not always in the same place (needs pool/phrases data, pool/phrasePool)', () => {})
test.todo('the meadow can pick the word (needs the StoryHarness: quest/readingQuest, reading/readingTurn, ' +
  'app/autoFiller)', () => {})
test.todo('skipping the pick counts every word as read (needs quest/readingQuest)', () => {})
test.todo('switching to pick-the-word starts the sentence over (needs quest/readingQuest, hud)', () => {})
test.todo('a tree stop can pick the word (needs climbReading/climbReading, app/autoFiller)', () => {})
test.todo('the clouds can pick the word (needs clouds/cloudsStory, app/autoFiller)', () => {})

test('letters drops the punctuation the sign draws but does not read', () => {
  expect(WordPick.letters('Twinkle?')).toBe('Twinkle')
  expect(WordPick.letters('Yes!')).toBe('Yes')
  expect(WordPick.letters('Well,')).toBe('Well')
  expect(WordPick.letters("Don't.")).toBe("Don't")
})

test('the missing word is one with pieces, else one not read on sight, else the longest', () => {
  const words = ['A', 'Duck', 'In', 'A', 'Tub']
  expect(WordPick.missingWord(words, [{ word: 4, first: 1, text: 'u' }], Rng.create(1))).toBe(4)
  // A piece in a word read on sight is passed over.
  const fromPool = WordPick.missingWord(words, [{ word: 0, first: 0, text: 'a' }], Rng.create(7))
  expect([1, 2, 4]).toContain(fromPool)
  for (let seed = 1; seed < 40; seed++) {
    const w = WordPick.missingWord(words, [], Rng.create(seed))
    expect(GapRules.trickyWords.has(WordPick.letters(words[w]).toLowerCase())).toBe(false)
  }
  expect(WordPick.missingWord(['A', 'I', 'To'], [], Rng.create(3))).toBe(2) // the longest of the tricky ones
})

test('a pick is the same every time and keeps the right word among its choices', () => {
  const words = ['A', 'Duck', 'In', 'A', 'Tub!']
  const a = WordPick.pick('a-duck-in-a-tub', words, [])
  const b = WordPick.pick('a-duck-in-a-tub', words, [])
  expect(a).toEqual(b)
  expect(WordPick.answer(a)).toBe(WordPick.letters(words[a.word]))
  expect(a.choices.length).toBeLessThanOrEqual(WordPick.choiceCount)
  expect(WordPick.answer({ word: 0, choices: [], answerIndex: 0 })).toBe('')
})
