// Port of FairyWings/HUD/HudModel.swift (SentenceOption)
// SKELETON: signatures only
import { notPorted } from '../game/notPorted'

/** One sentence the grown-up can pick in the grown-ups panel. Made at load, never edited. */
export type SentenceOption = {
  /** Lower case, spaces turned into hyphens, e.g. `a-big-pink-ball`. */
  readonly id: string
  /** The sentence as the child sees it, every word with a capital first letter. */
  readonly text: string
  /** What the wings hide in, for the grown-up, e.g. "the big red box, hopping". */
  readonly hint: string
}

/** Swift `SentenceOption(id:text:hint:)`. */
export function create(id: string, text: string, hint: string): SentenceOption {
  void [id, text, hint]
  return notPorted('SentenceOption.init')
}

/** Makes the option with its id worked out from the text the way the game does it. Swift `SentenceOption(text:hint:)`. */
export function createText(text: string, hint: string): SentenceOption {
  void [text, hint]
  return notPorted('SentenceOption.initText')
}

/** How many words (and so how many stars) the sentence has. */
export function wordCount(option: SentenceOption): number {
  void option
  return notPorted('SentenceOption.wordCount')
}

/** The id for a sentence: lower case, spaces turned into hyphens. Swift `SentenceOption.id(for:)`, its label appended beside the `id` field. */
export function idFor(text: string): string {
  void text
  return notPorted('SentenceOption.id')
}
