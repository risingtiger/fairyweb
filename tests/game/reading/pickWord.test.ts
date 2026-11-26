// Port of FairyWingsTests/PickWordTests.swift: the pick-the-word way's words. Every Swift case lays
// out every sentence of the reading pool (`Phrases.all`, `PhrasePool`, `PhraseSettings`,
// `ClimbSentences.finals`) or plays a whole level (the meadow through meadowHarness.ts; the tree and
// the clouds through their own levels): other packages' bodies and data, not ported on this branch,
// so they are todos naming what they need, with their bodies written. WordPick's own rules are checked here on hand-made sentences, and
// golden.test.ts compares its picks with the real Swift's over the pool's sentences.
import { expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Rng from '../../../src/engine/core/rng'
import * as Pointer from '../../../src/engine/input/pointer'
import * as AutoFiller from '../../../src/app/autoFiller'
import * as Assets from '../../../src/game/assets'
import * as ClimbReading from '../../../src/game/climbReading/climbReading'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as CloudsStory from '../../../src/game/clouds/cloudsStory'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as Game from '../../../src/game/game'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as ClimbStory from '../../../src/game/quest/climbStory'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import * as GapRules from '../../../src/game/reading/gapRules'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import type * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as PhonicsChallenge from '../../../src/game/reading/phonicsChallenge'
import * as ReadingTurn from '../../../src/game/reading/readingTurn'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as WordPick from '../../../src/game/reading/wordPick'
import * as Clouds from '../../../src/game/world/clouds'
import * as Tree from '../../../src/game/world/tree'
import * as HudModel from '../../../src/hud/hudModel'
import { drag, meadowHarness, quest, reachReading, readCurrentWord, run, skipToToss, step, until, walkToElf } from './meadowHarness'

/** Every word order of every phrase of the pool (its gaps picked with seed 5), and the tree's last
 *  lines (Swift's `everySentence`). */
function everySentence(): { id: string; words: readonly string[]; pieces: readonly MarkedSentence.GapPiece[] }[] {
  const settings = PhraseSettings.create(false, 5)
  const orders = Phrases.all.flatMap((p) => p.variants).map((v) => PhrasePool.choiceForId(Phrase.slug(v), settings))
    .filter((c): c is PhraseChoice.PhraseChoice => c !== null)
  return [
    ...orders.map((c) => ({ id: PhraseChoice.id(c), words: c.words, pieces: c.pieces })),
    ...ClimbSentences.finals.map((s) => ({ id: s.id, words: s.words, pieces: s.pieces })),
  ]
}

const NEEDS_POOL = '(needs pool/phrases data, pool/phrasePool, pool/phraseSettings, pool/phrase, ' +
  'climbReading/climbSentences finals)'

test.todo(`every sentence asks for one of its words among three different ones ${NEEDS_POOL}`, () => {
  const sentences = everySentence()
  expect(sentences.length).toBe(Phrases.all.reduce((n, p) => n + p.variants.length, 0) + ClimbSentences.finals.length)
  for (const s of sentences) {
    const pick = WordPick.pick(s.id, s.words, s.pieces)
    const right = WordPick.answer(pick)
    expect(pick.word >= 0 && pick.word < s.words.length).toBe(true)
    expect(right).toBe(WordPick.letters(s.words[pick.word]))
    expect(pick.choices.length).toBe(WordPick.choiceCount)
    expect(new Set(pick.choices.map((c) => c.toLowerCase())).size).toBe(WordPick.choiceCount) // all different
    const inSentence = new Set(s.words.map((w) => WordPick.letters(w).toLowerCase()))
    for (const c of pick.choices) {
      if (c === right) continue
      expect(inSentence.has(c.toLowerCase())).toBe(false) // not in the sentence
      expect(/^\p{Lu}/u.test(c)).toBe(/^\p{Lu}/u.test(right)) // a capital doesn't give it away
      expect(c.length).toBeLessThanOrEqual(GapSentence.Tuning.maxLetters)
    }
    expect(GapRules.trickyWords.has(right.toLowerCase())).toBe(false) // not a word read on sight
    if (s.pieces.length > 0) expect(s.pieces.some((p) => p.word === pick.word)).toBe(true) // the sounds she practises
    expect(WordPick.pick(s.id, s.words, s.pieces)).toEqual(pick) // the same every time
  }
})

test.todo(`the right word is not always in the same place ${NEEDS_POOL}`, () => {
  const places = new Set(everySentence().map((s) => WordPick.pick(s.id, s.words, s.pieces).answerIndex))
  expect(places.size).toBe(WordPick.choiceCount)
})

const NEEDS_GAME = '(needs the game: game, world/meadow, quest/readingQuest, reading/readingTurn, ' +
  'reading/gapSentence, hud/hudModel, app/autoFiller, pool data)'

test.todo(`the meadow can pick the word ${NEEDS_GAME}`, () => {
  const h = meadowHarness()
  PhonicsSettings.setMode(h.hud.phonics, 'pickWord')
  walkToElf(h)
  skipToToss(h)
  const q = quest(h)
  expect(until(h, 3, () => q.turn.phase === 'fill')).toBe(true) // the sentence comes up missing a word
  const turn = q.turn
  const gaps = turn.gaps
  expect(gaps.wholeWord).toBe(true)
  expect(PhonicsChallenge.running(turn.flying)).toBe(false) // no letters fly
  expect(SentenceSign.visible(ReadingQuest.sign(q))).toBe(false) // no whole sentence
  expect(GapSentence.gapCount(gaps)).toBe(1)
  expect(GapSentence.tileCount(gaps)).toBe(WordPick.choiceCount) // three words to pick from
  expect(gaps.sign.focusWord).toBe(-1) // nothing underlined
  expect(gaps.sign.blankOutline).toBe(false) // no outline gives the word away
  const pick = WordPick.pick(PhraseChoice.id(q.phrase), q.phrase.words, q.phrase.pieces)
  expect(GapSentence.wanted(gaps)).toBe(WordPick.answer(pick))
  expect(until(h, 3, () => GapSentence.trayReady(gaps))).toBe(true)

  // A wrong word shakes and floats back.
  const from = { x: 0, y: 0 }
  const to = { x: 0, y: 0 }
  expect(GapSentence.wrongTile(gaps, from) && GapSentence.dropPoint(gaps, to)).toBe(true)
  drag(h, from.x, from.y, to.x, to.y)
  expect(gaps.wrongPicks).toBe(1)
  expect(GapSentence.gapsLeft(gaps)).toBe(1)
  expect(until(h, 2, () => GapSentence.trayReady(gaps))).toBe(true)

  // The right one: done, with no ok.
  let oks = 0
  const filler = AutoFiller.create()
  const aim = Pointer.createPointerAim()
  let now = 0
  const ok = (): void => {
    oks += 1
  }
  const beat = (): void => {}
  expect(until(h, 30, () => q.phase === 'party', () => {
    now += GameLoop.dt
    return AutoFiller.fill(filler, turn, GameLoop.dt, now, ok, beat, aim) ? aim : null
  })).toBe(true)
  expect(oks).toBe(0) // no ok needed
  expect(gaps.filled).toBe(1)
  expect(h.hud.stars).toBe(h.hud.starGoal) // a star for every word
  expect(StarOrbs.swirling(ReadingQuest.starOrbs(q))).toBe(ReadingQuest.starGoal(q))
  expect(SentenceSign.visible(gaps.sign)).toBe(true) // the sentence stays up as the clue
  expect(until(h, 20, () => q.phase === 'lead')).toBe(true) // and on to find the wings
})

test.todo(`skipping the pick counts every word as read ${NEEDS_GAME}`, () => {
  const h = meadowHarness()
  PhonicsSettings.setMode(h.hud.phonics, 'pickWord')
  walkToElf(h)
  skipToToss(h)
  const q = quest(h)
  until(h, 3, () => q.turn.phase === 'fill')
  ReadingQuest.skipReading(q)
  step(h)
  expect(q.phase).toBe('party')
  expect(ReadingQuest.stars(q)).toBe(ReadingQuest.starGoal(q))
  expect(GapSentence.gapsLeft(q.turn.gaps)).toBe(0)
})

test.todo(`switching to pick-the-word starts the sentence over ${NEEDS_GAME}`, () => {
  const h = meadowHarness()
  reachReading(h)
  readCurrentWord(h)
  run(h, 1.2)
  const q = quest(h)
  expect(ReadingQuest.stars(q)).toBe(1)
  HudModel.pickReadingMode(h.hud, 'pickWord')
  step(h)
  expect(q.turn.phase).toBe('rise') // the sentence comes up missing a word at once
  expect(ReadingQuest.stars(q)).toBe(1) // the star she earned stays
  expect(until(h, 3, () => q.turn.phase === 'fill')).toBe(true)
  ReadingTurn.confirm(q.turn, 'word')
  expect(until(h, 5, () => q.phase === 'party')).toBe(true) // confirmed from afar: the word goes in
  expect(ReadingQuest.stars(q)).toBe(ReadingQuest.starGoal(q))
})

test.todo('a tree stop can pick the word (needs the climb: world/tree, quest/climbStory, ' +
  'climbReading/climbReading, climbReading/clueChallenge, app/autoFiller, pool data)', () => {
  // Swift drives ClimbReading on a fake stage; here the tree level's own story is the stage.
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  PhonicsSettings.setMode(hud.phonics, 'pickWord')
  const game = Game.create(Tree.tree(), Assets.headless(), hud)
  const story = ClimbStory.fromStory(game.story)
  if (story === null) throw new Error('the tree has no climb story')
  const reading = story.reading
  let now = 1000
  const tick = (aim: Pointer.PointerAim | null): void => {
    now += GameLoop.dt
    Game.step(game, GameLoop.dt, now, null, aim)
  }
  ClimbReading.landedOnStop(reading, 0)
  // (A longer sentence takes a little longer to rise and settle: "A Fat Bug On A Red Leaf" 3.2 s.)
  for (let i = 0; i < 5 / GameLoop.dt && reading.turn.phase !== 'fill'; i++) tick(null)
  expect(reading.turn.phase).toBe('fill')
  const filler = AutoFiller.create()
  const aim = Pointer.createPointerAim()
  const nothing = (): void => {}
  for (let left = Math.trunc(30 / GameLoop.dt); left > 0 && reading.challenges[0].phase !== 'arrivals'; left--) {
    tick(AutoFiller.fill(filler, reading.turn, GameLoop.dt, now, nothing, nothing, aim) ? aim : null)
  }
  expect(reading.challenges[0].phase).toBe('arrivals') // picked: the perches come in
  const goal = ClimbReading.sentence(reading, 0).words.length
  expect([hud.stars, hud.starGoal]).toEqual([goal, goal])
})

test.todo('the clouds can pick the word (needs the clouds: world/clouds, clouds/cloudsStory, app/autoFiller, ' +
  'pool data)', () => {
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  PhonicsSettings.setMode(hud.phonics, 'pickWord')
  const game = Game.create(Clouds.clouds(), Assets.headless(), hud)
  const story = CloudsStory.fromStory(game.story)
  if (story === null) throw new Error('the clouds have no clouds story')
  let now = 1000
  const tick = (aim: Pointer.PointerAim | null): void => {
    now += GameLoop.dt
    Game.step(game, GameLoop.dt, now, null, aim)
  }
  // Swift lands her on the cloud before the first challenge and hops her on; `put` stands her there.
  CloudsStory.put(story, CloudsStory.Tuning.readFirst)
  for (let i = 0; i < 8 / GameLoop.dt && story.phase !== 'fill'; i++) tick(null)
  expect(story.phase).toBe('fill') // straight to the sentence missing a word
  expect(PhonicsChallenge.running(CloudsStory.challenge(story))).toBe(false) // no letters fly
  const filler = AutoFiller.create()
  const aim = Pointer.createPointerAim()
  const nothing = (): void => {}
  for (let left = Math.trunc(30 / GameLoop.dt); left > 0 && story.phase === 'fill'; left--) {
    tick(AutoFiller.fill(filler, story.turn, GameLoop.dt, now, nothing, nothing, aim) ? aim : null)
  }
  expect(story.phase).toBe('choose') // picked: the clouds drop in
  expect(hud.orbs).toBe(1) // an orb for the word
})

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
