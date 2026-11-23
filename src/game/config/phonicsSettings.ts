// Port of FairyWings/Game/Config/PhonicsSettings.swift
// SKELETON: signatures only
import { notPorted } from '../notPorted'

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
  // + private state (whether it is kept in Prefs)
}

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
  void [i, count, letter]
  return notPorted('PhonicsSettings.soundLength')
}

/**
 * How `word` is sounded out: each sound's first letter and letter count, in order. With
 * `grouped`, the `soundGroups` it contains are one sound each; otherwise every letter is.
 * Allocates: load or event time.
 */
export function sounds(word: string, grouped: boolean): SoundSpan[] {
  void [word, grouped]
  return notPorted('PhonicsSettings.sounds')
}

/**
 * Settings kept in `Prefs` when `store` is true, read back from it now (false: just for now —
 * tests). Swift `init(store: UserDefaults? = nil)`.
 *
 * Defaults (nothing stored, or `store` false): mode null; groupSounds false; outlineGaps true.
 */
export function create(store = false): PhonicsSettings {
  void store
  return notPorted('PhonicsSettings.create')
}

/** The way a level's challenges go: the grown-up's pick, else the level's own way (Swift
 *  `mode(levelDefault:)`, its label appended beside the `mode` field). */
export function modeLevelDefault(settings: PhonicsSettings, levelDefault: ReadingMode): ReadingMode {
  void [settings, levelDefault]
  return notPorted('PhonicsSettings.mode')
}

/** Sets `mode` (the Swift `didSet`: saved under `Key.mode` when kept; null removes it). */
export function setMode(settings: PhonicsSettings, mode: ReadingMode | null): void {
  void [settings, mode]
  return notPorted('PhonicsSettings.setMode')
}

/** Sets `groupSounds` (the Swift `didSet`: saved under `Key.groupSounds` when kept). */
export function setGroupSounds(settings: PhonicsSettings, on: boolean): void {
  void [settings, on]
  return notPorted('PhonicsSettings.setGroupSounds')
}

/** Sets `outlineGaps` (the Swift `didSet`: saved under `Key.outlineGaps` when kept). */
export function setOutlineGaps(settings: PhonicsSettings, on: boolean): void {
  void [settings, on]
  return notPorted('PhonicsSettings.setOutlineGaps')
}
