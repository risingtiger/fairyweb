// Port of FairyWingsTests/SentencesTests.swift: Level 1's 48 toy phrases of the reading pool
// (`Phrases.toys`, first word orders) against spec 7.1's computed table, word for word (with the moon,
// the fish, zooming and the tooth, chick, dish and bench added to its rules).
import { describe, expect, test } from 'bun:test'
import * as Phrase from '../../../src/game/pool/phrase'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import type * as SkySight from '../../../src/game/pool/skySight'
import * as ThingColor from '../../../src/game/reading/thingColor'
import * as ThingLook from '../../../src/game/reading/thingLook'

/** Spec 7.1's table: phrase (first word order), target, decoys (in order). */
const table: [string, string, string[]][] = [
  ['A Big Pink Ball', 'big pink ball',
    ['big pink box', 'big pink star', 'big pink moon', 'big pink fish', 'big blue ball', 'big yellow ball',
      'pink ball']],
  ['A Red Box With Dots', 'red box, dots',
    ['red ball (dots)', 'red star (dots)', 'red moon (dots)', 'red fish (dots)', 'green box (dots)',
      'purple box (dots)', 'red box']],
  ['A Box That Spins', 'green box, spinning',
    ['orange ball (spinning)', 'blue star (spinning)', 'purple moon (spinning)', 'red fish (spinning)',
      'yellow box', 'pink box (hopping)', 'green box (zooming)']],
  ['A Ball With A Hat', 'blue ball, hat',
    ['purple box (hat)', 'red star (hat)', 'yellow moon (hat)', 'pink fish (hat)', 'green ball']],
  ['I Am A Star That Hops', 'yellow star, hopping',
    ['pink ball (hopping)', 'green box (hopping)', 'orange moon (hopping)', 'blue fish (hopping)', 'purple star',
      'red star (spinning)', 'yellow star (zooming)']],
  ['A Box With A Grin', 'yellow box, grin',
    ['pink ball (grin)', 'green star (grin)', 'orange moon (grin)', 'blue fish (grin)', 'purple box']],
  ['A Red Star That Spins', 'red star, spinning',
    ['red ball (spinning)', 'red box (spinning)', 'red moon (spinning)', 'red fish (spinning)',
      'green star (spinning)', 'purple star (spinning)', 'red star', 'red star (hopping)', 'red star (zooming)']],
  ['A Green Ball With Dots', 'green ball, dots',
    ['green box (dots)', 'green star (dots)', 'green moon (dots)', 'green fish (dots)', 'purple ball (dots)',
      'pink ball (dots)', 'green ball']],
  ['A Ball Up In The Sky', 'orange ball, high',
    ['blue box (high)', 'purple star (high)', 'red moon (high)', 'yellow fish (high)', 'pink ball']],
  ['I Am A Big Red Star', 'big red star',
    ['big red ball', 'big red box', 'big red moon', 'big red fish', 'big green star', 'big purple star',
      'red star']],
  ['A Big Box With A Hat', 'big purple box, hat',
    ['big red ball (hat)', 'big yellow star (hat)', 'big pink moon (hat)', 'big green fish (hat)',
      'orange box (hat)', 'big blue box']],
  ['A Pink Star With A Hat', 'pink star, hat',
    ['pink ball (hat)', 'pink box (hat)', 'pink moon (hat)', 'pink fish (hat)', 'blue star (hat)',
      'yellow star (hat)', 'pink star']],
  ['A Red Ball With A Grin', 'red ball, grin',
    ['red box (grin)', 'red star (grin)', 'red moon (grin)', 'red fish (grin)', 'green ball (grin)',
      'purple ball (grin)', 'red ball']],
  ['A Pink Box That Sparkles', 'pink box, sparkles',
    ['pink ball (sparkles)', 'pink star (sparkles)', 'pink moon (sparkles)', 'pink fish (sparkles)',
      'blue box (sparkles)', 'yellow box (sparkles)', 'pink box']],
  ['A Green Star With A Grin', 'green star, grin',
    ['green ball (grin)', 'green box (grin)', 'green moon (grin)', 'green fish (grin)', 'purple star (grin)',
      'pink star (grin)', 'green star']],
  ['A Big Red Box That Hops', 'big red box, hopping',
    ['big red ball (hopping)', 'big red star (hopping)', 'big red moon (hopping)', 'big red fish (hopping)',
      'big green box (hopping)', 'big purple box (hopping)', 'big red box', 'big red box (spinning)',
      'big red box (zooming)', 'red box (hopping)']],
  ['A Box In The Sky With Dots', 'pink box, high, dots',
    ['green ball (high, dots)', 'orange star (high, dots)', 'blue moon (high, dots)', 'purple fish (high, dots)',
      'red box (dots)', 'yellow box (high)']],
  ['A Ball With Dots And A Hat', 'blue ball, dots, hat',
    ['purple box (dots, hat)', 'red star (dots, hat)', 'yellow moon (dots, hat)', 'pink fish (dots, hat)',
      'green ball (hat)', 'orange ball (dots)']],
  ['A Box That Jumps Up And Down', 'orange box, hopping',
    ['blue ball (hopping)', 'purple star (hopping)', 'red moon (hopping)', 'yellow fish (hopping)', 'pink box',
      'green box (spinning)', 'orange box (zooming)']],
  ['A Star With A Hat That Spins', 'yellow star, spinning, hat',
    ['pink ball (spinning, hat)', 'green box (spinning, hat)', 'orange moon (spinning, hat)',
      'blue fish (spinning, hat)', 'purple star (hat)', 'red star (hopping, hat)', 'yellow star (zooming, hat)',
      'pink star (spinning)']],
  ['A Big Ball That Hops Up And Down', 'big green ball, hopping',
    ['big orange box (hopping)', 'big blue star (hopping)', 'big purple moon (hopping)', 'big red fish (hopping)',
      'big yellow ball', 'big pink ball (spinning)', 'big green ball (zooming)', 'orange ball (hopping)']],
  ['A Star In The Sky That Sparkles', 'yellow star, sparkles, high',
    ['pink ball (sparkles, high)', 'green box (sparkles, high)', 'orange moon (sparkles, high)',
      'blue fish (sparkles, high)', 'purple star (sparkles)', 'red star (high)']],
  ['A Star With A Grin In The Sky', 'pink star, high, grin',
    ['green ball (high, grin)', 'orange box (high, grin)', 'blue moon (high, grin)', 'purple fish (high, grin)',
      'red star (grin)', 'yellow star (high)']],
  ['A Red Box With A Hat And A Grin', 'red box, hat, grin',
    ['red ball (hat, grin)', 'red star (hat, grin)', 'red moon (hat, grin)', 'red fish (hat, grin)',
      'green box (hat, grin)', 'purple box (hat, grin)', 'red box (grin)', 'red box (hat)']],
  ['A Red Fish In A Dish', 'red fish, dish',
    ['red ball (dish)', 'red box (dish)', 'red star (dish)', 'red moon (dish)', 'green fish (dish)',
      'purple fish (dish)', 'red fish']],
  ['A Moon With A Hat', 'yellow moon, hat',
    ['pink ball (hat)', 'green box (hat)', 'orange star (hat)', 'blue fish (hat)', 'purple moon']],
  ['A Pink Fish That Can Zoom', 'pink fish, zooming',
    ['pink ball (zooming)', 'pink box (zooming)', 'pink star (zooming)', 'pink moon (zooming)',
      'blue fish (zooming)', 'yellow fish (zooming)', 'pink fish', 'pink fish (hopping)', 'pink fish (spinning)']],
  ['A Moon With A Chick On Top', 'purple moon, chick',
    ['red ball (chick)', 'yellow box (chick)', 'pink star (chick)', 'green fish (chick)', 'orange moon']],
  ['A Green Ball With A Tooth', 'green ball, tooth',
    ['green box (tooth)', 'green star (tooth)', 'green moon (tooth)', 'green fish (tooth)', 'purple ball (tooth)',
      'pink ball (tooth)', 'green ball']],
  ['A Fish That Shines', 'orange fish, sparkles',
    ['blue ball (sparkles)', 'purple box (sparkles)', 'red star (sparkles)', 'yellow moon (sparkles)',
      'pink fish']],
  ['A Big Moon That Spins', 'big yellow moon, spinning',
    ['big pink ball (spinning)', 'big green box (spinning)', 'big orange star (spinning)',
      'big blue fish (spinning)', 'big purple moon', 'big red moon (hopping)', 'big yellow moon (zooming)',
      'pink moon (spinning)']],
  ['A Chick On A Red Box', 'red box, chick',
    ['red ball (chick)', 'red star (chick)', 'red moon (chick)', 'red fish (chick)', 'green box (chick)',
      'purple box (chick)', 'red box']],
  ['A Star On A Bench', 'pink star, bench',
    ['green ball (bench)', 'orange box (bench)', 'blue moon (bench)', 'purple fish (bench)', 'red star']],
  ['A Fish With A Tooth And A Hat', 'blue fish, hat, tooth',
    ['purple ball (hat, tooth)', 'red box (hat, tooth)', 'yellow star (hat, tooth)', 'pink moon (hat, tooth)',
      'green fish (tooth)', 'orange fish (hat)']],
  ['A Moon In The Sky That Can Zoom', 'orange moon, zooming, high',
    ['blue ball (zooming, high)', 'purple box (zooming, high)', 'red star (zooming, high)',
      'yellow fish (zooming, high)', 'pink moon (high)', 'green moon (hopping, high)',
      'orange moon (spinning, high)', 'blue moon (zooming)']],
  ['Look At The Fish With Spots', 'green fish, dots',
    ['orange ball (dots)', 'blue box (dots)', 'purple star (dots)', 'red moon (dots)', 'yellow fish']],
  ['A Red Fish That Hops', 'red fish, hopping',
    ['red ball (hopping)', 'red box (hopping)', 'red star (hopping)', 'red moon (hopping)',
      'green fish (hopping)', 'purple fish (hopping)', 'red fish', 'red fish (spinning)', 'red fish (zooming)']],
  ['A Big Box With A Chick', 'big blue box, chick',
    ['big purple ball (chick)', 'big red star (chick)', 'big yellow moon (chick)', 'big pink fish (chick)',
      'green box (chick)', 'big orange box']],
  ['A Pink Moon With Dots', 'pink moon, dots',
    ['pink ball (dots)', 'pink box (dots)', 'pink star (dots)', 'pink fish (dots)', 'blue moon (dots)',
      'yellow moon (dots)', 'pink moon']],
  ['A Fish On A Bench', 'orange fish, bench',
    ['blue ball (bench)', 'purple box (bench)', 'red star (bench)', 'yellow moon (bench)', 'pink fish']],
  ['A Star In A Dish', 'yellow star, dish',
    ['pink ball (dish)', 'green box (dish)', 'orange moon (dish)', 'blue fish (dish)', 'purple star']],
  ['A Big Green Moon That Hops', 'big green moon, hopping',
    ['big green ball (hopping)', 'big green box (hopping)', 'big green star (hopping)',
      'big green fish (hopping)', 'big purple moon (hopping)', 'big pink moon (hopping)', 'big green moon',
      'big green moon (spinning)', 'big green moon (zooming)', 'green moon (hopping)']],
  ['A Box With A Tooth', 'purple box, tooth',
    ['red ball (tooth)', 'yellow star (tooth)', 'pink moon (tooth)', 'green fish (tooth)', 'orange box']],
  ['A Red Ball On A Bench', 'red ball, bench',
    ['red box (bench)', 'red star (bench)', 'red moon (bench)', 'red fish (bench)', 'green ball (bench)',
      'purple ball (bench)', 'red ball']],
  ['A Fish With A Chick On Top', 'pink fish, chick',
    ['green ball (chick)', 'orange box (chick)', 'blue star (chick)', 'purple moon (chick)', 'red fish']],
  ['A Star That Can Zoom', 'green star, zooming',
    ['orange ball (zooming)', 'blue box (zooming)', 'purple moon (zooming)', 'red fish (zooming)',
      'yellow star', 'pink star (hopping)', 'green star (spinning)']],
  ['A Moon With A Grin', 'orange moon, grin',
    ['blue ball (grin)', 'purple box (grin)', 'red star (grin)', 'yellow fish (grin)', 'pink moon']],
  ['A Big Red Box In The Sky', 'big red box, high',
    ['big red ball (high)', 'big red star (high)', 'big red moon (high)', 'big red fish (high)',
      'big green box (high)', 'big purple box (high)', 'red box (high)', 'big red box']],
]

/** The toy phrase's look (every toy phrase's picture is a toy). */
function look(phrase: Phrase.Phrase): ThingLook.ThingLook {
  if (phrase.picture.kind.kind !== 'toy') throw new Error(`${phrase.id}: not a toy`)
  return phrase.picture.kind.look
}

function looks(sights: readonly SkySight.SkySight[]): ThingLook.ThingLook[] {
  return sights.flatMap((s) => (s.kind.kind === 'toy' ? [s.kind.look] : []))
}

/** The phrase names its toy's colour (the near misses follow it). */
function namesColor(phrase: Phrase.Phrase, variant = 0): boolean {
  return Phrase.words(phrase, variant).some((w) => w.toLowerCase() === ThingColor.word(look(phrase).color))
}

describe('the toy phrases', () => {
  test('there are 48 toy phrases in the spec order', () => {
    expect(Phrases.toys.length).toBe(48)
    table.forEach((row, i) => expect(Phrases.toys[i].variants[0], `phrase ${i + 1}`).toBe(row[0]))
  })

  test('targets match the spec table', () => {
    table.forEach((row, i) => expect(ThingLook.targetText(look(Phrases.toys[i])), `phrase ${i + 1} ${row[0]}`).toBe(row[1]))
  })

  test('decoys match the spec table', () => {
    table.forEach((row, i) => {
      const decoys = Phrases.toys[i].decoys
      expect(looks(decoys).length, `phrase ${i + 1}: every near miss is a toy`).toBe(decoys.length)
      expect(looks(decoys).map(ThingLook.decoyText), `phrase ${i + 1} ${row[0]}`).toEqual(row[2])
    })
  })

  test('every decoy gets exactly one part wrong', () => {
    for (const p of Phrases.toys) {
      const target = look(p)
      const named = namesColor(p)
      for (const d of looks(p.decoys)) {
        expect(ThingLook.equals(d, target), p.id).toBe(false)
        // The parts the phrase names; when it names no colour, colour doesn't count.
        let wrong = 0
        if (d.shape !== target.shape) wrong += 1
        if (named && d.color !== target.color) wrong += 1
        if (d.move !== target.move) wrong += 1
        if (d.big !== target.big) wrong += 1
        if (d.high !== target.high) wrong += 1
        if (d.sparkles !== target.sparkles) wrong += 1
        if (d.dots !== target.dots) wrong += 1
        if (d.hat !== target.hat) wrong += 1
        if (d.grin !== target.grin) wrong += 1
        if (d.tooth !== target.tooth) wrong += 1
        if (d.chick !== target.chick) wrong += 1
        if (d.dish !== target.dish) wrong += 1
        if (d.bench !== target.bench) wrong += 1
        expect(wrong, `${p.id}: ${ThingLook.decoyText(d)}`).toBe(1)
      }
    }
  })

  test('ids, words and capitals', () => {
    expect(Phrases.toys[0].id).toBe('a-big-pink-ball')
    expect(Phrases.toys[4].id).toBe('i-am-a-star-that-hops')
    expect(Phrase.words(Phrases.toys[23], 0)).toEqual(['A', 'Red', 'Box', 'With', 'A', 'Hat', 'And', 'A', 'Grin'])
    expect(Phrase.words(Phrases.toys[23], 1)).toEqual(['A', 'Red', 'Box', 'With', 'A', 'Grin', 'And', 'A', 'Hat'])
    for (const p of Phrases.toys) {
      p.variants.forEach((_, v) => {
        for (const w of Phrase.words(p, v)) expect(w[0], `${p.id}: ${w}`).toBe(w[0].toUpperCase())
      })
    }
    expect(new Set(Phrases.toys.map((p) => p.id)).size).toBe(48)
  })

  test('colour is named only when the sentence says it', () => {
    const named = Phrases.toys.flatMap((p, i) => (namesColor(p) ? [i + 1] : []))
    expect(named).toEqual([1, 2, 7, 8, 10, 12, 13, 14, 15, 16, 24, 25, 27, 29, 32, 37, 39, 42, 44, 48])
    // Every word order of a toy phrase names the colour or none does: the near misses are the
    // phrase's, whichever order she reads.
    for (const p of Phrases.toys) {
      p.variants.forEach((variant, v) => expect(namesColor(p, v), variant).toBe(namesColor(p)))
    }
  })

  test('hints', () => {
    expect(Phrases.toys[0].hint).toBe('the big pink ball')
    expect(Phrases.toys[2].hint).toBe('the green box, spinning')
    expect(Phrases.toys[15].hint).toBe('the big red box, hopping')
    expect(Phrases.toys[16].hint).toBe('the pink box, high in the sky, with dots')
    expect(Phrases.toys[19].hint).toBe('the yellow star, spinning, with a hat')
    expect(Phrases.toys[21].hint).toBe('the yellow star, sparkling, high in the sky')
    expect(Phrases.toys[23].hint).toBe('the red box, with a hat, with a grin')
    expect(Phrases.toys[17].hint).toBe('the blue ball, with dots, with a hat')
    expect(Phrases.toys[24].hint).toBe('the red fish, in a dish')
    expect(Phrases.toys[27].hint).toBe('the purple moon, with a chick on top')
    expect(Phrases.toys[32].hint).toBe('the pink star, on a bench')
    expect(Phrases.toys[34].hint).toBe('the orange moon, zooming, high in the sky')
    expect(Phrases.toys[37].hint).toBe('the big blue box, with a chick on top')
    expect(Phrases.toys[47].hint).toBe('the big red box, high in the sky')
  })

  test('lookup by phrase or word order', () => {
    expect(Phrases.phrase('a-box-that-spins')?.variants[0]).toBe('A Box That Spins')
    expect(Phrases.phrase('no-such-thing')).toBeNull()
    // A word order's id finds its phrase, in that order.
    const settings = PhraseSettings.create(false, 1)
    const spinning = PhrasePool.choiceForId('a-spinning-box', settings)
    expect(spinning?.phrase.id).toBe('a-box-that-spins')
    expect(spinning?.variant).toBe(1)
    expect(spinning === null ? null : PhraseChoice.text(spinning)).toBe('A Spinning Box')
    expect(PhrasePool.choiceForId('no-such-thing', settings)).toBeNull()
  })
})
