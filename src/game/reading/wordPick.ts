// Port of FairyWings/Game/Reading/WordPick.swift

// The pick-the-word way's choices (`ReadingMode` 'pickWord'): which word of a sentence goes
// missing, and the three words that float under it (the right one and two others) for her to drag
// in.
//
// The missing word is one that had letters bracketed for the gaps way (the sounds she has been
// practising), else any word not read on sight (`GapRules.trickyWords`). The other two come from
// every level's sentences: words about as long as it, one starting with the same letter when there
// is one, so she has to read past the first letter. They start with a capital when it does. The
// picks follow from the sentence's id, so the same sentence always asks the same way. Event time.

import * as Rng from '../../engine/core/rng'
// `sentenceSign` first: the pool's phrases call `letters` while they load (`Phrase.slug`), and it
// reads `SentenceSign.Tuning`, which must be there by then whichever module loads first.
import * as SentenceSign from './sentenceSign'
import * as GapRules from './gapRules'
import type * as MarkedSentence from './markedSentence'
import * as ClimbSentences from '../climbReading/climbSentences'
import * as Phrases from '../pool/phrases'

/** What she's asked: the missing word's index, and the three words to choose from, shuffled (the
 *  right one, as the sentence writes it without its punctuation, among them). */
export type Pick = {
  word: number
  choices: string[]
  answerIndex: number
}

/** The right word ("" with no choices). */
export function answer(pick: Pick): string {
  return pick.choices.length === 0 ? '' : pick.choices[pick.answerIndex]
}

/** How many words float under the sentence. */
export const choiceCount = 3

/** The pick for sentence `id` with `words` and its gap pieces. */
export function pick(id: string, words: readonly string[], pieces: readonly MarkedSentence.GapPiece[]): Pick {
  const rng = Rng.create(seed(id))
  const w = missingWord(words, pieces, rng)
  const right = w >= 0 && w < words.length ? letters(words[w]) : ''
  const choices = [right, ...decoys(right, words, rng)]
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Rng.int(rng, i + 1)
    const swap = choices[i]
    choices[i] = choices[j]
    choices[j] = swap
  }
  const at = choices.indexOf(right)
  return { word: w, choices, answerIndex: at < 0 ? 0 : at }
}

/** The word that goes missing: one with bracketed pieces, else one not read on sight, else the
 *  longest. `rng` advanced in place. */
export function missingWord(words: readonly string[], pieces: readonly MarkedSentence.GapPiece[], rng: Rng.Rng): number {
  const readable = (w: number): boolean => {
    const s = letters(words[w]).toLowerCase()
    return count(s) >= 2 && !GapRules.trickyWords.has(s)
  }
  let pool = [...new Set(pieces.map((p) => p.word))].sort((a, b) => a - b)
    .filter((w) => w >= 0 && w < words.length && readable(w))
  if (pool.length === 0) pool = words.map((_, w) => w).filter(readable)
  if (pool.length === 0) return longest(words)
  return pool[Rng.int(rng, pool.length)]
}

/** The index of the longest word (the first of equals, as Swift's `max(by:)`), 0 with none. */
function longest(words: readonly string[]): number {
  let best = 0
  for (let w = 1; w < words.length; w++) {
    if (count(letters(words[best])) < count(letters(words[w]))) best = w
  }
  return best
}

/** Two other words for `answer`, neither in the sentence: about as long (one letter either way),
 *  the first starting with the same letter when one does. `rng` advanced in place. */
export function decoys(answer: string, sentence: readonly string[], rng: Rng.Rng): string[] {
  const low = answer.toLowerCase()
  const taken = new Set(sentence.map((s) => letters(s).toLowerCase()))
  const all = vocabulary().filter((v) => v !== low && !taken.has(v))
  let near = all.filter((v) => Math.abs(count(v) - count(low)) <= 1)
  if (near.length < choiceCount - 1) near = all
  const out: string[] = []
  const sameFirst = near.filter((v) => first(v) === first(low))
  if (sameFirst.length > 0) out.push(sameFirst[Rng.int(rng, sameFirst.length)])
  while (out.length < choiceCount - 1) {
    const rest = near.filter((v) => !out.includes(v))
    if (rest.length === 0) break
    out.push(rest[Rng.int(rng, rest.length)])
  }
  const capital = isUppercase(first(answer))
  return out.map((v) => (capital ? first(v).toUpperCase() + Array.from(v).slice(1).join('') : v))
}

let vocabularyMade: readonly string[] | null = null

/** Every word of the reading pool and the tree's last lines, lower case, two letters or more, no
 *  repeats, sorted. A Swift lazy `static let`: computed on first use (it reads `Phrases.all` and
 *  `ClimbSentences.finals`, which a module never reads at load). */
export function vocabulary(): readonly string[] {
  if (vocabularyMade !== null) return vocabularyMade
  const texts = [...Phrases.all.flatMap((p) => p.variants), ...ClimbSentences.finals.map((s) => s.text)]
  const words = new Set<string>()
  for (const text of texts) {
    for (const piece of text.split(' ')) {
      if (piece.length === 0) continue
      words.add(letters(piece).toLowerCase())
    }
  }
  vocabularyMade = [...words].filter((w) => count(w) >= 2).sort()
  return vocabularyMade
}

/** `word` without the punctuation the sign draws but doesn't read (`SentenceSign.Tuning.marks`). */
export function letters(word: string): string {
  return Array.from(word).filter((c) => !SentenceSign.Tuning.marks.has(c)).join('')
}

/** A seed from the sentence's id (the same every run; never 0): FNV-1a over its UTF-8 bytes. */
function seed(id: string): number {
  let h = 2166136261
  for (const b of new TextEncoder().encode(id)) h = Math.imul(h ^ b, 16777619) >>> 0
  return (h | 1) >>> 0
}

/** Swift's `String.count`: characters, not UTF-16 units. */
function count(s: string): number {
  return Array.from(s).length
}

/** Swift's `String.first` as a string ("" when empty). */
function first(s: string): string {
  return Array.from(s)[0] ?? ''
}

/** Swift's `Character.isUppercase`. */
function isUppercase(c: string): boolean {
  return /\p{Lu}/u.test(c)
}
