// State-machine checks of ReadingTurn (FairyWings/Game/Reading/ReadingTurn.swift), one or more per
// transition: prepare → toss → read ⇄ wordCheer → allRead → dissolve → done; the gaps way's fly →
// rise → fill → readAll; picking the word; the grown-up's ✓, typed "ok", skip and confirmations
// from afar; switching the way part way through; the side view; and a frame that allocates nothing.
// (The Swift suite drives the turn only through the level harnesses, StoryHarness and friends, whose
// stories are other packages: ReadingModeTests.swift is ported in readingMode.test.ts.)
//
// The turn directs every other reading part, so until their bodies land each case is `test.todo`,
// naming what it waits for.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import type * as ClueProtocols from '../../../src/game/climbReading/clueProtocols'
import type * as ReadingCast from '../../../src/game/climbReading/readingCast'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Effects from '../../../src/game/fx/effects'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as Phrases from '../../../src/game/pool/phrases'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import type * as Story from '../../../src/game/quest/story'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import type * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as PhonicsChallenge from '../../../src/game/reading/phonicsChallenge'
import * as ReadingTurn from '../../../src/game/reading/readingTurn'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as WordPick from '../../../src/game/reading/wordPick'

const dt = GameLoop.dt
const NEEDS = 'needs SentenceSign, ReadAlong, OrbLetter (sign), WandStream, StarOrbs, Effects (fx), Player, Sidekick '
  + '(actors), ReadingCast (climbReading), PhonicsSettings (config)'
const NEEDS_GAPS = `${NEEDS}, MarkedSentence (pool), SkyDepth (clouds)`
const NEEDS_PICK = `${NEEDS}, WordPick (sign), GapRules, Phrases (pool)`

// MARK: Helpers

const WORDS = ['A', 'Big', 'Pink', 'Ball']
/** "A B[i]g Pink [B]all". */
const PIECES: MarkedSentence.GapPiece[] = [{ word: 1, first: 1, text: 'i' }, { word: 3, first: 0, text: 'B' }]

/** A turn with a cast that records what it hears, and its clock. */
type Rig = {
  turn: ReadingTurn.ReadingTurn
  cast: ReadingCast.ReadingCast
  view: Story.QuestView
  sounds: string[]
  stars: string[]
  sentences: string[]
  words: number[]
  caught: string[]
  now: number
  step: (seconds: number, aim?: Pointer.PointerAim | null, input?: InputState.InputState | null) => void
  /** Steps until `done` holds (at most `seconds`); whether it did. */
  until: (done: () => boolean, seconds?: number) => boolean
}

function rig(sound = true): Rig {
  const sounds: string[] = []
  const cast: ReadingCast.ReadingCast = {
    player: Player.create(), star: Sidekick.create(), effects: Effects.create(),
    sound: sound ? { play: (name) => sounds.push(name) } : null,
  }
  const turn = ReadingTurn.create(cast)
  const r: Rig = {
    turn, cast, view: { x: 0, y: 0, width: 1440, height: 1080 }, sounds, stars: [], sentences: [], words: [], caught: [],
    now: 0,
    step: (seconds, aim = null, input = null) => {
      for (let k = 0; k < Math.max(1, Math.trunc(seconds / dt)); k++) {
        r.now += dt
        ReadingTurn.update(turn, dt, r.now, r.view, aim, input)
      }
    },
    until: (done, seconds = 10) => {
      for (let k = 0; k < Math.trunc(seconds / dt); k++) {
        if (done()) return true
        r.step(dt)
      }
      return done()
    },
  }
  const events: ClueProtocols.ClimbReadingEvents = {
    readingStars: (count, goal) => r.stars.push(`${count}/${goal}`),
    readingSentence: (id, locked) => r.sentences.push(`${id}${locked ? ' locked' : ''}`),
    readingFinished: () => {},
  }
  turn.events = events
  turn.onWordRead = (w) => r.words.push(w)
  turn.onPieceCaught = (s) => r.caught.push(s)
  return r
}

/** The grown-up's way, kept nowhere. */
function settings(mode: PhonicsSettings.ReadingMode | null, groupSounds = false): PhonicsSettings.PhonicsSettings {
  const s = PhonicsSettings.create(false)
  PhonicsSettings.setMode(s, mode)
  PhonicsSettings.setGroupSounds(s, groupSounds)
  return s
}

/** Prepared, tossed and settled: reading word 0. */
function reading(r: Rig, words = WORDS, pieces = PIECES): void {
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', words, pieces)
  ReadingTurn.toss(r.turn, r.view)
  expect(r.until(() => r.turn.phase === 'read', 4)).toBe(true)
}

/** Reads the current word from afar (every sound, then the swipe) and waits for the next. */
function readWord(r: Rig): void {
  expect(r.until(() => r.turn.phase === 'read', 2)).toBe(true)
  ReadingTurn.confirm(r.turn, 'word')
  r.step(dt)
}

function readEverything(r: Rig): void {
  for (let w = r.turn.currentWord; w < r.turn.words.length; w++) readWord(r)
}

// MARK: Runs today

test('Tuning keeps the Swift values; the phases in their Swift order', () => {
  const T = ReadingTurn.Tuning
  expect([T.allReadFor, T.dissolveFor, T.sentenceAfter, T.shadeIn, T.shadeOut]).toEqual([0.4, 0.4, 0.8, 2, 1.2])
  expect(ReadingTurn.allPhases).toEqual(['idle', 'toss', 'read', 'wordCheer', 'fly', 'rise', 'fill', 'readAll', 'allRead',
    'dissolve', 'done'])
  // The seven it reads from ReadingQuest.Tuning (ReadingTurn.swift's Tuning repeats them).
  const Q = ReadingQuest.Tuning
  expect([Q.grownUpWord, Q.okSwallowsCastMs, Q.starDrop, Q.starPop, Q.starRise, Q.wordCheerFor, Q.chimeStep])
    .toEqual(['ok', 1000, 150, 100, 1.1, 0.2, 0.09])
})

// MARK: Whole sentence

test.todo(`prepare: idle and unlocked, no stars yet; the toss locks it and its letters fly up (${NEEDS})`, () => {
  const r = rig()
  const t = r.turn
  expect(t.sentenceId).toBe('')
  expect(ReadingTurn.canSkipReading(t)).toBe(false) // nothing prepared
  ReadingTurn.prepare(t, 'a-big-pink-ball', WORDS, PIECES)
  expect([t.phase, t.prepared, t.tossed, t.mode]).toEqual(['idle', true, false, 'wholeSentence'])
  expect(r.sentences).toEqual(['a-big-pink-ball'])
  expect(r.stars).toEqual(['0/4'])
  expect(ReadingTurn.starGoal(t)).toBe(4)
  expect(ReadingTurn.canSkipReading(t)).toBe(true)
  expect(ReadingTurn.reading(t)).toBe(false)
  ReadingTurn.toss(t, r.view)
  expect([t.phase, t.tossed]).toEqual(['toss', true])
  expect(r.sentences).toEqual(['a-big-pink-ball', 'a-big-pink-ball locked'])
  expect(r.sounds).toEqual(['toss']) // side on: the swoosh
  expect(ReadingTurn.reading(t)).toBe(true)
  expect(t.sign.tossed).toBe(true)
  ReadingTurn.toss(t, r.view) // only once
  expect(r.sentences.length).toBe(2)
  const idle = rig()
  ReadingTurn.toss(idle.turn, idle.view) // nothing prepared: nothing to toss
  expect(idle.turn.tossed).toBe(false)
})

test.todo(`settled, her first word begins (${NEEDS})`, () => {
  const r = rig()
  reading(r)
  expect(r.turn.currentWord).toBe(0)
  expect(r.turn.reader.word).toBe(0)
  expect(r.turn.reader.step).toBe('sounds')
  expect(ReadingTurn.shownSign(r.turn)).toBe(r.turn.sign)
  expect(ReadingTurn.signVisible(r.turn)).toBe(true)
  expect(ReadingTurn.gapSentenceUp(r.turn)).toBe(false)
})

test.todo(`the HUD ✓ counts only while she reads a word, with something lit (${NEEDS})`, () => {
  const r = rig()
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  ReadingTurn.grownUpOk(r.turn) // flying up: dropped
  r.step(dt)
  expect(r.turn.okPending).toBe(false)
  expect(r.until(() => r.turn.phase === 'read', 4)).toBe(true)
  r.sounds.length = 0
  ReadingTurn.grownUpOk(r.turn) // nothing lit: it doesn't count
  r.step(dt)
  expect(r.sounds).toEqual([])
  ReadingTurn.confirm(r.turn, 'letters') // from afar: the sound she's on (a one-letter word is read by it)
  r.step(dt)
  expect(r.turn.phase).toBe('wordCheer')
  expect(r.words).toEqual([0])
})

test.todo(`a typed "ok" counts for the lit letter and swallows a spell pressed just before (${NEEDS})`, () => {
  const r = rig()
  const input = InputState.create(Controls.ACTION_COUNT)
  reading(r)
  readWord(r) // "A"
  expect(r.until(() => r.turn.phase === 'read' && r.turn.currentWord === 1, 2)).toBe(true)
  // She taps the B of Big: it lights.
  const sign = r.turn.sign
  const b = SentenceSign.slot(sign, SentenceSign.firstLetter(sign, 1), { x: 0, y: 0 })
  const aim: Pointer.PointerAim = { x: b.x, y: b.y + 0.2 * sign.letterHeight, pressX: b.x, pressY: b.y + 0.2 * sign.letterHeight,
    pressed: true, pressedAt: r.now + 0.001 }
  r.step(dt, aim)
  expect(r.turn.reader.tapped).toBe(true)
  InputState.set(input, Controls.Action.cast, true, 0, 1, r.now)
  InputState.typeLetter(input, 'o'.charCodeAt(0), r.now + 0.01)
  InputState.typeLetter(input, 'k'.charCodeAt(0), r.now + 0.02)
  r.now += 0.03
  r.sounds.length = 0
  r.step(dt, null, input)
  expect(r.sounds).toEqual(['collect']) // the first sound's chime
  expect(r.turn.chimes).toBe(1)
  expect(input.typedCount).toBe(0)
  expect(InputState.take(input, Controls.Action.cast, r.now, 1000)).toBe(false) // the K was the ok's
})

test.todo(`a word read cheers and earns its star; the next word begins 0.2 s later (${NEEDS})`, () => {
  const r = rig()
  reading(r)
  ReadingTurn.confirm(r.turn, 'word')
  r.step(dt)
  expect(r.turn.phase).toBe('wordCheer')
  expect(r.words).toEqual([0])
  expect(r.sounds).toContain('star')
  expect(StarOrbs.waiting(r.turn.starOrbs)).toBe(true) // its orb waits under the word
  expect(r.turn.stars).toBe(0)
  r.step(ReadingQuest.Tuning.wordCheerFor + dt) // (24 steps of 1/120 add up to a hair under 0.2)
  expect(r.turn.phase).toBe('read')
  expect(r.turn.currentWord).toBe(1)
  r.step(ReadingQuest.Tuning.starRise)
  expect(r.turn.stars).toBe(1) // rounded up: a star in the HUD
  expect(r.stars.at(-1)).toBe('1/4')
  expect(StarOrbs.swirling(r.turn.starOrbs)).toBe(1)
})

test.todo(`every word read: the cheer, then the words dissolve and the turn is done (${NEEDS})`, () => {
  const r = rig()
  reading(r)
  readEverything(r)
  expect(r.until(() => r.turn.phase === 'allRead', 1)).toBe(true)
  expect(r.turn.stars).toBe(4)
  expect(r.stars.at(-1)).toBe('4/4')
  expect(r.words).toEqual([0, 1, 2, 3])
  expect(ReadingTurn.canSkipReading(r.turn)).toBe(false)
  expect(ReadingTurn.reading(r.turn)).toBe(false)
  r.step(ReadingTurn.Tuning.allReadFor)
  expect(r.turn.phase).toBe('dissolve')
  expect(r.turn.sign.shown).toBe(false)
  r.step(ReadingTurn.Tuning.dissolveFor)
  expect(r.turn.phase).toBe('done')
  expect(ReadingTurn.finished(r.turn)).toBe(true)
  expect(r.turn.prepared).toBe(false)
  expect(StarOrbs.swirling(r.turn.starOrbs)).toBe(4)
})

test.todo(`kept up, the turn is done after the cheer and hide takes the words away (${NEEDS})`, () => {
  const r = rig()
  r.turn.dissolves = false
  reading(r)
  readEverything(r)
  expect(r.until(() => r.turn.phase === 'done', 2)).toBe(true)
  expect(r.turn.sign.shown).toBe(true)
  ReadingTurn.hide(r.turn)
  expect(r.turn.sign.shown).toBe(false)
})

test.todo(`skipped before the toss, it goes up and every word counts as read once it settles (${NEEDS})`, () => {
  const r = rig()
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.skipReading(r.turn)
  r.step(dt)
  expect(r.turn.tossed).toBe(true)
  expect(r.turn.skipped).toBe(true)
  expect(r.turn.phase).toBe('toss')
  expect(r.until(() => r.turn.phase === 'allRead', 4)).toBe(true)
  expect(r.turn.stars).toBe(4)
  expect(r.words).toEqual([]) // skipped, not read: no word counts one by one
})

test.todo(`the whole sentence confirmed from afar counts every word she hadn't reached, one by one (${NEEDS})`, () => {
  const r = rig()
  reading(r)
  readWord(r)
  ReadingTurn.confirm(r.turn, 'sentence')
  r.step(dt)
  expect(r.turn.phase).toBe('allRead')
  expect(r.words).toEqual([0, 1, 2, 3])
  expect(r.turn.stars).toBe(4)
  // Sent while the sentence flies up, it counts as it settles.
  const s = rig()
  ReadingTurn.prepare(s.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(s.turn, s.view)
  ReadingTurn.confirm(s.turn, 'sentence')
  s.step(dt)
  expect(s.turn.phase).toBe('toss')
  expect(s.until(() => s.turn.phase === 'allRead', 4)).toBe(true)
})

test.todo(`a confirmation that doesn't fit where she is is dropped (${NEEDS})`, () => {
  const r = rig()
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  ReadingTurn.confirm(r.turn, 'word') // flying up
  r.step(dt)
  expect(r.until(() => r.turn.phase === 'read', 4)).toBe(true)
  expect(r.words).toEqual([])
  ReadingTurn.confirm(r.turn, 'word')
  r.step(dt)
  ReadingTurn.confirm(r.turn, 'letters') // between words
  r.step(dt)
  expect(r.words).toEqual([0])
  expect(r.turn.confirmPending).toBeNull()
})

test.todo(`side on, Twinkle keeps out from under the sentence while it shows (${NEEDS})`, () => {
  const r = rig()
  reading(r)
  const avoid = r.cast.star.avoid
  expect(avoid).not.toBeNull()
  expect(avoid?.left).toBeCloseTo(r.view.x + r.turn.sign.left, 6)
  expect(avoid?.right).toBeCloseTo(r.view.x + r.turn.sign.right, 6)
  expect(avoid?.bottom).toBeCloseTo(r.view.y + r.turn.sign.bottom, 6)
  readEverything(r)
  expect(r.until(() => !ReadingTurn.signVisible(r.turn), 6)).toBe(true)
  r.step(dt)
  expect(r.cast.star.avoid).toBeNull()
})

test.todo(`the wand: from screenTip when set, from her cast frame when not (${NEEDS})`, () => {
  const r = rig()
  reading(r)
  r.turn.screenTip.x = 123
  r.turn.screenTip.y = 456
  r.turn.hasScreenTip = true
  r.step(dt)
  expect(r.turn.tip).toEqual({ x: 123, y: 456 })
  r.turn.hasScreenTip = false
  r.view.x = 1000
  r.step(dt)
  const t = Player.wandTip(r.cast.player, r.cast.player.rig.cast, { x: 0, y: 0 })
  expect(r.turn.tip.x).toBeCloseTo(t.x - 1000, 6)
  expect(r.turn.hasPickedPoint).toBe(r.turn.reader.wandUp && r.turn.reader.hasPointAt)
})

test.todo(`seen from behind (not side on): no star orbs, no burst, no shade; the stars still count (${NEEDS})`, () => {
  const r = rig()
  ReadingTurn.setSideView(r.turn, false)
  expect(r.turn.sign.drawsShade).toBe(false)
  reading(r)
  expect(r.sounds).toEqual([]) // no swoosh at the toss
  readEverything(r)
  expect(r.until(() => r.turn.phase === 'allRead', 1)).toBe(true)
  expect(r.turn.starOrbs.count).toBe(0)
  expect(r.turn.stars).toBe(4)
  expect(r.turn.shade).toBe(0)
  expect(r.cast.star.avoid).toBeNull()
})

// MARK: The gaps way

test.todo(`fill the gaps: the letters fly, the sentence rises, she fills it, reads it all, done (${NEEDS_GAPS})`, () => {
  const r = rig()
  ReadingTurn.setSettings(r.turn, settings('fillGaps'))
  expect(r.turn.reader.settings).toBe(r.turn.settings)
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  expect(r.turn.phase).toBe('fly')
  expect(r.turn.mode).toBe('fillGaps')
  expect(r.turn.flying.piecesMode).toBe(true)
  expect(SentenceSign.visible(r.turn.sign)).toBe(false) // no whole sentence
  // Each letter caught from afar (the HUD ✓ needs a tap first).
  expect(r.until(() => {
    ReadingTurn.confirm(r.turn, 'letters')
    return r.turn.flying.phase === 'finished'
  }, 4)).toBe(true)
  expect(r.caught.slice().sort()).toEqual(['B', 'i'])
  r.step(ReadingTurn.Tuning.sentenceAfter - 0.05)
  expect(r.turn.phase).toBe('fly')
  expect(r.until(() => r.turn.phase === 'rise', 0.2)).toBe(true)
  expect(ReadingTurn.gapSentenceUp(r.turn)).toBe(true)
  expect(ReadingTurn.shownSign(r.turn)).toBe(r.turn.gaps.sign)
  expect(r.until(() => r.turn.phase === 'fill', 4)).toBe(true)
  expect(r.until(() => {
    ReadingTurn.confirm(r.turn, 'letters')
    return r.turn.phase === 'readAll'
  }, 4)).toBe(true)
  expect(r.words.slice().sort()).toEqual([1, 3]) // each word earns its star as its last gap fills
  ReadingTurn.grownUpOk(r.turn) // she read it all
  r.step(dt)
  expect(r.turn.phase).toBe('allRead')
  expect(r.turn.stars).toBe(4)
  expect(r.until(() => r.turn.phase === 'dissolve', GapSentence.Tuning.cheerFor + 0.2)).toBe(true)
  expect(r.until(() => r.turn.phase === 'done', 1)).toBe(true)
  expect(StarOrbs.swirling(r.turn.starOrbs)).toBe(4)
})

test.todo(`every letter on its own, unless the grown-up sounds them together (${NEEDS_GAPS})`, () => {
  const pieces: MarkedSentence.GapPiece[] = [{ word: 1, first: 2, text: 'ee' }]
  const words = ['A', 'Green', 'Ball']
  const apart = rig()
  ReadingTurn.setSettings(apart.turn, settings('fillGaps', false))
  ReadingTurn.prepare(apart.turn, 'a-green-ball', words, pieces)
  ReadingTurn.toss(apart.turn, apart.view)
  expect(apart.turn.gapPieces.map((p) => p.text)).toEqual(['e', 'e'])
  expect(PhonicsChallenge.piecesLeft(apart.turn.flying)).toBe(2)
  const together = rig()
  ReadingTurn.setSettings(together.turn, settings('fillGaps', true))
  ReadingTurn.prepare(together.turn, 'a-green-ball', words, pieces)
  ReadingTurn.toss(together.turn, together.view)
  expect(together.turn.gapPieces.map((p) => p.text)).toEqual(['ee'])
})

test.todo(`the gaps' outlines follow the grown-up's switch at once (${NEEDS_GAPS})`, () => {
  const r = rig()
  const s = settings('fillGaps')
  ReadingTurn.setSettings(r.turn, s)
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  expect(r.turn.gaps.sign.blankOutline).toBe(true)
  PhonicsSettings.setOutlineGaps(s, false)
  r.step(dt)
  expect(r.turn.gaps.sign.blankOutline).toBe(false)
})

test.todo(`the shade fades in behind the flying letters and out after (${NEEDS_GAPS})`, () => {
  const r = rig()
  ReadingTurn.setSettings(r.turn, settings('fillGaps'))
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  r.step(0.25)
  expect(r.turn.shade).toBeCloseTo(0.5, 1) // 2 a second
  r.step(0.5)
  expect(r.turn.shade).toBe(1)
})

test.todo(`a word confirmed from afar while the letters fly catches every piece of one word (${NEEDS_GAPS})`, () => {
  const r = rig()
  ReadingTurn.setSettings(r.turn, settings('fillGaps'))
  const pieces: MarkedSentence.GapPiece[] = [
    { word: 1, first: 1, text: 'i' }, { word: 1, first: 2, text: 'g' }, { word: 3, first: 0, text: 'B' },
  ]
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, pieces)
  ReadingTurn.toss(r.turn, r.view)
  ReadingTurn.confirm(r.turn, 'word')
  r.step(dt)
  expect(r.caught.slice().sort()).toEqual(['g', 'i']) // the first word still missing any: Big
  ReadingTurn.confirm(r.turn, 'word')
  r.step(dt)
  expect(r.caught.slice().sort()).toEqual(['B', 'g', 'i'])
})

test.todo(`skipping the gaps way fills every gap at once and counts every word (${NEEDS_GAPS})`, () => {
  const r = rig()
  ReadingTurn.setSettings(r.turn, settings('fillGaps'))
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  r.step(1)
  ReadingTurn.skipReading(r.turn)
  r.step(dt)
  expect(r.turn.phase).toBe('allRead')
  expect(r.turn.stars).toBe(4)
  expect(GapSentence.gapsLeft(r.turn.gaps)).toBe(0)
  expect(r.turn.skipped).toBe(true)
})

test.todo(`a new sentence after the gaps way stops the letters and takes the old sentence away (${NEEDS_GAPS})`, () => {
  const r = rig()
  ReadingTurn.setSettings(r.turn, settings('fillGaps'))
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  r.step(1)
  ReadingTurn.prepare(r.turn, 'a-pink-ball', ['A', 'Pink', 'Ball'], [{ word: 2, first: 0, text: 'B' }])
  expect(r.turn.flying.phase).toBe('idle')
  expect(r.turn.gaps.phase).toBe('idle')
  expect([r.turn.phase, r.turn.tossed, r.turn.stars]).toEqual(['idle', false, 0])
})

// MARK: Switching the way

test.todo(`switching part way starts the sentence over the other way; the stars earned stay (${NEEDS_GAPS})`, () => {
  const r = rig()
  const s = settings(null)
  ReadingTurn.setSettings(r.turn, s)
  reading(r)
  readWord(r) // "A": its star
  r.step(1.2)
  expect(r.turn.stars).toBe(1)
  PhonicsSettings.setMode(s, 'fillGaps')
  r.step(dt)
  expect(r.turn.phase).toBe('fly') // the current sentence switches at once
  expect(r.turn.reader.step).toBe('off')
  expect(r.turn.sign.shown).toBe(false) // the whole sentence swirls away
  expect(r.turn.stars).toBe(1)
  PhonicsSettings.setMode(s, 'wholeSentence')
  r.step(dt)
  expect(r.turn.phase).toBe('toss') // and back: the whole sentence goes up again
  expect(r.until(() => r.turn.phase === 'read', 3)).toBe(true)
  expect(r.turn.reader.word).toBe(0) // from its first word
  readEverything(r)
  expect(r.until(() => r.turn.phase === 'allRead', 1)).toBe(true)
  expect(r.turn.stars).toBe(4) // a star a word, no more
  expect(StarOrbs.swirling(r.turn.starOrbs)).toBe(4)
})

test.todo(`a switch before the toss just changes the way it will go (${NEEDS})`, () => {
  const r = rig()
  const s = settings(null)
  ReadingTurn.setSettings(r.turn, s)
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  PhonicsSettings.setMode(s, 'pickWord')
  r.step(dt)
  expect([r.turn.mode, r.turn.phase]).toEqual(['pickWord', 'idle'])
  expect(ReadingTurn.wantedMode(r.turn)).toBe('pickWord')
  r.turn.levelMode = 'fillGaps'
  PhonicsSettings.setMode(s, null)
  expect(ReadingTurn.wantedMode(r.turn)).toBe('fillGaps') // the level's own way
})

// MARK: Pick the word

test.todo(`pick the word: up at once missing a word; the right word in, it cheers (${NEEDS_PICK})`, () => {
  const r = rig()
  ReadingTurn.setSettings(r.turn, settings('pickWord'))
  ReadingTurn.prepare(r.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(r.turn, r.view)
  expect(r.turn.phase).toBe('rise') // the sentence comes up missing a word at once
  expect(PhonicsChallenge.running(r.turn.flying)).toBe(false) // no letters fly
  expect(r.turn.gaps.wholeWord).toBe(true)
  const pick = WordPick.pick('a-big-pink-ball', WORDS, PIECES)
  expect(GapSentence.wanted(r.turn.gaps) ?? WordPick.answer(pick)).toBe(WordPick.answer(pick))
  expect(r.until(() => r.turn.phase === 'fill', 4)).toBe(true)
  expect(GapSentence.wanted(r.turn.gaps)).toBe(WordPick.answer(pick))
  ReadingTurn.confirm(r.turn, 'word')
  expect(r.until(() => r.turn.phase === 'allRead', 1)).toBe(true)
  expect(r.turn.stars).toBe(4)
  expect(r.words).toEqual([pick.word]) // the word filled; the rest count without a wave
  expect(r.until(() => r.turn.phase === 'done', GapSentence.Tuning.cheerFor + 1)).toBe(true)
})

test.todo(`a phrase of the reading pool is prepared as its challenge reads it (${NEEDS_PICK})`, () => {
  const r = rig()
  const phrase = Phrases.all[0]!
  const choice = PhraseChoice.create(phrase, 0, Phrase.words(phrase, 0), [])
  ReadingTurn.preparePhrase(r.turn, choice)
  expect(r.turn.sentenceId).toBe(PhraseChoice.id(choice))
  expect(r.turn.words).toEqual(choice.words)
})

// MARK: Wiring

test.todo(`its PhonicsEvents record is made once and is its flying letters' (${NEEDS})`, () => {
  const r = rig()
  const e = ReadingTurn.phonicsEvents(r.turn)
  expect(ReadingTurn.phonicsEvents(r.turn)).toBe(e)
  expect(r.turn.flying.events).toBe(e)
  ReadingTurn.setHorizonY(r.turn, -123)
  expect(ReadingTurn.horizonY(r.turn)).toBe(-123)
  expect(r.turn.flying.horizonY).toBe(-123)
  r.sounds.length = 0
  e.phonicsPicked(0, 0)
  e.phonicsMissed()
  expect(r.sounds).toEqual(['attack'])
})

// MARK: Frame cost (docs/PORTING.md §4)

test.todo(`reading the whole sentence, and the gaps way's letters flying, allocate nothing (${NEEDS_GAPS})`, () => {
  const q = Quads.create(null)
  const measure = (r: Rig, aim: Pointer.PointerAim, frames: number): number => {
    const frame = (k: number): void => {
      aim.x = 300 * Math.sin(k * 0.01)
      r.step(dt, aim)
      Quads.beginFrame(q)
      ReadingTurn.drawScreen(r.turn, q, 0.5)
      Quads.endFrame(q)
    }
    for (let k = 0; k < 300; k++) frame(k)
    const windows: number[] = []
    for (let w = 0; w < 3; w++) {
      Bun.gc(true)
      const before = heapStats().heapCapacity
      for (let k = 0; k < frames; k++) frame(k)
      windows.push(heapStats().heapCapacity - before)
    }
    return Math.min(...windows)
  }
  // Reading a word, her finger moving below the sentence (the wand up, the stream flowing).
  const whole = rig(false)
  reading(whole)
  expect(measure(whole, { x: 0, y: 200, pressX: 0, pressY: 200, pressed: true, pressedAt: whole.now + 0.001 }, 2000)).toBe(0)
  expect(whole.turn.phase).toBe('read')
  // The letters flying (a launch lays out letters, event time: windows between launches).
  const gaps = rig(false)
  ReadingTurn.setSettings(gaps.turn, settings('fillGaps'))
  ReadingTurn.prepare(gaps.turn, 'a-big-pink-ball', WORDS, PIECES)
  ReadingTurn.toss(gaps.turn, gaps.view)
  gaps.step(0.5)
  expect(measure(gaps, { x: 0, y: 400, pressX: 0, pressY: 400, pressed: false, pressedAt: 0 }, 200)).toBe(0)
  expect(gaps.turn.phase).toBe('fly')
}, 60_000)
