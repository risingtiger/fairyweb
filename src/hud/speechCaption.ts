// Port of FairyWings/HUD/SpeechCaption.swift
// A line of talk without its recording yet, written at the bottom of the screen (a placeholder that
// goes away by itself once the line's mp3 is in the game).
import * as Dom from './dom'

export type SpeechCaption = {
  readonly root: HTMLElement
  readonly who: HTMLElement
  readonly words: HTMLElement
  whoText: string | null
  wordsText: string
}

/** The caption card (empty: `update` fills it). */
export function create(): SpeechCaption {
  const root = Dom.el('div', 'hud-caption')
  const who = Dom.el('div', 'hud-caption-who hud-off', root)
  const words = Dom.el('div', 'hud-caption-words', root)
  return { root, who, words, whoText: null, wordsText: '' }
}

/** Shows who says it (null: nobody named) and the words. Writes only what changed. */
export function update(caption: SpeechCaption, who: string | null, words: string): void {
  if (who !== caption.whoText) {
    if ((who === null) !== (caption.whoText === null)) Dom.flag(caption.who, 'hud-off', who === null)
    caption.whoText = who
    if (who !== null) caption.who.textContent = who
  }
  if (words === caption.wordsText) return
  caption.wordsText = words
  caption.words.textContent = words
}
