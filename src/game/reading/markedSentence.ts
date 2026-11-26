// Port of FairyWings/Game/Reading/MarkedSentence.swift

// (`GapRules`, the file's other type with methods, is its own module, `reading/gapRules.ts`.)
// Swift's `split(separator: " ")` drops empty pieces (two spaces in a row make no empty word);
// `words` below does the same. Strings are walked by character (`Array.from`), as Swift walks
// `Character`s; every sentence is plain ASCII.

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
export function create(marked: string): MarkedSentence {
  const words: string[] = []
  const pieces: GapPiece[] = []
  splitWords(marked).forEach((raw, w) => {
    words.push(parseWord(raw, w, pieces))
  })
  return { words, pieces }
}

/** The sentence with the pieces in it ("A Big Pink Ball"). */
export function text(m: MarkedSentence): string {
  return m.words.join(' ')
}

/** The pieces to collect and fill in: as written (`grouped`), or one for every letter (Swift
 *  `pieces(grouped:)`, its label appended beside the `pieces` field). */
export function piecesGrouped(m: MarkedSentence, grouped: boolean): GapPiece[] {
  return piecesFrom(m.pieces, grouped)
}

/** `pieces` as written (`grouped`), or split into one for every letter. The Swift static
 *  `MarkedSentence.pieces(_:grouped:)`, renamed beside the field and the instance method above. */
export function piecesFrom(pieces: readonly GapPiece[], grouped: boolean): GapPiece[] {
  if (grouped) return [...pieces]
  const out: GapPiece[] = []
  for (const p of pieces) {
    Array.from(p.text).forEach((c, k) => {
      out.push({ word: p.word, first: p.first + k, text: c })
    })
  }
  return out
}

/** The sentence in runs, in reading order, each either written or one missing piece (two pieces
 *  side by side stay two runs), spaces and all: "A B", "i" (missing), "g Pink ", … For the
 *  grown-ups panel's list of sentences. */
export function runs(m: MarkedSentence): Run[] {
  const out: Run[] = []
  const plain = { text: '' }
  m.words.forEach((word, w) => {
    if (w > 0) plain.text += ' '
    wordRuns(m, w, word, plain, out)
  })
  if (plain.text !== '') out.push({ text: plain.text, missing: false })
  return out
}

/** Word `w`'s runs: its letters added to the written text in hand (`plain`), each missing piece
 *  closing that text off as a run and making one of its own. */
function wordRuns(m: MarkedSentence, w: number, word: string, plain: { text: string }, out: Run[]): void {
  const letters = Array.from(word)
  let i = 0
  while (i < letters.length) {
    const p = m.pieces.find((q) => q.word === w && q.first === i) ?? null
    if (p === null) {
      plain.text += letters[i]
      i += 1
      continue
    }
    if (plain.text !== '') out.push({ text: plain.text, missing: false })
    plain.text = ''
    out.push({ text: p.text, missing: true })
    i += Array.from(p.text).length
  }
}

/** Swift's `text.split(separator: " ")`: the words between spaces, empty ones dropped. */
function splitWords(text: string): string[] {
  return text.split(' ').filter((w) => w !== '')
}

/** One word of a marked sentence, brackets gone; its bracketed pieces appended to `pieces`. */
function parseWord(raw: string, w: number, pieces: GapPiece[]): string {
  let word = ''
  let open: string | null = null
  for (const c of Array.from(raw)) {
    if (c === '[') {
      open = ''
      continue
    }
    if (c === ']') {
      if (open !== null && open !== '') {
        pieces.push({ word: w, first: Array.from(word).length - Array.from(open).length, text: open })
      }
      open = null
      continue
    }
    word += c
    if (open !== null) open += c
  }
  return word
}
