// Port of FairyWings/Game/Pool/PhrasePool.swift (PhraseSettings)
// SKELETON: signatures only

// The grown-up's say over the reading pool (the grown-ups panel's "Reading challenge phrases",
// "Select phonics sounds" and difficulty range): per phrase, how likely it is to come up (`weight`,
// −10…10), how hard it is (`difficulty`, 1…10, the pool's own rating until changed) and whether
// it's used at all; which difficulties come up (`difficultyFrom`…`difficultyTo`); and, the
// fill-the-gaps way, which sounds fly at her (`sounds`; null: any). Kept in `Prefs` (the web's
// UserDefaults) when made with `store`. Also remembers the phrases read lately (not kept), so a
// level doesn't start with the ones the last one read.
//
// The Swift class is `@Observable` for SwiftUI; the DOM HUD reads the fields instead.

import { closed } from '../../engine/core/closedRange'
import type * as Rng from '../../engine/core/rng'
import { notPorted } from '../notPorted'
import type * as Phrase from './phrase'

/** One phrase's changes from the pool's own (stored in Prefs as JSON, the Swift `Codable` keys). */
export type Entry = {
  weight: number
  difficulty: number | null
  used: boolean
}

/** Swift's `Entry()`: weight 0, no difficulty, used. */
export function makeEntry(): Entry {
  return notPorted('PhraseSettings.Entry.init')
}

/** The entry changes nothing (weight 0, no difficulty, used). */
export function isDefault(_entry: Entry): boolean {
  return notPorted('PhraseSettings.Entry.isDefault')
}

export const weights = closed(-10, 10)
export const difficulties = closed(1, 10)

/** Prefs keys (the iOS UserDefaults keys). */
export const Key = {
  entries: 'pool.entries',
  from: 'pool.difficultyFrom',
  to: 'pool.difficultyTo',
  sounds: 'pool.sounds',
} as const

/** The phrases read lately are remembered up to this many. */
export const remember = 24

export type PhraseSettings = {
  /** Changed phrases only (by `Phrase.id`). Written only by the functions below (each change is
   *  saved when kept). */
  readonly entries: ReadonlyMap<string, Entry>
  /** Only phrases this hard or harder come up, and no harder than `difficultyTo` (set both with
   *  `setDifficulty`). */
  readonly difficultyFrom: number
  readonly difficultyTo: number
  /** The sounds that fly at her the fill-the-gaps way (lower case, `PhraseWords.allSounds`); null:
   *  any. With some picked, only phrases with one of them come up that way. Change it with
   *  `setSounds` (the Swift `didSet` saves it). */
  readonly sounds: ReadonlySet<string> | null
  /** The phrases read lately (ids, newest last), at most `remember`. Read only. */
  readonly recent: readonly string[]
  /** The pool's dice (a new throw each run; tests seed it). */
  rng: Rng.Rng
  // + private state (whether it is kept in Prefs)
}

/** Settings kept in Prefs when `store` (false: just for now — tests, previews; the Swift
 *  `store: UserDefaults?`), loading what was kept. `seed` (null: a new one each time) seeds the
 *  picks. Load time. */
export function create(_store = false, _seed: number | null = null): PhraseSettings {
  return notPorted('PhraseSettings.create')
}

/** The range of difficulties that come up, each held to 1…10; the other end moves along when one
 *  passes it (`from` wins when both are given crossed). Null: that end as it is. */
export function setDifficulty(_s: PhraseSettings, _from: number | null = null, _to: number | null = null): void {
  return notPorted('PhraseSettings.setDifficulty(from:to:)')
}

/** The Swift `sounds` setter: changes and saves the pick. */
export function setSounds(_s: PhraseSettings, _sounds: ReadonlySet<string> | null): void {
  return notPorted('PhraseSettings.sounds.didSet')
}

// MARK: Per phrase

export function entry(_s: PhraseSettings, _id: string): Entry {
  return notPorted('PhraseSettings.entry')
}

/** How likely `id` is to come up: −10 (hardly ever) … 0 (as likely as any) … 10 (often). */
export function weight(_s: PhraseSettings, _id: string): number {
  return notPorted('PhraseSettings.weight')
}

export function setWeight(_s: PhraseSettings, _w: number, _id: string): void {
  return notPorted('PhraseSettings.setWeight')
}

/** How hard `phrase` is: the grown-up's rating, else the pool's. */
export function difficulty(_s: PhraseSettings, _phrase: Phrase.Phrase): number {
  return notPorted('PhraseSettings.difficulty')
}

/** Rates `phrase` (its own rating clears the grown-up's). Swift `setDifficulty(_:for:)`, renamed
 *  beside `setDifficulty(from:to:)`. */
export function setDifficultyFor(_s: PhraseSettings, _d: number, _phrase: Phrase.Phrase): void {
  return notPorted('PhraseSettings.setDifficulty(_:for:)')
}

/** The phrase may come up at all. */
export function isUsed(_s: PhraseSettings, _id: string): boolean {
  return notPorted('PhraseSettings.isUsed')
}

export function setUsed(_s: PhraseSettings, _on: boolean, _id: string): void {
  return notPorted('PhraseSettings.setUsed')
}

/** Every phrase back to the pool's own weight, rating and on. */
export function resetPhrases(_s: PhraseSettings): void {
  return notPorted('PhraseSettings.resetPhrases')
}

/** How much more likely than an unweighted phrase a weight makes it: ×2 every 3 steps (+10 ≈ ×10,
 *  −10 ≈ ×0.1). */
export function odds(_weight: number): number {
  return notPorted('PhraseSettings.odds')
}

/** The sounds picked are this one (or any, with none picked). */
export function soundIsOn(_s: PhraseSettings, _sound: string): boolean {
  return notPorted('PhraseSettings.soundIsOn')
}

/** Turns one sound on or off (turning every one on clears the pick). */
export function setSound(_s: PhraseSettings, _sound: string, _on: boolean): void {
  return notPorted('PhraseSettings.setSound')
}

/** `ids` were read (newest last). */
export function noteRead(_s: PhraseSettings, _ids: readonly string[]): void {
  return notPorted('PhraseSettings.noteRead')
}
