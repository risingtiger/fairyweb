// Port of FairyWings/HUD/TurnSidewaysCard.swift
// Shown when the screen is taller than it is wide: dims the game and asks for the iPad to be
// turned, with a little iPad outline that keeps turning sideways (a CSS animation: 1.1 s ease in
// and out, 0.3 s delay, back and forth for ever; it runs only while the card shows).
import * as Dom from './dom'

export type TurnSidewaysCard = { readonly root: HTMLElement }

/** The dimmed screen with its card. Static: `HudView` shows and hides it. */
export function create(): TurnSidewaysCard {
  const root = Dom.el('div', 'hud-turn')
  root.setAttribute('role', 'alert')
  root.setAttribute('aria-label', 'Turn the screen sideways to play')
  const card = Dom.el('div', 'hud-turn-card hud-card', root)
  const frame = Dom.el('div', 'hud-turn-frame', card)
  Dom.el('div', 'hud-turn-ipad', frame)
  Dom.el('div', 'hud-turn-text', card, 'Turn the screen sideways to play')
  return { root }
}
