// Port of FairyWings/HUD/ControlsHelpPanel.swift
// Top right, just left of "Grown-ups": the "? Controls" pill, which opens into the controls help
// panel ("Earn your wings"): how to move and play, as on-screen buttons for touch or as keys for a
// keyboard, then a short paragraph explaining the game.
import * as Dom from './dom'
import type * as Hud from './hud'
import * as HudArt from './hudArt'
import type * as HudModel from './hudModel'
import * as HudStyle from './hudStyle'
import * as Symbols from './symbols'

/**
 * What one row shows on its left: an on-screen button's look, or key caps.
 * - button: an SF Symbol in a coloured ring, like the touch pad's buttons; `icon` is the touch
 *   pad's painted icon (`HudArt`), shown instead of the symbol when there is one.
 * - wings: the touch pad's wings button.
 * - stick: the floating stick.
 * - keys: one or more keys.
 */
export type Glyph =
  | { kind: 'button'; symbol: Symbols.SymbolName | null; ring: string; icon: string | null }
  | { kind: 'wings'; ring: string }
  | { kind: 'stick' }
  | { kind: 'keys'; keys: readonly string[] }

/** One line of the help: what to press, and what it does. */
export type Row = { readonly glyph: Glyph; readonly text: string }

/** Ring colours of the on-screen buttons (spec 6.3). */
const jumpRing = 'rgb(255, 159, 230)'
const catchRing = 'rgb(255, 211, 110)'
const magicRing = 'rgb(159, 216, 255)'
const wandRing = 'rgb(201, 162, 255)'
const wingsRing = 'rgb(232, 184, 255)'

/** A painted button: the Swift's SF Symbol is only its stand-in when the icon is missing, and every
 *  icon ships, so it is not kept. */
const painted = (icon: string, ring: string): Glyph => ({ kind: 'button', symbol: null, ring, icon })

export const touchRows: readonly Row[] = [
  { glyph: { kind: 'stick' }, text: 'Thumb down on the left and slide to walk. Slide far to run, pull down to crouch.' },
  { glyph: { kind: 'stick' }, text: 'In the clouds: push up, up-left or up-right (the way the next cloud is) and jump to fly to it.' },
  { glyph: painted('icon-jump', jumpRing), text: 'Jump. Hold it to jump higher.' },
  { glyph: painted('icon-catch', catchRing), text: 'Catch' },
  { glyph: painted('icon-wand', wandRing), text: 'Wave your wand' },
  { glyph: painted('icon-magic', magicRing), text: 'Magic' },
  { glyph: { kind: 'wings', ring: wingsRing }, text: 'Wings on or off. Jump again in the air and hold it to fly!' },
  { glyph: { kind: 'button', symbol: 'hand.point.up.left.fill', ring: 'rgba(255, 255, 255, 0.6)', icon: null }, text: 'Tap a letter. Slide along a word.' },
]

export const keyboardRows: readonly Row[] = [
  { glyph: { kind: 'keys', keys: ['←', '→'] }, text: 'Walk (or A, D)' },
  { glyph: { kind: 'keys', keys: ['Shift'] }, text: 'Run' },
  { glyph: { kind: 'keys', keys: ['Space'] }, text: 'Jump (or ↑, W). Again in the air and hold it to fly; let go to drop!' },
  { glyph: { kind: 'keys', keys: ['↓'] }, text: 'Crouch, or dive when flying (or S)' },
  { glyph: { kind: 'keys', keys: ['F'] }, text: 'In the clouds: hold (with ← or → for the diagonals) and jump to fly to the next cloud (or R)' },
  { glyph: { kind: 'keys', keys: ['J'] }, text: 'Wave your wand (or Z)' },
  { glyph: { kind: 'keys', keys: ['L'] }, text: 'Catch' },
  { glyph: { kind: 'keys', keys: ['K'] }, text: 'Magic (or X)' },
  { glyph: { kind: 'keys', keys: ['E'] }, text: 'Wings on or off (or C)' },
  { glyph: { kind: 'keys', keys: ['H'] }, text: 'Tumble' },
  { glyph: { kind: 'keys', keys: ['Enter'] }, text: "Skip the elf's talking" },
  { glyph: { kind: 'keys', keys: ['?'] }, text: 'Show or hide this help' },
]

export type ControlsHelpPanel = {
  /** Holds the pill and the panel in one place (one replaces the other). */
  readonly root: HTMLElement
  readonly pill: HTMLButtonElement
  readonly pillKey: HTMLElement
  readonly panel: HTMLElement
  readonly touchList: HTMLElement
  readonly keyboardList: HTMLElement
  readonly story: HTMLElement
  readonly controller: HTMLElement
  // What the elements show now.
  open: boolean
  touch: boolean
  starGoal: number
}

/** Builds the pill and the panel (closed, touch); `update` brings them in line with the model. */
export function create(actions: Hud.Actions): ControlsHelpPanel {
  const root = Dom.el('div', 'hud-swap')
  const pill = HudStyle.pill(root, actions.toggleHelp)
  pill.setAttribute('aria-label', 'Controls')
  HudStyle.label(pill, 'questionmark.circle.fill', 'hud-pill-icon hud-controls-icon', 'Controls')
  pill.appendChild(Symbols.symbol('chevron.down', 'hud-pill-chevron'))
  const pillKey = HudStyle.createHudKeyCap('?')
  pillKey.classList.add('hud-gone')
  pill.appendChild(pillKey)

  const panel = Dom.el('div', 'hud-help hud-panel hud-card hud-gone', root)
  const header = Dom.el('div', 'hud-panel-header', panel)
  const titles = Dom.el('div', 'hud-help-titles', header)
  Dom.el('div', 'hud-panel-title', titles, 'Earn your wings')
  Dom.el('div', 'hud-help-subtitle', titles, 'reading game')
  HudStyle.roundButton(header, 'chevron.up', 'Close controls', actions.toggleHelp)
  const touchList = rows(panel, touchRows)
  const keyboardList = rows(panel, keyboardRows)
  keyboardList.classList.add('hud-off')
  const story = Dom.el('p', 'hud-help-story', panel, storyText(0))
  const controller = Dom.el('p', 'hud-help-controller hud-off', panel,
    'Game controller: stick or d-pad to walk, A jump, X wand, Y catch, B magic, LB wings, Start this help.')
  return { root, pill, pillKey, panel, touchList, keyboardList, story, controller, open: false, touch: true, starGoal: 0 }
}

/** Patches the pill and panel from the model. Writes only what changed. */
export function update(help: ControlsHelpPanel, model: HudModel.HudModel): void {
  if (model.showHelp !== help.open) {
    help.open = model.showHelp
    Dom.present(help.panel, help.open)
    Dom.present(help.pill, !help.open)
  }
  if (model.touch !== help.touch) {
    help.touch = model.touch
    Dom.present(help.pillKey, !help.touch)
    Dom.flag(help.touchList, 'hud-off', !help.touch)
    Dom.flag(help.keyboardList, 'hud-off', help.touch)
    Dom.flag(help.controller, 'hud-off', help.touch)
  }
  if (model.starGoal !== help.starGoal) {
    help.starGoal = model.starGoal
    help.story.textContent = storyText(help.starGoal)
  }
}

/** The paragraph under the controls; says how many words (stars) this sentence has. */
export function storyText(starGoal: number): string {
  const words = starGoal > 0 ? `${starGoal} words make` : 'The words make'
  return 'Walk up to the elf and he puts up a sentence. Tap the first letter and say its sound, '
    + 'then the next letter, and the next. Then slide your finger along the word and read it out loud. '
    + `Every word gives you a star. ${words} the sentence, and it tells you where the wings are hiding. `
    + 'Follow the elf: jump the gaps, and hop onto the floating islands to cross the wide ones. '
    + 'Then catch the right one!'
}

// MARK: Rows

function rows(panel: HTMLElement, list: readonly Row[]): HTMLElement {
  const box = Dom.el('div', 'hud-help-rows', panel)
  for (const row of list) controlRow(box, row)
  return box
}

/** One help line: the glyph in a fixed-width column (44, or 76 for key caps), then the words. */
function controlRow(parent: HTMLElement, row: Row): void {
  const line = Dom.el('div', 'hud-help-row', parent)
  const column = Dom.el('div', row.glyph.kind === 'keys' ? 'hud-help-glyph is-keys' : 'hud-help-glyph', line)
  glyph(column, row.glyph)
  Dom.el('div', 'hud-help-text', line, row.text)
}

function glyph(parent: HTMLElement, g: Glyph): void {
  switch (g.kind) {
    case 'button':
      padButton(parent, g.ring, g.icon, g.symbol)
      return
    case 'wings':
      padButton(parent, g.ring, 'icon-wings', null).classList.add('is-wings')
      return
    case 'stick':
      Dom.el('span', 'hud-help-knob', Dom.el('span', 'hud-help-stick', parent))
      return
    case 'keys':
      for (const key of g.keys) parent.appendChild(HudStyle.createHudKeyCap(key))
  }
}

/** A touch pad button's look: a 40 pt disc of the pad's fill in a 2.5 pt coloured ring, glowing. */
function padButton(parent: HTMLElement, ring: string, icon: string | null, symbol: Symbols.SymbolName | null): HTMLElement {
  const disc = Dom.el('span', 'hud-help-pad', parent)
  disc.style.setProperty('--ring', ring)
  if (icon !== null) {
    const img = Dom.el('img', 'hud-help-icon', disc)
    img.alt = ''
    img.draggable = false
    img.src = HudArt.image(icon)
  } else if (symbol !== null) {
    disc.appendChild(Symbols.symbol(symbol, 'hud-help-symbol'))
  }
  return disc
}
