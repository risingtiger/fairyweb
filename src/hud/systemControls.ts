// The SwiftUI system controls the HUD uses, rebuilt in the DOM with their iPadOS look (dark
// appearance, as `HudView` forces): `Toggle` with the `.switch` style, `Picker` with the
// `.segmented` style, `Menu` (one shared pop-up), `Divider` and the large `ProgressView`.
// Not a port: UIKit draws these on iOS. Their measurements are taken from the reference
// screenshots (docs/reference/ios/hud/02–05).
import * as Dom from './dom'
import * as Symbols from './symbols'

// MARK: Toggle (.switch)

/** A switch: 64 × 28 track, 37 × 24 thumb, tinted when on (the Swift `.tint`). */
export type Switch = {
  readonly root: HTMLButtonElement
  /** What it shows now (the binding's value at the last update). */
  on: boolean
  enabled: boolean
}

/** A switch calling `change` with the value the tap asks for (the binding's setter). */
export function createSwitch(parent: HTMLElement, label: string, change: (on: boolean) => void): Switch {
  const sw: Switch = { root: Dom.button('hud-switch', parent, () => change(!sw.on)), on: false, enabled: true }
  sw.root.setAttribute('role', 'switch')
  sw.root.setAttribute('aria-checked', 'false')
  sw.root.setAttribute('aria-label', label)
  Dom.el('span', 'hud-switch-thumb', sw.root)
  return sw
}

/** Shows the binding's value. Writes only when it changed. */
export function setSwitchOn(sw: Switch, on: boolean): void {
  if (sw.on === on) return
  sw.on = on
  Dom.flag(sw.root, 'is-on', on)
  sw.root.setAttribute('aria-checked', on ? 'true' : 'false')
}

/** `.disabled(_:)`. Writes only when it changed. */
export function setSwitchEnabled(sw: Switch, enabled: boolean): void {
  if (sw.enabled === enabled) return
  sw.enabled = enabled
  sw.root.disabled = !enabled
}

// MARK: Picker (.segmented)

/** Classes that place the thumb under segment 0, 1, 2 … (made once: no strings at frame time). */
const SEGMENT = ['hud-seg-0', 'hud-seg-1', 'hud-seg-2', 'hud-seg-3']

/** A segmented picker: equal segments in a 32 pt capsule, the picked one under a sliding thumb. */
export type Segmented = {
  readonly root: HTMLElement
  /** The segment shown picked, −1 before the first update. */
  index: number
}

/** A picker of `labels`, calling `pick` with the index tapped (the binding's setter). */
export function createSegmented(parent: HTMLElement, label: string, labels: readonly string[], pick: (index: number) => void): Segmented {
  const root = Dom.el('div', `hud-seg hud-seg-n${labels.length}`, parent)
  root.setAttribute('role', 'radiogroup')
  root.setAttribute('aria-label', label)
  Dom.el('span', 'hud-seg-thumb', root)
  labels.forEach((text, i) => {
    const b = Dom.button('hud-seg-item', root, () => pick(i))
    b.textContent = text
    b.setAttribute('role', 'radio')
  })
  return { root, index: -1 }
}

/** Shows the binding's value. Writes only when it changed. */
export function setSegment(seg: Segmented, index: number): void {
  if (seg.index === index) return
  if (seg.index >= 0) seg.root.classList.remove(SEGMENT[seg.index]!)
  seg.index = index
  seg.root.classList.add(SEGMENT[index]!)
}

// MARK: Menu

/** The one pop-up menu (a SwiftUI `Menu` opens a UIKit one over everything). */
export type Menu = {
  readonly layer: HTMLElement
  readonly list: HTMLElement
  pick: ((index: number) => void) | null
}

/** The menu's layer, added last to `parent` so it draws over the whole HUD. Hidden until opened. */
export function createMenu(parent: HTMLElement): Menu {
  const layer = Dom.el('div', 'hud-menu-layer hud-gone', parent)
  const menu: Menu = { layer, list: Dom.el('div', 'hud-menu', layer), pick: null }
  // A tap anywhere else closes it, as on iOS.
  layer.addEventListener('pointerdown', (event) => {
    if (event.target === layer) closeMenu(menu)
  })
  menu.list.setAttribute('role', 'menu')
  return menu
}

/**
 * Opens the menu over `anchor` (its top and trailing edges, as UIKit places a button's menu),
 * listing `items` with a check mark beside item `checked` (−1: none), and calls `pick` with the
 * index chosen. Event time: builds its rows anew.
 */
export function openMenu(menu: Menu, anchor: HTMLElement, items: readonly string[], checked: number, pick: (index: number) => void): void {
  menu.list.replaceChildren()
  items.forEach((text, i) => {
    const row = Dom.button(i === checked ? 'hud-menu-item is-checked' : 'hud-menu-item', menu.list, () => choose(menu, i))
    row.setAttribute('role', 'menuitem')
    if (i === checked) row.appendChild(Symbols.symbol('checkmark', 'hud-menu-check'))
    Dom.el('span', '', row, text)
  })
  menu.pick = pick
  Dom.present(menu.layer, true)
  place(menu.list, anchor)
}

function choose(menu: Menu, index: number): void {
  const pick = menu.pick
  closeMenu(menu)
  if (pick !== null) pick(index)
}

/** Closes the menu (a tap outside, or a pick). */
export function closeMenu(menu: Menu): void {
  menu.pick = null
  Dom.present(menu.layer, false)
}

/** Top edge on the anchor's, trailing edge on the anchor's, kept on the screen. Event time. */
function place(list: HTMLElement, anchor: HTMLElement): void {
  const a = anchor.getBoundingClientRect()
  const margin = 8
  list.style.maxHeight = `${window.innerHeight - 2 * margin}px`
  const height = list.offsetHeight
  const width = list.offsetWidth
  const top = Math.max(margin, Math.min(a.top, window.innerHeight - margin - height))
  const left = Math.max(margin, a.right - width)
  list.style.transform = `translate(${left}px, ${top}px)`
}

// MARK: Divider

/** `Divider()` with the HUD's `.overlay(border)`: a hairline. */
export function divider(parent: HTMLElement, className = 'hud-divider'): HTMLElement {
  return Dom.el('div', className, parent)
}

// MARK: ProgressView (large)

/** The large activity indicator: eight spokes, tinted (Swift `.tint`, `.controlSize(.large)`). */
export function spinner(parent: HTMLElement): HTMLElement {
  const span = Dom.el('span', 'hud-spinner', parent)
  span.setAttribute('aria-hidden', 'true')
  let spokes = ''
  for (let i = 0; i < 8; i++) {
    // The bright spoke leads; the ones behind it (anticlockwise) fade to a quarter.
    const opacity = Math.max(0.28, 1 - i * 0.13).toFixed(2)
    spokes += `<line x1="18.5" y1="2.6" x2="18.5" y2="10.2" transform="rotate(${-i * 45} 18.5 18.5)" opacity="${opacity}"/>`
  }
  span.innerHTML = `<svg viewBox="0 0 37 37" width="37" height="37"><g stroke="currentColor" stroke-width="3.8" stroke-linecap="round">${spokes}</g></svg>`
  return span
}
