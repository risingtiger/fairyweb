// Port of FairyWings/HUD/HudStyle.swift
// The HUD's look, from the old game's HUD (spec 13), scaled up a little for an iPad held at arm's
// length: deep indigo translucent cards with a pink edge, white rounded text, pink accent.
//
// The colours, sizes and fonts (`HudStyle`'s static lets) are CSS custom properties in hud.css
// (`--hud-panel`, `--hud-card-radius`, …, one per Swift constant, same values); the `hudCard`
// modifier is the CSS class `hud-card`, `HudPillButtonStyle` the class `hud-pill`,
// `HudRoundButtonStyle` the class `hud-round`. What needs building is here.
import * as Dom from './dom'
import * as Symbols from './symbols'

/** Corner radius of cards, points (`--hud-card-radius`). */
export const cardRadius = 18
/** Gap between the HUD and the screen edges (inside the safe area), points (`--hud-edge`). */
export const edge = 16
/** Width of the two side panels, points (`--hud-panel-width`). */
export const panelWidth = 360

/**
 * A button in `HudPillButtonStyle`: the big rounded pill (18 pt semibold, 48 pt tall, 18 pt each
 * side), a little squash when pressed. `prominent`: the brighter, pinker pill for the one button
 * that should catch the grown-up's eye. Fill it with its label.
 */
export function pill(parent: HTMLElement | null, action: () => void, prominent = false): HTMLButtonElement {
  return Dom.button(prominent ? 'hud-pill hud-pill-prominent' : 'hud-pill', parent, action)
}

/** A button in `HudRoundButtonStyle`: a 36 pt circle in a 48 pt target, for a panel's corner. */
export function roundButton(parent: HTMLElement, symbol: Symbols.SymbolName, label: string, action: () => void): HTMLButtonElement {
  const b = Dom.button('hud-round', parent, action)
  b.setAttribute('aria-label', label)
  Dom.el('span', 'hud-round-face', b).appendChild(Symbols.symbol(symbol))
  return b
}

/** A key cap, like `M` or `Enter`, for keyboard hints (Swift `HudKeyCap(_:)`). Only shown when a
 *  keyboard is in use. */
export function createHudKeyCap(key: string): HTMLElement {
  const cap = document.createElement('span')
  cap.className = 'hud-keycap'
  cap.textContent = key
  cap.setAttribute('aria-label', `${key} key`)
  return cap
}

/** An icon and words side by side (SwiftUI's `HStack(spacing: 8) { Image; Text }` in a label). */
export function label(parent: HTMLElement, symbol: Symbols.SymbolName, iconClass: string, text: string): HTMLElement {
  parent.appendChild(Symbols.symbol(symbol, iconClass))
  return Dom.el('span', 'hud-label-text', parent, text)
}
