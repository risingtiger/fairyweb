// Port of FairyWings/Game/Reading/MarkedSentence.swift (GapRules)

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
import * as PhonicsSettings from '../config/phonicsSettings'
import * as GapSentence from './gapSentence'
import * as MarkedSentence from './markedSentence'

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
  return PhonicsSettings.soundGroups.filter((g) => g !== 'ed')
}

const vowels: ReadonlySet<string> = new Set(['a', 'e', 'i', 'o', 'u'])

/** Everything wrong with `m`'s pieces, in words (empty when every rule holds). */
export function problems(m: MarkedSentence.MarkedSentence, maxLetters: number = GapSentence.Tuning.maxPieces): string[] {
  const out: string[] = []
  const name = MarkedSentence.text(m)
  const count = m.pieces.length
  if (count < pieceCount.lowerBound || count > pieceCount.upperBound) {
    out.push(`${name}: ${count} pieces (${pieceCount.lowerBound}...${pieceCount.upperBound} wanted)`)
  }
  if (MarkedSentence.piecesGrouped(m, false).length > maxLetters) out.push(`${name}: more letters than the tray holds`)
  for (const p of m.pieces) out.push(...problemsIn(p, m.words[p.word], name))
  return out
}

/** Everything wrong with one piece of `word` (rules 1–5), in words. Swift
 *  `problems(with:in:name:)`, renamed beside the sentence form. */
export function problemsIn(p: MarkedSentence.GapPiece, word: string, name: string): string[] {
  const out: string[] = []
  const letters = Array.from(word.toLowerCase())
  const piece = p.text.toLowerCase()
  const pieceLength = Array.from(piece).length
  const at = `${name}: "${p.text}" in ${word}`
  if (trickyWords.has(letters.join(''))) out.push(`${at}: a word read on sight`)
  const end = p.first + pieceLength
  // 1. One sound ("ed" only as the word's ending: red, bed).
  if (pieceLength > 1 && !alwaysOneSound().includes(piece) && !(piece === 'ed' && end === letters.length)) {
    out.push(`${at}: not one sound`)
  }
  // 2. Not part of a sound: no group spelt across either edge of the piece.
  for (const g of [...alwaysOneSound(), 'll', 'ss', 'ff', 'zz']) {
    if (g !== piece) splitGroups(letters, g, p.first, end, at, out)
  }
  if (pieceLength !== 1) return out
  const c = piece
  const next = end < letters.length ? letters[end] : null
  const before = p.first > 0 ? letters[p.first - 1] : null
  if (vowels.has(c)) {
    shortVowelProblems(letters, c, next, before, end, at, out)
    return out
  }
  if ('yxq'.includes(c)) out.push(`${at}: not its usual sound`)
  return out
}

/** Rule 2 for one group `g`: every place it is spelt in `letters` that overlaps the piece
 *  (`first`..<`end`) without lying inside it. */
function splitGroups(letters: readonly string[], g: string, first: number, end: number, at: string, out: string[]): void {
  const gl = Array.from(g)
  for (let i = 0; i + gl.length <= letters.length; i++) {
    if (!spelt(letters, i, gl)) continue
    const inside = i >= first && i + gl.length <= end
    const overlaps = i < end && i + gl.length > first
    if (overlaps && !inside) out.push(`${at}: splits "${g}"`)
  }
}

/** `letters` spell `gl` from `i` on. */
function spelt(letters: readonly string[], i: number, gl: readonly string[]): boolean {
  for (let k = 0; k < gl.length; k++) {
    if (letters[i + k] !== gl[k]) return false
  }
  return true
}

/** Rule 3: a lone vowel `c` makes its short sound, in a closed syllable. */
function shortVowelProblems(
  letters: readonly string[], c: string, next: string | null, before: string | null, end: number, at: string, out: string[],
): void {
  if (next === null || vowels.has(next)) {
    out.push(`${at}: not a closed syllable`)
    return
  }
  if (before !== null && vowels.has(before)) out.push(`${at}: beside another vowel`)
  if ('rwy'.includes(next)) out.push(`${at}: before ${next}, not its short sound`)
  if (c === 'a' && next === 'l') out.push(`${at}: the a of "all"`)
  if (end + 1 < letters.length && letters[end + 1] === 'e' && (end + 2 === letters.length || letters[end + 2] === 's')) {
    out.push(`${at}: a vowel-consonant-e`)
  }
}
