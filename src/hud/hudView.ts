// Port of FairyWings/HUD/HudView.swift
// The whole HUD: a transparent, full-screen layer over the game's canvas, built once and patched
// from the model.
//
// Only its controls and panels take touches; everywhere else touches fall straight through to the
// game underneath (the sentence, the stick and the buttons).
//
// Layout (inside the safe area): the wing badge top left; star row and ✓ top centre; controls help
// just left of grown-ups, then skip talking and stats under them, top right; the keyboard's corner
// hint bottom right. At the end of the game everything fades and blurs out under the ending veil.
//
// The ending blurs the in-game HUD (`filter: blur()` on its layer, nothing at all while `ending` is 0)
// under the EndingVeil's dusk. Blurring the game's canvas for the ending and the whiteout, and the
// white over it, is RootView.swift's part: the app's boot does it on the canvas (app/main.ts).
import * as ControlsHelpPanel from './controlsHelpPanel'
import * as Dom from './dom'
import * as EndingVeil from './endingVeil'
import * as GrownUpsPanel from './grownUpsPanel'
import type * as Hud from './hud'
import type * as HudModel from './hudModel'
import * as KeyboardCornerHint from './keyboardCornerHint'
import * as LoadingAndErrorCards from './loadingAndErrorCards'
import * as PhrasePoolPanels from './phrasePoolPanels'
import * as SkipTalkingButton from './skipTalkingButton'
import * as SpeechCaption from './speechCaption'
import * as StarRow from './starRow'
import * as StatsOverlay from './statsOverlay'
import * as SystemControls from './systemControls'
import * as TurnSidewaysCard from './turnSidewaysCard'
import * as WingBadge from './wingBadge'

/** Opacities 0…1 in thousandths, and blur filters 0…24 pt in quarter points, as CSS values made
 *  once: the veils move every frame while they fade, and build no strings doing it. */
const OPACITY: readonly string[] = Array.from({ length: 1001 }, (_, i) => String(i / 1000))
const BLUR_STEPS = 4
const BLUR: readonly string[] = Array.from({ length: EndingVeil.fullBlur * EndingVeil.maxBlur * BLUR_STEPS + 1 },
  (_, i) => `blur(${i / BLUR_STEPS}px)`)

export type HudView = {
  readonly root: HTMLElement
  /** Every element this view added to `root`, to take out again. */
  readonly layers: readonly HTMLElement[]
  readonly loading: LoadingAndErrorCards.LoadingCard
  readonly error: LoadingAndErrorCards.ErrorCard
  readonly inGame: HTMLElement
  readonly starRow: StarRow.StarRow
  readonly caption: SpeechCaption.SpeechCaption
  readonly badgeSlot: HTMLElement
  readonly badge: WingBadge.WingBadge
  readonly help: ControlsHelpPanel.ControlsHelpPanel
  readonly grownUps: GrownUpsPanel.GrownUpsPanel
  readonly skip: SkipTalkingButton.SkipTalkingButton
  readonly stats: StatsOverlay.StatsOverlay
  readonly keyHint: HTMLElement
  readonly poolWindow: HTMLElement
  readonly phraseTable: PhrasePoolPanels.PhraseTablePanel
  readonly sounds: PhrasePoolPanels.PhonicsSoundsPanel
  readonly veil: EndingVeil.EndingVeil
  readonly turn: HTMLElement
  readonly menu: SystemControls.Menu
  readonly actions: Hud.Actions
  /** A HUD control was used since the last update: re-read what the pool settings decide (they
   *  change in place, so there is no value to compare). Set by a click anywhere in the HUD. */
  dirty: boolean
  // What the elements show now (the values last written).
  status: HudModel.Status['kind'] | null
  captionShown: boolean
  badgeShown: boolean
  skipShown: boolean
  statsShown: boolean
  touch: boolean | null
  poolOpen: boolean
  phrasesShown: boolean | null
  soundsMode: string
  /** The in-game blur's radius, points, and the dusk's opacity, as written. */
  ending: number
  endingFade: number
  portrait: boolean
}

/** Builds the HUD inside `root` (closed panels, loading); `update` brings it in line with `model`. */
export function create(root: HTMLElement, model: HudModel.HudModel, actions: Hud.Actions): HudView {
  const safe = Dom.el('div', 'hud-safe', root)
  const loading = LoadingAndErrorCards.createLoadingCard()
  const error = LoadingAndErrorCards.createErrorCard(actions.reload)
  const status = Dom.el('div', 'hud-status', safe)
  status.append(loading.root, error.root)
  error.root.classList.add('hud-gone')

  const inGame = Dom.el('div', 'hud-in-game hud-gone', safe)
  const starRow = StarRow.create(actions.grownUpNo, actions.grownUpOk, actions.skipReading)
  inGame.appendChild(starRow.root)
  const caption = SpeechCaption.create()
  caption.root.classList.add('hud-gone')
  inGame.appendChild(caption.root)
  const badgeSlot = Dom.el('div', 'hud-badge-slot', inGame)
  const badge = WingBadge.create()
  badge.root.classList.add('hud-gone')
  badgeSlot.appendChild(badge.root)
  const topRight = Dom.el('div', 'hud-top-right', inGame)
  const pills = Dom.el('div', 'hud-top-pills', topRight)
  const menu = SystemControls.createMenu(root)
  const help = ControlsHelpPanel.create(actions)
  const grownUps = GrownUpsPanel.create(model, actions, menu)
  pills.append(help.root, grownUps.root)
  const skip = SkipTalkingButton.create(actions.skipTalking)
  skip.root.classList.add('hud-gone')
  const stats = StatsOverlay.create()
  stats.root.classList.add('hud-gone')
  topRight.append(skip.root, stats.root)
  const keyHint = KeyboardCornerHint.create().root
  keyHint.classList.add('hud-gone')
  inGame.appendChild(keyHint)

  const poolSafe = Dom.el('div', 'hud-safe', root)
  const poolWindow = Dom.el('div', 'hud-pool-window hud-gone', poolSafe)
  const dim = Dom.el('div', 'hud-pool-dim', poolWindow)
  dim.addEventListener('click', () => actions.closePoolWindow())
  const phraseTable = PhrasePoolPanels.createPhraseTablePanel(actions)
  const sounds = PhrasePoolPanels.createPhonicsSoundsPanel(actions)
  poolWindow.append(phraseTable.root, sounds.root)

  const veil = EndingVeil.create()
  root.appendChild(veil.root)
  const turn = TurnSidewaysCard.create().root
  turn.classList.add('hud-gone')
  root.appendChild(turn)
  // The menu draws over everything: move its layer to the end.
  root.appendChild(menu.layer)

  const view: HudView = {
    root, layers: [safe, poolSafe, veil.root, turn, menu.layer], loading, error,
    inGame, starRow, caption, badgeSlot, badge, help, grownUps, skip, stats, keyHint, poolWindow, phraseTable,
    sounds, veil, turn, menu, actions, dirty: true, status: null, captionShown: false, badgeShown: false, skipShown: false,
    statsShown: false, touch: null, poolOpen: false, phrasesShown: null, soundsMode: '', ending: 0, endingFade: 0,
    portrait: false,
  }
  // Every action starts with a click on one of the HUD's controls (or a menu row): after one, the
  // next update re-reads the pool settings.
  root.addEventListener('click', () => {
    view.dirty = true
  }, true)
  return view
}

/** Patches the HUD from the model: writes only what changed since the last call. */
export function update(view: HudView, model: HudModel.HudModel): void {
  if (model.status.kind !== view.status) showStatus(view, model.status.kind)
  if (model.status.kind === 'error') LoadingAndErrorCards.updateErrorCard(view.error, model.status.message)
  if (view.status === 'ready') updateReady(view, model)
  if (model.isPortrait !== view.portrait) {
    view.portrait = model.isPortrait
    Dom.present(view.turn, model.isPortrait)
  }
  view.dirty = false
}

/** Loading, error or the game (each fades in and out, 0.3 s ease in and out). */
function showStatus(view: HudView, status: HudModel.Status['kind']): void {
  const was = view.status
  view.status = status
  if (was === null || (was === 'loading') !== (status === 'loading')) Dom.present(view.loading.root, status === 'loading')
  if (was === null || (was === 'error') !== (status === 'error')) Dom.present(view.error.root, status === 'error')
  if (was === null || (was === 'ready') !== (status === 'ready')) Dom.present(view.inGame, status === 'ready')
  if (status === 'ready') return
  // The pool windows and the veils belong to the running game.
  if (view.poolOpen) showPoolWindow(view, false)
  if (view.ending > 0) showEnding(view, 0)
}

function updateReady(view: HudView, model: HudModel.HudModel): void {
  StarRow.update(view.starRow, model)
  updateCaption(view, model)
  updateBadge(view, model)
  ControlsHelpPanel.update(view.help, model)
  GrownUpsPanel.update(view.grownUps, model, view.dirty)
  updateTopRight(view, model)
  updatePoolWindow(view, model)
  if (EndingVeil.blurRadius(model.ending) !== view.ending) showEnding(view, model.ending)
}

// MARK: In-game pieces

function updateCaption(view: HudView, model: HudModel.HudModel): void {
  const shown = model.caption !== null
  if (shown !== view.captionShown) {
    view.captionShown = shown
    Dom.present(view.caption.root, shown)
  }
  // While it fades out it keeps the last line.
  if (model.caption !== null) SpeechCaption.update(view.caption, model.captionWho, model.caption)
}

function updateBadge(view: HudView, model: HudModel.HudModel): void {
  const shown = model.wingName !== ''
  if (shown !== view.badgeShown) {
    view.badgeShown = shown
    Dom.present(view.badge.root, shown)
    // Swift `.onDisappear { model.wingBadgeFrame = .zero }`; the frame is measured as it appears
    // (`watch`).
    if (!shown) setFrame(model.wingBadgeFrame, 0, 0, 0, 0)
  }
  if (shown) WingBadge.update(view.badge, model.wingName, model.wingsWorn, model.flight, !model.touch)
}

function updateTopRight(view: HudView, model: HudModel.HudModel): void {
  const skipShown = model.talking && !model.showGrownUps
  if (skipShown !== view.skipShown) {
    view.skipShown = skipShown
    Dom.present(view.skip.root, skipShown)
  }
  SkipTalkingButton.update(view.skip, !model.touch)
  if (model.showDebug !== view.statsShown) {
    view.statsShown = model.showDebug
    Dom.present(view.stats.root, model.showDebug)
  }
  if (model.showDebug) StatsOverlay.update(view.stats, model.stats)
  if (model.touch === view.touch) return
  view.touch = model.touch
  Dom.present(view.keyHint, !model.touch)
}

// MARK: The reading pool's windows

/** The reading pool's big windows (the phrase table, the phonics sounds) over the game, dimming
 *  it; a tap outside closes them. */
function updatePoolWindow(view: HudView, model: HudModel.HudModel): void {
  const open = model.showPhrases || model.showSounds
  if (open !== view.poolOpen) showPoolWindow(view, open)
  if (!open) return
  if (model.showPhrases !== view.phrasesShown) {
    view.phrasesShown = model.showPhrases
    Dom.present(view.phraseTable.root, model.showPhrases)
    Dom.present(view.sounds.root, !model.showPhrases)
    view.soundsMode = ''
  }
  if (model.showPhrases) {
    PhrasePoolPanels.updatePhraseTablePanel(view.phraseTable, model.pool, view.actions, view.menu, view.dirty)
    return
  }
  // The sounds' note follows the reading mode: compare what decides it.
  const mode = model.phonics.mode ?? model.levelReadingMode
  if (!view.dirty && mode === view.soundsMode) return
  view.soundsMode = mode
  PhrasePoolPanels.updatePhonicsSoundsPanel(view.sounds, model, view.actions)
}

function showPoolWindow(view: HudView, open: boolean): void {
  view.poolOpen = open
  Dom.present(view.poolWindow, open)
  if (!open) return
  // Opening shows the window's current state: let the panels re-read everything.
  view.phrasesShown = null
  view.dirty = true
}

// MARK: The ending

/** The in-game HUD blurs by `blurRadius(ending)` (Swift `inGame.blur(radius:)`) and the dusk over
 *  everything thickens to `maxFade`. At 0 there is no filter and no dusk layer. */
function showEnding(view: HudView, ending: number): void {
  const radius = EndingVeil.blurRadius(ending)
  const fade = EndingVeil.fade(ending)
  if ((radius > 0) !== (view.ending > 0)) Dom.flag(view.veil.root, 'hud-off', radius === 0)
  view.ending = radius
  view.inGame.style.filter = radius > 0 ? BLUR[Math.round(radius * BLUR_STEPS)]! : ''
  if (fade === view.endingFade) return
  view.endingFade = fade
  view.veil.root.style.opacity = OPACITY[Math.round(fade * 1000)]!
}

// MARK: Geometry

/**
 * Keeps `model.wingBadgeFrame` up to date (the badge's `onGeometryChange`): the wing badge's frame in
 * CSS pixels from the screen's top left (its untransformed layout box: the scale of its entrance is
 * left out), measured when the badge or the screen changes size. (The screen's size and
 * `isPortrait` are RootView's, set by the app's boot.) Returns the function that stops watching.
 */
export function watch(view: HudView, model: HudModel.HudModel): () => void {
  const measure = (): void => measureBadge(view, model)
  const observer = new ResizeObserver(measure)
  observer.observe(view.root)
  observer.observe(view.badge.root)
  return () => observer.disconnect()
}

function measureBadge(view: HudView, model: HudModel.HudModel): void {
  if (!view.badgeShown) return
  const r = view.badgeSlot.getBoundingClientRect()
  const outer = view.root.getBoundingClientRect()
  setFrame(model.wingBadgeFrame, r.left - outer.left, r.top - outer.top, r.width, r.height)
}

function setFrame(frame: HudModel.Rect, x: number, y: number, width: number, height: number): void {
  frame.x = x
  frame.y = y
  frame.width = width
  frame.height = height
}

/** Takes the HUD's elements out of the page. */
export function remove(view: HudView): void {
  for (const layer of view.layers) layer.remove()
}
