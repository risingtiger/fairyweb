// Port of FairyWings/HUD/SkipTalkingButton.swift
// Under the grown-ups pill while the elf is talking: lets a grown-up skip his lines.
import * as Dom from './dom'
import * as HudStyle from './hudStyle'
import * as Symbols from './symbols'

export type SkipTalkingButton = {
  readonly root: HTMLButtonElement
  readonly key: HTMLElement
  /** The Enter key cap shows (a keyboard is in use). */
  showKey: boolean
}

/** The prominent pill "Skip talking ⏩", calling `action`. */
export function create(action: () => void): SkipTalkingButton {
  const root = HudStyle.pill(null, action, true)
  root.classList.add('hud-skip-talking')
  root.setAttribute('aria-label', 'Skip talking')
  Dom.el('span', 'hud-label-text', root, 'Skip talking')
  root.appendChild(Symbols.symbol('forward.fill', 'hud-skip-icon'))
  const key = HudStyle.createHudKeyCap('Enter')
  key.classList.add('hud-gone')
  root.appendChild(key)
  return { root, key, showKey: false }
}

/** Shows the Enter key cap when a keyboard is in use. Writes only when it changed. */
export function update(button: SkipTalkingButton, showKey: boolean): void {
  if (showKey === button.showKey) return
  button.showKey = showKey
  Dom.present(button.key, showKey)
}
