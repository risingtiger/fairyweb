// Port of FairyWings/Game/Config/PhonicsSettings.swift
import * as Prefs from '../../engine/core/prefs'

/**
 * The three ways a reading challenge goes (`ReadingTurn` runs any of them, in every level).
 * - wholeSentence: the whole sentence goes up and she reads it word by word: each sound, then the
 *   whole word (Levels 1 and 2's own way).
 * - fillGaps: the sentence's missing letters fly at her and she says each one; then the sentence
 *   comes up with gaps and she drags the letters into them, and reads it all (Level 3's own way).
 * - pickWord: the whole sentence goes up with one word missing; the grown-up says the word and she
 *   drags it in from three small words floating under the sentence (`WordPick`).
 */
export type ReadingMode = 'wholeSentence' | 'fillGaps' | 'pickWord'

/** Every mode in declaration order (Swift `ReadingMode.allCases`; the raw value is the string). */
export const allReadingModes: readonly ReadingMode[] = ['wholeSentence', 'fillGaps', 'pickWord']

/** One sound of a word as `sounds` gives it: its first letter and how many letters it spans. */
export type SoundSpan = { first: number; count: number }

/**
 * The grown-up's choices about letters and sounds: which way the reading challenges go (`mode`;
 * until the grown-up picks, each level its own way); everywhere a word is sounded out, one letter
 * at a time, or letters that make one sound together ("sh", "ow", "ing" …, `soundGroups`) as one;
 * and whether a sentence with gaps shows its missing letters faintly outlined (`outlineGaps`). The
 * grown-ups panel changes them; a reading challenge looks at them every step, so a change shows at
 * once (a different way starts the challenge under way over that way). Kept in `Prefs` when made
 * with a store.
 *
 * The three settings had `didSet`s (they save themselves): they are read directly and changed only
 * with `setMode`, `setGroupSounds`, `setOutlineGaps`.
 */
export type PhonicsSettings = {
  /**
   * The way every reading challenge goes, the one under way included; null until the grown-up
   * picks one, when each level goes its own way (`Story.readingMode`).
   */
  readonly mode: ReadingMode | null
  /**
   * Letters that make one sound together (`soundGroups`) are sounded out as one; off, every
   * letter is tapped on its own.
   */
  readonly groupSounds: boolean
  /**
   * A sentence with gaps (`ReadingMode` fillGaps) shows its missing letters as faint dotted
   * outlines; off, the gaps are empty, so the grown-up says the word as the hint instead.
   */
  readonly outlineGaps: boolean
  /** Kept in `Prefs` (Swift's `store` was given). Private. */
  readonly stored: boolean
}

/** The writable view of the record, for this module's setters only. */
type Mutable = { -readonly [K in keyof PhonicsSettings]: PhonicsSettings[K] }

/**
 * Letters that make one sound together, sounded out as one (tapped, lit and underlined
 * together) when `groupSounds` is on. Add more here; the longest match wins ("ing" before
 * anything shorter), case doesn't matter.
 */
export const soundGroups: readonly string[] = [
  'qu', 'ow', 'ar', 'er', 'ed', 'ea', 'ing', 'ch', 'ck', 'sh', 'th', 'oo', 'ee',
  'ai', 'ay', 'oa', 'igh', 'or', 'ir', 'ur', 'wh',
]

/** `soundGroups` as lower-case ASCII codes, longest first. */
export const groupBytes: readonly (readonly number[])[] = soundGroups
  .map((g) => Array.from(g.toLowerCase(), (c) => c.charCodeAt(0)))
  .sort((a, b) => b.length - a.length)

/** Prefs keys (the iOS UserDefaults keys). */
export const Key = {
  groupSounds: 'phonics.groupSounds',
  outlineGaps: 'phonics.outlineGaps',
  mode: 'phonics.mode',
} as const

/**
 * How many letters the sound starting at letter `i` of a `count`-letter word has: the longest
 * `soundGroups` entry spelt there, else 1. `letter` gives the word's letters (one-character
 * strings). Allocation-free: frame path.
 */
export function soundLength(i: number, count: number, letter: (index: number) => string): number {
  for (let n = 0; n < groupBytes.length; n++) {
    const g = groupBytes[n]!
    if (i + g.length > count) continue
    if (spells(g, i, letter)) return g.length
  }
  return 1
}

/** True if the letters from `i` on are `g` (ASCII, any case): Swift's `asciiValue | 0x20` test. */
function spells(g: readonly number[], i: number, letter: (index: number) => string): boolean {
  for (let k = 0; k < g.length; k++) {
    const b = letter(i + k).charCodeAt(0)
    if (!(b < 128) || (b | 0x20) !== g[k]) return false
  }
  return true
}

/**
 * How `word` is sounded out: each sound's first letter and letter count, in order. With
 * `grouped`, the `soundGroups` it contains are one sound each; otherwise every letter is.
 * Allocates: load or event time.
 */
export function sounds(word: string, grouped: boolean): SoundSpan[] {
  const chars = Array.from(word)
  const letter = (index: number): string => chars[index]!
  const out: SoundSpan[] = []
  let i = 0
  while (i < chars.length) {
    const take = grouped ? soundLength(i, chars.length, letter) : 1
    out.push({ first: i, count: take })
    i += take
  }
  return out
}

/**
 * Settings kept in `Prefs` when `store` is true, read back from it now (false: just for now —
 * tests). Swift `init(store: UserDefaults? = nil)`.
 *
 * Defaults (nothing stored, or `store` false): mode null; groupSounds false; outlineGaps true.
 */
export function create(store = false): PhonicsSettings {
  if (!store) return { mode: null, groupSounds: false, outlineGaps: true, stored: false }
  return {
    mode: storedMode(),
    groupSounds: Prefs.bool(Key.groupSounds),
    outlineGaps: Prefs.bool(Key.outlineGaps, true),
    stored: true,
  }
}

/** The mode kept in `Prefs`, or null when none (or not one of the modes) is kept. */
function storedMode(): ReadingMode | null {
  const raw = Prefs.string(Key.mode)
  return allReadingModes.find((m) => m === raw) ?? null
}

/** The way a level's challenges go: the grown-up's pick, else the level's own way (Swift
 *  `mode(levelDefault:)`, its label appended beside the `mode` field). */
export function modeLevelDefault(settings: PhonicsSettings, levelDefault: ReadingMode): ReadingMode {
  return settings.mode ?? levelDefault
}

/** Sets `mode` (the Swift `didSet`: saved under `Key.mode` when kept; null removes it). */
export function setMode(settings: PhonicsSettings, mode: ReadingMode | null): void {
  ;(settings as Mutable).mode = mode
  if (!settings.stored) return
  if (mode === null) Prefs.remove(Key.mode)
  else Prefs.setString(Key.mode, mode)
}

/** Sets `groupSounds` (the Swift `didSet`: saved under `Key.groupSounds` when kept). */
export function setGroupSounds(settings: PhonicsSettings, on: boolean): void {
  ;(settings as Mutable).groupSounds = on
  if (settings.stored) Prefs.setBool(Key.groupSounds, on)
}

/** Sets `outlineGaps` (the Swift `didSet`: saved under `Key.outlineGaps` when kept). */
export function setOutlineGaps(settings: PhonicsSettings, on: boolean): void {
  ;(settings as Mutable).outlineGaps = on
  if (settings.stored) Prefs.setBool(Key.outlineGaps, on)
}
