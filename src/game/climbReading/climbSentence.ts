// Port of FairyWings/Game/ClimbReading/ClimbSentences.swift (ClimbSentence)
import * as PerchColor from '../climb/perchColor'
import type * as PerchLook from '../climb/perchLook'
import * as Phrase from '../pool/phrase'
import * as PhraseChoice from '../pool/phraseChoice'
import * as MarkedSentence from '../reading/markedSentence'
import * as WordPick from '../reading/wordPick'
import type * as SkySight from '../pool/skySight'

/**
 * One sentence read at a reading stop on the climb, and the perches it sends her to (DESIGN §6.1):
 * a phrase from the reading pool (`PhrasePool`), its picture standing on the right perch of the fork
 * and near misses on the others; or, at the last stop, one of the tree's own lines up to the wings
 * (`ClimbSentences.finals`). Immutable once made.
 */
export type ClimbSentence = {
  /** Lower case, spaces → hyphens: "a-tub-with-a-duck" (Swift `Identifiable`). */
  readonly id: string
  /** "A Tub With A Duck" (every word starts with a capital). */
  readonly text: string
  /** The text split on spaces (what the sign shows, one star each). */
  readonly words: readonly string[]
  /** The pieces left out when it's read the fill-the-gaps way (`ReadingMode` `fillGaps`). */
  readonly pieces: readonly MarkedSentence.GapPiece[]
  /** For the grown-up: what to look for. */
  readonly hint: string
  /** The fork's perches in slot order (left to right); empty for the final stop. */
  readonly looks: readonly PerchLook.PerchLook[]
  /** The picture standing on each perch, slot order. */
  readonly pictures: readonly SkySight.SkySight[]
  /** The slot of the right one (null for the final stop). */
  readonly target: number | null
  /** The colour the phrase names, if a perch could take it (the color orb takes its hue). */
  readonly namedColor: PerchColor.PerchColor | null
}

/**
 * `phrase` read at a fork with `looks`: its picture on slot `target`, its near misses on the others.
 * Swift `init(_ phrase:looks:target:)`. Event time.
 */
export function create(phrase: PhraseChoice.PhraseChoice, looks: readonly PerchLook.PerchLook[], target: number): ClimbSentence {
  const sight = PhraseChoice.sight(phrase)
  const decoys = PhraseChoice.decoys(phrase, Math.max(0, looks.length - 1))
  const pictures: SkySight.SkySight[] = []
  for (let slot = 0; slot < looks.length; slot++) {
    if (slot === target) {
      pictures.push(sight)
    } else {
      pictures.push(decoys.shift() ?? sight)
    }
  }
  const lower = new Set(phrase.words.map((w) => WordPick.letters(w).toLowerCase()))
  return {
    id: PhraseChoice.id(phrase), text: PhraseChoice.text(phrase), words: phrase.words, pieces: phrase.pieces,
    hint: PhraseChoice.hint(phrase), looks, pictures, target,
    namedColor: PerchColor.allPerchColors.find((c) => lower.has(PerchColor.word(c))) ?? null,
  }
}

/**
 * Makes the final sentence (no candidates: the wings perch comes next) with its hint, from a marked
 * sentence ("Fly [U]p And G[e]t The W[ing]s"). Swift `init(final:hint:)`. Load time.
 */
export function createFinal(marked: string, hint: string): ClimbSentence {
  const m = MarkedSentence.create(marked)
  const text = MarkedSentence.text(m)
  return {
    id: Phrase.slug(text), text, words: m.words, pieces: m.pieces, hint, looks: [], pictures: [], target: null,
    namedColor: null,
  }
}

/** True for the last stop's sentence (no candidates, no color orb). */
export function isFinal(sentence: ClimbSentence): boolean {
  return sentence.looks.length === 0
}

/** The look of the right perch (null for the final stop). */
export function targetLook(sentence: ClimbSentence): PerchLook.PerchLook | null {
  const t = sentence.target
  if (t === null || !(t >= 0 && t < sentence.looks.length)) return null
  return sentence.looks[t]
}

/** The picture on the right perch (null for the final stop). */
export function targetPicture(sentence: ClimbSentence): SkySight.SkySight | null {
  const t = sentence.target
  if (t === null || !(t >= 0 && t < sentence.pictures.length)) return null
  return sentence.pictures[t]
}
