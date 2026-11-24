// Port of FairyWings/HUD/LoadingAndErrorCards.swift
import * as Dom from './dom'
import * as Symbols from './symbols'
import * as SystemControls from './systemControls'

/** The centred "Loading…" card shown while the art and sounds load. Static. */
export function createLoadingCard(): HTMLElement {
  const root = Dom.el('div', 'hud-status-card hud-loading hud-card')
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', 'Loading')
  SystemControls.spinner(root)
  Dom.el('span', 'hud-loading-text', root, 'Loading…')
  return root
}

/** The centred card shown when the game can't start (or the GPU went away mid-game). */
export type ErrorCard = {
  readonly root: HTMLElement
  readonly message: HTMLElement
  /** What went wrong, in plain words, as shown now. */
  messageText: string
}

export function createErrorCard(): ErrorCard {
  const root = Dom.el('div', 'hud-status-card hud-error hud-card')
  root.setAttribute('role', 'alert')
  root.appendChild(Symbols.symbol('exclamationmark.triangle.fill', 'hud-error-icon'))
  Dom.el('div', 'hud-error-title', root, "The game can't start")
  const message = Dom.el('div', 'hud-error-message hud-off', root)
  // NOTE: the Swift names Metal; the web draws with WebGPU (or WebGL 2), so the hint says so.
  Dom.el('div', 'hud-error-hint', root,
    'Fairy Wings needs a browser that can draw with WebGPU: Safari on an iPad with an A12 chip or newer. Close the game and open it again to try once more.')
  return { root, message, messageText: '' }
}

/** Shows `message` (empty: the line is left out). Writes only when it changed. */
export function updateErrorCard(card: ErrorCard, message: string): void {
  if (message === card.messageText) return
  if ((message === '') !== (card.messageText === '')) Dom.flag(card.message, 'hud-off', message === '')
  card.messageText = message
  card.message.textContent = message
}
