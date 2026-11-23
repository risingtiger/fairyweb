// Port of FairyWings/Game/ClimbReading/ClimbSentences.swift (ClimbSentence)
// SKELETON: signatures only
import type * as PerchColor from '../climb/perchColor'
import type * as PerchLook from '../climb/perchLook'
import type * as PhraseChoice from '../pool/phraseChoice'
import type * as MarkedSentence from '../reading/markedSentence'
import { notPorted } from '../notPorted'
import type * as SkySight from '../pool/skySight'

/**
 * One sentence read at a reading stop on the climb, and the perches it sends her to (DESIGN §6.1):
 * a phrase from the reading pool (`PhrasePool`), its picture standing on the right perch of the fork
 * and near misses on the others; or, at the last stop, one of the tree's own lines up to the wings
 * (`ClimbSentences.finals`). Immutable once made.
 */
export type ClimbSentence = {
  /** Lower case, spaces → hyphens: "a-tub-with-a-duck" (Swift `Identifiable`). */
  readonly id: string
  /** "A Tub With A Duck" (every word starts with a capital). */
  readonly text: string
  /** The text split on spaces (what the sign shows, one star each). */
  readonly words: readonly string[]
  /** The pieces left out when it's read the fill-the-gaps way (`ReadingMode` `fillGaps`). */
  readonly pieces: readonly MarkedSentence.GapPiece[]
  /** For the grown-up: what to look for. */
  readonly hint: string
  /** The fork's perches in slot order (left to right); empty for the final stop. */
  readonly looks: readonly PerchLook.PerchLook[]
  /** The picture standing on each perch, slot order. */
  readonly pictures: readonly SkySight.SkySight[]
  /** The slot of the right one (null for the final stop). */
  readonly target: number | null
  /** The colour the phrase names, if a perch could take it (the color orb takes its hue). */
  readonly namedColor: PerchColor.PerchColor | null
}

/**
 * `phrase` read at a fork with `looks`: its picture on slot `target`, its near misses on the others.
 * Swift `init(_ phrase:looks:target:)`. Event time.
 */
export function create(_phrase: PhraseChoice.PhraseChoice, _looks: readonly PerchLook.PerchLook[], _target: number): ClimbSentence {
  return notPorted('ClimbSentence.create')
}

/**
 * Makes the final sentence (no candidates: the wings perch comes next) with its hint, from a marked
 * sentence ("Fly [U]p And G[e]t The W[ing]s"). Swift `init(final:hint:)`. Load time.
 */
export function createFinal(_marked: string, _hint: string): ClimbSentence {
  return notPorted('ClimbSentence.createFinal')
}

/** True for the last stop's sentence (no candidates, no color orb). */
export function isFinal(_sentence: ClimbSentence): boolean {
  return notPorted('ClimbSentence.isFinal')
}

/** The look of the right perch (null for the final stop). */
export function targetLook(_sentence: ClimbSentence): PerchLook.PerchLook | null {
  return notPorted('ClimbSentence.targetLook')
}

/** The picture on the right perch (null for the final stop). */
export function targetPicture(_sentence: ClimbSentence): SkySight.SkySight | null {
  return notPorted('ClimbSentence.targetPicture')
}
