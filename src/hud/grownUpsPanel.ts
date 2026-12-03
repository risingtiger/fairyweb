// Port of FairyWings/HUD/GrownUpsPanel.swift
// Top right: the "Grown-ups" pill, which opens into the grown-ups panel: going straight to any
// level, the sentence up now and what it describes, the reading pool (the "Reading challenge
// phrases" table, "Select phonics sounds" and the difficulty range: every level's challenges come
// from the one pool), which way the reading challenges go (the whole sentence, filling in its gaps,
// or picking the word), whether a sentence with gaps outlines its missing letters, how the "ok"
// works, how words are sounded out (letter by letter, or letters that make one sound together as
// one), skipping the reading, and on touch the Sound, Music and Stats switches. It scrolls if it's
// taller than the screen.
//
// NOTE: the companion app's section (its server's address field and the link's status) is not
// ported: the companion link needs a server (docs/ARCHITECTURE.md "Not ported"). The divider before
// it stays only when the switches follow it (on touch), so the panel never ends on a line.
//
// The panel's contents are patched only while it is open (and as it opens): closed, an update costs
// one comparison.
import type * as ClosedRange from '../engine/core/closedRange'
import * as BattleSettings from '../game/config/battleSettings'
import * as PhonicsSettings from '../game/config/phonicsSettings'
import * as PhrasePool from '../game/pool/phrasePool'
import * as Phrases from '../game/pool/phrases'
import * as PhraseSettings from '../game/pool/phraseSettings'
import * as Dom from './dom'
import type * as Hud from './hud'
import * as HudModel from './hudModel'
import * as HudStyle from './hudStyle'
import type * as SentenceOption from './sentenceOption'
import * as Symbols from './symbols'
import * as SystemControls from './systemControls'

const READING_MODES: readonly PhonicsSettings.ReadingMode[] = ['wholeSentence', 'fillGaps', 'pickWord']

export type GrownUpsPanel = {
  /** Holds the pill and the panel in one place (one replaces the other). */
  readonly root: HTMLElement
  readonly pill: HTMLButtonElement
  readonly panel: HTMLElement
  readonly levelTitle: HTMLElement
  readonly levelField: HTMLButtonElement
  readonly nowReading: HTMLElement
  readonly nowReadingText: HTMLElement
  readonly nowReadingFind: HTMLElement
  readonly fromValue: HTMLElement
  readonly toValue: HTMLElement
  readonly poolNoteEl: HTMLElement
  readonly readingMode: SystemControls.Segmented
  readonly modeNote: HTMLElement
  readonly modeOwnNote: HTMLElement
  readonly outlines: SystemControls.Switch
  readonly outlinesNote: HTMLElement
  readonly okKeys: HTMLElement
  readonly okNoteEl: HTMLElement
  readonly soundingOut: SystemControls.Segmented
  readonly soundingNote: HTMLElement
  readonly skipButton: HTMLButtonElement
  readonly skipNote: HTMLElement
  readonly minorDragonsValue: HTMLElement
  readonly bossWordsValue: HTMLElement
  readonly switches: HTMLElement
  readonly soundOn: HTMLElement
  readonly soundOff: HTMLElement
  readonly sound: SystemControls.Switch
  readonly musicRow: HTMLElement
  readonly music: SystemControls.Switch
  readonly stats: SystemControls.Switch
  // What the elements show now (the values last written; `null`/NaN before the first time open).
  open: boolean
  levels: readonly HudModel.LevelOption[] | null
  levelId: string | null
  hintSentences: readonly SentenceOption.SentenceOption[] | null
  sentenceId: string | null
  difficultyFrom: number
  difficultyTo: number
  sounds: ReadonlySet<string> | null
  phonicsMode: PhonicsSettings.ReadingMode | null
  /** The pool's line and the reading mode have been written once (their values may be null). */
  poolShown: boolean
  modeShown: boolean
  levelReadingMode: PhonicsSettings.ReadingMode | null
  outlineGaps: boolean | null
  groupSounds: boolean | null
  touch: boolean | null
  canSkipReading: boolean | null
  /** The level playing now is the meadow (its skip notes differ). */
  meadow: boolean | null
  minorDragons: number
  bossWords: number
  muted: boolean | null
  musicOff: boolean | null
  showDebug: boolean | null
}

/** Builds the pill and the panel (closed); the menus open in `menu`. */
export function create(model: HudModel.HudModel, actions: Hud.Actions, menu: SystemControls.Menu): GrownUpsPanel {
  const root = Dom.el('div', 'hud-swap')
  const pill = HudStyle.pill(root, actions.toggleGrownUps)
  pill.setAttribute('aria-label', 'Grown-ups')
  HudStyle.label(pill, 'person.2.fill', 'hud-pill-icon hud-grown-ups-icon', 'Grown-ups')
  pill.appendChild(Symbols.symbol('chevron.down', 'hud-pill-chevron'))

  const panel = Dom.el('div', 'hud-grown-ups hud-panel hud-card hud-gone', root)
  const header = Dom.el('div', 'hud-panel-header', panel)
  Dom.el('div', 'hud-panel-title', header, 'Grown-ups')
  HudStyle.roundButton(header, 'chevron.up', 'Close grown-ups panel', actions.toggleGrownUps)

  // Go to a level
  const levelSection = section(panel, 'hud-gap-8')
  sectionTitle(levelSection, 'map.fill', 'Go to a level')
  const levelField = Dom.button('hud-level-field', levelSection, () => openLevels(model, actions, menu, levelField))
  levelField.setAttribute('aria-label', 'Go to a level')
  const levelTitle = Dom.el('span', 'hud-level-title', levelField)
  levelField.appendChild(Symbols.symbol('chevron.up.chevron.down', 'hud-level-chevron'))
  note(levelSection, 'Starts that level from its beginning straight away.')
  SystemControls.divider(panel)

  // The sentence up now (only when there is one)
  const nowReading = Dom.el('div', 'hud-now-reading hud-off', panel)
  const nowText = Dom.el('p', 'hud-now-reading-text', nowReading)
  Dom.el('span', 'hud-now-lead', nowText, 'Reading now:')
  nowText.append(' ')
  const nowReadingText = Dom.el('span', 'hud-now-sentence', nowText)
  nowText.append(' ')
  const nowReadingFind = Dom.el('span', 'hud-now-find', nowText)
  SystemControls.divider(nowReading)

  // The reading pool
  const poolSection = section(panel, 'hud-gap-10')
  sectionTitle(poolSection, 'text.book.closed.fill', 'Reading challenges')
  const phrases = HudStyle.pill(poolSection, actions.togglePhrases)
  HudStyle.label(phrases, 'tablecells', 'hud-pill-icon hud-small-icon', 'Reading Challenge Phrases')
  const sounds = HudStyle.pill(poolSection, actions.toggleSounds)
  HudStyle.label(sounds, 'character.bubble.fill', 'hud-pill-icon hud-small-icon', 'Select phonics sounds')
  const difficulty = Dom.el('div', 'hud-difficulty', poolSection)
  Dom.el('span', 'hud-difficulty-label', difficulty, 'Difficulty')
  const fromValue = numberMenu(difficulty, 'from', menu, (n) => actions.setDifficulty(n, null))
  const toValue = numberMenu(difficulty, 'to', menu, (n) => actions.setDifficulty(null, n))
  const poolNoteEl = note(poolSection, '')
  SystemControls.divider(panel)

  // The way the challenges go
  const modeSection = section(panel, 'hud-gap-8')
  sectionTitle(modeSection, 'textformat.abc', 'Reading challenges')
  const readingModePicker = SystemControls.createSegmented(modeSection, 'Reading challenges', ['Whole sentence', 'Fill the gaps', 'Pick the word'],
    (i) => actions.pickReadingMode(READING_MODES[i]!))
  const modeNote = note(modeSection, '')
  const modeOwnNote = note(modeSection, '')
  SystemControls.divider(panel)

  // The missing letters' outlines
  const outlinesSection = section(panel, 'hud-gap-8')
  const outlinesRow = Dom.el('div', 'hud-toggle', outlinesSection)
  const outlinesLabel = Dom.el('div', 'hud-toggle-label hud-outlines-label', outlinesRow)
  Dom.el('span', 'hud-outlines-title', outlinesLabel, outlinesTitle)
  outlinesLabel.append('  ')
  Dom.el('span', 'hud-outlines-subtitle', outlinesLabel, outlinesSubtitle)
  const outlines = SystemControls.createSwitch(outlinesRow, 'Gap outlines', actions.setOutlineGaps)
  const outlinesNote = note(outlinesSection, '')
  SystemControls.divider(panel)

  // Ok
  const okSection = section(panel, 'hud-gap-8')
  const okTitle = sectionTitle(okSection, 'checkmark.circle.fill', 'Your “ok”')
  const okKeys = Dom.el('span', 'hud-ok-keys hud-off', okTitle)
  okKeys.append(HudStyle.createHudKeyCap('O'), HudStyle.createHudKeyCap('K'))
  const okNoteEl = Dom.el('p', 'hud-ok-note', okSection)
  note(okSection, okRules)
  SystemControls.divider(panel)

  // Sounding out
  const soundingSection = section(panel, 'hud-gap-8')
  sectionTitle(soundingSection, 'waveform', 'Sounding out')
  const soundingOut = SystemControls.createSegmented(soundingSection, 'Sounding out', ['Every letter', 'Sounds together'],
    (i) => actions.setGroupSounds(i === 1))
  const soundingNote = note(soundingSection, '')
  SystemControls.divider(panel)

  // Skip the reading
  const skipSection = section(panel, 'hud-gap-8')
  const skipButton = HudStyle.pill(skipSection, () => {
    actions.skipReading()
    actions.closeGrownUps()
  })
  HudStyle.label(skipButton, 'forward.fill', 'hud-pill-icon hud-small-icon', 'Skip the reading')
  const skipNote = note(skipSection, '')
  SystemControls.divider(panel)

  // Dragon fights
  const battleSection = section(panel, 'hud-gap-8')
  sectionTitle(battleSection, 'flame.fill', 'Dragon fights')
  const minorRow = Dom.el('div', 'hud-toggle', battleSection)
  Dom.el('span', 'hud-difficulty-label', minorRow, 'Minor dragons')
  const minorDragonsValue = countMenu(minorRow, 'Minor dragons', BattleSettings.minorDragonRange, menu,
    () => model.battle.minorDragons, actions.setMinorDragons)
  const bossRow = Dom.el('div', 'hud-toggle', battleSection)
  Dom.el('span', 'hud-difficulty-label', bossRow, 'Boss dragon words')
  const bossWordsValue = countMenu(bossRow, 'Boss dragon words', BattleSettings.bossWordRange, menu,
    () => model.battle.bossWords, actions.setBossWords)
  note(battleSection, battleNote)

  // Switches (touch only)
  const switches = Dom.el('div', 'hud-switches hud-off', panel)
  SystemControls.divider(switches)
  const switchRows = Dom.el('div', 'hud-switch-rows', switches)
  const soundRow = Dom.el('div', 'hud-toggle hud-switch-row', switchRows)
  const soundLabel = switchLabel(soundRow, 'speaker.wave.2.fill', 'Sound')
  const soundOn = soundLabel.firstElementChild as HTMLElement
  const soundOff = Symbols.symbol('speaker.slash.fill', 'hud-switch-icon hud-off')
  soundLabel.insertBefore(soundOff, soundOn)
  const sound = SystemControls.createSwitch(soundRow, 'Sound', actions.setSound)
  const musicRow = Dom.el('div', 'hud-toggle hud-switch-row', switchRows)
  switchLabel(musicRow, 'music.note', 'Music')
  const music = SystemControls.createSwitch(musicRow, 'Music', actions.setMusic)
  const statsRow = Dom.el('div', 'hud-toggle hud-switch-row', switchRows)
  switchLabel(statsRow, 'gauge.with.dots.needle.67percent', 'Stats')
  const stats = SystemControls.createSwitch(statsRow, 'Stats', actions.setStatsShown)

  return {
    root, pill, panel, levelTitle, levelField, nowReading, nowReadingText, nowReadingFind, fromValue, toValue,
    poolNoteEl, readingMode: readingModePicker, modeNote, modeOwnNote, outlines, outlinesNote, okKeys, okNoteEl,
    soundingOut, soundingNote, skipButton, skipNote, minorDragonsValue, bossWordsValue, switches, soundOn, soundOff, sound,
    musicRow, music, stats,
    open: false, levels: null, levelId: null, hintSentences: null, sentenceId: null, difficultyFrom: NaN, difficultyTo: NaN,
    sounds: null, phonicsMode: null, poolShown: false, modeShown: false, levelReadingMode: null, outlineGaps: null, groupSounds: null, touch: null,
    canSkipReading: null, meadow: null, minorDragons: NaN, bossWords: NaN, muted: null, musicOff: null, showDebug: null,
  }
}

/**
 * Patches the pill and panel from the model. While the panel is open, writes what changed; `dirty`
 * (a HUD control acted) also re-reads what the pool settings decide, which change in place.
 */
export function update(grown: GrownUpsPanel, model: HudModel.HudModel, dirty: boolean): void {
  if (model.showGrownUps !== grown.open) {
    grown.open = model.showGrownUps
    Dom.present(grown.panel, grown.open)
    Dom.present(grown.pill, !grown.open)
    dirty = true
  }
  if (!grown.open) return
  if (model.levels !== grown.levels || model.levelId !== grown.levelId) showLevel(grown, model)
  if (model.hintSentences !== grown.hintSentences || model.sentenceId !== grown.sentenceId) showSentence(grown, model)
  updatePool(grown, model.pool, dirty)
  updateReadingMode(grown, model)
  updatePhonics(grown, model.phonics)
  updateSkip(grown, model)
  updateBattle(grown, model.battle)
  updateSwitches(grown, model)
}

// MARK: Go to a level

function showLevel(grown: GrownUpsPanel, model: HudModel.HudModel): void {
  grown.levels = model.levels
  grown.levelId = model.levelId
  const title = model.levels.find((level) => level.id === model.levelId)?.title ?? 'Pick a level'
  grown.levelTitle.textContent = title
}

/** The level chooser's menu: every level, the one playing now checked; picking one starts it (the
 *  one playing now starts over) and closes the panel. */
function openLevels(model: HudModel.HudModel, actions: Hud.Actions, menu: SystemControls.Menu, anchor: HTMLElement): void {
  const levels = model.levels
  const titles = levels.map((level) => level.title)
  const checked = levels.findIndex((level) => level.id === model.levelId)
  SystemControls.openMenu(menu, anchor, titles, checked, (i) => {
    actions.goToLevel(levels[i]!.id)
    actions.closeGrownUps()
  })
}

// MARK: The sentence up now

/** The sentence up now and what it describes (the thing to find). */
function showSentence(grown: GrownUpsPanel, model: HudModel.HudModel): void {
  const hadOne = grown.sentenceId !== null && grown.hintSentences !== null && lookUp(grown.hintSentences, grown.sentenceId) !== null
  grown.hintSentences = model.hintSentences
  grown.sentenceId = model.sentenceId
  const sentence = HudModel.selectedSentence(model)
  if ((sentence !== null) !== hadOne) Dom.flag(grown.nowReading, 'hud-off', sentence === null)
  if (sentence === null) return
  grown.nowReadingText.textContent = `“${sentence.text}”`
  grown.nowReadingFind.textContent = `She looks for ${sentence.hint}. Everything else gets one part of it wrong, so she has to read every word.`
}

function lookUp(list: readonly SentenceOption.SentenceOption[], id: string): SentenceOption.SentenceOption | null {
  return list.find((s) => s.id === id) ?? null
}

// MARK: The reading pool

function updatePool(grown: GrownUpsPanel, pool: PhraseSettings.PhraseSettings, dirty: boolean): void {
  const changed = dirty || !grown.poolShown || pool.difficultyFrom !== grown.difficultyFrom
    || pool.difficultyTo !== grown.difficultyTo || pool.sounds !== grown.sounds
  if (!changed) return
  grown.poolShown = true
  if (pool.difficultyFrom !== grown.difficultyFrom) grown.fromValue.textContent = String(pool.difficultyFrom)
  if (pool.difficultyTo !== grown.difficultyTo) grown.toValue.textContent = String(pool.difficultyTo)
  grown.difficultyFrom = pool.difficultyFrom
  grown.difficultyTo = pool.difficultyTo
  grown.sounds = pool.sounds
  const text = poolNote(pool)
  if (grown.poolNoteEl.textContent !== text) grown.poolNoteEl.textContent = text
}

export function poolNote(pool: PhraseSettings.PhraseSettings): string {
  const count = Phrases.all.filter((phrase) => PhrasePool.allows(phrase, pool, 'wholeSentence')).length
  const n = pool.sounds === null ? -1 : pool.sounds.size
  const sounds = n < 0 ? '' : `; filling the gaps, only ${n} sound${n === 1 ? '' : 's'} fly`
  return 'Every level picks its phrases from one pool at random, each in a mixed-up word order. '
    + `${count} of ${Phrases.all.length} can come up now (difficulty ${pool.difficultyFrom}–${pool.difficultyTo})${sounds}.`
}

/** A small menu button showing `label` and a number, offering 1…10 (`PhraseSettings.difficulties`).
 *  Returns the number's element. */
function numberMenu(parent: HTMLElement, label: string, menu: SystemControls.Menu, pick: (n: number) => void): HTMLElement {
  const range = PhraseSettings.difficulties
  const items: string[] = []
  for (let n = range.lowerBound; n <= range.upperBound; n++) items.push(String(n))
  const b = HudStyle.pill(parent, () => SystemControls.openMenu(menu, b, items, -1, (i) => pick(range.lowerBound + i)))
  b.classList.add('hud-number-menu')
  b.setAttribute('aria-label', `Difficulty ${label}`)
  Dom.el('span', 'hud-number-label', b, label)
  const value = Dom.el('span', 'hud-number-value', b)
  b.appendChild(Symbols.symbol('chevron.up.chevron.down', 'hud-number-chevron'))
  return value
}

// MARK: The way the challenges go

function updateReadingMode(grown: GrownUpsPanel, model: HudModel.HudModel): void {
  const okTouch = model.touch !== grown.touch
  const same = grown.modeShown && model.phonics.mode === grown.phonicsMode && model.levelReadingMode === grown.levelReadingMode
  if (same && !okTouch) return
  if (!grown.modeShown || model.phonics.mode !== grown.phonicsMode) {
    Dom.flag(grown.modeOwnNote, 'is-set', model.phonics.mode !== null)
    grown.modeOwnNote.textContent = model.phonics.mode === null ? levelsOwnWayNote : switchNote
  }
  grown.modeShown = true
  grown.phonicsMode = model.phonics.mode
  grown.levelReadingMode = model.levelReadingMode
  const mode = HudModel.readingMode(model)
  SystemControls.setSegment(grown.readingMode, READING_MODES.indexOf(mode))
  const text = noteFor(mode)
  if (grown.modeNote.textContent !== text) grown.modeNote.textContent = text
  const ok = okNote(mode, model.touch)
  if (grown.okNoteEl.textContent !== ok) grown.okNoteEl.textContent = ok
}

export const wholeSentenceNote = 'The whole sentence goes up. She taps each letter and says its sound, then swipes '
  + 'the word and reads it, word by word.'
export const fillGapsNote = 'Letters missing from the sentence fly at her first: she taps each one and says its '
  + 'sound. Then the sentence comes up with gaps, she drags the letters in and reads it all.'
export const pickWordNote = 'The sentence comes up with one word missing. Say the missing word out loud: three '
  + "small words float below, and she drags the right one into its place. That's the challenge done."

/** Swift `note(for:)`. */
export function noteFor(mode: PhonicsSettings.ReadingMode): string {
  switch (mode) {
    case 'wholeSentence': return wholeSentenceNote
    case 'fillGaps': return fillGapsNote
    case 'pickWord': return pickWordNote
  }
}

export const levelsOwnWayNote = 'Until you pick, Levels 1 and 2 read the whole sentence and Level 3 fills the gaps. '
  + 'A pick counts in every level, starting with the sentence she\'s on.'
export const switchNote = "Every level reads this way now. Switching starts the sentence she's on over the new way."

// MARK: The missing letters' outlines and sounding out

function updatePhonics(grown: GrownUpsPanel, phonics: PhonicsSettings.PhonicsSettings): void {
  if (phonics.outlineGaps !== grown.outlineGaps) {
    grown.outlineGaps = phonics.outlineGaps
    SystemControls.setSwitchOn(grown.outlines, phonics.outlineGaps)
    grown.outlinesNote.textContent = phonics.outlineGaps ? outlinesOnNote : outlinesOffNote
  }
  if (phonics.groupSounds === grown.groupSounds) return
  grown.groupSounds = phonics.groupSounds
  SystemControls.setSegment(grown.soundingOut, phonics.groupSounds ? 1 : 0)
  grown.soundingNote.textContent = phonics.groupSounds ? groupedNote() : lettersNote
}

const outlinesTitle = 'Gap outlines'
const outlinesSubtitle = 'of the missing letters, filling the gaps'
export const outlinesOnNote = 'Each missing letter shows as faint dots, so she can match the pieces by their shape.'
export const outlinesOffNote = 'The gaps are empty: say the word to her as the hint.'

export const lettersNote = 'She taps every letter on its own and says its sound.'

export function groupedNote(): string {
  return 'Letters that make one sound together are tapped and said as one: ' + PhonicsSettings.soundGroups.join(', ') + '.'
}

// MARK: Ok

/** Swift `okNote`. */
export function okNote(mode: PhonicsSettings.ReadingMode, touch: boolean): string {
  switch (mode) {
    case 'wholeSentence': return touch ? okTouch : okKeyboard
    case 'fillGaps': return touch ? okGapsTouch : okGapsKeyboard
    case 'pickWord': return okPickWord
  }
}

export const okPickWord = 'Picking the word needs no ok: say the missing word out loud, and the right word '
  + 'dropped into its place finishes the challenge.'
export const okTouch = "Tap the ✓ beside the stars each time she says the sound of the letter she's tapped, "
  + 'and again once she has swiped and read the whole word.'
export const okKeyboard = "Type o k each time she says the sound of the letter she's tapped, "
  + 'and again once she has swiped and read the whole word. The ✓ beside the stars works too.'
export const okGapsTouch = "Tap the ✓ beside the stars each time she says the sound of the flying letter she's "
  + 'tapped, and again once the gaps are filled and she has read the whole sentence.'
export const okGapsKeyboard = "Type o k each time she says the sound of the flying letter she's tapped, and again "
  + 'once the gaps are filled and she has read the whole sentence. The ✓ beside the stars works too.'
export const okRules = 'A one-letter word needs only its sound. An ok doesn\'t count before she has tapped '
  + 'the letter or swiped the word.'

// MARK: Skip the reading

function updateSkip(grown: GrownUpsPanel, model: HudModel.HudModel): void {
  const meadow = model.levelId === 'meadow'
  const can = model.canSkipReading
  if (can === grown.canSkipReading && meadow === grown.meadow) return
  if (can !== grown.canSkipReading) grown.skipButton.disabled = !can
  grown.canSkipReading = can
  grown.meadow = meadow
  grown.skipNote.textContent = meadow ? (can ? skipReadingNote : skipReadingDone) : (can ? skipStopNote : skipStopWaiting)
}

export const skipReadingNote = 'As if she had read every word: she gets all the stars and the elf leads her '
  + 'on to find the wings.'
export const skipReadingDone = 'She has read the whole sentence.'
export const skipStopNote = 'As if she had read every word: she gets all the stars and the climb goes on.'
export const skipStopWaiting = 'This works while she reads at a reading stop (she lands on one every few hops).'

// MARK: Dragon fights

function updateBattle(grown: GrownUpsPanel, battle: BattleSettings.BattleSettings): void {
  if (battle.minorDragons !== grown.minorDragons) {
    grown.minorDragons = battle.minorDragons
    grown.minorDragonsValue.textContent = String(battle.minorDragons)
  }
  if (battle.bossWords !== grown.bossWords) {
    grown.bossWords = battle.bossWords
    grown.bossWordsValue.textContent = String(battle.bossWords)
  }
}

/** A menu button offering every integer in `range`, with the current value checked. Returns the number's element. */
function countMenu(
  parent: HTMLElement, ariaLabel: string, range: ClosedRange.ClosedRange, menu: SystemControls.Menu,
  current: () => number, pick: (n: number) => void,
): HTMLElement {
  const items: string[] = []
  for (let n = range.lowerBound; n <= range.upperBound; n++) items.push(String(n))
  const b = HudStyle.pill(parent, () =>
    SystemControls.openMenu(menu, b, items, current() - range.lowerBound, (i) => pick(range.lowerBound + i)))
  b.classList.add('hud-number-menu')
  b.setAttribute('aria-label', ariaLabel)
  const value = Dom.el('span', 'hud-number-value', b)
  b.appendChild(Symbols.symbol('chevron.up.chevron.down', 'hud-number-chevron'))
  return value
}

const battleNote = 'How many minor dragons come before the boss (2–6) and how many words to spell in the boss fight (2–7).'

// MARK: Switches

function updateSwitches(grown: GrownUpsPanel, model: HudModel.HudModel): void {
  if (model.touch !== grown.touch) {
    grown.touch = model.touch
    Dom.flag(grown.switches, 'hud-off', !model.touch)
    Dom.flag(grown.okKeys, 'hud-off', model.touch)
  }
  if (model.muted !== grown.muted) {
    grown.muted = model.muted
    SystemControls.setSwitchOn(grown.sound, !model.muted)
    SystemControls.setSwitchEnabled(grown.music, !model.muted)
    Dom.flag(grown.musicRow, 'is-disabled', model.muted)
    Dom.flag(grown.soundOn, 'hud-off', model.muted)
    Dom.flag(grown.soundOff, 'hud-off', !model.muted)
  }
  if (model.musicOff !== grown.musicOff) {
    grown.musicOff = model.musicOff
    SystemControls.setSwitchOn(grown.music, !model.musicOff)
  }
  if (model.showDebug === grown.showDebug) return
  grown.showDebug = model.showDebug
  SystemControls.setSwitchOn(grown.stats, model.showDebug)
}

// MARK: Pieces

function section(parent: HTMLElement, gap: string): HTMLElement {
  return Dom.el('div', `hud-section ${gap}`, parent)
}

/** A section's heading: the accent icon and the title, 16 pt semibold. Returns the row. */
function sectionTitle(parent: HTMLElement, symbol: Symbols.SymbolName, text: string): HTMLElement {
  const row = Dom.el('div', 'hud-section-title', parent)
  HudStyle.label(row, symbol, 'hud-section-icon', text)
  return row
}

/** A grey explanation, 14 pt. */
function note(parent: HTMLElement, text: string): HTMLElement {
  return Dom.el('p', 'hud-note', parent, text)
}

/** A switch's label: the icon in a fixed-width column so the three titles line up. */
function switchLabel(row: HTMLElement, symbol: Symbols.SymbolName, title: string): HTMLElement {
  const label = Dom.el('div', 'hud-toggle-label hud-switch-label', row)
  label.appendChild(Symbols.symbol(symbol, 'hud-switch-icon'))
  Dom.el('span', '', label, title)
  return label
}
