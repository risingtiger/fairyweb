// Port of FairyWings/Game/Pool/Phrases.swift
// SKELETON: signatures only

// The pool: every reading phrase every level can use. Level 2's last stop ("Zip Up To The Top",
// `ClimbSentences.finals`) and the finale's "Yes"/"No" aren't in it: they belong where they are.
// (`Phrase` is its own module, `pool/phrase.ts`.)

import { notPorted } from '../notPorted'
import type * as Phrase from './phrase'

// MARK: Toys (Level 1's): built with `toy(difficulty, look, …variants)`, whose near misses follow the
// meadow's rules (`Sentences.nearMisses`) and whose hint is `Sentences.describe(look)`.

export const toys: readonly Phrase.Phrase[] = [] // SKELETON: data not ported

// MARK: Flowers, leaves and branches (Level 2's)

export const perches: readonly Phrase.Phrase[] = [] // SKELETON: data not ported

// MARK: Things on the clouds and on the dandypuffs (Levels 3 and 4)

export const sights: readonly Phrase.Phrase[] = [] // SKELETON: data not ported

// MARK: New (2026-11-01)

export const newOnes: readonly Phrase.Phrase[] = [] // SKELETON: data not ported

// MARK: Newer (2026-11-03)

export const newerOnes: readonly Phrase.Phrase[] = [] // SKELETON: data not ported

// MARK: Newest (2026-11-14): end of first grade, start of second

export const newestOnes: readonly Phrase.Phrase[] = [] // SKELETON: data not ported

/** Every phrase, in this order. */
export const all: readonly Phrase.Phrase[] = [...toys, ...perches, ...sights, ...newOnes, ...newerOnes, ...newestOnes]

/** The phrase with this id, or null (the first of two with one id). */
export function phrase(_id: string): Phrase.Phrase | null {
  return notPorted('Phrases.phrase')
}
