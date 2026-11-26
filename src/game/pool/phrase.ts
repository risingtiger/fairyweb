// Port of FairyWings/Game/Pool/Phrases.swift (Phrase)

import * as SentenceSign from '../reading/sentenceSign'
import type * as SkySight from './skySight'

/** One phrase of the reading pool, shared by every level: its word orders, the picture it describes
 *  (`SkySight`), near misses of that picture (each one part different) and how hard it is to read.
 *
 *  Every reading challenge, in any level, takes a phrase from the pool (`PhrasePool`) and one of its
 *  word orders at random, so the same picture comes up worded new ways ("A Duck In A Tub", "A Tub
 *  With A Duck") and she can't just remember them. The letters left out the fill-the-gaps way come
 *  from the words (`PhraseWords`), not from the phrase. */
export type Phrase = {
  /** Its first word order, lower case, spaces → hyphens: "a-duck-in-a-tub". The grown-up's
   *  weights, difficulties and on/off are kept under it. */
  readonly id: string
  /** The word orders, each as read ("A Duck In A Tub"); at least two. */
  readonly variants: readonly string[]
  /** What it describes. */
  readonly picture: SkySight.SkySight
  /** Near misses: each differs from `picture` in one part. Levels show two (Level 1 cycles all). */
  readonly decoys: readonly SkySight.SkySight[]
  /** How hard it is to read, 1 (a first reader) … 10 (hard): the pool's own rating; the grown-up can
   *  change it (`PhraseSettings`). */
  readonly difficulty: number
  /** For the grown-up: what to look for ("the big pink ball", "a duck in a tub"). */
  readonly hint: string
}

/** `id` is `slug(variants[0])`; `hint` null is `variants[0]` lower-cased. Load time.
 *  The id is worked out when first read (then kept): `slug` reads `SentenceSign.Tuning.marks`, and
 *  the pool's tables are made while `phrases.ts` loads, which must read no other package. */
export function create(
  difficulty: number, picture: SkySight.SkySight, decoys: readonly SkySight.SkySight[], variants: readonly string[],
  hint: string | null = null,
): Phrase {
  let id: string | null = null
  return {
    get id(): string {
      id ??= slug(variants[0])
      return id
    },
    variants, picture, decoys, difficulty, hint: hint ?? variants[0].toLowerCase(),
  }
}

/** Word order `n`'s words (the first for one that isn't there). */
export function words(phrase: Phrase, n: number): string[] {
  return splitWords(n >= 0 && n < phrase.variants.length ? phrase.variants[n] : phrase.variants[0])
}

/** "A Duck In A Tub" → "a-duck-in-a-tub" (punctuation dropped). */
export function slug(text: string): string {
  return splitWords(text).map((w) => letters(w).toLowerCase()).join('-')
}

/** Swift's `split(separator: " ")`: the words between spaces, empty ones dropped. */
function splitWords(text: string): string[] {
  return text.split(' ').filter((w) => w !== '')
}

/** `WordPick.letters(of:)`: `word` without the punctuation the sign draws but doesn't read
 *  (`SentenceSign.Tuning.marks`).
 *  NOTE: the same filter as `WordPick.letters`, written here rather than called: the pool's phrases
 *  are made when this module loads, and WordPick reads the pool (its `vocabulary`), so calling it
 *  would make an import cycle read at load. */
function letters(word: string): string {
  return Array.from(word).filter((c) => !SentenceSign.Tuning.marks.has(c)).join('')
}
