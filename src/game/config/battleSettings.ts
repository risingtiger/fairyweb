// The grown-up's choices for Level 4's dragon fights: how many minor dragons come before the boss
// (2…6, default 6) and how many words to spell in the boss fight (2…7, default 7). Kept in `Prefs`
// when made with `store` true.
import { closed } from '../../engine/core/closedRange'
import * as Prefs from '../../engine/core/prefs'

/** Smallest and largest minor-dragon counts before the boss dragon. */
export const minorDragonRange = closed(2, 6)

/** Smallest and largest word counts to spell during the boss dragon scene. */
export const bossWordRange = closed(2, 7)

/** Prefs keys. */
export const Key = {
  minorDragons: 'battle.minorDragons',
  bossWords: 'battle.bossWords',
} as const

export type BattleSettings = {
  /** How many minor dragons come before the boss dragon (2…6). */
  readonly minorDragons: number
  /** How many words the player spells during the boss dragon scene (2…7). */
  readonly bossWords: number
  /** Kept in `Prefs`. Private. */
  readonly stored: boolean
}

type Mutable = { -readonly [K in keyof BattleSettings]: BattleSettings[K] }

function clampInt(value: number, min: number, max: number): number {
  return Math.min(Math.max(Math.round(value), min), max)
}

/**
 * Settings kept in `Prefs` when `store` is true, read back from it now (false: session-only, for
 * tests). Defaults: 6 minor dragons, 7 boss words.
 */
export function create(store = false): BattleSettings {
  if (!store) return { minorDragons: minorDragonRange.upperBound, bossWords: bossWordRange.upperBound, stored: false }
  return {
    minorDragons: clampInt(Prefs.number(Key.minorDragons, minorDragonRange.upperBound),
      minorDragonRange.lowerBound, minorDragonRange.upperBound),
    bossWords: clampInt(Prefs.number(Key.bossWords, bossWordRange.upperBound),
      bossWordRange.lowerBound, bossWordRange.upperBound),
    stored: true,
  }
}

/** Sets `minorDragons`, clamped to `minorDragonRange`, and saves when kept. */
export function setMinorDragons(settings: BattleSettings, count: number): void {
  const clamped = clampInt(count, minorDragonRange.lowerBound, minorDragonRange.upperBound)
  ;(settings as Mutable).minorDragons = clamped
  if (settings.stored) Prefs.setNumber(Key.minorDragons, clamped)
}

/** Sets `bossWords`, clamped to `bossWordRange`, and saves when kept. */
export function setBossWords(settings: BattleSettings, count: number): void {
  const clamped = clampInt(count, bossWordRange.lowerBound, bossWordRange.upperBound)
  ;(settings as Mutable).bossWords = clamped
  if (settings.stored) Prefs.setNumber(Key.bossWords, clamped)
}
