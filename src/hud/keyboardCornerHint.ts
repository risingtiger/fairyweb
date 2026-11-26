// Port of FairyWings/HUD/KeyboardCornerHint.swift
// Bottom right, keyboard only: the grown-up keys for sound, music and stats. (On touch the
// grown-ups panel has switches for these instead.)
import * as Dom from './dom'
import * as HudStyle from './hudStyle'

export type KeyboardCornerHint = { readonly root: HTMLElement }

/** The hint's capsule. Static: built once, shown and hidden by `HudView`. */
export function create(): KeyboardCornerHint {
  const root = Dom.el('div', 'hud-key-hint')
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', 'Keys: M sound on or off, N music on or off, backquote stats')
  const parts: readonly (readonly [string, string])[] = [['M', 'sound'], ['N', 'music'], ['`', 'stats']]
  parts.forEach(([key, word], i) => {
    if (i > 0) Dom.el('span', 'hud-key-hint-dot', root, '·')
    root.appendChild(HudStyle.createHudKeyCap(key))
    Dom.el('span', '', root, word)
  })
  return { root }
}
