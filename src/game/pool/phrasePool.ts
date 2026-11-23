// Port of FairyWings/Game/Pool/PhrasePool.swift
// SKELETON: signatures only

// Picks the reading challenges' phrases from the pool (`Phrases.all`), for every level: at random,
// as the grown-up weighted them, among the ones switched on and in the difficulty range (and, the
// fill-the-gaps way with sounds picked, only phrases with one of them), lately read ones much less
// likely; then a word order at random and the pieces left out. All event time.
// (`PhraseSettings` and `PhraseChoice` are their own modules.)

import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import type * as PhonicsSettings from '../config/phonicsSettings'
import type * as SentenceOption from '../../hud/sentenceOption'
import { notPorted } from '../notPorted'
import type * as Phrase from './phrase'
import type * as PhraseChoice from './phraseChoice'
import * as Phrases from './phrases'
import type * as PhraseSettings from './phraseSettings'

/** How many pieces a challenge leaves out with no sounds picked: Levels 1 and 2 a few, the clouds
 *  and the dragons more. */
export const fewGaps = closed(2, 4)
export const moreGaps = closed(3, 5)

/** A lately read phrase is this much less likely. */
export const recentOdds = 0.08

/** `count` challenges (different phrases while there are enough), read `mode`'s way. */
export function pick(
  _count: number, _settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode, _gaps: ClosedRange.ClosedRange,
  _pool: readonly Phrase.Phrase[] = Phrases.all,
): PhraseChoice.PhraseChoice[] {
  return notPorted('PhrasePool.pick')
}

/** One more challenge, not one of `avoiding` (ids) while there are others; null if the pool is
 *  empty. */
export function pickOne(
  _settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode, _gaps: ClosedRange.ClosedRange, _avoiding: ReadonlySet<string> = new Set(),
  _pool: readonly Phrase.Phrase[] = Phrases.all,
): PhraseChoice.PhraseChoice | null {
  return notPorted('PhrasePool.pickOne')
}

/** `phrase` could come up now: on, in the range and (the fill-the-gaps way with sounds picked) with
 *  one of them. */
export function allows(_phrase: Phrase.Phrase, _settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode): boolean {
  return notPorted('PhrasePool.allows')
}

/** The phrases that could come up: those `allows` lets through; if none, the rules loosened one at
 *  a time (the sounds, then the range, then on/off) so a challenge always has one. */
export function eligible(_pool: readonly Phrase.Phrase[], _settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode): Phrase.Phrase[] {
  return notPorted('PhrasePool.eligible')
}

/** The challenge for `phrase`: a word order at random (one with a picked sound, if that's what's
 *  asked) and its pieces. */
export function choice(_phrase: Phrase.Phrase, _settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode, _gaps: ClosedRange.ClosedRange): PhraseChoice.PhraseChoice {
  return notPorted('PhrasePool.choice')
}

/** `c` as its challenge reads it now it begins: if the grown-up has since ruled its phrase out
 *  (switched off, out of the range, or — the fill-the-gaps way — without the sounds picked), another
 *  phrase (not one of `avoiding` while there are others); otherwise the same phrase, its gaps
 *  picked again for the sounds picked now (in another word order if this one has none of them). */
export function refresh(
  _c: PhraseChoice.PhraseChoice, _settings: PhraseSettings.PhraseSettings, _mode: PhonicsSettings.ReadingMode, _gaps: ClosedRange.ClosedRange,
  _avoiding: ReadonlySet<string> = new Set(), _pool: readonly Phrase.Phrase[] = Phrases.all,
): PhraseChoice.PhraseChoice {
  return notPorted('PhrasePool.refresh')
}

/** The same phrase and word order, its pieces picked again (the grown-up changed the sounds). */
export function repick(_c: PhraseChoice.PhraseChoice, _settings: PhraseSettings.PhraseSettings, _gaps: ClosedRange.ClosedRange): PhraseChoice.PhraseChoice {
  return notPorted('PhrasePool.repick')
}

/** The phrase with this id (a phrase's or one of its word orders'), in that word order, its pieces
 *  picked; null if there's none. Swift `choice(forId:settings:gaps:)`. */
export function choiceForId(_id: string, _settings: PhraseSettings.PhraseSettings, _gaps: ClosedRange.ClosedRange = fewGaps): PhraseChoice.PhraseChoice | null {
  return notPorted('PhrasePool.choice(forId:)')
}

/** Every sentence any level can read, for the grown-ups panel's "reading now": each word order of
 *  each phrase (with what to look for), and the tree's last lines. */
export function sentenceOptions(): SentenceOption.SentenceOption[] {
  return notPorted('PhrasePool.sentenceOptions')
}

/** `v` held inside the integer range (the Swift `extension ClosedRange where Bound == Int`). */
export function clamp(_range: ClosedRange.ClosedRange, _v: number): number {
  return notPorted('ClosedRange.clamp')
}
