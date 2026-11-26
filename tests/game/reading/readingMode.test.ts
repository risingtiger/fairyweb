// Port of FairyWingsTests/ReadingModeTests.swift: the ways a reading challenge goes (`ReadingMode`),
// in every level, and the grown-up's switch between them; and the missing letters Levels 1 and 2
// leave out the fill-the-gaps way.
//
// Each case leans on other packages (the pool's MarkedSentence, GapRules, PhrasePool; the climb's
// sentences; the HUD model; and the level harnesses, which drive a whole story), so each is
// `test.todo`, naming what it waits for. The tree's case runs on climbReadingHarness.ts, the clouds'
// cases on tests/game/clouds/harness.ts (Swift's CloudsHarness); the others are kept as the Swift steps.
import { expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Pointer from '../../../src/engine/input/pointer'
import * as AutoFiller from '../../../src/app/autoFiller'
import * as ClimbReading from '../../../src/game/climbReading/climbReading'
import * as ReadingTurn from '../../../src/game/reading/readingTurn'
import { climbReadingHarness, held, step as climbStep, stop, until } from '../climbReading/climbReadingHarness'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as PhraseWords from '../../../src/game/pool/phraseWords'
import * as Phrases from '../../../src/game/pool/phrases'
import * as GapRules from '../../../src/game/reading/gapRules'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as HudModel from '../../../src/hud/hudModel'
import * as CloudsStory from '../../../src/game/clouds/cloudsStory'
import * as PhonicsChallenge from '../../../src/game/reading/phonicsChallenge'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as AutoReader from '../../../src/app/autoReader'
import * as Clouds_ from '../clouds/harness'
import { storyHarness } from '../quest/harness'

// MARK: Helpers

/** Writes words and pieces back out with brackets (so the rules see them as written). */
function marked(words: readonly string[], pieces: readonly MarkedSentence.GapPiece[]): string {
  return words.map((word, w) => {
    let out = ''
    const letters = Array.from(word)
    let i = 0
    while (i < letters.length) {
      const p = pieces.find((q) => q.word === w && q.first === i)
      if (p !== undefined) {
        out += `[${p.text}]`
        i += Array.from(p.text).length
      } else {
        out += letters[i]
        i += 1
      }
    }
    return out
  }).join(' ')
}

// MARK: The missing letters

test('a bracketed sentence reads without its brackets', () => {
  const m = MarkedSentence.create('A Gr[ee]n Ball With A T[oo][th]')
  expect(MarkedSentence.text(m)).toBe('A Green Ball With A Tooth')
  expect(m.pieces).toEqual([{ word: 1, first: 2, text: 'ee' }, { word: 5, first: 1, text: 'oo' }, { word: 5, first: 3, text: 'th' }])
  expect(MarkedSentence.piecesGrouped(m, false).map((p) => p.text)).toEqual(['e', 'e', 'o', 'o', 't', 'h'])
  expect(MarkedSentence.create('A Box That Spins').pieces).toEqual([]) // no brackets, nothing missing
})

test('every picked set of gaps leaves out sounds she can work out', () => {
  const settings = PhraseSettings.create(false, 7)
  for (const phrase of Phrases.all) {
    for (const gaps of [PhrasePool.fewGaps, PhrasePool.moreGaps]) {
      const c = PhrasePool.choice(phrase, settings, 'fillGaps', gaps)
      const problems = GapRules.problems(MarkedSentence.create(marked(c.words, c.pieces)))
        .filter((p) => !p.includes('wanted')) // the pool picks its own number
      expect([PhraseChoice.text(c), problems]).toEqual([PhraseChoice.text(c), []])
    }
  }
  for (const s of ClimbSentences.finals) {
    expect([s.text, GapRules.problems(MarkedSentence.create(marked(s.words, s.pieces)))]).toEqual([s.text, []])
  }
})

test('the phonics rules catch pieces that aren\'t one simple sound', () => {
  const bad: [string, string][] = [
    ['A Big Pink B[a]ll', 'the a of "all"'],
    ['A Fi[s]h', 'splits "sh"'],
    ['A Ch[i]ck On A [Ch]i[c]k', 'splits "ck"'],
    ['A St[a]r', 'before r'],
    ['A Fish That Sh[i]nes', 'vowel-consonant-e'],
    ['A Ball In The Sk[y]', 'read on sight'],
    ['[A] Big Ball', 'read on sight'],
    ['A Fr[og] And A [B]ug', 'not one sound'],
    ['A Fl[ow]er In The B[ed]s', 'not one sound'], // "ed" is one sound only ending a word
    ['A Big [B]all', 'pieces'],
  ]
  for (const [sentence, why] of bad) {
    const problems = GapRules.problems(MarkedSentence.create(sentence))
    expect([sentence, problems.some((p) => p.includes(why))]).toEqual([sentence, true])
  }
})

test('a choice keeps its phrase\'s words and ids', () => {
  const settings = PhraseSettings.create(false, 1)
  const first = PhrasePool.choice(Phrases.all[0]!, settings, 'fillGaps', PhrasePool.fewGaps)
  expect(first.phrase.id).toBe('a-big-pink-ball')
  expect(['A Big Pink Ball', 'A Pink Ball That Is Big']).toContain(PhraseChoice.text(first))
  expect(PhraseChoice.id(first)).toBe(Phrase.slug(PhraseChoice.text(first)))
  expect(first.words).toEqual(Phrase.words(Phrases.all[0]!, first.variant))
  const n = first.pieces.length
  expect((n >= PhrasePool.fewGaps.lowerBound && n <= PhrasePool.fewGaps.upperBound)
    || n === PhraseWords.candidates(first.words).length).toBe(true)
  expect(ClimbSentences.finals[1]!.text).toBe('Zip Up To The Top')
  expect(ClimbSentences.finals[1]!.pieces.map((p) => p.text)).toEqual(['i', 'U', 'o'])
})

// MARK: The grown-up's pick

test('each level goes its own way until the grown-up picks, and the pick is kept', () => {
  const store = PhonicsSettings.create(true)
  PhonicsSettings.setMode(store, null)
  const model = HudModel.create(store)
  expect(model.phonics.mode).toBeNull()
  expect(HudModel.readingMode(model)).toBe('wholeSentence')
  model.levelReadingMode = 'fillGaps'
  expect(HudModel.readingMode(model)).toBe('fillGaps') // Level 3's own way
  HudModel.pickReadingMode(model, 'wholeSentence')
  expect(HudModel.readingMode(model)).toBe('wholeSentence')
  model.levelReadingMode = 'wholeSentence'
  HudModel.pickReadingMode(model, 'fillGaps')
  expect(HudModel.readingMode(model)).toBe('fillGaps') // the pick counts in every level
  expect(PhonicsSettings.create(true).mode).toBe('fillGaps') // kept
  PhonicsSettings.setMode(store, null)
})

// The level cases drive a whole story through a harness (FairyWingsTests' StoryHarness,
// ClimbReadingHarness, CloudsHarness) and fill or read with the AutoFiller / AutoReader autopilots.
// Their Swift steps, for whoever ports the harnesses:

test('each level\'s story tells the HUD its own way', () => {
  expect(storyHarness().hud.levelReadingMode).toBe('wholeSentence')
  const clouds = Clouds_.cloudsHarness()
  expect(clouds.hud.levelReadingMode).toBe('fillGaps')
  expect(Clouds_.story(clouds).turn.levelMode).toBe('fillGaps')
})

test.todo('the meadow can fill the gaps (needs StoryHarness, AutoFiller: not ported; quest/readingQuest)')
// phonics.mode = .fillGaps; walkToElf; skipToToss; within 2 s turn.phase == .fly while the quest
// stays in .read and the whole sentence is not visible; AutoFiller fills (ok: quest.grownUpOk) until
// the party within 90 s; gaps.filled == pieces(grouped: false).count; hud stars == goal; star orbs
// swirling == goal; gaps.sign stays visible as the clue; within 20 s the quest leads on.

test.todo('switching part way through starts the sentence over the other way (needs StoryHarness: not ported; quest/readingQuest)')
// reachReading; readCurrentWord; run 1.2 s: stars 1, reader.word 1; pickReadingMode(.fillGaps); one
// step: turn.phase .fly, quest .read, reader.step .off, the whole sentence fading, stars still 1;
// within 8 s a tap candidate; pickReadingMode(.wholeSentence); one step: turn.phase .toss; within
// 3 s reading word 0's sounds; readEverything: the party, stars == goal, swirling == goal.
// (readingTurn.test.ts checks the same on the turn alone.)

test.todo('skipping the gaps way counts every word as read (needs StoryHarness: not ported; quest/readingQuest)')
// fillGaps; walkToElf; skipToToss; until .fly; quest.skipReading; one step: the party, stars ==
// goal, gaps.gapsLeft == 0; within 20 s the quest leads on.

test('a tree stop can fill the gaps', () => {
  const h = climbReadingHarness()
  const settings = PhonicsSettings.create()
  PhonicsSettings.setMode(settings, 'fillGaps')
  ReadingTurn.setSettings(h.reading.turn, settings)
  ClimbReading.landedOnStop(h.reading, 0)
  expect(until(h, 2, () => h.reading.turn.phase === 'fly')).toBe(true)
  expect(stop(h, 0).phase).toBe('read') // held for reading while the letters fly
  expect(held(h.stage)).toBe(true)
  const filler = AutoFiller.create()
  const aim = Pointer.createPointerAim()
  let now = 0
  let left = Math.trunc(60 / GameLoop.dt)
  while (left > 0 && stop(h, 0).phase !== 'arrivals') {
    now += GameLoop.dt
    const aimed = AutoFiller.fill(filler, h.reading.turn, GameLoop.dt, now, () => ClimbReading.grownUpOk(h.reading), () => {}, aim)
    climbStep(h, 1, aimed ? aim : null)
    left -= 1
  }
  expect(stop(h, 0).phase).toBe('arrivals') // filled in and read: the perches come in
  const read = ClimbReading.sentence(h.reading, 0)
  expect(h.reading.turn.gaps.filled).toBe(MarkedSentence.piecesFrom(read.pieces, false).length)
  expect(h.events.stars.at(-1)).toEqual({ count: read.words.length, goal: read.words.length })
  expect(ReadingTurn.signVisible(h.reading.turn) && h.reading.turn.gaps.sign.presence > 0.99).toBe(false) // the words dissolve
})

/** Lands her on the cloud before the first challenge's and hops her on to it. */
function hopToFirstChallenge(h: Clouds_.CloudsHarness): void {
  Clouds_.arrive(h)
  const row = CloudsStory.Tuning.readFirst
  Clouds_.land(h, row - 1)
  Clouds_.until(h, 4, () => Clouds_.story(h).pip.hop === 'none' && Clouds_.story(h).pip.at === row)
  Clouds_.hop(h, Clouds_.course(h).clouds[row].lean)
}

test('the clouds can read the whole sentence', () => {
  const h = Clouds_.cloudsHarness()
  const story = Clouds_.story(h)
  PhonicsSettings.setMode(h.hud.phonics, 'wholeSentence')
  hopToFirstChallenge(h)
  expect(Clouds_.until(h, 8, () => story.phase === 'read')).toBe(true)
  expect(Clouds_.until(h, 4, () => story.turn.phase === 'read')).toBe(true) // the whole sentence comes up from the horizon
  expect(SentenceSign.visible(story.turn.sign)).toBe(true)
  expect(PhonicsChallenge.running(CloudsStory.challenge(story))).toBe(false) // no letters fly
  const reader = AutoReader.create()
  const aim = Pointer.createPointerAim()
  const ok = (): void => CloudsStory.grownUpOk(story)
  const beat = (_: string): void => {}
  let now = 0
  for (let left = Math.trunc(120 / GameLoop.dt); left > 0 && story.phase === 'read'; left--) {
    now += GameLoop.dt
    const aimed = AutoReader.read(reader, story.turn.reader, story.turn.sign, story.turn.stream, GameLoop.dt, now, ok, beat, aim)
    Clouds_.step(h, 1, aimed ? aim : null)
  }
  expect(story.phase).toBe('choose') // read word by word: the clouds drop in
  expect(h.hud.orbs).toBe(story.clue.words.length) // an orb for every word
  expect(SentenceSign.visible(story.turn.sign)).toBe(true) // the sentence stays up while she chooses
})

test('switching in the clouds starts the challenge over the other way', () => {
  const h = Clouds_.cloudsHarness()
  const story = Clouds_.story(h)
  hopToFirstChallenge(h)
  expect(Clouds_.until(h, 8, () => story.turn.phase === 'fly')).toBe(true) // the clouds' own way: letters fly
  Clouds_.run(h, 2)
  HudModel.pickReadingMode(h.hud, 'wholeSentence')
  Clouds_.step(h, 2)
  expect(story.turn.phase).toBe('toss')
  expect(PhonicsChallenge.running(CloudsStory.challenge(story))).toBe(false)
  expect(story.phase).toBe('read')
  CloudsStory.skipReading(story)
  expect(Clouds_.until(h, 6, () => story.phase === 'choose')).toBe(true)
  expect(Clouds_.until(h, 3, () => CloudsStory.canChoose(story))).toBe(true)
})
