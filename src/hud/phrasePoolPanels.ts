// Port of FairyWings/HUD/PhrasePoolPanels.swift
// The grown-ups panel's two big windows over the game: "Reading Challenge Phrases" (every phrase of
// the reading pool with its weight, difficulty and on/off) and "Select phonics sounds" (the sounds
// the fill-the-gaps way may leave out). Their rows are built the first time each window opens (the
// pool is fixed for the page's life) and patched from the pool settings while it shows.
import * as Phrase from '../game/pool/phrase'
import * as Phrases from '../game/pool/phrases'
import * as PhraseSettings from '../game/pool/phraseSettings'
import * as PhraseWords from '../game/pool/phraseWords'
import * as Dom from './dom'
import type * as Hud from './hud'
import * as HudModel from './hudModel'
import * as HudStyle from './hudStyle'
import * as Symbols from './symbols'
import * as SystemControls from './systemControls'

// MARK: Reading Challenge Phrases

/** The table's columns, points (Swift `PhraseRow`'s statics). */
export const gap = 14
export const phraseWidth = 330
export const menuWidth = 110
export const useWidth = 60

/**
 * The grown-ups panel's "Reading Challenge Phrases": a big window over the game with every phrase
 * of the reading pool in a table — the phrase (and its other word orders), how likely it is to come
 * up (weight −10…10), how hard it is (1…10, the pool's own rating until changed) and whether it's
 * used at all. Phrases outside the difficulty range show dimmed. Changes count from the next
 * challenge.
 */
export type PhraseTablePanel = {
  readonly root: HTMLElement
  readonly list: HTMLElement
  /** One per phrase of `Phrases.all`, made the first time the table opens. */
  rows: PhraseRow[] | null
  difficultyFrom: number
  difficultyTo: number
}

/** One phrase of the table, and what its cells show now. */
type PhraseRow = {
  readonly phrase: Phrase.Phrase
  readonly root: HTMLElement
  readonly weightCell: HTMLButtonElement
  readonly weightText: HTMLElement
  readonly difficultyCell: HTMLButtonElement
  readonly difficultyText: HTMLElement
  readonly use: HTMLButtonElement
  weight: number
  difficulty: number
  used: boolean | null
  dim: boolean
}

export const note = 'Weight: how likely a phrase is to be picked (0 as likely as any, +10 about ten times as likely, '
  + '−10 hardly ever). Difficulty: 1 is a first reader, 10 is hard; set the range in the grown-ups panel. '
  + 'Use: off, it never comes up. Every phrase comes up in any of its word orders.'

export function createPhraseTablePanel(actions: Hud.Actions): PhraseTablePanel {
  const root = Dom.el('div', 'hud-phrase-table hud-card hud-card-deep hud-gone')
  const header = Dom.el('div', 'hud-pool-header', root)
  Dom.el('div', 'hud-panel-title', header, 'Reading Challenge Phrases')
  Dom.el('div', 'hud-spacer', header)
  const reset = HudStyle.pill(header, actions.resetPhrases)
  reset.textContent = 'Reset all'
  HudStyle.roundButton(header, 'xmark', 'Close the phrases', actions.closePhrases)
  Dom.el('p', 'hud-note', root, note)
  const bulk = Dom.el('div', 'hud-phrase-bulk', root)
  const checkAll = HudStyle.pill(bulk, () => actions.setAllUsed(true))
  checkAll.classList.add('hud-pill-compact')
  checkAll.textContent = 'Check all'
  const uncheckAll = HudStyle.pill(bulk, () => actions.setAllUsed(false))
  uncheckAll.classList.add('hud-pill-compact')
  uncheckAll.textContent = 'Uncheck all'
  const columns = Dom.el('div', 'hud-phrase-columns', root)
  Dom.el('span', 'hud-col-phrase', columns, 'Phrase')
  Dom.el('span', 'hud-col-menu', columns, 'Weight')
  Dom.el('span', 'hud-col-menu', columns, 'Difficulty')
  Dom.el('span', 'hud-col-use', columns, 'Use')
  SystemControls.divider(root)
  const list = Dom.el('div', 'hud-phrase-list hud-scroll', root)
  return { root, list, rows: null, difficultyFrom: NaN, difficultyTo: NaN }
}

/** Builds the rows the first time (event time) and writes the cells that changed. Call it as the
 *  table opens and after a HUD control acted (`dirty`). */
export function updatePhraseTablePanel(table: PhraseTablePanel, pool: PhraseSettings.PhraseSettings, actions: Hud.Actions,
  menu: SystemControls.Menu, dirty: boolean): void {
  const range = pool.difficultyFrom !== table.difficultyFrom || pool.difficultyTo !== table.difficultyTo
  if (table.rows !== null && !dirty && !range) return
  table.difficultyFrom = pool.difficultyFrom
  table.difficultyTo = pool.difficultyTo
  if (table.rows === null) table.rows = Phrases.all.map((phrase) => phraseRow(table.list, phrase, pool, actions, menu))
  for (const row of table.rows) showRow(row, pool)
}

function phraseRow(list: HTMLElement, phrase: Phrase.Phrase, pool: PhraseSettings.PhraseSettings, actions: Hud.Actions,
  menu: SystemControls.Menu): PhraseRow {
  const root = Dom.el('div', 'hud-phrase-row', list)
  const words = Dom.el('div', 'hud-phrase-words', root)
  Dom.el('div', 'hud-phrase-first', words, phrase.variants[0]!)
  Dom.el('div', 'hud-phrase-others', words, phrase.variants.slice(1).join(' · '))
  const weightCell = cell(root, `Weight of ${phrase.variants[0]!}`, () => {
    const weights: number[] = []
    for (let w = PhraseSettings.weights.upperBound; w >= PhraseSettings.weights.lowerBound; w--) weights.push(w)
    SystemControls.openMenu(menu, weightCell, weights.map(weightText), -1, (i) => actions.setWeight(weights[i]!, phrase.id))
  })
  const difficultyCell = cell(root, `Difficulty of ${phrase.variants[0]!}`, () => {
    const range = PhraseSettings.difficulties
    const items: string[] = []
    for (let d = range.lowerBound; d <= range.upperBound; d++) items.push(d === phrase.difficulty ? `${d} (its own)` : String(d))
    SystemControls.openMenu(menu, difficultyCell, items, -1, (i) => actions.setDifficultyFor(range.lowerBound + i, phrase))
  })
  const useColumn = Dom.el('div', 'hud-col-use', root)
  const use = Dom.button('hud-phrase-use', useColumn, () => actions.setUsed(!PhraseSettings.isUsed(pool, phrase.id), phrase.id))
  use.setAttribute('aria-label', `Use ${phrase.variants[0]!}`)
  use.append(Symbols.symbol('checkmark.square.fill', 'hud-use-on'), Symbols.symbol('square', 'hud-use-off'))
  Dom.el('div', 'hud-divider hud-divider-half', list)
  return {
    phrase, root, weightCell, weightText: weightCell.firstElementChild as HTMLElement, difficultyCell,
    difficultyText: difficultyCell.firstElementChild as HTMLElement, use, weight: NaN, difficulty: NaN, used: null, dim: false,
  }
}

/** A menu's face: the value and a chevron, in a capsule, highlighted when the grown-up changed it. */
function cell(row: HTMLElement, label: string, open: () => void): HTMLButtonElement {
  const column = Dom.el('div', 'hud-col-menu', row)
  const b = Dom.button('hud-phrase-cell', column, open)
  b.setAttribute('aria-label', label)
  Dom.el('span', 'hud-phrase-value', b)
  b.appendChild(Symbols.symbol('chevron.up.chevron.down', 'hud-phrase-chevron'))
  return b
}

function showRow(row: PhraseRow, pool: PhraseSettings.PhraseSettings): void {
  const weight = PhraseSettings.weight(pool, row.phrase.id)
  if (weight !== row.weight) {
    row.weight = weight
    row.weightText.textContent = weightText(weight)
    Dom.flag(row.weightCell, 'is-changed', weight !== 0)
  }
  const difficulty = PhraseSettings.difficulty(pool, row.phrase)
  if (difficulty !== row.difficulty) {
    row.difficulty = difficulty
    row.difficultyText.textContent = String(difficulty)
    Dom.flag(row.difficultyCell, 'is-changed', difficulty !== row.phrase.difficulty)
  }
  const used = PhraseSettings.isUsed(pool, row.phrase.id)
  if (used !== row.used) {
    row.used = used
    Dom.flag(row.use, 'is-on', used)
    row.use.setAttribute('aria-pressed', used ? 'true' : 'false')
  }
  const inRange = difficulty >= pool.difficultyFrom && difficulty <= pool.difficultyTo
  const dim = !(used && inRange)
  if (dim === row.dim) return
  row.dim = dim
  Dom.flag(row.root, 'is-dim', dim)
}

/** "+3", "0", "−2" as the Swift writes them (`String(w)`: a hyphen-minus). */
export function weightText(w: number): string {
  return w > 0 ? `+${w}` : String(w)
}

// MARK: Select phonics sounds

/**
 * The grown-ups panel's "Select phonics sounds": every sound the reading pool can leave out, to
 * switch on or off. Filling the gaps, only the sounds switched on fly at her, and only phrases with
 * one of them come up. All on (the start) means any sound.
 */
export type PhonicsSoundsPanel = {
  readonly root: HTMLElement
  readonly note: HTMLElement
  readonly groups: HTMLElement
  /** One per sound, made the first time the window opens. */
  chips: SoundChip[] | null
  noteText: string
}

type SoundChip = { readonly sound: string; readonly root: HTMLButtonElement; on: boolean | null }

export function createPhonicsSoundsPanel(actions: Hud.Actions): PhonicsSoundsPanel {
  const root = Dom.el('div', 'hud-sounds-panel hud-card hud-card-deep hud-gone')
  const header = Dom.el('div', 'hud-pool-header', root)
  Dom.el('div', 'hud-panel-title', header, 'Select phonics sounds')
  Dom.el('div', 'hud-spacer', header)
  const all = HudStyle.pill(header, () => actions.setSounds(null))
  all.textContent = 'All'
  const none = HudStyle.pill(header, () => actions.setSounds(new Set()))
  none.textContent = 'None'
  HudStyle.roundButton(header, 'xmark', 'Close the sounds', actions.closeSounds)
  const noteEl = Dom.el('p', 'hud-note', root)
  const groups = Dom.el('div', 'hud-sound-groups hud-scroll', root)
  return { root, note: noteEl, groups, chips: null, noteText: '' }
}

/** Builds the chips the first time (event time) and writes what changed. Call it as the window
 *  opens, after a HUD control acted (`dirty`), and when the reading mode changed. */
export function updatePhonicsSoundsPanel(panel: PhonicsSoundsPanel, model: HudModel.HudModel, actions: Hud.Actions): void {
  const pool = model.pool
  if (panel.chips === null) panel.chips = buildGroups(panel.groups, pool, actions)
  for (const chip of panel.chips) {
    const on = PhraseSettings.soundIsOn(pool, chip.sound)
    if (on === chip.on) continue
    chip.on = on
    Dom.flag(chip.root, 'is-on', on)
    chip.root.setAttribute('aria-pressed', on ? 'true' : 'false')
  }
  const text = soundsNote(pool, HudModel.readingMode(model))
  if (text === panel.noteText) return
  panel.noteText = text
  panel.note.textContent = text
}

/** Swift `note(_:)`. */
export function soundsNote(pool: PhraseSettings.PhraseSettings, mode: HudModel.HudModel['levelReadingMode']): string {
  const tail = mode === 'fillGaps' ? '' : ' (Pick “Fill the gaps” under Reading challenges for this to count.)'
  const sounds = pool.sounds
  if (sounds === null) return 'Every sound is on: any of them may fly at her when she fills the gaps.' + tail
  if (sounds.size === 0) return 'None picked: until you pick some, any sound may fly at her.' + tail
  return `Filling the gaps, only these ${sounds.size} fly at her, and only phrases with one of them come up.` + tail
}

function buildGroups(parent: HTMLElement, pool: PhraseSettings.PhraseSettings, actions: Hud.Actions): SoundChip[] {
  const chips: SoundChip[] = []
  group(parent, 'Vowels', vowels(), pool, actions, chips)
  group(parent, 'Consonants', consonants(), pool, actions, chips)
  group(parent, 'Letter teams', teams(), pool, actions, chips)
  return chips
}

function group(parent: HTMLElement, title: string, sounds: readonly string[], pool: PhraseSettings.PhraseSettings,
  actions: Hud.Actions, chips: SoundChip[]): void {
  const box = Dom.el('div', 'hud-sound-group', parent)
  Dom.el('div', 'hud-sound-group-title', box, title)
  const grid = Dom.el('div', 'hud-sound-grid', box)
  const n = counts()
  for (const sound of sounds) {
    const root = Dom.button('hud-sound-chip', grid, () => actions.setPoolSound(sound, !PhraseSettings.soundIsOn(pool, sound)))
    root.setAttribute('aria-label', `Sound ${sound}`)
    Dom.el('span', 'hud-sound-text', root, sound)
    Dom.el('span', 'hud-sound-count', root, String(n.get(sound) ?? 0))
    chips.push({ sound, root, on: null })
  }
}

export function vowels(): string[] {
  return PhraseWords.allSounds.filter((s) => s.length === 1 && 'aeiou'.includes(s))
}

export function consonants(): string[] {
  return PhraseWords.allSounds.filter((s) => s.length === 1 && !'aeiou'.includes(s))
}

export function teams(): string[] {
  return PhraseWords.allSounds.filter((s) => s.length > 1)
}

let countsMade: Map<string, number> | null = null

/** How many phrases have each sound to leave out (in any word order). Made on first use (a Swift
 *  `static let`). */
export function counts(): ReadonlyMap<string, number> {
  if (countsMade !== null) return countsMade
  const out = new Map<string, number>()
  for (const phrase of Phrases.all) {
    const mine = new Set<string>()
    for (let v = 0; v < phrase.variants.length; v++) {
      for (const p of PhraseWords.candidates(Phrase.words(phrase, v))) mine.add(p.text.toLowerCase())
    }
    for (const s of mine) out.set(s, (out.get(s) ?? 0) + 1)
  }
  countsMade = out
  return out
}
