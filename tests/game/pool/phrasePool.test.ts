// Port of FairyWingsTests/PhrasePoolTests.swift: the reading pool every level reads from: the
// phrases and their pictures (`Phrases`), the sounds each word may leave out (`PhraseWords`), the
// grown-up's say over it (`PhraseSettings`) and the picking (`PhrasePool`).
import { beforeEach, describe, expect, test } from 'bun:test'
import { closed } from '../../../src/engine/core/closedRange'
import type * as ClosedRange from '../../../src/engine/core/closedRange'
import * as Prefs from '../../../src/engine/core/prefs'
import * as Rng from '../../../src/engine/core/rng'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Figure from '../../../src/game/pool/figure'
import * as Picture from '../../../src/game/pool/picture'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as PhraseWords from '../../../src/game/pool/phraseWords'
import * as SkySight from '../../../src/game/pool/skySight'
import * as SkySightsFigures from '../../../src/game/pool/skySightsFigures'
import * as GapRules from '../../../src/game/reading/gapRules'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as ThingLook from '../../../src/game/reading/thingLook'
import * as WordPick from '../../../src/game/reading/wordPick'

type GapPiece = MarkedSentence.GapPiece
const few = PhrasePool.fewGaps
const more = PhrasePool.moreGaps
const phraseById = (id: string): Phrase.Phrase => {
  const p = Phrases.phrase(id)
  if (p === null) throw new Error(`no phrase ${id}`)
  return p
}
const sightsEqual = (a: readonly SkySight.SkySight[], b: readonly SkySight.SkySight[]) =>
  a.length === b.length && a.every((s, i) => SkySight.equals(s, b[i]))

// MARK: The phrases

describe('the phrases', () => {
  test('the pool is every level\'s phrases and the new ones', () => {
    expect(Phrases.toys.length).toBe(48)
    expect(Phrases.perches.length).toBe(16)
    expect(Phrases.sights.length).toBe(21)
    expect(Phrases.newOnes.length).toBe(10)
    expect(Phrases.newerOnes.length).toBe(12)
    expect(Phrases.newestOnes.length).toBe(12)
    expect(Phrases.secondGradeOnes.length).toBe(10)
    expect(Phrases.all.map((p) => p.id)).toEqual([...Phrases.toys, ...Phrases.perches, ...Phrases.sights, ...Phrases.newOnes,
      ...Phrases.newerOnes, ...Phrases.newestOnes, ...Phrases.secondGradeOnes].map((p) => p.id))
    const added = ['a-fox-howls-at-the-moon', 'the-rabbit-jumps-over-the-moon', 'a-purple-truck-drives-to-the-flower',
      'a-pink-flower-spins-to-the-owl', 'a-blue-car-zooms-to-the-moon', 'a-glass-of-milk', 'a-cow-on-a-box',
      'the-elephant-stomps-on-a-box', 'the-mama-tiger-and-a-baby-tiger', 'the-dancing-doll-on-top-the-box']
    expect(Phrases.newOnes.map((p) => p.id)).toEqual(added)
    const newer = ['a-bouncy-dragon-in-the-bath', 'the-car-went-around-the-silly-cat', 'a-girl-runs-to-her-big-sister',
      'a-boy-dashes-to-his-horse', 'the-woman-makes-yummy-food', 'dogs-bark-at-the-red-car',
      'ice-cream-is-soooo-yummy', 'frozen-igloo-with-a-cold-puppy', 'water-splashes-the-happy-puppy',
      'an-old-book-with-lots-of-words', 'red-robin-looks-for-tasty-worms', 'big-brother-helps-his-daddy']
    expect(Phrases.newerOnes.map((p) => p.id)).toEqual(newer)
    const newest = ['a-goat-in-a-red-boat', 'a-slow-snail-on-a-leaf', 'a-red-kite-up-high-in-the-sky', 'popcorn-pops-in-a-pot',
      'the-shark-swims-to-the-starfish', 'the-snowman-waves-next-to-the-igloo',
      'a-bee-buzzes-around-the-pink-flower', 'the-king-sings-to-the-queen', 'the-whale-sprays-water',
      'a-pink-cupcake-on-a-plate', 'a-sheep-plays-in-the-hay', 'a-turtle-twirls-on-a-stone']
    expect(Phrases.newestOnes.map((p) => p.id)).toEqual(newest)
    const secondGrade = ['a-bright-rainbow-over-a-castle', 'a-rabbit-eats-a-crunchy-carrot',
      'a-purple-butterfly-on-a-mushroom', 'a-happy-penguin-on-an-iceberg', 'a-shiny-crown-on-a-red-pillow',
      'a-clever-dolphin-leaps-over-a-wave', 'a-fluffy-squirrel-holds-an-acorn', 'a-striped-zebra-trots-across-a-bridge',
      'a-cozy-campfire-glows-near-a-tent', 'a-glowing-lantern-hangs-from-a-branch']
    expect(Phrases.secondGradeOnes.map((p) => p.id)).toEqual(secondGrade)
    expect(Phrases.all.slice(-10).map((p) => p.id), 'the second-grade ones come last').toEqual(secondGrade)
    for (const id of [...added, ...newer, ...newest, ...secondGrade]) expect(Phrases.phrase(id)?.id, `${id} is in the pool`).toBe(id)
    expect(Phrases.phrase('no-such-phrase')).toBeNull()
  })

  test('secondGradeOnes: 10 beginning-of-2nd-grade phrases with valid variants, decoys, difficulty 6..8, and GapRules marks', () => {
    expect(Phrases.secondGradeOnes.length).toBe(10)
    for (const p of Phrases.secondGradeOnes) {
      expect(p.difficulty, p.id).toBeGreaterThanOrEqual(6)
      expect(p.difficulty, p.id).toBeLessThanOrEqual(8)
      expect(p.variants.length, p.id).toBe(2)
      expect(new Set(p.variants).size, p.id).toBe(2)
      expect(p.decoys.length, p.id).toBe(2)
      for (const d of p.decoys) expect(SkySight.differences(d, p.picture), p.id).toBe(1)
      for (const variant of p.variants) {
        for (const word of variant.split(' ').filter((w) => w !== '')) {
          const key = letters(word).toLowerCase()
          const ways = PhraseWords.marks.get(key)
          expect(ways, `${variant}: "${key}" is marked`).not.toBeUndefined()
          for (const way of ways ?? []) {
            const m = MarkedSentence.create(way)
            expect(m.words, `${way} spells ${key}`).toEqual([key])
            for (const piece of m.pieces) expect(GapRules.problemsIn(piece, key, way), way).toEqual([])
          }
        }
      }
    }
  })

  test('every phrase has at least two different word orders', () => {
    for (const p of Phrases.all) {
      expect(p.variants.length, p.id).toBeGreaterThanOrEqual(2)
      expect(new Set(p.variants).size, `${p.id}: every word order different`).toBe(p.variants.length)
      expect(new Set(p.variants.map(Phrase.slug)).size, `${p.id}: and its id too`).toBe(p.variants.length)
      expect(p.id, 'the id is the first word order\'s').toBe(Phrase.slug(p.variants[0]))
      p.variants.forEach((variant, v) => {
        expect(Phrase.words(p, v).join(' ')).toBe(variant)
        for (const w of Phrase.words(p, v)) expect(w[0], `${variant}: ${w} starts with a capital`).toBe(w[0].toUpperCase())
      })
      expect(Phrase.words(p, 99), 'a word order that isn\'t there reads the first').toEqual(Phrase.words(p, 0))
    }
  })

  test('ids are unique across the pool (and the tree\'s last lines)', () => {
    expect(new Set(Phrases.all.map((p) => p.id)).size, 'phrase ids').toBe(Phrases.all.length)
    const orders = Phrases.all.flatMap((p) => p.variants).map(Phrase.slug)
    const seen = new Map<string, number>()
    for (const o of orders) seen.set(o, (seen.get(o) ?? 0) + 1)
    expect([...seen].filter(([, n]) => n > 1).map(([o]) => o).sort(), 'every word order of the whole pool has its own id').toEqual([])
  })
  test.todo('no word order is one of the tree\'s last lines (needs climbReading/climbSentences.finals)')

  test('the tables are frozen: what the pool hands out cannot be changed (Swift handed out copies)', () => {
    const p = phraseById('a-cow-on-a-box')
    const toy = Phrases.toys[0]
    const write = (target: object, key: string, value: unknown) => () => { (target as Record<string, unknown>)[key] = value }
    expect(write(p.picture, 'partner', false)).toThrow(TypeError)
    expect(write(p.picture.kind, 'relation', 'and')).toThrow(TypeError)
    if (p.picture.kind.kind !== 'two') throw new Error('a two')
    expect(write(p.picture.kind.first, 'thing', 'fox')).toThrow(TypeError)
    if (toy.picture.kind.kind !== 'toy') throw new Error('a toy')
    expect(write(toy.picture.kind.look, 'color', 'red')).toThrow(TypeError)
    expect(write(toy.decoys[0], 'move', 'hop')).toThrow(TypeError)
    expect(() => (toy.decoys as SkySight.SkySight[]).push(toy.picture)).toThrow(TypeError)
    expect(write(SkySight.red, 'r', 0)).toThrow(TypeError)
    const c = PhrasePool.choiceForId('a-cow-on-a-box', PhraseSettings.create(false, 1))!
    expect(write(PhraseChoice.sight(c), 'move', 'stomp')).toThrow(TypeError)
    expect(p.id, 'a phrase\'s id is worked out on first read and kept').toBe('a-cow-on-a-box')
    expect(Object.isFrozen(p)).toBe(true)
  })

  // NOTE: `Phrase.slug` and `PhraseWords.sounds` filter the sign's punctuation themselves (calling
  // WordPick would make an import cycle read at load); this holds the three filters together.
  test('slug and the sounds\' keys drop the same punctuation as WordPick.letters', () => {
    for (const mark of SentenceSign.Tuning.marks) {
      const word = `${mark}Sh${mark}ip${mark}`
      expect(Phrase.slug(word)).toBe(WordPick.letters(word).toLowerCase())
      expect(Phrase.slug(`Can${mark} The${mark}`)).toBe(`${WordPick.letters(`Can${mark}`)}-${WordPick.letters(`The${mark}`)}`.toLowerCase())
      expect(PhraseWords.sounds(word)).toEqual(PhraseWords.sounds(WordPick.letters(word)))
    }
    const all = [...SentenceSign.Tuning.marks].join('')
    expect(Phrase.slug(`Red${all}`)).toBe(WordPick.letters(`Red${all}`).toLowerCase())
    expect(PhraseWords.sounds(`${all}Red${all}`).map((s) => s.text)).toEqual(['r', 'e', 'ed', 'd'])
  })

  test('slugs', () => {
    expect(Phrase.slug('A Duck In A Tub')).toBe('a-duck-in-a-tub')
    expect(Phrase.slug('Sing, Bird, Sing')).toBe('sing-bird-sing')
    expect(Phrase.slug('Can The Bird Sing?')).toBe('can-the-bird-sing')
  })

  test('difficulties are one to ten', () => {
    for (const p of Phrases.all) {
      expect(p.difficulty >= PhraseSettings.difficulties.lowerBound && p.difficulty <= PhraseSettings.difficulties.upperBound,
        `${p.id}: ${p.difficulty}`).toBe(true)
    }
    expect(PhraseSettings.difficulties).toEqual(closed(1, 10))
    expect(new Set(Phrases.all.map((p) => p.difficulty)).size, 'a spread of difficulties').toBeGreaterThan(4)
  })

  test('every phrase has near misses one part different', () => {
    for (const p of Phrases.all) {
      expect(p.decoys.length, p.id).toBeGreaterThanOrEqual(2)
      expect(p.hint, p.id).not.toBe('')
      p.decoys.forEach((d, i) => {
        expect(SkySight.equals(d, p.picture), `${p.id}: near miss ${i} is the picture itself`).toBe(false)
        for (const e of p.decoys.slice(i + 1)) expect(SkySight.equals(d, e), `${p.id}: two near misses the same`).toBe(false)
        if (p.picture.kind.kind === 'toy') {
          // The meadow's own rules (`SentencesTests`): one part the phrase names.
          expect(d.kind.kind, `${p.id}: a toy's near miss ${i} is a toy`).toBe('toy')
        } else {
          expect(SkySight.differences(d, p.picture), `${p.id}: near miss ${i} differs in one part`).toBe(1)
        }
      })
    }
  })

  test('differences count parts', () => {
    const cow = Figure.create('cow')
    const box = Figure.create('box')
    const sight = SkySight.two(cow, 'on', box)
    expect(SkySight.differences(sight, sight)).toBe(0)
    expect(SkySight.differences(sight, SkySight.two(cow, 'and', box)), 'another relation').toBe(1)
    expect(SkySight.differences(sight, SkySight.two(cow, 'on', box, 'still', false)), 'no partner').toBe(1)
    expect(SkySight.differences(sight, SkySight.two(Figure.create('fox'), 'on', box)), 'another thing').toBe(1)
    expect(SkySight.differences(sight, SkySight.two(cow, 'on', box, 'stomp')), 'moving').toBe(1)
    expect(SkySight.differences(sight, SkySight.two(Figure.create('cow', 'red', 'big'), 'on', box)), 'colour and size').toBe(2)
    expect(SkySight.differences(SkySight.one(Figure.create('milk')), SkySight.two(cow, 'on', box)), 'another kind').toBe(1)
    const ball = ThingLook.create('ball', 'pink', { big: true })
    expect(Picture.differences(ball, ThingLook.withColor(ball, 'blue'))).toBe(1)
    expect(SkySight.differences(SkySight.toy(ball), SkySight.toy(ThingLook.withMove(ThingLook.withShape(ball, 'box'), 'hop')))).toBe(2)
  })

  test('going around passes in front then behind it', () => {
    expect(SkySightsFigures.aroundBehind(0.9), 'a quarter of the way: in front').toBe(false)
    expect(SkySightsFigures.aroundBehind(2.7), 'three quarters: behind').toBe(true)
    const front = SkySightsFigures.pose('around', 0.9, 100, 200, 0, SkySightsFigures.makePose())
    const back = SkySightsFigures.pose('around', 2.7, 100, 200, 0, SkySightsFigures.makePose())
    expect(Math.abs(front.du - 100)).toBeLessThanOrEqual(1)
    expect(Math.abs(back.du - 100)).toBeLessThanOrEqual(1)
    expect(front.flip, 'facing right, the way it goes').toBe(false)
    expect(back.flip, 'facing left, the way it goes').toBe(true)
    expect(back.kx, 'smaller behind').toBeLessThan(front.kx)
    expect(back.dv, 'higher behind').toBeLessThan(front.dv)
    const l = SkySightsFigures.layout(SkySight.two(Figure.create('car'), 'around', Figure.create('cat'), 'around'), false,
      SkySightsFigures.makeLayout())
    const bu = l.hasB ? l.b.u : 0
    expect(l.a.u + l.travel / 2 - 1, 'halfway round it\'s at the cat').toBeLessThan(bu)
    expect(l.a.u + l.travel / 2 + 1).toBeGreaterThan(bu)
  })
})

// MARK: The words

/** `WordPick.letters(of:)` (the word without the sign's punctuation), as the Swift test keys the
 *  marks: written out here, the reading package's WordPick being another package's. */
const letters = (w: string) => Array.from(w).filter((c) => !SentenceSign.Tuning.marks.has(c)).join('')

/** Every word of every phrase (each word order), as read.
 *  NOTE: the Swift test adds the tree's last lines (`ClimbSentences.finals`), not ported yet. */
const everyWord: { word: string; in: string }[] = Phrases.all.flatMap((p) => p.variants)
  .flatMap((t) => t.split(' ').filter((w) => w !== '').map((word) => ({ word, in: t })))

describe('the words', () => {
  test('every word of the pool is marked', () => {
    for (const { word, in: text } of everyWord) {
      const key = letters(word).toLowerCase()
      expect(PhraseWords.marks.has(key), `${text}: "${key}" has no marks in PhraseWords`).toBe(true)
    }
  })
  test.todo('every word of the tree\'s last lines is marked (needs climbReading/climbSentences.finals)')

  test('every marked piece is a sound she can work out', () => {
    for (const [word, ways] of PhraseWords.marks) {
      if (GapRules.trickyWords.has(word)) expect(ways, `${word} is read on sight: nothing goes missing`).toEqual([])
      for (const way of ways) {
        const m = MarkedSentence.create(way)
        expect(m.words, `${way} spells ${word}`).toEqual([word])
        expect(m.pieces.length, `${way}: nothing marked`).toBeGreaterThan(0)
        for (const p of m.pieces) expect(GapRules.problemsIn(p, word, way), way).toEqual([])
      }
    }
  })

  test('every word\'s sounds and candidates', () => {
    expect(PhraseWords.sounds('Red').map((s) => s.text), 'both ways, in order').toEqual(['r', 'e', 'ed', 'd'])
    expect(PhraseWords.sounds('Sing,').map((s) => s.text), 'punctuation ignored').toEqual(['s', 'ing'])
    expect(PhraseWords.sounds('the'), 'read on sight').toEqual([])
    expect(PhraseWords.sounds('xylophone'), 'not in the pool').toEqual([])
    for (const { word, in: text } of everyWord) {
      for (const c of PhraseWords.candidates([word])) {
        expect(Array.from(word).slice(c.first, c.first + c.text.length).join(''), `${text}: ${word}`).toBe(c.text)
      }
    }
    // The grown-up's list: vowels, then the other letters, then the letter teams.
    const all = PhraseWords.allSounds
    expect(new Set(all).size).toBe(all.length)
    expect(all.slice(0, 5)).toEqual(['a', 'e', 'i', 'o', 'u'])
    const found = all.findIndex((s) => s.length > 1)
    const firstTeam = found < 0 ? all.length : found
    expect(all.slice(firstTeam).every((s) => s.length > 1)).toBe(true)
    expect(all.slice(0, firstTeam).every((s) => s.length === 1)).toBe(true)
    for (const team of all.filter((s) => s.length > 1)) {
      expect(PhonicsSettings.soundGroups.includes(team), `${team} is one of the sound groups`).toBe(true)
    }
    expect(PhonicsSettings.soundGroups.includes('er')).toBe(true)
    expect(PhonicsSettings.soundGroups.includes('ea')).toBe(true)
  })

  test('pieces with no sounds picked keep to the count', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = Rng.create(seed)
      for (const p of Phrases.all) {
        p.variants.forEach((variant, v) => {
          const words = Phrase.words(p, v)
          for (const count of [few, more, closed(2, 2)]) {
            const pieces = PhraseWords.pieces(words, count, null, rng)
            const name = `${variant} ${count.lowerBound}...${count.upperBound}`
            assertWellFormed(pieces, words, name)
            expect(pieces.length, name).toBeLessThanOrEqual(count.upperBound)
            expect(pieces.length, name).toBeGreaterThan(0)
            if (pieces.length < count.lowerBound) {
              // Fewer only when nothing else fits.
              for (const c of PhraseWords.candidates(words)) {
                if (contains(pieces, c)) continue
                expect(blocked(c, pieces), `${name}: ${c.text} of ${words[c.word]} could have gone too`).toBe(true)
              }
            }
          }
        })
      }
    }
    const rng = Rng.create(3)
    const ball = ['A', 'Big', 'Pink', 'Ball']
    for (let i = 0; i < 20; i++) expect(PhraseWords.pieces(ball, closed(2, 2), null, rng).length).toBe(2)
    expect(PhraseWords.pieces(['The', 'Sky'], closed(2, 4), null, rng), 'nothing to leave out').toEqual([])
  })

  test('pieces with sounds picked are only those, as many as the tray holds', () => {
    const rng = Rng.create(1)
    const owl = ['A', 'Pink', 'Flower', 'Spins', 'To', 'The', 'Owl']
    const ow = PhraseWords.pieces(owl, closed(2, 4), new Set(['ow']), rng)
    expect(ow).toEqual([{ word: 2, first: 2, text: 'ow' }, { word: 6, first: 0, text: 'Ow' }])
    expect(PhraseWords.pieces(owl, closed(2, 4), new Set(['qu']), rng), 'none of them here').toEqual([])
    // "ed" and its e and d overlap: never both.
    const red = PhraseWords.pieces(['Red'], closed(2, 4), new Set(['e', 'ed', 'd']), rng)
    expect(red, 'the longer of two that overlap').toEqual([{ word: 0, first: 1, text: 'ed' }])

    for (let seed = 1; seed <= 4; seed++) {
      const rng = Rng.create(seed)
      for (const sounds of [['i'], ['a', 'o'], ['sh', 'ch', 'th'], ['ee', 'oo', 'ow', 'ing'], [...PhraseWords.allSounds]]) {
        const set = new Set(sounds)
        for (const p of Phrases.all) {
          const words = Phrase.words(p, 0)
          const pieces = PhraseWords.pieces(words, closed(2, 2), set, rng)
          const name = `${p.variants[0]} ${[...set].sort().join(',')}`
          assertWellFormed(pieces, words, name)
          for (const piece of pieces) expect(set.has(piece.text.toLowerCase()), `${name}: ${piece.text}`).toBe(true)
          // Every piece with one of the sounds, as far as the tray holds (the count doesn't matter).
          for (const c of PhraseWords.candidates(words)) {
            if (!set.has(c.text.toLowerCase()) || contains(pieces, c)) continue
            expect(blocked(c, pieces, null), `${name}: ${c.text} of ${words[c.word]} left in`).toBe(true)
          }
        }
      }
    }
  })
})

/** Checks `pieces` against `words`: in reading order, spelt as the words have them, never two that
 *  overlap, never more letters than the tray holds. */
function assertWellFormed(pieces: readonly GapPiece[], words: readonly string[], name: string): void {
  const sorted = [...pieces].sort((a, b) => a.word - b.word || a.first - b.first)
  expect(pieces, `${name}: in reading order`).toEqual(sorted)
  expect(pieces.reduce((n, p) => n + p.text.length, 0), `${name}: no more letters than the tray holds`)
    .toBeLessThanOrEqual(GapSentence.Tuning.maxPieces)
  pieces.forEach((p, i) => {
    expect(Array.from(words[p.word]).slice(p.first, p.first + p.text.length).join(''), name).toBe(p.text)
    for (const q of pieces.slice(i + 1)) {
      if (q.word !== p.word) continue
      expect(q.first < p.first + p.text.length && p.first < q.first + q.text.length, `${name}: ${p.text} and ${q.text} overlap`)
        .toBe(false)
    }
  })
}

/** `p` couldn't be added to `chosen`: it overlaps one, it would overflow the tray, or its word
 *  already gives two. */
function blocked(p: GapPiece, chosen: readonly GapPiece[], perWord: number | null = 2): boolean {
  const lettersTaken = chosen.reduce((n, q) => n + q.text.length, 0)
  if (lettersTaken + p.text.length > GapSentence.Tuning.maxPieces) return true
  if (chosen.some((q) => q.word === p.word && q.first < p.first + p.text.length && p.first < q.first + q.text.length)) return true
  if (perWord !== null && chosen.filter((q) => q.word === p.word).length >= perWord) return true
  return false
}

function contains(pieces: readonly GapPiece[], c: GapPiece): boolean {
  return pieces.some((p) => p.word === c.word && p.first === c.first && p.text === c.text)
}

// MARK: Picking

const pick = (n: number, s: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange,
  pool?: readonly Phrase.Phrase[]) => (pool === undefined ? PhrasePool.pick(n, s, mode, gaps) : PhrasePool.pick(n, s, mode, gaps, pool))

describe('picking', () => {
  test('a pick is different phrases', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const settings = PhraseSettings.create(false, seed)
      const picks = pick(6, settings, 'wholeSentence', few)
      expect(picks.length).toBe(6)
      expect(new Set(picks.map((c) => c.phrase.id)).size, `seed ${seed}`).toBe(6)
      for (const c of picks) {
        expect(c.words).toEqual(Phrase.words(c.phrase, c.variant))
        expect(PhraseChoice.id(c)).toBe(Phrase.slug(PhraseChoice.text(c)))
        expect(SkySight.equals(PhraseChoice.sight(c), c.phrase.picture)).toBe(true)
        expect(PhraseChoice.hint(c)).toBe(c.phrase.hint)
        expect(sightsEqual(PhraseChoice.decoys(c), c.phrase.decoys.slice(0, 2))).toBe(true)
        expect(PhraseChoice.decoys(c, 1).length).toBe(1)
        assertWellFormed(c.pieces, c.words, PhraseChoice.text(c))
      }
      expect(settings.recent.slice(-6), 'remembered as read').toEqual(picks.map((c) => c.phrase.id))
    }
    // Many in a row: different ones while there are enough, then repeats.
    const three = Phrases.all.slice(0, 3)
    const picks = pick(5, PhraseSettings.create(false, 1), 'wholeSentence', few, three)
    expect(picks.length).toBe(5)
    expect(new Set(picks.slice(0, 3).map((c) => c.phrase.id))).toEqual(new Set(three.map((p) => p.id)))
  })

  test('every word order comes up', () => {
    const settings = PhraseSettings.create(false, 9)
    const phrase = phraseById('the-dancing-doll-on-top-the-box')
    const orders = new Set<number>()
    for (let i = 0; i < 60; i++) orders.add(PhrasePool.choice(phrase, settings, 'wholeSentence', few).variant)
    expect(orders).toEqual(new Set(phrase.variants.map((_, v) => v)))
  })

  test('phrases switched off never come up', () => {
    const settings = PhraseSettings.create(false, 4)
    for (const p of Phrases.toys) PhraseSettings.setUsed(settings, false, p.id)
    expect(PhraseSettings.isUsed(settings, Phrases.toys[0].id)).toBe(false)
    for (let i = 0; i < 30; i++) {
      for (const c of pick(5, settings, 'wholeSentence', few)) {
        expect(PhraseChoice.sight(c).kind.kind, `${c.phrase.id} is switched off`).not.toBe('toy')
      }
    }
    expect(PhrasePool.allows(Phrases.toys[0], settings, 'wholeSentence')).toBe(false)
    expect(PhrasePool.allows(Phrases.newOnes[0], settings, 'wholeSentence')).toBe(true)
  })

  test('only phrases in the difficulty range come up', () => {
    const settings = PhraseSettings.create(false, 2)
    PhraseSettings.setDifficulty(settings, 5, 6)
    for (let i = 0; i < 30; i++) {
      for (const c of pick(4, settings, 'wholeSentence', few)) {
        const d = PhraseSettings.difficulty(settings, c.phrase)
        expect(d >= 5 && d <= 6, `${c.phrase.id}: ${c.phrase.difficulty}`).toBe(true)
      }
    }
    // The grown-up's rating counts, not the pool's.
    const easy = phraseById('a-cow-on-a-box')
    expect(easy.difficulty).toBe(1)
    PhraseSettings.setDifficultyFor(settings, 9, easy)
    expect(PhraseSettings.difficulty(settings, easy)).toBe(9)
    PhraseSettings.setDifficulty(settings, 9, 9)
    expect(Phrases.all.some((p) => p.difficulty === 9), 'none of the pool\'s own is 9').toBe(false)
    const picks = pick(3, settings, 'wholeSentence', few)
    expect(picks.map((c) => c.phrase.id), 'the only one rated 9').toEqual([easy.id, easy.id, easy.id])
  })

  test('picked sounds choose the phrases only the fill-the-gaps way', () => {
    const settings = PhraseSettings.create(false, 6)
    PhraseSettings.setSounds(settings, new Set(['oo']))
    expect(PhraseSettings.soundIsOn(settings, 'oo')).toBe(true)
    expect(PhraseSettings.soundIsOn(settings, 'ee')).toBe(false)
    const whole = new Set<string>()
    for (let i = 0; i < 20; i++) {
      for (const c of pick(4, settings, 'fillGaps', more)) {
        expect(c.pieces.length, PhraseChoice.text(c)).toBeGreaterThan(0)
        expect(c.pieces.every((p) => p.text.toLowerCase() === 'oo'), `${PhraseChoice.text(c)}: ${c.pieces.map((p) => p.text)}`).toBe(true)
      }
      for (const c of pick(4, settings, 'wholeSentence', few)) whole.add(c.phrase.id)
    }
    const withOo = new Set(Phrases.all.filter((p) => p.variants.some((_, v) =>
      PhraseWords.candidates(Phrase.words(p, v)).some((c) => c.text.toLowerCase() === 'oo'))).map((p) => p.id))
    expect([...whole].every((id) => withOo.has(id)), 'the whole sentence\'s way, any phrase comes up').toBe(false)
    // A phrase with the sound in only one of its word orders is read in that one.
    const box = phraseById('a-box-that-spins')
    PhraseSettings.setSounds(settings, new Set(['ing']))
    expect(PhrasePool.allows(box, settings, 'fillGaps')).toBe(true)
    for (let i = 0; i < 10; i++) {
      const c = PhrasePool.choice(box, settings, 'fillGaps', more)
      expect(PhraseChoice.text(c)).toBe('A Spinning Box')
      expect(c.pieces.map((p) => p.text)).toEqual(['ing'])
    }
    PhraseSettings.setSounds(settings, new Set(['oo']))
    expect(PhrasePool.allows(box, settings, 'fillGaps')).toBe(false)
    expect(PhrasePool.allows(box, settings, 'wholeSentence')).toBe(true)
  })

  test('weights make a phrase come up more or less', () => {
    expect(PhraseSettings.odds(0)).toBe(1)
    expect(PhraseSettings.odds(3)).toBeCloseTo(2, 9)
    expect(PhraseSettings.odds(-3)).toBeCloseTo(0.5, 9)
    expect(Math.abs(PhraseSettings.odds(10) - 10.08)).toBeLessThanOrEqual(0.01)
    const liked = Phrases.all[10]
    const unliked = Phrases.all[20]
    const counts = new Map<string, number>()
    for (let seed = 1; seed <= 400; seed++) {
      const settings = PhraseSettings.create(false, seed)
      PhraseSettings.setWeight(settings, 10, liked.id)
      PhraseSettings.setWeight(settings, -10, unliked.id)
      const c = pick(1, settings, 'wholeSentence', few, [liked, unliked])
      counts.set(c[0].phrase.id, (counts.get(c[0].phrase.id) ?? 0) + 1)
    }
    const a = counts.get(liked.id) ?? 0
    const b = counts.get(unliked.id) ?? 0
    expect(a + b).toBe(400)
    expect(a, `+10 against −10: ${a} to ${b}`).toBeGreaterThan(20 * Math.max(b, 1))
    // Over the whole pool, one weighted +10 comes up far more often than one weighted −10.
    const settings = PhraseSettings.create(false, 11)
    PhraseSettings.setWeight(settings, 10, liked.id)
    PhraseSettings.setWeight(settings, -10, unliked.id)
    let often = 0
    let rarely = 0
    for (let i = 0; i < 600; i++) {
      const c = PhrasePool.pickOne(settings, 'wholeSentence', few)
      if (c?.phrase.id === liked.id) often += 1
      if (c?.phrase.id === unliked.id) rarely += 1
    }
    expect(often, `${often} to ${rarely}`).toBeGreaterThan(5 * Math.max(rarely, 1))
  })

  test('lately read phrases are avoided', () => {
    const settings = PhraseSettings.create(false, 8)
    const first = pick(5, settings, 'wholeSentence', few)
    expect(settings.recent).toEqual(first.map((c) => c.phrase.id))
    let again = 0
    for (let i = 0; i < 20; i++) {
      const next = PhrasePool.pickOne(settings, 'wholeSentence', few, new Set(first.map((c) => c.phrase.id)))
      if (next !== null && first.some((c) => c.phrase.id === next.phrase.id)) again += 1
    }
    expect(again, 'avoided while there are others').toBe(0)
    expect(settings.recent.length).toBeLessThanOrEqual(PhraseSettings.remember)
    for (let i = 0; i < 10; i++) pick(5, settings, 'wholeSentence', few)
    expect(settings.recent.length, 'only the latest are remembered').toBe(PhraseSettings.remember)
  })

  test('when nothing qualifies the rules loosen', () => {
    // Every phrase off: any phrase.
    const off = PhraseSettings.create(false, 1)
    for (const p of Phrases.all) PhraseSettings.setUsed(off, false, p.id)
    expect(pick(3, off, 'fillGaps', more).length).toBe(3)
    expect(PhrasePool.pickOne(off, 'wholeSentence', few)).not.toBeNull()

    // No phrase in the range: the range goes, the on/off stays.
    const range = PhraseSettings.create(false, 2)
    PhraseSettings.setDifficulty(range, 10, 10)
    for (const p of Phrases.toys) PhraseSettings.setUsed(range, false, p.id)
    const loose = pick(4, range, 'wholeSentence', few)
    expect(loose.length).toBe(4)
    for (const c of loose) expect(PhraseChoice.sight(c).kind.kind, `${c.phrase.id} is still off`).not.toBe('toy')

    // No phrase with the sounds: the sounds go, the range stays; the gaps are the usual ones.
    const sounds = PhraseSettings.create(false, 3)
    PhraseSettings.setSounds(sounds, new Set(['xyz']))
    PhraseSettings.setDifficulty(sounds, 2, 2)
    const picks = pick(3, sounds, 'fillGaps', more)
    expect(picks.length).toBe(3)
    for (const c of picks) {
      expect(c.phrase.difficulty, c.phrase.id).toBe(2)
      expect(c.pieces.length, `${PhraseChoice.text(c)}: something still goes missing`).toBeGreaterThan(0)
    }
    expect(PhrasePool.eligible([], sounds, 'fillGaps').length).toBe(0)
  })

  test('refresh swaps a phrase switched off and repicks the gaps otherwise', () => {
    const settings = PhraseSettings.create(false, 5)
    const picks = pick(4, settings, 'fillGaps', more)
    const others = new Set(picks.map((c) => c.phrase.id))
    // Still allowed: the same phrase in the same word order.
    const same = PhrasePool.refresh(picks[0], settings, 'fillGaps', more, others)
    expect(same.phrase.id).toBe(picks[0].phrase.id)
    expect(PhraseChoice.text(same)).toBe(PhraseChoice.text(picks[0]))
    // Switched off since: another, not one of the others.
    PhraseSettings.setUsed(settings, false, picks[0].phrase.id)
    for (let i = 0; i < 10; i++) {
      const swapped = PhrasePool.refresh(picks[0], settings, 'fillGaps', more, others)
      expect(swapped.phrase.id).not.toBe(picks[0].phrase.id)
      expect(others.has(swapped.phrase.id)).toBe(false)
    }
    // Out of the range since: another too.
    PhraseSettings.setUsed(settings, true, picks[0].phrase.id)
    const d = PhraseSettings.difficulty(settings, picks[0].phrase)
    PhraseSettings.setDifficulty(settings, d === 10 ? 1 : d + 1, 10)
    expect(PhrasePool.refresh(picks[0], settings, 'wholeSentence', few).phrase.id).not.toBe(picks[0].phrase.id)
    // The sounds picked since: its gaps are those (in a word order with them).
    const all = PhraseSettings.create(false, 6)
    const box = PhrasePool.choiceForId('a-box-that-spins', all)!
    PhraseSettings.setSounds(all, new Set(['ing', 'i']))
    const refreshed = PhrasePool.refresh(box, all, 'fillGaps', more)
    expect(refreshed.phrase.id).toBe(box.phrase.id)
    expect(refreshed.pieces.every((p) => ['ing', 'i'].includes(p.text.toLowerCase())), JSON.stringify(refreshed.pieces)).toBe(true)
    const repicked = PhrasePool.repick(box, all, more)
    expect(PhraseChoice.text(repicked), 'the same word order').toBe(PhraseChoice.text(box))
    expect(repicked.pieces.map((p) => p.text), 'the i of Spins').toEqual(['i'])
  })

  test('choice for an id', () => {
    const settings = PhraseSettings.create(false, 1)
    const c = PhrasePool.choiceForId('a-hat-on-a-pig', settings)
    expect(c?.phrase.id).toBe('a-pig-with-a-hat')
    expect(c?.variant).toBe(1)
    expect(c?.words).toEqual(['A', 'Hat', 'On', 'A', 'Pig'])
    expect(c === null ? null : PhraseChoice.id(c)).toBe('a-hat-on-a-pig')
    expect(PhrasePool.choiceForId('fly-up-and-get-the-wings', settings), 'not in the pool').toBeNull()
  })

  test.todo('the sentence options are every word order and the last lines (needs hud/sentenceOption and climbReading/climbSentences.finals)')
})

// MARK: The grown-up's settings

describe('the grown-up\'s settings', () => {
  beforeEach(() => {
    for (const key of Object.values(PhraseSettings.Key)) Prefs.remove(key)
  })

  test('settings are kept and come back', () => {
    const duck = phraseById('a-duck-in-a-tub')
    const a = PhraseSettings.create(true, 1)
    PhraseSettings.setWeight(a, 7, 'a-big-pink-ball')
    PhraseSettings.setWeight(a, -4, 'a-cow-on-a-box')
    PhraseSettings.setDifficultyFor(a, 8, duck)
    PhraseSettings.setUsed(a, false, 'a-fox-in-a-box')
    PhraseSettings.setDifficulty(a, 3, 6)
    PhraseSettings.setSound(a, 'ee', false)
    PhraseSettings.setSound(a, 'oo', false)

    const b = PhraseSettings.create(true)
    expect(PhraseSettings.weight(b, 'a-big-pink-ball')).toBe(7)
    expect(PhraseSettings.weight(b, 'a-cow-on-a-box')).toBe(-4)
    expect(PhraseSettings.weight(b, 'a-red-flower')).toBe(0)
    expect(PhraseSettings.difficulty(b, duck)).toBe(8)
    expect(PhraseSettings.entry(b, duck.id).difficulty).toBe(8)
    expect(PhraseSettings.isUsed(b, 'a-fox-in-a-box')).toBe(false)
    expect(PhraseSettings.isUsed(b, 'a-duck-in-a-tub')).toBe(true)
    expect(b.difficultyFrom).toBe(3)
    expect(b.difficultyTo).toBe(6)
    expect(b.sounds).toEqual(new Set(PhraseWords.allSounds.filter((s) => s !== 'ee' && s !== 'oo')))
    expect(b.entries).toEqual(a.entries)

    // Back to the pool's own: nothing kept for them.
    PhraseSettings.setDifficultyFor(b, duck.difficulty, duck)
    PhraseSettings.setWeight(b, 0, 'a-big-pink-ball')
    PhraseSettings.setUsed(b, true, 'a-fox-in-a-box')
    expect(new Set(b.entries.keys())).toEqual(new Set(['a-cow-on-a-box']))
    PhraseSettings.setSound(b, 'ee', true)
    PhraseSettings.setSound(b, 'oo', true)
    expect(b.sounds, 'every sound on: no pick').toBeNull()
    const c = PhraseSettings.create(true)
    expect(new Set(c.entries.keys())).toEqual(new Set(['a-cow-on-a-box']))
    expect(c.sounds).toBeNull()
    PhraseSettings.resetPhrases(c)
    expect(PhraseSettings.create(true).entries.size).toBe(0)
    expect(PhraseSettings.create(true).difficultyFrom, 'the range stays').toBe(3)

    // Without a store nothing is kept.
    const loose = PhraseSettings.create()
    PhraseSettings.setWeight(loose, 3, 'a-big-pink-ball')
    expect(PhraseSettings.weight(PhraseSettings.create(), 'a-big-pink-ball')).toBe(0)
  })

  test('kept as the iOS keys hold them (entries as JSON with no difficulty for none; the sounds sorted)', () => {
    const s = PhraseSettings.create(true, 1)
    PhraseSettings.setWeight(s, 2, 'a-big-pink-ball')
    PhraseSettings.setDifficultyFor(s, 5, phraseById('a-duck-in-a-tub'))
    PhraseSettings.setSounds(s, new Set(['th', 'a', 'sh']))
    PhraseSettings.setDifficulty(s, 2, 9)
    expect(Prefs.json(PhraseSettings.Key.entries)).toEqual({
      'a-big-pink-ball': { weight: 2, used: true }, 'a-duck-in-a-tub': { weight: 0, difficulty: 5, used: true },
    })
    expect(Prefs.json(PhraseSettings.Key.sounds)).toEqual(['a', 'sh', 'th'])
    expect([Prefs.number(PhraseSettings.Key.from), Prefs.number(PhraseSettings.Key.to)]).toEqual([2, 9])
    PhraseSettings.setSounds(s, null)
    expect(Prefs.string(PhraseSettings.Key.sounds), 'no pick: the key goes').toBeNull()
    // A kept entry that doesn't decode: none of them is read (Swift's `try? JSONDecoder().decode`).
    Prefs.setJson(PhraseSettings.Key.entries, { 'a-big-pink-ball': { weight: 2, used: true }, 'a-cow-on-a-box': { weight: 'x' } })
    expect(PhraseSettings.create(true).entries.size).toBe(0)
    Prefs.setString(PhraseSettings.Key.entries, '{not json')
    expect(PhraseSettings.create(true).entries.size).toBe(0)
  })

  test('kept under the iOS UserDefaults keys', () => {
    expect(PhraseSettings.Key).toEqual({
      entries: 'pool.entries', from: 'pool.difficultyFrom', to: 'pool.difficultyTo', sounds: 'pool.sounds',
    })
    const s = PhraseSettings.create(true, 1)
    PhraseSettings.setWeight(s, 3, 'a-big-pink-ball')
    PhraseSettings.setDifficulty(s, 4, 7)
    PhraseSettings.setSound(s, 'ee', false)
    expect(Prefs.json('pool.entries')).toEqual({ 'a-big-pink-ball': { weight: 3, used: true } })
    expect([Prefs.number('pool.difficultyFrom'), Prefs.number('pool.difficultyTo')]).toEqual([4, 7])
    expect((Prefs.json('pool.sounds') as string[]).includes('ee')).toBe(false)
  })

  test('weights and difficulties stay in their ranges', () => {
    const s = PhraseSettings.create(false, 1)
    PhraseSettings.setWeight(s, 50, 'a-big-pink-ball')
    expect(PhraseSettings.weight(s, 'a-big-pink-ball')).toBe(10)
    PhraseSettings.setWeight(s, -50, 'a-big-pink-ball')
    expect(PhraseSettings.weight(s, 'a-big-pink-ball')).toBe(-10)
    const ball = Phrases.all[0]
    PhraseSettings.setDifficultyFor(s, 42, ball)
    expect(PhraseSettings.difficulty(s, ball)).toBe(10)
    PhraseSettings.setDifficultyFor(s, -3, ball)
    expect(PhraseSettings.difficulty(s, ball)).toBe(1)
  })

  test('the difficulty range keeps from below to', () => {
    const s = PhraseSettings.create(false, 1)
    expect(s.difficultyFrom).toBe(1)
    expect(s.difficultyTo).toBe(10)
    PhraseSettings.setDifficulty(s, null, 5)
    PhraseSettings.setDifficulty(s, 7)
    expect([s.difficultyFrom, s.difficultyTo], 'from passing to takes it along').toEqual([7, 7])
    PhraseSettings.setDifficulty(s, null, 2)
    expect([s.difficultyFrom, s.difficultyTo], 'and the other way').toEqual([2, 2])
    PhraseSettings.setDifficulty(s, 8, 3)
    expect([s.difficultyFrom, s.difficultyTo], 'crossed: from wins').toEqual([8, 8])
    PhraseSettings.setDifficulty(s, -4, 40)
    expect([s.difficultyFrom, s.difficultyTo], 'held to 1…10').toEqual([1, 10])
    for (const [f, t] of [[3, 9], [9, 3], [10, 1], [5, 5]]) {
      PhraseSettings.setDifficulty(s, f, t)
      expect(s.difficultyFrom, `${f}…${t}`).toBeLessThanOrEqual(s.difficultyTo)
    }
  })

  test.todo('the phrase table and the sounds list close each other (needs hud/hudModel)')
})
