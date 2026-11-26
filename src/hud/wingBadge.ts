// Port of FairyWings/HUD/WingBadge.swift
// Shows which wings she has, whether they're on, and (for wings with limited flight) how much
// flying time is left. Only shown once she owns wings. Never takes touches.
import * as Dom from './dom'
import * as HudShapes from './hudShapes'
import * as HudStyle from './hudStyle'

/** The flight meter's size, points. */
export const meterSize = { width: 96, height: 8 } as const
/** Below this fraction the meter turns warning pink. */
export const lowFlight = 0.3

/** The fill's width in half points, 0…192, as CSS lengths made once (so a moving meter builds no
 *  strings at frame time; half a point is one pixel on the iPad). */
const WIDTHS: readonly string[] = Array.from({ length: meterSize.width * 2 + 1 }, (_, i) => `${i / 2}px`)

export type WingBadge = {
  readonly root: HTMLElement
  readonly icon: HTMLElement
  readonly name: HTMLElement
  readonly state: HTMLElement
  readonly meter: HTMLElement
  readonly fill: HTMLElement
  readonly key: HTMLElement
  // What the elements show now.
  nameText: string
  worn: boolean
  purple: boolean
  meterShown: boolean
  /** The fill's width index into `WIDTHS`, −1 before the first write. */
  width: number
  low: boolean
  showKey: boolean
}

/** Builds the badge (empty: the first `update` fills it). */
export function create(): WingBadge {
  const root = Dom.el('div', 'hud-wing-badge')
  root.setAttribute('role', 'img')
  const icon = Dom.el('span', 'hud-wing-icon', root)
  icon.appendChild(HudShapes.wingGlyphElement(26, 20, 'hud-wing-glyph'))
  const words = Dom.el('div', 'hud-wing-words', root)
  const line = Dom.el('div', 'hud-wing-line', words)
  const name = Dom.el('span', 'hud-wing-name', line)
  const state = Dom.el('span', 'hud-wing-state', line, ' · put away')
  const meter = Dom.el('div', 'hud-meter hud-gone', words)
  const fill = Dom.el('div', 'hud-meter-fill', meter)
  const key = HudStyle.createHudKeyCap('E')
  key.classList.add('hud-gone')
  root.appendChild(key)
  return {
    root, icon, name, state, meter, fill, key,
    nameText: '', worn: false, purple: false, meterShown: false, width: -1, low: false, showKey: false,
  }
}

/** Shows `name` ("Purple Wings"), worn or put away, the flight left (0…1; negative hides the
 *  meter) and the E key cap (`showKey`: a keyboard is in use). Writes only what changed. */
export function update(badge: WingBadge, name: string, worn: boolean, flight: number, showKey: boolean): void {
  if (name !== badge.nameText) showName(badge, name)
  if (worn !== badge.worn) showWorn(badge, worn)
  const meterShown = worn && flight >= 0
  if (meterShown !== badge.meterShown) {
    badge.meterShown = meterShown
    Dom.present(badge.meter, meterShown)
  }
  if (meterShown) showFlight(badge, flight)
  if (showKey !== badge.showKey) {
    badge.showKey = showKey
    Dom.present(badge.key, showKey)
  }
}

function showName(badge: WingBadge, name: string): void {
  badge.nameText = name
  badge.name.textContent = name
  label(badge)
  // Swift `name.localizedCaseInsensitiveContains("purple")`.
  const purple = name.toLowerCase().includes('purple')
  if (purple === badge.purple) return
  badge.purple = purple
  Dom.flag(badge.icon, 'is-purple', purple)
}

function showWorn(badge: WingBadge, worn: boolean): void {
  badge.worn = worn
  badge.state.textContent = worn ? ' · worn' : ' · put away'
  Dom.flag(badge.root, 'is-worn', worn)
  label(badge)
}

function label(badge: WingBadge): void {
  badge.root.setAttribute('aria-label', `${badge.nameText}, ${badge.worn ? 'worn' : 'put away'}`)
}

function showFlight(badge: WingBadge, flight: number): void {
  const fraction = Math.min(Math.max(flight, 0), 1)
  const width = Math.round(fraction * meterSize.width * 2)
  if (width !== badge.width) {
    badge.width = width
    badge.fill.style.width = WIDTHS[width]!
  }
  const low = fraction < lowFlight
  if (low === badge.low) return
  badge.low = low
  Dom.flag(badge.fill, 'is-low', low)
}
