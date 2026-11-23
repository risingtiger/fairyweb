// Port of FairyWings/Game/Reading/MarkedSentence.swift
// SKELETON: signatures only

// (`GapRules`, the file's other type with methods, is its own module, `reading/gapRules.ts`.)

import { notPorted } from '../notPorted'

/** One piece missing from a sentence when it's read the fill-the-gaps way (`ReadingMode` 'fillGaps'):
 *  its word, its first letter within the word, its letters. A Swift value type (`Equatable`). */
export type GapPiece = {
  word: number
  first: number
  text: string
}

/** A sentence written the way every level's sentence list writes it, with the pieces left out for
 *  filling in between brackets: "A B[i]g Pink [B]all" is "A Big Pink Ball" missing the i of Big and
 *  the B of Ball. A piece is one sound: one letter, or letters that make one sound together
 *  (`PhonicsSettings.soundGroups`, such as "sh" or "oo"), which the grown-up's "Every letter" splits
 *  into its letters (`piecesGrouped(m, false)`). Two pieces side by side ("T[oo][th]") stay two. */
export type MarkedSentence = {
  /** The words, brackets gone. */
  readonly words: readonly string[]
  /** The missing pieces as written, in reading order. */
  readonly pieces: readonly GapPiece[]
}

/** One run of the sentence: written text, or one missing piece (the Swift tuple `(text:, missing:)`). */
export type Run = { text: string; missing: boolean }

/** Parses a marked sentence. Load or event time. */
export function create(_marked: string): MarkedSentence {
  return notPorted('MarkedSentence.init')
}

/** The sentence with the pieces in it ("A Big Pink Ball"). */
export function text(_m: MarkedSentence): string {
  return notPorted('MarkedSentence.text')
}

/** The pieces to collect and fill in: as written (`grouped`), or one for every letter (Swift
 *  `pieces(grouped:)`, its label appended beside the `pieces` field). */
export function piecesGrouped(_m: MarkedSentence, _grouped: boolean): GapPiece[] {
  return notPorted('MarkedSentence.pieces(grouped:)')
}

/** `pieces` as written (`grouped`), or split into one for every letter. The Swift static
 *  `MarkedSentence.pieces(_:grouped:)`, renamed beside the field and the instance method above. */
export function piecesFrom(_pieces: readonly GapPiece[], _grouped: boolean): GapPiece[] {
  return notPorted('MarkedSentence.pieces(_:grouped:)')
}

/** The sentence in runs, in reading order, each either written or one missing piece (two pieces
 *  side by side stay two runs), spaces and all: "A B", "i" (missing), "g Pink ", … For the
 *  grown-ups panel's list of sentences. */
export function runs(_m: MarkedSentence): Run[] {
  return notPorted('MarkedSentence.runs')
}
