// Port of FairyWings/Game/Pool/PhrasePool.swift (PhraseSettings)

// The grown-up's say over the reading pool (the grown-ups panel's "Reading challenge phrases",
// "Select phonics sounds" and difficulty range): per phrase, how likely it is to come up (`weight`,
// −10…10), how hard it is (`difficulty`, 1…10, the pool's own rating until changed) and whether
// it's used at all; which difficulties come up (`difficultyFrom`…`difficultyTo`); and, the
// fill-the-gaps way, which sounds fly at her (`sounds`; null: any). Kept in `Prefs` (the web's
// UserDefaults) when made with `store`. Also remembers the phrases read lately (not kept), so a
// level doesn't start with the ones the last one read.
//
// The Swift class is `@Observable` for SwiftUI; the DOM HUD reads the fields instead.
//
// What is kept, under the iOS keys: `pool.entries` the changed entries as JSON (an object by phrase
// id of `{ "weight", "difficulty", "used" }`, `difficulty` left out when none, as Swift's
// `JSONEncoder` writes the `Codable` entries); `pool.difficultyFrom` and `pool.difficultyTo`
// numbers; `pool.sounds` a JSON array of the picked sounds, sorted, the key removed when none are
// picked (Swift sets the default to nil). As on iOS, a kept value is written by the observers
// (`didSet`) and not by `create`'s own loading, except a range `setDifficulty` changes.

import type * as ClosedRange from '../../engine/core/closedRange'
import { closed } from '../../engine/core/closedRange'
import { clamp } from '../../engine/core/math'
import * as Prefs from '../../engine/core/prefs'
import * as Rng from '../../engine/core/rng'
import type * as Phrase from './phrase'
import * as PhraseWords from './phraseWords'

/** One phrase's changes from the pool's own (stored in Prefs as JSON, the Swift `Codable` keys). */
export type Entry = {
  weight: number
  difficulty: number | null
  used: boolean
}

/** Swift's `Entry()`: weight 0, no difficulty, used. */
export function makeEntry(): Entry {
  return { weight: 0, difficulty: null, used: true }
}

/** The entry changes nothing (weight 0, no difficulty, used). */
export function isDefault(entry: Entry): boolean {
  return entry.weight === 0 && entry.difficulty === null && entry.used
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

/** This module's own writable view of the record (the `readonly` fields are written only here),
 *  with its private state. */
type Writable = {
  entries: Map<string, Entry>
  difficultyFrom: number
  difficultyTo: number
  sounds: ReadonlySet<string> | null
  recent: string[]
  rng: Rng.Rng
  /** Kept in Prefs (Swift's `store: UserDefaults?` is not nil). */
  store: boolean
}

/** Settings kept in Prefs when `store` (false: just for now — tests, previews; the Swift
 *  `store: UserDefaults?`), loading what was kept. `seed` (null: a new one each time) seeds the
 *  picks. Load time. */
export function create(store = false, seed: number | null = null): PhraseSettings {
  const s: Writable = {
    entries: new Map(),
    difficultyFrom: 1,
    difficultyTo: 10,
    sounds: null,
    recent: [],
    rng: Rng.create(seed ?? randomSeed()),
    store,
  }
  if (!store) return s
  const saved = loadEntries()
  if (saved !== null) s.entries = saved
  const from = Prefs.string(Key.from) !== null ? Math.trunc(Prefs.number(Key.from)) : null
  const to = Prefs.string(Key.to) !== null ? Math.trunc(Prefs.number(Key.to)) : null
  setDifficulty(s, from, to)
  const sounds = loadSounds()
  if (sounds !== null) s.sounds = new Set(sounds)
  return s
}

/** The range of difficulties that come up, each held to 1…10; the other end moves along when one
 *  passes it (`from` wins when both are given crossed). Null: that end as it is. */
export function setDifficulty(s: PhraseSettings, from: number | null = null, to: number | null = null): void {
  const w = writable(s)
  let lo = held(difficulties, from ?? w.difficultyFrom)
  let hi = held(difficulties, to ?? w.difficultyTo)
  if (lo > hi) {
    if (from !== null) hi = lo
    else lo = hi
  }
  if (lo !== w.difficultyFrom) {
    w.difficultyFrom = lo
    if (w.store) Prefs.setNumber(Key.from, lo)
  }
  if (hi !== w.difficultyTo) {
    w.difficultyTo = hi
    if (w.store) Prefs.setNumber(Key.to, hi)
  }
}

/** The Swift `sounds` setter: changes and saves the pick. */
export function setSounds(s: PhraseSettings, sounds: ReadonlySet<string> | null): void {
  const w = writable(s)
  w.sounds = sounds
  if (!w.store) return
  if (sounds === null) Prefs.remove(Key.sounds)
  else Prefs.setJson(Key.sounds, [...sounds].sort())
}

// MARK: Per phrase

export function entry(s: PhraseSettings, id: string): Entry {
  const e = s.entries.get(id) ?? null
  return e === null ? makeEntry() : { ...e }
}

/** How likely `id` is to come up: −10 (hardly ever) … 0 (as likely as any) … 10 (often). */
export function weight(s: PhraseSettings, id: string): number {
  return entry(s, id).weight
}

export function setWeight(s: PhraseSettings, w: number, id: string): void {
  const e = entry(s, id)
  e.weight = held(weights, w)
  change(writable(s), id, e)
}

/** How hard `phrase` is: the grown-up's rating, else the pool's. */
export function difficulty(s: PhraseSettings, phrase: Phrase.Phrase): number {
  return entry(s, phrase.id).difficulty ?? phrase.difficulty
}

/** Rates `phrase` (its own rating clears the grown-up's). Swift `setDifficulty(_:for:)`, renamed
 *  beside `setDifficulty(from:to:)`. */
export function setDifficultyFor(s: PhraseSettings, d: number, phrase: Phrase.Phrase): void {
  const rating = held(difficulties, d)
  const e = entry(s, phrase.id)
  e.difficulty = rating === phrase.difficulty ? null : rating
  change(writable(s), phrase.id, e)
}

/** The phrase may come up at all. */
export function isUsed(s: PhraseSettings, id: string): boolean {
  return entry(s, id).used
}

export function setUsed(s: PhraseSettings, on: boolean, id: string): void {
  const e = entry(s, id)
  e.used = on
  change(writable(s), id, e)
}

/** Switches every phrase in `ids` on or off at once, keeping each phrase's weight and difficulty. */
export function setAllUsed(s: PhraseSettings, on: boolean, ids: readonly string[]): void {
  const w = writable(s)
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!
    const e = entry(s, id)
    e.used = on
    if (isDefault(e)) w.entries.delete(id)
    else w.entries.set(id, e)
  }
  saveEntries(w)
}

/** Every phrase back to the pool's own weight, rating and on. */
export function resetPhrases(s: PhraseSettings): void {
  const w = writable(s)
  w.entries = new Map()
  saveEntries(w)
}

/** How much more likely than an unweighted phrase a weight makes it: ×2 every 3 steps (+10 ≈ ×10,
 *  −10 ≈ ×0.1). */
export function odds(weight: number): number {
  return Math.pow(2, weight / 3)
}

/** The sounds picked are this one (or any, with none picked). */
export function soundIsOn(s: PhraseSettings, sound: string): boolean {
  return s.sounds?.has(sound) ?? true
}

/** Turns one sound on or off (turning every one on clears the pick). */
export function setSound(s: PhraseSettings, sound: string, on: boolean): void {
  const picked = new Set(s.sounds ?? PhraseWords.allSounds)
  if (on) picked.add(sound)
  else picked.delete(sound)
  setSounds(s, picked.size === PhraseWords.allSounds.length ? null : picked)
}

/** `ids` were read (newest last). */
export function noteRead(s: PhraseSettings, ids: readonly string[]): void {
  const w = writable(s)
  w.recent = w.recent.filter((id) => !ids.includes(id))
  w.recent.push(...ids)
  if (w.recent.length > remember) w.recent.splice(0, w.recent.length - remember)
}

/** `v` held inside the range: Swift's `ClosedRange<Int>.clamp` (the extension in PhrasePool.swift,
 *  `PhrasePool.clamp` here), written out to keep this module out of an import cycle with the pool. */
function held(range: ClosedRange.ClosedRange, v: number): number {
  return clamp(v, range.lowerBound, range.upperBound)
}

/** The record as this module writes it (every record is made by `create`, so it is one). */
function writable(s: PhraseSettings): Writable {
  return s as Writable
}

/** Swift's private `change(_:_:)`: keeps `e` for `id`, or forgets the id when `e` changes nothing;
 *  the entries' `didSet` saves them. */
function change(w: Writable, id: string, e: Entry): void {
  if (isDefault(e)) w.entries.delete(id)
  else w.entries.set(id, e)
  saveEntries(w)
}

/** The entries' `didSet`: kept as Swift's `JSONEncoder` writes them (no `difficulty` key for none). */
function saveEntries(w: Writable): void {
  if (!w.store) return
  const out: Record<string, { weight: number; difficulty?: number; used: boolean }> = {}
  for (const [id, e] of w.entries) {
    out[id] = e.difficulty === null
      ? { weight: e.weight, used: e.used }
      : { weight: e.weight, difficulty: e.difficulty, used: e.used }
  }
  Prefs.setJson(Key.entries, out)
}

/** The kept entries, or null when there are none or they don't decode (Swift's `try?
 *  JSONDecoder().decode`: one bad entry and none are read). */
function loadEntries(): Map<string, Entry> | null {
  const raw = readJson(Key.entries)
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out = new Map<string, Entry>()
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const e = decodeEntry(value)
    if (e === null) return null
    out.set(id, e)
  }
  return out
}

/** One `Entry` as Swift decodes it: `weight` and `used` required, `difficulty` an optional whole
 *  number. */
function decodeEntry(value: unknown): Entry | null {
  if (value === null || typeof value !== 'object') return null
  const v = value as EntryFile
  const difficulty = v.difficulty ?? null
  if (!Number.isInteger(v.weight) || typeof v.used !== 'boolean') return null
  if (difficulty !== null && !Number.isInteger(difficulty)) return null
  return { weight: v.weight as number, difficulty: difficulty as number | null, used: v.used }
}

/** A kept entry's JSON as it may be (a key left out, or the wrong type). */
type EntryFile = { weight?: unknown; difficulty?: unknown; used?: unknown }

/** The kept sounds (Swift's `stringArray(forKey:)`: null unless an array of strings). */
function loadSounds(): string[] | null {
  const raw = readJson(Key.sounds)
  if (!Array.isArray(raw) || !raw.every((x) => typeof x === 'string')) return null
  return raw as string[]
}

/** A kept JSON value, or null when there's none or it doesn't parse. */
function readJson(key: string): unknown {
  try {
    return Prefs.json<unknown>(key)
  } catch {
    return null
  }
}

/** Swift's `UInt32.random(in: 1...UInt32.max)`. */
function randomSeed(): number {
  return 1 + Math.floor(Math.random() * 0xffffffff)
}
