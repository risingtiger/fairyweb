// Port of FairyWings/Game/ClimbReading/ClimbSentences.swift
// `ClimbSentence` and `ClimbStop` have methods, so they are their own modules beside this one
// (`climbSentence.ts`, `climbStop.ts`).
//
// The five reading stops on the way up the tall tree, in order (DESIGN §6.1): four forks, each
// reading a phrase from the reading pool with its picture on one of the fork's perches, and the last
// stop, which reads one of the tree's own lines up to the wings.
//
// The forks bring in perches of the kinds and sizes the climb's layout was made for, slot by slot
// (`ClimbLayout.generate(forks)`), all of a fork in one colour and with nothing on them but the
// pictures, so only the pictures tell them apart.
import * as PerchLook from '../climb/perchLook'
import type * as ClimbSentence from './climbSentence'
import type * as ClimbStop from './climbStop'
import type * as MarkedSentence from '../reading/markedSentence'

/** Stops 0…4 (DESIGN's stops 1…5), in the order she reaches them. Shared: never edit. */
export const stops: readonly ClimbStop.ClimbStop[] = [
  {
    looks: [
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
    ],
  },
  {
    looks: [
      { kind: 'leaf', color: 'green', big: true, extra: 'none' },
      { kind: 'leaf', color: 'green', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: true, extra: 'none' },
    ],
  },
  {
    looks: [
      { kind: 'leaf', color: 'green', big: false, extra: 'none' },
      { kind: 'leaf', color: 'green', big: false, extra: 'none' },
      { kind: 'flower', color: 'yellow', big: false, extra: 'none' },
    ],
  },
  {
    looks: [
      { kind: 'branch', color: 'brown', big: false, extra: 'none' },
      { kind: 'branch', color: 'brown', big: false, extra: 'none' },
    ],
  },
  { looks: [] },
]

/** The final lines' hint, for the grown-up. */
const FINAL_HINT = "fly up to Pip's wings"

/**
 * A final line as Swift's `ClimbSentence(final:hint:)` makes it from its marked text (`MarkedSentence`:
 * the text, its words and pieces; the id `Phrase.slug(text)`), spelt out here so the list is plain
 * data: a module never reads another while it loads (`tests/game/imports.test.ts`), and both makers
 * are other modules. `tests/game/climbReading/climbSentences.test.ts` checks each against
 * `MarkedSentence.create(marked)` and `Phrase.slug`. Load time.
 */
function finalLine(
  id: string, text: string, pieces: readonly MarkedSentence.GapPiece[],
): ClimbSentence.ClimbSentence {
  return {
    id, text, words: text.split(' '), pieces, hint: FINAL_HINT, looks: [], pictures: [], target: null, namedColor: null,
  }
}

/** The last stop's lines, Level 2's own (never in the reading pool): one at random each climb. */
export const finals: readonly ClimbSentence.ClimbSentence[] = [
  // "Fly [U]p And G[e]t The W[ing]s"
  finalLine('fly-up-and-get-the-wings', 'Fly Up And Get The Wings',
    [{ word: 1, first: 0, text: 'U' }, { word: 3, first: 1, text: 'e' }, { word: 5, first: 1, text: 'ing' }]),
  // "Z[i]p [U]p To The T[o]p"
  finalLine('zip-up-to-the-top', 'Zip Up To The Top',
    [{ word: 0, first: 1, text: 'i' }, { word: 1, first: 0, text: 'U' }, { word: 4, first: 1, text: 'o' }]),
  // "Fl[a]p [U]p To The W[ing]s"
  finalLine('flap-up-to-the-wings', 'Flap Up To The Wings',
    [{ word: 0, first: 2, text: 'a' }, { word: 1, first: 0, text: 'U' }, { word: 4, first: 1, text: 'ing' }]),
  // "R[u]sh Up And Gr[a]b The W[ing]s"
  finalLine('rush-up-and-grab-the-wings', 'Rush Up And Grab The Wings',
    [{ word: 0, first: 1, text: 'u' }, { word: 3, first: 2, text: 'a' }, { word: 5, first: 1, text: 'ing' }]),
]

/**
 * Per fork (every stop but the final one), the candidates' looks (one set: the pictures, not the
 * perches, change from climb to climb). A new array: load time.
 */
export function forkLooks(): PerchLook.PerchLook[][][] {
  return stops.filter((stop) => stop.looks.length > 0).map((stop) => [stop.looks.slice()])
}

/** The final line with this id, or null. (Swift `sentence(byId:)`.) */
export function sentence(id: string): ClimbSentence.ClimbSentence | null {
  return finals.find((s) => s.id === id) ?? null
}

/**
 * Everything wrong with the stops (empty when every rule holds): four forks of 2–3 perches whose art
 * exists, then one final stop. (Swift `problems(with:)`.)
 */
export function problems(list: readonly ClimbStop.ClimbStop[] = stops): string[] {
  const out: string[] = []
  list.forEach((stop, n) => {
    const final = stop.looks.length === 0 // ClimbStop.isFinal
    if (final !== (n === list.length - 1)) out.push(`stop ${n}: only the last stop is final`)
    if (!final && !(stop.looks.length >= 2 && stop.looks.length <= 3)) out.push(`stop ${n}: ${stop.looks.length} perches`)
    stop.looks.forEach((look, i) => {
      if (!PerchLook.isValid(look)) out.push(`stop ${n}: slot ${i} (${PerchLook.name(look)}) has no art`)
    })
  })
  return out
}
