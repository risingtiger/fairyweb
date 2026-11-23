// Port of FairyWings/Game/Reading/WordPick.swift
// SKELETON: signatures only

// The pick-the-word way's choices (`ReadingMode` 'pickWord'): which word of a sentence goes
// missing, and the three words that float under it (the right one and two others) for her to drag
// in.
//
// The missing word is one that had letters bracketed for the gaps way (the sounds she has been
// practising), else any word not read on sight (`GapRules.trickyWords`). The other two come from
// every level's sentences: words about as long as it, one starting with the same letter when there
// is one, so she has to read past the first letter. They start with a capital when it does. The
// picks follow from the sentence's id, so the same sentence always asks the same way. Event time.

import type * as Rng from '../../engine/core/rng'
import { notPorted } from '../notPorted'
import type * as MarkedSentence from './markedSentence'

/** What she's asked: the missing word's index, and the three words to choose from, shuffled (the
 *  right one, as the sentence writes it without its punctuation, among them). */
export type Pick = {
  word: number
  choices: string[]
  answerIndex: number
}

/** The right word ("" with no choices). */
export function answer(_pick: Pick): string {
  return notPorted('WordPick.Pick.answer')
}

/** How many words float under the sentence. */
export const choiceCount = 3

/** The pick for sentence `id` with `words` and its gap pieces. */
export function pick(_id: string, _words: readonly string[], _pieces: readonly MarkedSentence.GapPiece[]): Pick {
  return notPorted('WordPick.pick')
}

/** The word that goes missing: one with bracketed pieces, else one not read on sight, else the
 *  longest. `rng` advanced in place. */
export function missingWord(_words: readonly string[], _pieces: readonly MarkedSentence.GapPiece[], _rng: Rng.Rng): number {
  return notPorted('WordPick.missingWord')
}

/** Two other words for `answer`, neither in the sentence: about as long (one letter either way),
 *  the first starting with the same letter when one does. `rng` advanced in place. */
export function decoys(_answer: string, _sentence: readonly string[], _rng: Rng.Rng): string[] {
  return notPorted('WordPick.decoys')
}

/** Every word of the reading pool and the tree's last lines, lower case, two letters or more, no
 *  repeats, sorted. */
export const vocabulary: readonly string[] = [] // SKELETON: derived at load from Phrases.all and ClimbSentences.finals, not ported

/** `word` without the punctuation the sign draws but doesn't read (`SentenceSign.Tuning.marks`). */
export function letters(_word: string): string {
  return notPorted('WordPick.letters')
}
