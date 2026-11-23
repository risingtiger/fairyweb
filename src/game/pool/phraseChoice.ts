// Port of FairyWings/Game/Pool/PhrasePool.swift (PhraseChoice)
// SKELETON: signatures only

import { notPorted } from '../notPorted'
import type { GapPiece } from '../reading/markedSentence'
import type { Phrase } from './phrase'
import type { SkySight } from './skySight'

/** A phrase as one challenge reads it: the word order, its words and the pieces missing from them
 *  the fill-the-gaps way. */
export type PhraseChoice = {
  readonly phrase: Phrase
  /** Which word order. */
  readonly variant: number
  readonly words: readonly string[]
  readonly pieces: readonly GapPiece[]
}

/** The memberwise init. */
export function create(
  _phrase: Phrase, _variant: number, _words: readonly string[], _pieces: readonly GapPiece[],
): PhraseChoice {
  return notPorted('PhraseChoice.create')
}

/** "A Tub With A Duck". */
export function text(_c: PhraseChoice): string {
  return notPorted('PhraseChoice.text')
}

/** This word order's id ("a-tub-with-a-duck"): the sentence id the HUD and the reading use. */
export function id(_c: PhraseChoice): string {
  return notPorted('PhraseChoice.id')
}

export function sight(_c: PhraseChoice): SkySight {
  return notPorted('PhraseChoice.sight')
}

/** Near misses: the first `count` of them. */
export function decoys(_c: PhraseChoice, _count = 2): SkySight[] {
  return notPorted('PhraseChoice.decoys')
}

export function hint(_c: PhraseChoice): string {
  return notPorted('PhraseChoice.hint')
}
