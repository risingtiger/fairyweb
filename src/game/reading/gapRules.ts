// Port of FairyWings/Game/Reading/MarkedSentence.swift (GapRules)
// SKELETON: signatures only

// The simple phonics rules every missing piece keeps (the tests hold every word of the reading
// pool's `PhraseWords` to them), so what she fills in is always a sound she can work out from the
// letters:
//
// 1. A piece is one sound: one letter, or letters that make one sound together
//    (`PhonicsSettings.soundGroups`: sh, ch, th, ck, wh, oo, ee, ea, ai, ay, oa, igh, ar, er, ir,
//    ur, or, ow, ing, qu; "ed" only ending a word, as in red).
// 2. It never splits such a sound: not the s of "sh", the c of "ck", one l of "ll".
// 3. A lone vowel only where it makes its short sound, in a closed syllable: the i of b-i-g, the o
//    of h-o-p-s. Not before r, w or y (st-ar, d-ow-n), not the a before l (b-all), not a vowel
//    beside another (l-ea-f), not a vowel-consonant-e ("shines").
// 4. A lone consonant makes its usual sound: never y (sky), x or q.
// 5. Nothing from a word read on sight rather than sounded out (`trickyWords`: a, I, the, to …).
// 6. Two to four pieces a sentence, and no more letters than the tray holds (for a sentence written
//    with its pieces; the pool picks its own number, `PhrasePool`).

import { closed } from '../../engine/core/closedRange'
import { notPorted } from '../notPorted'
import * as GapSentence from './gapSentence'
import type * as MarkedSentence from './markedSentence'

/** Words read on sight: no piece is ever taken from one. */
export const trickyWords: ReadonlySet<string> = new Set([
  'a', 'i', 'the', 'to', 'of', 'you', 'was', 'said', 'are', 'all', 'they', 'there', 'one', 'two', 'my', 'by', 'fly',
  'sky', 'yellow', 'purple', 'orange', 'blue',
])

/** How many pieces a sentence has. */
export const pieceCount = closed(2, 4)

/** The groups that are always one sound wherever they're spelt ("ed" is one only as an ending, so
 *  the e of "red" may go missing). */
export function alwaysOneSound(): string[] {
  return notPorted('GapRules.alwaysOneSound')
}

/** Everything wrong with `m`'s pieces, in words (empty when every rule holds). */
export function problems(_m: MarkedSentence.MarkedSentence, _maxLetters: number = GapSentence.Tuning.maxPieces): string[] {
  return notPorted('GapRules.problems(with:maxLetters:)')
}

/** Everything wrong with one piece of `word` (rules 1–5), in words. Swift
 *  `problems(with:in:name:)`, renamed beside the sentence form. */
export function problemsIn(_p: MarkedSentence.GapPiece, _word: string, _name: string): string[] {
  return notPorted('GapRules.problems(with:in:name:)')
}
