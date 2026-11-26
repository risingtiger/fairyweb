// Port of FairyWings/Game/Pool/PhrasePool.swift

// Picks the reading challenges' phrases from the pool (`Phrases.all`), for every level: at random,
// as the grown-up weighted them, among the ones switched on and in the difficulty range (and, the
// fill-the-gaps way with sounds picked, only phrases with one of them), lately read ones much less
// likely; then a word order at random and the pieces left out. All event time.
// (`PhraseSettings` and `PhraseChoice` are their own modules.)

import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import * as Rng from '../../engine/core/rng'
import * as SentenceOption from '../../hud/sentenceOption'
import * as ClimbSentences from '../climbReading/climbSentences'
import type * as PhonicsSettings from '../config/phonicsSettings'
import * as Phrase from './phrase'
import * as PhraseChoice from './phraseChoice'
import * as Phrases from './phrases'
import * as PhraseSettings from './phraseSettings'
import * as PhraseWords from './phraseWords'
import type * as MarkedSentence from '../reading/markedSentence'

/** How many pieces a challenge leaves out with no sounds picked: Levels 1 and 2 a few, the clouds
 *  and the dragons more. */
export const fewGaps = closed(2, 4)
export const moreGaps = closed(3, 5)

/** A lately read phrase is this much less likely. */
export const recentOdds = 0.08

/** `count` challenges (different phrases while there are enough), read `mode`'s way. */
export function pick(
  count: number, settings: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange,
  pool: readonly Phrase.Phrase[] = Phrases.all,
): PhraseChoice.PhraseChoice[] {
  const out: PhraseChoice.PhraseChoice[] = []
  const taken = new Set<string>()
  const candidates = eligible(pool, settings, mode)
  for (let n = 0; n < count; n++) {
    const fresh = candidates.filter((p) => !taken.has(p.id))
    const phrase = draw(fresh.length === 0 ? candidates : fresh, settings)
    if (phrase === null) break
    taken.add(phrase.id)
    out.push(choice(phrase, settings, mode, gaps))
  }
  PhraseSettings.noteRead(settings, out.map((c) => c.phrase.id))
  return out
}

/** One more challenge, not one of `avoiding` (ids) while there are others; null if the pool is
 *  empty. */
export function pickOne(
  settings: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange, avoiding: ReadonlySet<string> = new Set(),
  pool: readonly Phrase.Phrase[] = Phrases.all,
): PhraseChoice.PhraseChoice | null {
  const candidates = eligible(pool, settings, mode)
  const fresh = candidates.filter((p) => !avoiding.has(p.id))
  const phrase = draw(fresh.length === 0 ? candidates : fresh, settings)
  if (phrase === null) return null
  PhraseSettings.noteRead(settings, [phrase.id])
  return choice(phrase, settings, mode, gaps)
}

/** `phrase` could come up now: on, in the range and (the fill-the-gaps way with sounds picked) with
 *  one of them. */
export function allows(phrase: Phrase.Phrase, settings: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode): boolean {
  if (!PhraseSettings.isUsed(settings, phrase.id)) return false
  const d = PhraseSettings.difficulty(settings, phrase)
  if (d < settings.difficultyFrom || d > settings.difficultyTo) return false
  const sounds = settings.sounds
  if (mode !== 'fillGaps' || sounds === null) return true
  return phrase.variants.some((_, v) => hasSound(Phrase.words(phrase, v), sounds))
}

/** The phrases that could come up: those `allows` lets through; if none, the rules loosened one at
 *  a time (the sounds, then the range, then on/off) so a challenge always has one. */
export function eligible(pool: readonly Phrase.Phrase[], settings: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode): Phrase.Phrase[] {
  const strict = pool.filter((p) => allows(p, settings, mode))
  if (strict.length > 0) return strict
  const inRange = pool.filter((p) => allows(p, settings, 'wholeSentence'))
  if (inRange.length > 0) return inRange
  const used = pool.filter((p) => PhraseSettings.isUsed(settings, p.id))
  return used.length === 0 ? [...pool] : used
}

/** The challenge for `phrase`: a word order at random (one with a picked sound, if that's what's
 *  asked) and its pieces. */
export function choice(phrase: Phrase.Phrase, settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange): PhraseChoice.PhraseChoice {
  let orders = phrase.variants.map((_, v) => v)
  const sounds = settings.sounds
  if (sounds !== null) {
    const withSound = orders.filter((v) => hasSound(Phrase.words(phrase, v), sounds))
    if (withSound.length > 0) orders = withSound
  }
  const variant = orders[Rng.int(settings.rng, orders.length)]
  const words = Phrase.words(phrase, variant)
  return PhraseChoice.create(phrase, variant, words, piecesFor(words, settings, gaps))
}

/** `c` as its challenge reads it now it begins: if the grown-up has since ruled its phrase out
 *  (switched off, out of the range, or — the fill-the-gaps way — without the sounds picked), another
 *  phrase (not one of `avoiding` while there are others); otherwise the same phrase, its gaps
 *  picked again for the sounds picked now (in another word order if this one has none of them). */
export function refresh(
  c: PhraseChoice.PhraseChoice, settings: PhraseSettings.PhraseSettings, mode: PhonicsSettings.ReadingMode, gaps: ClosedRange.ClosedRange,
  avoiding: ReadonlySet<string> = new Set(), pool: readonly Phrase.Phrase[] = Phrases.all,
): PhraseChoice.PhraseChoice {
  if (!allows(c.phrase, settings, mode)) {
    return pickOne(settings, mode, gaps, new Set([...avoiding, c.phrase.id]), pool) ?? repick(c, settings, gaps)
  }
  const sounds = settings.sounds
  if (mode === 'fillGaps' && sounds !== null && !hasSound(c.words, sounds)) {
    return choice(c.phrase, settings, mode, gaps)
  }
  return repick(c, settings, gaps)
}

/** The same phrase and word order, its pieces picked again (the grown-up changed the sounds). */
export function repick(c: PhraseChoice.PhraseChoice, settings: PhraseSettings.PhraseSettings, gaps: ClosedRange.ClosedRange): PhraseChoice.PhraseChoice {
  return PhraseChoice.create(c.phrase, c.variant, c.words, piecesFor(c.words, settings, gaps))
}

/** The phrase with this id (a phrase's or one of its word orders'), in that word order, its pieces
 *  picked; null if there's none. Swift `choice(forId:settings:gaps:)`. */
export function choiceForId(id: string, settings: PhraseSettings.PhraseSettings, gaps: ClosedRange.ClosedRange = fewGaps): PhraseChoice.PhraseChoice | null {
  for (const phrase of Phrases.all) {
    const v = phrase.variants.findIndex((text) => Phrase.slug(text) === id)
    if (v < 0) continue
    const words = Phrase.words(phrase, v)
    return PhraseChoice.create(phrase, v, words, PhraseWords.pieces(words, gaps, null, settings.rng))
  }
  return null
}

/** Every sentence any level can read, for the grown-ups panel's "reading now": each word order of
 *  each phrase (with what to look for), and the tree's last lines. */
export function sentenceOptions(): SentenceOption.SentenceOption[] {
  const options = Phrases.all.flatMap((phrase) =>
    phrase.variants.map((text) => SentenceOption.create(Phrase.slug(text), text, phrase.hint)))
  return [...options, ...ClimbSentences.finals.map((f) => SentenceOption.create(f.id, f.text, f.hint))]
}

/** `v` held inside the integer range (the Swift `extension ClosedRange where Bound == Int`). */
export function clamp(range: ClosedRange.ClosedRange, v: number): number {
  return Math.min(Math.max(v, range.lowerBound), range.upperBound)
}

/** Some piece `words` could leave out is one of `sounds`. */
function hasSound(words: readonly string[], sounds: ReadonlySet<string>): boolean {
  return PhraseWords.candidates(words).some((p) => sounds.has(p.text.toLowerCase()))
}

/** The pieces `words` leaves out: those of the sounds picked, if any; else (or if none of them is
 *  there) `gaps` of any. (Swift writes these two lines in `choice` and in `repick`.) */
function piecesFor(
  words: readonly string[], settings: PhraseSettings.PhraseSettings, gaps: ClosedRange.ClosedRange,
): MarkedSentence.GapPiece[] {
  let pieces: MarkedSentence.GapPiece[] = []
  if (settings.sounds !== null) pieces = PhraseWords.pieces(words, gaps, settings.sounds, settings.rng)
  if (pieces.length === 0) pieces = PhraseWords.pieces(words, gaps, null, settings.rng)
  return pieces
}

/** One phrase at random by its odds (lately read ones much less likely). */
function draw(phrases: readonly Phrase.Phrase[], settings: PhraseSettings.PhraseSettings): Phrase.Phrase | null {
  if (phrases.length === 0) return null
  const recent = new Set(settings.recent)
  const odds = phrases.map((p) =>
    PhraseSettings.odds(PhraseSettings.weight(settings, p.id)) * (recent.has(p.id) ? recentOdds : 1))
  let roll = Rng.nextDouble(settings.rng) * odds.reduce((a, b) => a + b, 0)
  for (let i = 0; i < odds.length; i++) {
    roll -= odds[i]
    if (roll < 0) return phrases[i]
  }
  return phrases[phrases.length - 1]
}
