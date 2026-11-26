// Port of FairyWings/HUD/LoadingAndErrorCards.swift
import * as Dom from './dom'
import * as Symbols from './symbols'
import * as SystemControls from './systemControls'

/** The centred "Loading…" card shown while the art and sounds load. */
export type LoadingCard = {
  readonly root: HTMLElement
  readonly bar: HTMLElement
  /** The share of the download done (0…1), in the bar's width; −1 before any is reported. */
  progress: number
}

/** NOTE: the web adds a thin progress line along the card's foot once the boot reports how much of
 *  the level has downloaded (`setLoadingProgress`; on the iPad the assets are in the app and load
 *  in a second). It takes no room, so the card is the Swift one until then. */
export function createLoadingCard(): LoadingCard {
  const root = Dom.el('div', 'hud-status-card hud-loading hud-card')
  root.setAttribute('role', 'progressbar')
  root.setAttribute('aria-label', 'Loading')
  SystemControls.spinner(root)
  Dom.el('span', 'hud-loading-text', root, 'Loading…')
  const track = Dom.el('span', 'hud-loading-track hud-off', root)
  const bar = Dom.el('span', 'hud-loading-bar', track)
  return { root, bar, progress: -1 }
}

/** Shows `fraction` (0…1) of the download done. Event time (the boot calls it as files arrive). */
export function setLoadingProgress(card: LoadingCard, fraction: number): void {
  const f = Math.min(1, Math.max(0, fraction))
  if (f === card.progress) return
  if (card.progress < 0) (card.bar.parentElement as HTMLElement).classList.remove('hud-off')
  card.progress = f
  card.bar.style.transform = `scaleX(${f})`
  card.root.setAttribute('aria-valuenow', String(Math.round(f * 100)))
}

/** The centred card shown when the game can't start (or the GPU went away mid-game). */
export type ErrorCard = {
  readonly root: HTMLElement
  readonly message: HTMLElement
  /** What went wrong, in plain words, as shown now. */
  messageText: string
}

/** The card; a tap on it calls `retry` (the web's "open it again": a reload). */
export function createErrorCard(retry: () => void): ErrorCard {
  const root = Dom.button('hud-status-card hud-error hud-card', null, retry)
  root.setAttribute('role', 'alert')
  root.appendChild(Symbols.symbol('exclamationmark.triangle.fill', 'hud-error-icon'))
  Dom.el('div', 'hud-error-title', root, "The game can't start")
  const message = Dom.el('div', 'hud-error-message hud-off', root)
  // NOTE: the Swift names Metal and says to close the app and open it again; the web draws with
  // WebGPU and starts again with a reload, so the hint says so (and the card is the reload button).
  Dom.el('div', 'hud-error-hint', root,
    'Fairy Wings needs a browser that can draw with WebGPU: Safari on an iPad with an A12 chip or newer. Tap here to try once more.')
  return { root, message, messageText: '' }
}

/** Shows `message` (empty: the line is left out). Writes only when it changed. */
export function updateErrorCard(card: ErrorCard, message: string): void {
  if (message === card.messageText) return
  if ((message === '') !== (card.messageText === '')) Dom.flag(card.message, 'hud-off', message === '')
  card.messageText = message
  card.message.textContent = message
}
