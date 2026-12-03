// The HUD package's entry points: `mount` builds the whole DOM overlay once over the game's canvas,
// `update` patches it from the model once per displayed frame, writing only what changed since the
// last call. Not a port: SwiftUI's `HudView(model:)` placed in the root `ZStack` (RootView.swift)
// does both, observing the model.
//
// `#hud` covers the canvas but takes no pointer events itself (hud.css); only the HUD's controls and
// open panels do, so the stick, the buttons and the reading touches pass straight through to the
// game everywhere else.
import * as BattleSettings from '../game/config/battleSettings'
import * as PhonicsSettings from '../game/config/phonicsSettings'
import type * as Phrase from '../game/pool/phrase'
import * as Phrases from '../game/pool/phrases'
import * as PhraseSettings from '../game/pool/phraseSettings'
import * as HudModel from './hudModel'
import * as HudView from './hudView'
import * as LoadingAndErrorCards from './loadingAndErrorCards'

/**
 * What the HUD's controls do: the closures and bindings the SwiftUI views were given, one field per
 * thing a control asks for, named after the Swift method or setter it calls. `actions(model)` makes
 * the record the Swift views use (each calls the model, phonics or pool method the Swift closure
 * calls); a caller may wrap or replace any of them.
 */
export type Actions = {
  /** The ✓ beside the stars (`StarRow.onOk` → `model.grownUpOk()`). */
  grownUpOk: () => void
  /** The ✗ beside the ✓ while she spells (`model.grownUpNo()`). */
  grownUpNo: () => void
  /** "Skip talking" (`model.skipTalking()`). */
  skipTalking: () => void
  /** The "Controls" pill and the help panel's ⌃ (`model.toggleHelp()`). */
  toggleHelp: () => void
  /** The "Grown-ups" pill and the panel's ⌃ (`model.toggleGrownUps()`). */
  toggleGrownUps: () => void
  /** The panel closing after a level is picked or the reading skipped (`model.showGrownUps = false`). */
  closeGrownUps: () => void
  /** "Reading Challenge Phrases" (`model.togglePhrases()`). */
  togglePhrases: () => void
  /** "Select phonics sounds" (`model.toggleSounds()`). */
  toggleSounds: () => void
  /** The phrase table's ✕ (`model.showPhrases = false`). */
  closePhrases: () => void
  /** The sounds list's ✕ (`model.showSounds = false`). */
  closeSounds: () => void
  /** A tap on the dimmed game around either window (both flags false). */
  closePoolWindow: () => void
  /** A level picked from "Go to a level" (`model.goToLevel(_:)`). */
  goToLevel: (id: string) => void
  /** The reading-mode picker (`model.pickReadingMode(_:)`). */
  pickReadingMode: (mode: PhonicsSettings.ReadingMode) => void
  /** The "Gap outlines" switch (`phonics.outlineGaps = on`). */
  setOutlineGaps: (on: boolean) => void
  /** The "Sounding out" picker (`phonics.groupSounds = on`). */
  setGroupSounds: (on: boolean) => void
  /** "Skip the reading" (`model.skipReading()`). */
  skipReading: () => void
  /** The Sound switch (`model.setSound(on:)`). */
  setSound: (on: boolean) => void
  /** The Music switch (`model.setMusic(on:)`). */
  setMusic: (on: boolean) => void
  /** The Stats switch (`model.setStatsShown(_:)`). */
  setStatsShown: (on: boolean) => void
  /** The difficulty "from" and "to" menus (`pool.setDifficulty(from:to:)`; null: that end as it is). */
  setDifficulty: (from: number | null, to: number | null) => void
  /** "Reset all" in the phrase table (`pool.resetPhrases()`). */
  resetPhrases: () => void
  /** A phrase's weight menu (`pool.setWeight(_:for:)`). */
  setWeight: (weight: number, id: string) => void
  /** A phrase's difficulty menu (`pool.setDifficulty(_:for:)`). */
  setDifficultyFor: (difficulty: number, phrase: Phrase.Phrase) => void
  /** A phrase's Use box (`pool.setUsed(_:for:)`). */
  setUsed: (on: boolean, id: string) => void
  /** "Check all" / "Uncheck all" in the phrase table (`PhraseSettings.setAllUsed`). */
  setAllUsed: (on: boolean) => void
  /** "All" (null) and "None" (empty) in the sounds list (`pool.sounds = …`). */
  setSounds: (sounds: ReadonlySet<string> | null) => void
  /** A sound's chip (`pool.setSound(_:on:)`). */
  setPoolSound: (sound: string, on: boolean) => void
  /** Minor dragons before the boss dragon (`BattleSettings.setMinorDragons`). */
  setMinorDragons: (count: number) => void
  /** Words to spell during the boss dragon scene (`BattleSettings.setBossWords`). */
  setBossWords: (count: number) => void
  /** A tap on the error card: the web's "close the game and open it again" (a page reload). */
  reload: () => void
}

/** The actions the Swift views take on `model` (and its phonics and pool settings). */
export function actions(model: HudModel.HudModel): Actions {
  return defaultActions(model)
}

function defaultActions(model: HudModel.HudModel): Actions {
  return {
    grownUpOk: () => HudModel.grownUpOk(model),
    grownUpNo: () => HudModel.grownUpNo(model),
    skipTalking: () => HudModel.skipTalking(model),
    toggleHelp: () => HudModel.toggleHelp(model),
    toggleGrownUps: () => HudModel.toggleGrownUps(model),
    closeGrownUps: () => {
      model.showGrownUps = false
    },
    togglePhrases: () => HudModel.togglePhrases(model),
    toggleSounds: () => HudModel.toggleSounds(model),
    closePhrases: () => {
      model.showPhrases = false
    },
    closeSounds: () => {
      model.showSounds = false
    },
    closePoolWindow: () => {
      model.showPhrases = false
      model.showSounds = false
    },
    goToLevel: (id) => HudModel.goToLevel(model, id),
    pickReadingMode: (mode) => HudModel.pickReadingMode(model, mode),
    setOutlineGaps: (on) => PhonicsSettings.setOutlineGaps(model.phonics, on),
    setGroupSounds: (on) => PhonicsSettings.setGroupSounds(model.phonics, on),
    skipReading: () => HudModel.skipReading(model),
    setSound: (on) => HudModel.setSound(model, on),
    setMusic: (on) => HudModel.setMusic(model, on),
    setStatsShown: (on) => HudModel.setStatsShown(model, on),
    setDifficulty: (from, to) => PhraseSettings.setDifficulty(model.pool, from, to),
    resetPhrases: () => PhraseSettings.resetPhrases(model.pool),
    setWeight: (weight, id) => PhraseSettings.setWeight(model.pool, weight, id),
    setDifficultyFor: (difficulty, phrase) => PhraseSettings.setDifficultyFor(model.pool, difficulty, phrase),
    setUsed: (on, id) => PhraseSettings.setUsed(model.pool, on, id),
    setAllUsed: (on) => PhraseSettings.setAllUsed(model.pool, on, Phrases.all.map((p) => p.id)),
    setSounds: (sounds) => PhraseSettings.setSounds(model.pool, sounds),
    setPoolSound: (sound, on) => PhraseSettings.setSound(model.pool, sound, on),
    setMinorDragons: (count) => BattleSettings.setMinorDragons(model.battle, count),
    setBossWords: (count) => BattleSettings.setBossWords(model.battle, count),
    reload: () => location.reload(),
  }
}

/** A mounted HUD. */
export type Hud = {
  readonly root: HTMLElement
  readonly model: HudModel.HudModel
  readonly view: HudView.HudView
  /** Stops watching the screen and the badge (`unmount`). */
  readonly stopWatching: () => void
}

/**
 * Builds every element of the HUD once inside `root` (the page's `#hud`, over the canvas), wired to
 * `actions` (by default the Swift views' own, `actions(model)`), and brings it in line with `model`.
 * Keeps `model.wingBadgeFrame` up to date from then on. Returns the HUD to pass to `update`.
 */
export function mount(root: HTMLElement, model: HudModel.HudModel, actions: Actions = defaultActions(model)): Hud {
  const view = HudView.create(root, model, actions)
  const stopWatching = HudView.watch(view, model)
  const hud: Hud = { root, model, view, stopWatching }
  update(hud)
  return hud
}

/**
 * Patches the DOM from the model: call it once per displayed frame, after the game has written the
 * model. Writes only what changed since the last call; with nothing changed it compares a few dozen
 * values and touches no DOM.
 */
export function update(hud: Hud): void {
  HudView.update(hud.view, hud.model)
}

/**
 * How much of the start level has downloaded (`GameHost.onLoadProgress(done, total)`), shown on the
 * loading card while `model.status` is loading. Event time.
 */
export function setLoadProgress(hud: Hud, done: number, total: number): void {
  LoadingAndErrorCards.setLoadingProgress(hud.view.loading, total > 0 ? done / total : 0)
}

/** Takes the HUD's elements out of `root` and stops watching the screen. */
export function unmount(hud: Hud): void {
  hud.stopWatching()
  HudView.remove(hud.view)
}
