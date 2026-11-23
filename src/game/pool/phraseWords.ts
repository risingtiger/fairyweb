// Port of FairyWings/Game/Pool/PhraseWords.swift
// SKELETON: signatures only

// The sounds that may go missing from each word of the reading pool, the fill-the-gaps way, and
// how a phrase's missing pieces are picked from them.
//
// Every word is marked once, here, with its sounds in brackets (as `MarkedSentence` writes them):
// "fl[ow][er]", "[d][u][ck]". A word may have more than one way ("red": "[r][e][d]" or "r[ed]",
// the -ed family), and their pieces may overlap: a sentence never leaves out two that overlap.
// Words read on sight (`GapRules.trickyWords`) have none. Every piece keeps the simple phonics
// rules (`GapRules`); the tests hold every word to them and make sure every word of the pool is
// here.
//
// A sentence's pieces are picked when it comes up (`pieces(…)`): with no sounds picked by the
// grown-up, a few of its vowels and letter teams (consonants only to make up the number); with some
// sounds picked (`PhraseSettings.sounds`), every piece that is one of them, as many as the tray
// holds.

import type * as ClosedRange from '../../engine/core/closedRange'
import type * as Rng from '../../engine/core/rng'
import { notPorted } from '../notPorted'
import type * as MarkedSentence from '../reading/markedSentence'

/** Word (lower case, no punctuation) → its marked ways (empty for a word read on sight). */
export const marks: ReadonlyMap<string, readonly string[]> = new Map() // SKELETON: data not ported

/** One sound that may go missing from a word: its first letter and its letters (lower case). */
export type Sound = { first: number; text: string }

/** The sounds that may go missing from `word` (any case, punctuation ignored), every way it's
 *  marked, in order (by first letter, then length); empty for a word that isn't here. */
export function sounds(_word: string): readonly Sound[] {
  return notPorted('PhraseWords.sounds')
}

/** Every sound any word of the pool can leave out (lower case), vowels first, then the other single
 *  letters, then the letter teams, each in alphabetical order: the grown-up's list to pick from. */
export const allSounds: readonly string[] = [] // SKELETON: derived from `marks` at load, not ported

/** Every piece `words` could leave out, in reading order (a word's pieces may overlap). */
export function candidates(_words: readonly string[]): MarkedSentence.GapPiece[] {
  return notPorted('PhraseWords.candidates')
}

/** The pieces `words` leaves out the fill-the-gaps way. `sounds` (lower case; null: any): only
 *  pieces that are one of them, all of them as far as the tray holds. Otherwise `count` pieces (as
 *  many as there are, if fewer), vowels and letter teams first, spread over the words. Never two
 *  that overlap; never more letters than the tray holds (`GapSentence.Tuning.maxPieces`); in
 *  reading order. `rng` is advanced in place (Swift `inout`). Event time. */
export function pieces(
  _words: readonly string[], _count: ClosedRange.ClosedRange, _sounds: ReadonlySet<string> | null = null, _rng: Rng.Rng,
): MarkedSentence.GapPiece[] {
  return notPorted('PhraseWords.pieces')
}
