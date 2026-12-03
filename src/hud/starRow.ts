// Port of FairyWings/HUD/StarRow.swift
// Top centre: one star per word of the sentence, lit gold as each word is read, with the grown-up's
// ✓ ("ok") button beside it. In the clouds the stars give way to a count of the orbs of light she
// has collected (`orbs` ≥ 0).
//
// The stars themselves never take touches (they pass through to the game, where the sentence is);
// only the ✓ (and the ✗ while she spells) does.
import * as Dom from './dom'
import * as HudArt from './hudArt'
import type * as HudModel from './hudModel'
import * as Symbols from './symbols'

/** One star's size, points (the old game used 28; a little bigger reads better on iPad). */
export const starSize = 34
/** The ✓ button's touch target, points. */
export const okTarget = 60

/** One star in the row (Swift `StarDot`). */
type StarDot = {
  readonly root: HTMLElement
  /** Carries the pop (the keyframes) inside the root's lit/unlit scale. */
  readonly pop: HTMLElement
  readonly ring: HTMLElement
  shown: boolean
  lit: boolean
}

/** The word to spell (Swift `SpellWord`): one span per letter. */
type SpellWord = {
  readonly root: HTMLElement
  letters: HTMLSpanElement[]
}

export type StarRow = {
  readonly root: HTMLElement
  readonly capsule: HTMLElement
  readonly dots: StarDot[]
  readonly orbCount: HTMLElement
  readonly orbNumber: HTMLElement
  readonly spell: SpellWord
  readonly ok: HTMLButtonElement
  readonly skipReading: HTMLButtonElement
  readonly no: HTMLButtonElement
  // What the elements show now (the values last written).
  goal: number
  stars: number
  orbs: number
  spellWord: string | null
  spellLetter: number
}

/** Builds the row; `onNo`, `onOk` and `onSkipReading` are the ✗, ✓ and ✓✓. */
export function create(onNo: () => void, onOk: () => void, onSkipReading: () => void): StarRow {
  const root = Dom.el('div', 'hud-star-row')
  const capsule = Dom.el('div', 'hud-stars hud-gone', root)
  capsule.setAttribute('role', 'img')
  capsule.setAttribute('aria-label', 'Stars')
  const orbCount = Dom.el('div', 'hud-orb-count hud-gone', root)
  orbCount.setAttribute('role', 'img')
  orbCount.setAttribute('aria-label', 'Orbs of light')
  Dom.el('span', 'hud-orb', orbCount)
  const orbNumber = Dom.el('span', 'hud-orb-number', orbCount, '0')
  const spell: SpellWord = { root: Dom.el('div', 'hud-spell-word hud-gone', root), letters: [] }
  spell.root.setAttribute('aria-label', 'Word to spell')
  const ok = okButton(root, 'checkmark', 'Grown-up OK', 'hud-ok', onOk)
  const skipReading = okButton(root, 'checkmark.double', 'Skip the reading', 'hud-ok hud-skip-reading', onSkipReading)
  const no = okButton(root, 'xmark', 'Grown-up not quite', 'hud-ok hud-no hud-gone', onNo)
  return {
    root, capsule, dots: [], orbCount, orbNumber, spell, ok, skipReading, no,
    goal: 0, stars: 0, orbs: -1, spellWord: null, spellLetter: 0,
  }
}

/** Patches the row from the model: only what changed since the last call is written. */
export function update(row: StarRow, model: HudModel.HudModel): void {
  if (model.starGoal !== row.goal || model.stars !== row.stars) showStars(row, model.stars, model.starGoal)
  if (model.orbs !== row.orbs) showOrbs(row, model.orbs)
  if (model.spellWord !== row.spellWord) showSpellWord(row, model.spellWord)
  if (model.spellLetter !== row.spellLetter) showSpellLetter(row, model.spellLetter)
}

// MARK: Stars

function showStars(row: StarRow, stars: number, goal: number): void {
  if ((goal > 0) !== (row.goal > 0)) Dom.present(row.capsule, goal > 0)
  while (row.dots.length < goal) row.dots.push(starDot(row.capsule))
  for (let i = 0; i < row.dots.length; i++) showDot(row.dots[i]!, i < goal, i < stars)
  row.goal = goal
  row.stars = stars
  row.capsule.setAttribute('aria-valuetext', `${stars} of ${goal}`)
}

function starDot(parent: HTMLElement): StarDot {
  const root = Dom.el('span', 'hud-star hud-gone', parent)
  const ring = Dom.el('span', 'hud-star-ring', root)
  const scale = Dom.el('span', 'hud-star-scale', root)
  const pop = Dom.el('span', 'hud-star-pop', scale)
  const img = Dom.el('img', 'hud-star-img', pop)
  img.alt = ''
  img.draggable = false
  img.src = HudArt.image('star')
  return { root, pop, ring, shown: false, lit: false }
}

function showDot(dot: StarDot, shown: boolean, lit: boolean): void {
  if (dot.shown !== shown) {
    dot.shown = shown
    Dom.present(dot.root, shown)
  }
  if (dot.lit === lit) return
  dot.lit = lit
  Dom.flag(dot.root, 'is-lit', lit)
  // The keyframes run each time `lit` changes on a star that is showing (the Swift trigger).
  if (shown) pop(dot, lit)
}

/**
 * Lighting (or unlighting) a star pops it, and lighting throws a ring of light. Swift's
 * `keyframeAnimator`: scale 1 → 1.4 (0.16 s, snappy spring) → 0.94 (0.14 s) → 1 (0.3 s, bouncy
 * spring); ring 0.6 → 1.9 over 0.5 s after 0.02 s, its opacity 0.9 at 0.04 s → 0 over 0.48 s. The
 * springs and cubic keyframes are approximated with cubic Béziers of the same durations.
 */
function pop(dot: StarDot, lit: boolean): void {
  dot.pop.animate([
    { transform: 'scale(1)', easing: 'cubic-bezier(0.25, 0.9, 0.35, 1)' },
    { transform: 'scale(1.4)', offset: 0.16 / 0.6, easing: 'ease-in-out' },
    { transform: 'scale(0.94)', offset: 0.3 / 0.6, easing: 'cubic-bezier(0.3, 1.5, 0.6, 1)' },
    { transform: 'scale(1)' },
  ], { duration: 600 })
  if (!lit) return
  dot.ring.animate([
    { transform: 'scale(0.6)', opacity: 0 },
    { transform: 'scale(0.6)', opacity: 0.45, offset: 0.02 / 0.52 },
    { opacity: 0.9, offset: 0.04 / 0.52, easing: 'ease-in-out' },
    { transform: 'scale(1.9)', opacity: 0 },
  ], { duration: 520, easing: 'ease-out' })
}

// MARK: Orbs

/** The orbs collected: a glowing rainbow orb and the number, which pops each time it goes up. */
function showOrbs(row: StarRow, orbs: number): void {
  const was = row.orbs
  row.orbs = orbs
  if ((orbs >= 0) !== (was >= 0)) Dom.present(row.orbCount, orbs >= 0)
  if (orbs < 0) return
  row.orbNumber.textContent = String(orbs)
  row.orbCount.setAttribute('aria-valuetext', row.orbNumber.textContent)
  // Swift: keyframes 1.25 (0.14 s, snappy) → 1 (0.35 s, bouncy) on every change of the count
  // while it shows (not as it appears).
  if (was < 0) return
  row.orbCount.animate([
    { transform: 'scale(1)', easing: 'cubic-bezier(0.25, 0.9, 0.35, 1)' },
    { transform: 'scale(1.25)', offset: 0.14 / 0.49, easing: 'cubic-bezier(0.3, 1.4, 0.6, 1)' },
    { transform: 'scale(1)' },
  ], { duration: 490 })
}

// MARK: The word to spell

/** The word for the grown-up to read out: small and plain, the letters she's done faded. */
function showSpellWord(row: StarRow, word: string | null): void {
  const was = row.spellWord
  row.spellWord = word
  if ((word !== null) !== (was !== null)) {
    Dom.present(row.spell.root, word !== null)
    Dom.present(row.no, word !== null)
  }
  if (word === null) return
  row.spell.root.replaceChildren()
  row.spell.letters = Array.from(word, (letter) => Dom.el('span', 'hud-spell-letter', row.spell.root, letter))
  row.spell.root.setAttribute('aria-valuetext', word)
  // New letters carry no marks yet: mark them as if from "none done, none next" (−1).
  markLetters(row.spell, -1, row.spellLetter)
}

function showSpellLetter(row: StarRow, done: number): void {
  markLetters(row.spell, row.spellLetter, done)
  row.spellLetter = done
}

/** Underlines the next letter and fades the ones done, writing only the letters that change
 *  from `was` letters done to `done`. */
function markLetters(spell: SpellWord, was: number, done: number): void {
  for (let i = 0; i < spell.letters.length; i++) {
    const letter = spell.letters[i]!
    if ((i === was) !== (i === done)) Dom.flag(letter, 'is-next', i === done)
    if ((i < was) !== (i < done)) Dom.flag(letter, 'is-done', i < done)
  }
}

// MARK: The ✓ and ✗

/** The grown-up's "ok": a quiet translucent circle with a check mark, so a child doesn't treat it
 *  as a toy, but a big 60 pt target for a grown-up's finger. */
function okButton(parent: HTMLElement, symbol: Symbols.SymbolName, label: string, className: string, action: () => void): HTMLButtonElement {
  const b = Dom.button(className, parent, action)
  b.setAttribute('aria-label', label)
  Dom.el('span', 'hud-ok-face', b).appendChild(Symbols.symbol(symbol))
  return b
}
