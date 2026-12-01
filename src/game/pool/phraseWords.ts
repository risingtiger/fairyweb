// Port of FairyWings/Game/Pool/PhraseWords.swift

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
//
// Every word is plain ASCII, so a string's `length` is Swift's `count` of characters.

import type * as ClosedRange from '../../engine/core/closedRange'
import * as Rng from '../../engine/core/rng'
import * as GapSentence from '../reading/gapSentence'
import * as MarkedSentence from '../reading/markedSentence'
import * as SentenceSign from '../reading/sentenceSign'

/** Word (lower case, no punctuation) → its marked ways (empty for a word read on sight). */
export const marks: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ['a', []], ['acorn', ['a[c][or][n]']], ['across', ['a[c][r][o]ss']], ['am', ['[a][m]']], ['an', ['[a][n]']],
  ['and', ['[a][n][d]']], ['around', ['arou[n][d]']], ['at', ['[a][t]']],
  ['baby', ['[b]a[b]y']], ['ball', ['[b]all']], ['bark', ['[b][ar][k]']], ['bath', ['[b][a][th]']],
  ['bee', ['[b][ee]']], ['bench', ['[b][e][n][ch]']], ['boat', ['[b][oa][t]']], ['buzzes', ['[b][u]zzes']],
  ['big', ['[b][i][g]']], ['bird', ['[b][ir][d]']], ['black', ['[b][l][a][ck]']], ['blue', []],
  ['book', ['[b][oo][k]']], ['bouncy', ['[b]ou[n]cy']], ['box', ['[b][o]x']], ['boy', ['[b]oy']],
  ['branch', ['[b][r][a][n][ch]']], ['bridge', ['[b][r][i]dge']], ['bright', ['[b][r][igh][t]']],
  ['brother', ['[b][r]o[th][er]']], ['bug', ['[b][u][g]']], ['butterfly', ['[b][u]tt[er][f][l]y']], ['by', []],
  ['campfire', ['[c][a][m][p][f]ire']], ['can', ['[c][a][n]']], ['car', ['[c][ar]']], ['carrot', ['[c]arro[t]']],
  ['castle', ['[c][a][s]tle']], ['cat', ['[c][a][t]']], ['chick', ['[ch][i][ck]']], ['clever', ['[c][l][e][v][er]']],
  ['cold', ['[c]o[l][d]']], ['cow', ['[c][ow]']], ['cozy', ['[c]o[z]y']], ['cream', ['[c][r][ea][m]']],
  ['crown', ['[c][r][ow][n]']], ['crunchy', ['[c][r][u][n][ch]y']], ['cupcake', ['[c][u][p][c]a[k]e']],
  ['daddy', ['[d][a]ddy']], ['dances', ['[d][a][n]ces']], ['dancing', ['[d][a][n]c[ing]']], ['dash', ['[d][a][sh]']],
  ['dashes', ['[d][a][sh]es']], ['dish', ['[d][i][sh]']], ['dogs', ['[d][o][g][s]']], ['doll', ['[d][o]ll']],
  ['dolphin', ['[d][o][l]ph[i][n]']], ['dot', ['[d][o][t]']], ['dots', ['[d][o][t][s]']], ['down', ['[d][ow][n]']],
  ['dragon', ['[d][r][a][g]o[n]']], ['drives', ['[d][r]ives']], ['duck', ['[d][u][ck]']],
  ['eats', ['[ea][t][s]']], ['elephant', ['[e][l]epha[n][t]']],
  ['fat', ['[f][a][t]']], ['fish', ['[f][i][sh]']], ['flap', ['[f][l][a][p]']], ['flower', ['[f][l][ow][er]']],
  ['fluffy', ['[f][l][u]ffy']], ['fly', []], ['food', ['[f][oo][d]']], ['for', ['[f][or]']], ['fox', ['[f][o]x']],
  ['frog', ['[f][r][o][g]']], ['frozen', ['[f][r]o[z]e[n]']], ['from', ['[f][r]om']],
  ['get', ['[g][e][t]']], ['girl', ['[g][ir][l]']], ['glass', ['[g][l][a]ss']], ['glowing', ['[g][l][ow][ing]']],
  ['glows', ['[g][l][ow][s]']], ['goat', ['[g][oa][t]']], ['gold', ['[g]o[l][d]']], ['grab', ['[g][r][a][b]']],
  ['green', ['[g][r][ee][n]']], ['grin', ['[g][r][i][n]']],
  ['hangs', ['[h][a]ng[s]']], ['happy', ['[h][a]ppy']], ['hat', ['[h][a][t]']], ['hay', ['[h][ay]']],
  ['helped', ['[h][e][l][p]ed']], ['helps', ['[h][e][l][p][s]']], ['her', ['[h][er]']], ['high', ['[h][igh]']],
  ['his', ['[h][i]s']], ['holds', ['[h]o[l][d][s]']], ['hop', ['[h][o][p]']], ['hopping', ['[h][o]pp[ing]']],
  ['hops', ['[h][o][p][s]']], ['horse', ['[h][or][s]e']], ['howls', ['[h][ow][l][s]']],
  ['i', []], ['ice', []], ['iceberg', ['ice[b][er][g]']], ['igloo', ['[i][g][l][oo]']], ['in', ['[i][n]']],
  ['is', ['[i]s']],
  ['jump', ['[j][u][m][p]']],
  ['king', ['[k][ing]']], ['kite', ['[k]i[t]e']],
  ['jumps', ['[j][u][m][p][s]']],
  ['lady', ['[l]a[d]y']], ['land', ['[l][a][n][d]']], ['lantern', ['[l][a][n][t][er][n]']], ['leaf', ['[l][ea][f]']],
  ['leaps', ['[l][ea][p][s]']], ['log', ['[l][o][g]']], ['look', ['[l][oo][k]']], ['looks', ['[l][oo][k][s]']],
  ['lots', ['[l][o][t][s]']],
  ['makes', ['[m]a[k]es']], ['mama', ['[m]a[m]a']], ['milk', ['[m][i][l][k]']], ['moon', ['[m][oo][n]']],
  ['mushroom', ['[m][u][sh][r][oo][m]']],
  ['near', ['[n]ear']], ['nest', ['[n][e][s][t]']], ['next', ['[n][e]x[t]']], ['no', ['[n]o']],
  ['of', []], ['old', ['o[l][d]']], ['on', ['[o][n]']], ['over', ['o[v][er]']], ['owl', ['[ow][l]']],
  ['penguin', ['[p][e][n][g]ui[n]']], ['pig', ['[p][i][g]']], ['pillow', ['[p][i]ll[ow]']], ['pink', ['[p][i][n][k]']],
  ['plate', ['[p][l]a[t]e']], ['plays', ['[p][l][ay][s]']], ['popcorn', ['[p][o][p][c][or][n]']],
  ['pops', ['[p][o][p][s]']], ['pot', ['[p][o][t]']], ['puppy', ['[p][u]ppy']], ['purple', []],
  ['queen', ['[qu][ee][n]']],
  ['rabbit', ['[r][a]bb[i][t]']], ['rainbow', ['[r][ai][n][b][ow]']], ['red', ['[r][e][d]', 'r[ed]']],
  ['rest', ['[r][e][s][t]']], ['rests', ['[r][e][s][t][s]']], ['robin', ['[r][o][b][i][n]']],
  ['runs', ['[r][u][n][s]']], ['rush', ['[r][u][sh]']],
  ['shark', ['[sh][ar][k]']], ['sheep', ['[sh][ee][p]']], ['shines', ['[sh]ines']], ['shiny', ['[sh]i[n]y']],
  ['ship', ['[sh][i][p]']], ['silly', ['[s][i]lly']], ['sing', ['[s][ing]']], ['sings', ['[s][ing][s]']],
  ['sister', ['[s][i][s][t][er]']], ['sit', ['[s][i][t]']], ['skip', ['[s][k][i][p]']], ['sky', []],
  ['slow', ['[s][l][ow]']], ['snail', ['[s][n][ai][l]']], ['snowman', ['[s][n][ow][m][a][n]']], ['soooo', ['[s]oooo']],
  ['sparkles', ['[s][p][ar][k]les']], ['sparkling', ['[s][p][ar][k][l][ing]']], ['spinning', ['[s][p][i]nn[ing]']],
  ['spins', ['[s][p][i][n]s']], ['splashed', ['[s][p][l][a][sh]ed']], ['splashes', ['[s][p][l][a][sh]es']],
  ['spot', ['[s][p][o][t]']], ['spots', ['[s][p][o][t][s]']], ['sprays', ['[s][p][r][ay][s]']],
  ['squirrel', ['[s][qu][ir]re[l]']], ['stands', ['[s][t][a][n][d][s]']], ['star', ['[s][t][ar]']],
  ['starfish', ['[s][t][ar][f][i][sh]']], ['step', ['[s][t][e][p]']], ['stomps', ['[s][t][o][m][p][s]']],
  ['stone', ['[s][t]o[n]e']], ['stop', ['[s][t][o][p]']], ['striped', ['[s][t][r]i[p]ed']],
  ['swims', ['[s][w][i][m][s]']],
  ['tasty', ['[t]a[s][t]y']], ['tent', ['[t][e][n][t]']], ['that', ['[th][a][t]']], ['the', []],
  ['tiger', ['[t]i[g][er]']], ['to', []], ['tooth', ['[t][oo][th]']], ['top', ['[t][o][p]']],
  ['trots', ['[t][r][o][t][s]']], ['truck', ['[t][r][u][ck]']], ['tub', ['[t][u][b]']], ['turtle', ['[t][ur][t]le']],
  ['twirls', ['[t][w][ir][l][s]']],
  ['up', ['[u][p]']],
  ['water', ['[w]a[t][er]']], ['wave', ['[w]a[v]e']], ['waves', ['[w]a[v]es']], ['whale', ['[wh]a[l]e']],
  ['went', ['[w][e][n][t]']], ['wings', ['[w][ing]s']], ['with', ['[w][i][th]']], ['woman', ['[w]o[m]an']],
  ['words', ['[w]or[d][s]']], ['worms', ['[w]or[m][s]']],
  ['yellow', []], ['yummy', ['y[u]mmy']],
  ['zebra', ['[z]e[b][r]a']], ['zip', ['[z][i][p]']], ['zoom', ['[z][oo][m]']], ['zooms', ['[z][oo][m]s']],
])

/** One sound that may go missing from a word: its first letter and its letters (lower case). */
export type Sound = { first: number; text: string }

/** Each word's sounds, every way it's marked, in order (by first letter, then length). */
const soundCache: ReadonlyMap<string, readonly Sound[]> = makeSoundCache()

/** The sounds that may go missing from `word` (any case, punctuation ignored), every way it's
 *  marked, in order (by first letter, then length); empty for a word that isn't here. */
export function sounds(word: string): readonly Sound[] {
  return soundCache.get(letters(word).toLowerCase()) ?? []
}

/** Every sound any word of the pool can leave out (lower case), vowels first, then the other single
 *  letters, then the letter teams, each in alphabetical order: the grown-up's list to pick from. */
export const allSounds: readonly string[] = makeAllSounds()

/** Every piece `words` could leave out, in reading order (a word's pieces may overlap). */
export function candidates(words: readonly string[]): MarkedSentence.GapPiece[] {
  const out: MarkedSentence.GapPiece[] = []
  words.forEach((word, w) => wordCandidates(out, w, word))
  return out
}

/** Word `w`'s pieces, spelt as the word has them, appended to `out`. */
function wordCandidates(out: MarkedSentence.GapPiece[], w: number, word: string): void {
  for (const s of sounds(word)) {
    const end = s.first + s.text.length
    if (end <= word.length) out.push({ word: w, first: s.first, text: word.slice(s.first, end) })
  }
}

/** The pieces `words` leaves out the fill-the-gaps way. `sounds` (lower case; null: any): only
 *  pieces that are one of them, all of them as far as the tray holds. Otherwise `count` pieces (as
 *  many as there are, if fewer), vowels and letter teams first, spread over the words. Never two
 *  that overlap; never more letters than the tray holds (`GapSentence.Tuning.maxPieces`); in
 *  reading order. `rng` is advanced in place (Swift `inout`). Event time. */
export function pieces(
  words: readonly string[], count: ClosedRange.ClosedRange, sounds: ReadonlySet<string> | null = null, rng: Rng.Rng,
): MarkedSentence.GapPiece[] {
  const all = candidates(words)
  const tray: Tray = { chosen: [], letters: 0 }
  if (sounds !== null) takeSounds(tray, all, sounds, rng)
  else takeAny(tray, all, count, rng)
  return tray.chosen.sort((a, b) => a.word - b.word || a.first - b.first)
}

/** The pieces taken so far and how many letters they hold. */
type Tray = { chosen: MarkedSentence.GapPiece[]; letters: number }

/** `p` fits: the tray has room for its letters and it overlaps none taken. */
function fits(tray: Tray, p: MarkedSentence.GapPiece): boolean {
  const room = GapSentence.Tuning.maxPieces
  const n = p.text.length
  return tray.letters + n <= room
    && !tray.chosen.some((q) => q.word === p.word && q.first < p.first + n && p.first < q.first + q.text.length)
}

function take(tray: Tray, p: MarkedSentence.GapPiece): void {
  tray.chosen.push(p)
  tray.letters += p.text.length
}

/** Every piece that's one of the sounds, the longer of two that overlap; shuffled so a full tray
 *  leaves out different ones each time. */
function takeSounds(
  tray: Tray, all: readonly MarkedSentence.GapPiece[], sounds: ReadonlySet<string>, rng: Rng.Rng,
): void {
  const pool = all.filter((p) => sounds.has(p.text.toLowerCase()))
  shuffle(pool, rng)
  pool.sort((a, b) => b.text.length - a.text.length)
  for (const p of pool) {
    if (fits(tray, p)) take(tray, p)
  }
}

/** `count` pieces, vowels and letter teams first: one a word before a second from the same word. */
function takeAny(
  tray: Tray, all: readonly MarkedSentence.GapPiece[], count: ClosedRange.ClosedRange, rng: Rng.Rng,
): void {
  const want = count.lowerBound + Rng.int(rng, count.upperBound - count.lowerBound + 1)
  const first = all.filter(strong)
  const second = all.filter((p) => !strong(p))
  shuffle(first, rng)
  shuffle(second, rng)
  const order = [...first, ...second]
  // One a word before a second from the same word.
  for (let round = 0; round < 2; round++) takeRound(tray, order, want, round)
}

/** One pass of `takeAny` over `order`: each piece that fits, while fewer than `want` are taken,
 *  if its word gives no more than `round` already. */
function takeRound(tray: Tray, order: readonly MarkedSentence.GapPiece[], want: number, round: number): void {
  for (const p of order) {
    if (tray.chosen.length >= want || !fits(tray, p)) continue
    const inWord = tray.chosen.filter((q) => q.word === p.word).length
    if (inWord <= round) take(tray, p)
  }
}

/** A vowel or a letter team. */
function strong(p: MarkedSentence.GapPiece): boolean {
  return p.text.length > 1 || 'aeiouAEIOU'.includes(p.text)
}

/** Swift's `shuffle`: from the last down, each swapped with one at or before it. */
function shuffle<T>(a: T[], rng: Rng.Rng): void {
  if (a.length <= 1) return
  for (let i = a.length - 1; i > 0; i--) {
    const j = Rng.int(rng, i + 1)
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
}

function makeSoundCache(): Map<string, Sound[]> {
  const out = new Map<string, Sound[]>()
  for (const [word, ways] of marks) out.set(word, wordSounds(ways))
  return out
}

/** One word's sounds, every way it's marked (no two the same), by first letter, then length. */
function wordSounds(ways: readonly string[]): Sound[] {
  const all: Sound[] = []
  for (const way of ways) addSounds(all, way)
  return all.sort((a, b) => a.first - b.first || a.text.length - b.text.length)
}

/** The pieces of one marked way not yet in `all`, appended in order (lower case). */
function addSounds(all: Sound[], way: string): void {
  for (const p of MarkedSentence.create(way).pieces) {
    const text = p.text.toLowerCase()
    if (!all.some((s) => s.first === p.first && s.text === text)) all.push({ first: p.first, text })
  }
}

function makeAllSounds(): string[] {
  const set = new Set<string>()
  for (const ways of marks.values()) {
    for (const way of ways) addPieceTexts(set, way)
  }
  return [...set].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))
}

/** The letters of each piece of one marked way, lower case, into `set`. */
function addPieceTexts(set: Set<string>, way: string): void {
  for (const p of MarkedSentence.create(way).pieces) set.add(p.text.toLowerCase())
}

/** Vowels first, then the other single letters, then the letter teams. */
function rank(s: string): number {
  if (s.length > 1) return 2
  return 'aeiou'.includes(s) ? 0 : 1
}

/** `WordPick.letters(of:)`: `word` without the punctuation the sign draws but doesn't read
 *  (`SentenceSign.Tuning.marks`).
 *  NOTE: the same filter as `WordPick.letters`, written here rather than called: WordPick reads the
 *  pool, so calling it would tie the two modules into an import cycle. */
function letters(word: string): string {
  return Array.from(word).filter((c) => !SentenceSign.Tuning.marks.has(c)).join('')
}
