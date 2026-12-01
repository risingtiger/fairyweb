// The pool against the real Swift: golden.json is written by swift-golden/generate.ts, which
// compiles Phrases.swift, PhraseWords.swift, PhrasePool.swift, Picture.swift, Sentences.swift,
// MarkedSentence.swift and SkySights(+Figures).swift and runs the same scenarios as below.
import { describe, expect, test } from 'bun:test'
import { closed } from '../../../src/engine/core/closedRange'
import type * as ClosedRange from '../../../src/engine/core/closedRange'
import type { Vec2 } from '../../../src/engine/core/math'
import * as Rng from '../../../src/engine/core/rng'
import type * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import type * as Figure from '../../../src/game/pool/figure'
import * as Picture from '../../../src/game/pool/picture'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as PhraseWords from '../../../src/game/pool/phraseWords'
import * as SkySight from '../../../src/game/pool/skySight'
import * as SkySights from '../../../src/game/pool/skySights'
import * as SkySightsFigures from '../../../src/game/pool/skySightsFigures'
import * as GapRules from '../../../src/game/reading/gapRules'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as Sentences from '../../../src/game/reading/sentences'
import * as ThingLook from '../../../src/game/reading/thingLook'

type Golden = {
  tables: Record<string, number>
  phrases: { id: string; variants: string[]; difficulty: number; hint: string; picture: string; decoys: string[];
    differences: number[] }[]
  crossDifferences: number[]
  sentences: { name: string; target: string; decoy: string; flags: string[]; describe: string; nearMissesNamed: string[];
    nearMissesUnnamed: string[] }[]
  marks: Record<string, string[]>
  sounds: Record<string, string[]>
  allSounds: string[]
  candidates: Record<string, string>
  pieces: Record<string, string[]>
  soundSets: string[][]
  soundPieces: Record<string, string[]>
  marked: { in: string; words: string[]; pieces: string; text: string; letters: string; runs: string[][];
    problems: string[]; problems3: string[] }[]
  alwaysOneSound: string[]
  trickyWords: string[]
  trickyWordsSource: string[]
  picks: Record<string, string[]>
  shapes: { layout: number[]; stackedLayout: number[]; extent: number[]; hang: number[]; stackedHang: number[] }[]
  things: Record<string, number[]>
  times: number[]
  poses: Record<string, number[][]>
  motionFunctions: number[][]
}
const golden = (await Bun.file(`${import.meta.dir}/golden.json`).json()) as Golden

/** The Swift iOS baseline pool (the 119 phrases golden.json was generated from). */
const swiftPhrases: readonly Phrase.Phrase[] = [
  ...Phrases.toys, ...Phrases.perches, ...Phrases.sights, ...Phrases.newOnes, ...Phrases.newerOnes, ...Phrases.newestOnes,
]

const piece = (p: MarkedSentence.GapPiece) => `${p.word}:${p.first}:${p.text}`
const pieces = (ps: readonly MarkedSentence.GapPiece[]) => ps.map(piece).join(' ')
const choiceCode = (c: PhraseChoice.PhraseChoice) => `${c.phrase.id}|${c.variant}|${pieces(c.pieces)}`

/** `sightCode` in main.swift, line for line. */
function sightCode(s: SkySight.SkySight): string {
  const figure = (f: Figure.Figure) => `${f.thing},${f.tint ?? '-'},${f.size}`
  const k = s.kind
  let kind: string
  switch (k.kind) {
    case 'seated': kind = `seated ${k.critter},${k.seat}`; break
    case 'toy': {
      const l = k.look
      const flags = [l.big, l.high, l.sparkles, l.dots, l.hat, l.grin, l.tooth, l.chick, l.dish, l.bench].map((f) => (f ? '1' : '0'))
      kind = `toy ${l.shape},${l.color},${l.move},${flags.join('')}`
      break
    }
    case 'one': kind = `one ${figure(k.figure)}`; break
    case 'two': kind = `two ${figure(k.first)} ${k.relation} ${figure(k.second)}`; break
    default: kind = k.kind
  }
  const t = s.tint
  const tint = t === null ? '-' : [t.r, t.g, t.b, t.a].map((x) => Math.fround(x).toFixed(4)).join(',')
  return `${kind} / ${tint} / ${s.partner ? 1 : 0} / ${s.move}`
}

function near(a: readonly number[], b: readonly number[], what: string): void {
  expect(a.length, what).toBe(b.length)
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 1e-4 * Math.max(1, Math.abs(b[i]))) expect(`${what}[${i}] = ${a[i]}`).toBe(`${what}[${i}] = ${b[i]}`)
  }
}

describe('the phrases match the Swift', () => {
  test('every table, every phrase: id, word orders, difficulty, hint, picture and near misses', () => {
    expect({ toys: Phrases.toys.length, perches: Phrases.perches.length, sights: Phrases.sights.length,
      newOnes: Phrases.newOnes.length, newerOnes: Phrases.newerOnes.length, newestOnes: Phrases.newestOnes.length })
      .toEqual(golden.tables as never)
    expect(swiftPhrases.length).toBe(golden.phrases.length)
    swiftPhrases.forEach((p, i) => {
      const g = golden.phrases[i]
      expect({ id: p.id, variants: p.variants, difficulty: p.difficulty, hint: p.hint, picture: sightCode(p.picture),
        decoys: p.decoys.map(sightCode), differences: p.decoys.map((d) => SkySight.differences(d, p.picture)) }).toEqual(g)
    })
  })

  test('pictures against other pictures', () => {
    const all = swiftPhrases
    expect(all.map((p, i) => SkySight.differences(p.picture, all[(i + 1) % all.length].picture))).toEqual(golden.crossDifferences)
  })

  test('the toys: names, the spec table texts, hints and near misses either way', () => {
    Phrases.toys.forEach((p, i) => {
      if (p.picture.kind.kind !== 'toy') throw new Error(`${p.id} is not a toy`)
      const l = p.picture.kind.look
      expect({ name: ThingLook.name(l), target: ThingLook.targetText(l), decoy: ThingLook.decoyText(l), flags: ThingLook.flagWords(l),
        describe: Sentences.describe(l), nearMissesNamed: Sentences.nearMisses(l, true).map(ThingLook.decoyText),
        nearMissesUnnamed: Sentences.nearMisses(l, false).map(ThingLook.decoyText) }).toEqual(golden.sentences[i])
    })
  })
})

describe('the words match the Swift', () => {
  test('every word and its marked ways', () => {
    const swiftMarks = Object.fromEntries(
      Object.keys(golden.marks).filter((w) => PhraseWords.marks.has(w)).map((w) => [w, [...(PhraseWords.marks.get(w) ?? [])]]),
    )
    expect(swiftMarks).toEqual(golden.marks)
  })

  test('each word\'s sounds, the grown-up\'s list, every word order\'s candidates', () => {
    for (const [w, sounds] of Object.entries(golden.sounds)) {
      expect(PhraseWords.sounds(w).map((s) => `${s.first}:${s.text}`), w).toEqual(sounds)
    }
    expect([...PhraseWords.allSounds]).toEqual(golden.allSounds)
    for (const p of swiftPhrases) {
      p.variants.forEach((v, n) => expect(pieces(PhraseWords.candidates(Phrase.words(p, n))), v).toEqual(golden.candidates[v]))
    }
  })

  test('the pieces picked with no sounds, seed by seed (the same throws of the dice)', () => {
    for (const [seed, list] of Object.entries(golden.pieces)) {
      const rng = Rng.create(Number(seed))
      const ours: string[] = []
      for (const p of swiftPhrases) {
        p.variants.forEach((_, v) => {
          for (const count of [PhrasePool.fewGaps, PhrasePool.moreGaps, closed(2, 2)]) {
            ours.push(pieces(PhraseWords.pieces(Phrase.words(p, v), count, null, rng)))
          }
        })
      }
      expect(ours).toEqual(list)
    }
  })

  test('the pieces picked with sounds, seed by seed', () => {
    for (const [seed, list] of Object.entries(golden.soundPieces)) {
      const rng = Rng.create(Number(seed))
      const ours: string[] = []
      for (const set of golden.soundSets) {
        for (const p of swiftPhrases) {
          p.variants.forEach((_, v) => ours.push(pieces(PhraseWords.pieces(Phrase.words(p, v), closed(2, 2), new Set(set), rng))))
        }
      }
      expect(ours).toEqual(list)
    }
  })

  test('marked sentences parse, split and break the gap rules as in Swift (every word\'s marks and more)', () => {
    for (const g of golden.marked) {
      const m = MarkedSentence.create(g.in)
      expect({ in: g.in, words: [...m.words], pieces: pieces(m.pieces), text: MarkedSentence.text(m),
        letters: pieces(MarkedSentence.piecesGrouped(m, false)),
        runs: MarkedSentence.runs(m).map((r) => [r.text, r.missing ? '1' : '0']),
        problems: GapRules.problems(m), problems3: GapRules.problems(m, 3) }).toEqual(g)
    }
    expect(GapRules.alwaysOneSound()).toEqual(golden.alwaysOneSound)
  })

  test('the words read on sight: all 22, in the order MarkedSentence.swift lists them', () => {
    expect([...GapRules.trickyWords]).toEqual(golden.trickyWordsSource)
    expect([...GapRules.trickyWords].sort()).toEqual(golden.trickyWords)
    expect(GapRules.trickyWords.size).toBe(22)
  })
})

describe('the picking matches the Swift', () => {
  /** main.swift's scenarios, in its order. */
  function scenarios(): Record<string, string[]> {
    const picks: Record<string, string[]> = {}
    const few = PhrasePool.fewGaps
    const more = PhrasePool.moreGaps
    const record = (name: string, s: PhraseSettings.PhraseSettings, cs: readonly (PhraseChoice.PhraseChoice | null)[]) => {
      picks[name] = [...(picks[name] ?? []), ...cs.map((c) => (c === null ? 'none' : choiceCode(c)))]
      picks[`${name} recent`] = [...s.recent]
    }
    const pick = (n: number, s: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange) =>
      PhrasePool.pick(n, s, mode, gaps, swiftPhrases)
    const pickOne = (s: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange,
      avoiding: ReadonlySet<string> = new Set()) => PhrasePool.pickOne(s, mode, gaps, avoiding, swiftPhrases)
    const refresh = (c: PhraseChoice.PhraseChoice, s: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode,
      gaps: ClosedRange.ClosedRange, avoiding: ReadonlySet<string> = new Set()) =>
      PhrasePool.refresh(c, s, mode, gaps, avoiding, swiftPhrases)
    for (let seed = 1; seed <= 12; seed++) {
      const s = PhraseSettings.create(false, seed)
      record(`seed ${seed}`, s, pick(6, s, 'wholeSentence', few))
      record(`seed ${seed}`, s, pick(5, s, 'fillGaps', more))
    }
    {
      const s = PhraseSettings.create(false, 6)
      PhraseSettings.setSounds(s, new Set(['oo']))
      for (let i = 0; i < 5; i++) record('oo', s, pick(4, s, 'fillGaps', more))
      for (let i = 0; i < 2; i++) record('oo', s, pick(4, s, 'wholeSentence', few))
    }
    {
      const s = PhraseSettings.create(false, 7)
      PhraseSettings.setSounds(s, new Set(['sh', 'ch', 'th', 'ing']))
      for (let i = 0; i < 3; i++) record('digraphs', s, pick(5, s, 'fillGaps', more))
      for (let i = 0; i < 2; i++) record('digraphs', s, pick(5, s, 'wholeSentence', few))
    }
    {
      const s = PhraseSettings.create(false, 11)
      PhraseSettings.setWeight(s, 10, swiftPhrases[10].id)
      PhraseSettings.setWeight(s, -10, swiftPhrases[20].id)
      PhraseSettings.setWeight(s, 4, swiftPhrases[30].id)
      for (let i = 0; i < 40; i++) record('weights', s, [pickOne(s, 'wholeSentence', few)])
    }
    {
      const s = PhraseSettings.create(false, 2)
      PhraseSettings.setDifficulty(s, 5, 6)
      PhraseSettings.setDifficultyFor(s, 9, Phrases.phrase('a-cow-on-a-box')!)
      for (let i = 0; i < 10; i++) record('range', s, pick(4, s, 'wholeSentence', few))
      PhraseSettings.setDifficulty(s, 9, 9)
      record('range', s, pick(3, s, 'wholeSentence', few))
    }
    {
      const s = PhraseSettings.create(false, 4)
      for (const p of Phrases.toys) PhraseSettings.setUsed(s, false, p.id)
      for (let i = 0; i < 10; i++) record('toys off', s, pick(5, s, 'wholeSentence', few))
    }
    {
      const off = PhraseSettings.create(false, 1)
      for (const p of swiftPhrases) PhraseSettings.setUsed(off, false, p.id)
      record('all off', off, pick(3, off, 'fillGaps', more))
      record('all off', off, [pickOne(off, 'wholeSentence', few)])
      const range = PhraseSettings.create(false, 2)
      PhraseSettings.setDifficulty(range, 10, 10)
      for (const p of Phrases.toys) PhraseSettings.setUsed(range, false, p.id)
      record('no range', range, pick(4, range, 'wholeSentence', few))
      const sounds = PhraseSettings.create(false, 3)
      PhraseSettings.setSounds(sounds, new Set(['xyz']))
      PhraseSettings.setDifficulty(sounds, 2, 2)
      record('no sounds', sounds, pick(3, sounds, 'fillGaps', more))
    }
    {
      const s = PhraseSettings.create(false, 5)
      const first = pick(4, s, 'fillGaps', more)
      record('refresh', s, first)
      const others = new Set(first.map((c) => c.phrase.id))
      record('refresh', s, [refresh(first[0], s, 'fillGaps', more, others)])
      PhraseSettings.setUsed(s, false, first[0].phrase.id)
      for (let i = 0; i < 5; i++) record('refresh', s, [refresh(first[0], s, 'fillGaps', more, others)])
      PhraseSettings.setUsed(s, true, first[0].phrase.id)
      const d = PhraseSettings.difficulty(s, first[0].phrase)
      PhraseSettings.setDifficulty(s, d === 10 ? 1 : d + 1, 10)
      record('refresh', s, [refresh(first[0], s, 'wholeSentence', few)])
      const all = PhraseSettings.create(false, 6)
      const box = PhrasePool.choiceForId('a-box-that-spins', all)!
      record('refresh box', all, [box])
      PhraseSettings.setSounds(all, new Set(['ing', 'i']))
      record('refresh box', all, [refresh(box, all, 'fillGaps', more)])
      record('refresh box', all, [PhrasePool.repick(box, all, more)])
      PhraseSettings.setSounds(all, new Set(['oo']))
      record('refresh box', all, [refresh(box, all, 'fillGaps', more)])
    }
    {
      const s = PhraseSettings.create(false, 1)
      picks.choiceForId = ['a-hat-on-a-pig', 'a-spinning-box', 'fly-up-and-get-the-wings', 'sing-bird-sing', 'can-the-bird-sing']
        .map((id) => { const c = PhrasePool.choiceForId(id, s); return c === null ? 'none' : choiceCode(c) })
    }
    {
      const s = PhraseSettings.create(false, 8)
      const first = pick(5, s, 'wholeSentence', few)
      record('avoiding', s, first)
      for (let i = 0; i < 20; i++) {
        record('avoiding', s, [pickOne(s, 'wholeSentence', few, new Set(first.map((c) => c.phrase.id)))])
      }
      for (let i = 0; i < 10; i++) record('avoiding', s, pick(5, s, 'wholeSentence', few))
    }
    {
      const s = PhraseSettings.create(false, 9)
      const phrase = Phrases.phrase('the-dancing-doll-on-top-the-box')!
      record('orders', s, Array.from({ length: 30 }, () => PhrasePool.choice(phrase, s, 'wholeSentence', few)))
    }
    return picks
  }

  test('seeded picks, weights, ranges, switched off, loosened rules, refreshes, ids: choice for choice', () => {
    const ours = scenarios()
    expect(Object.keys(ours).sort()).toEqual(Object.keys(golden.picks).sort())
    for (const [name, list] of Object.entries(golden.picks)) expect(ours[name], name).toEqual(list)
  })

  test.todo('sentenceOptions as in Swift (needs hud/sentenceOption and climbReading/climbSentences.finals)')
})

describe('the pictures\' layout and moves match the Swift', () => {
  test('every picture and near miss: layout (and stacked), extent, hang (and stacked)', () => {
    const l = SkySightsFigures.makeLayout()
    const e: Vec2 = { x: 0, y: 0 }
    const h = SkySights.makeHang()
    const code = (x: SkySightsFigures.Layout) => [x.a.u, x.a.v, x.a.k, x.hasB ? 1 : 0, x.hasB ? x.b.u : 0, x.hasB ? x.b.v : 0,
      x.hasB ? x.b.k : 1, x.bFirst ? 1 : 0, x.travel, x.clear, x.width, x.top, x.hold]
    let i = 0
    for (const p of swiftPhrases) {
      for (const sight of [p.picture, ...p.decoys]) {
        const g = golden.shapes[i++]
        const what = `${p.id} ${sightCode(sight)}`
        near(code(SkySightsFigures.layout(sight, false, l)), g.layout, `${what} layout`)
        near(code(SkySightsFigures.layout(sight, true, l)), g.stackedLayout, `${what} stacked layout`)
        const x = SkySightsFigures.extent(sight, e)
        near([x.x, x.y], g.extent, `${what} extent`)
        const a = SkySights.hang(sight, false, h)
        near([a.top, a.hold], g.hang, `${what} hang`)
        const b = SkySights.hang(sight, true, h)
        near([b.top, b.hold], g.stackedHang, `${what} stacked hang`)
      }
    }
    expect(i).toBe(golden.shapes.length)
  })

  test('every thing\'s size, top, sink and turning to face its partner', () => {
    const v: Vec2 = { x: 0, y: 0 }
    const swiftThings = Picture.allThings.filter((t) => Object.prototype.hasOwnProperty.call(golden.things, t))
    expect(swiftThings.length).toBe(Object.keys(golden.things).length)
    for (const t of swiftThings) {
      const s = SkySightsFigures.size(t, v)
      expect([s.x, s.y, SkySightsFigures.top(t), SkySightsFigures.sink(t), SkySightsFigures.facesPartner(t) ? 1 : 0], t)
        .toEqual(golden.things[t])
    }
  })

  test('every move\'s pose over time, and the moves\' clocks', () => {
    const p = SkySightsFigures.makePose()
    expect(Picture.allMotions.length).toBe(Object.keys(golden.poses).length)
    for (const m of Picture.allMotions) {
      let k = 0
      for (const t of golden.times) {
        for (const [h, travel, clear] of [[100, 0, 0], [150, 200, 80], [220, 140, 10]]) {
          const q = SkySightsFigures.pose(m, Math.fround(t), h, travel, clear, p)
          near([q.du, q.dv, q.turn, q.pivot, q.kx, q.ky, q.flip ? 1 : 0], golden.poses[m][k++], `${m} t=${t} h=${h}`)
        }
      }
    }
    golden.times.forEach((t, i) => {
      const x = Math.fround(t)
      near([SkySightsFigures.zoomOffset(x), SkySightsFigures.zoomHeading(x), SkySightsFigures.aroundBehind(x) ? 1 : 0,
        SkySightsFigures.inAir(x) ? 1 : 0, SkySightsFigures.stompRaised(x) ? 1 : 0, SkySightsFigures.stompHit(x)],
      golden.motionFunctions[i], `t=${t}`)
    })
  })
})
