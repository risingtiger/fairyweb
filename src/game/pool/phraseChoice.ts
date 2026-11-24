// Port of FairyWings/Game/Pool/PhrasePool.swift (PhraseChoice)

import type * as MarkedSentence from '../reading/markedSentence'
import * as Phrase from './phrase'
import type * as SkySight from './skySight'

/** A phrase as one challenge reads it: the word order, its words and the pieces missing from them
 *  the fill-the-gaps way. */
export type PhraseChoice = {
  readonly phrase: Phrase.Phrase
  /** Which word order. */
  readonly variant: number
  readonly words: readonly string[]
  readonly pieces: readonly MarkedSentence.GapPiece[]
}

/** The memberwise init. */
export function create(
  phrase: Phrase.Phrase, variant: number, words: readonly string[], pieces: readonly MarkedSentence.GapPiece[],
): PhraseChoice {
  return { phrase, variant, words, pieces }
}

/** "A Tub With A Duck". */
export function text(c: PhraseChoice): string {
  return c.words.join(' ')
}

/** This word order's id ("a-tub-with-a-duck"): the sentence id the HUD and the reading use. */
export function id(c: PhraseChoice): string {
  return Phrase.slug(text(c))
}

export function sight(c: PhraseChoice): SkySight.SkySight {
  return c.phrase.picture
}

/** Near misses: the first `count` of them. */
export function decoys(c: PhraseChoice, count = 2): SkySight.SkySight[] {
  return c.phrase.decoys.slice(0, count)
}

export function hint(c: PhraseChoice): string {
  return c.phrase.hint
}
