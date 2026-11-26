// The page's boot: the web's `FairyWingsApp` and `RootView` (neither is ported as such). It routes
// `?demo=<name>` to an engine demo (loaded lazily, so the game never downloads one). Otherwise it
// shows the meadow's sky and the Play card, disabled until the audio and the voice lines are in
// (browsers start audio only inside a tap, after its files have loaded). The tap starts the audio,
// mounts the HUD and loads the start level: from then on the HUD's own loading and error cards (the
// iOS ones, driven by `hud.status`) say what is happening, and a game that stops for good (a lost
// GPU, a frame that throws, an escaped error) says why there. Before the HUD exists a failure ends
// on this file's card, which reloads the page when tapped: never a blank page or a frozen one.
// RootView's own part is here too: the game's canvas blurred by the ending or the whiteout, the white
// over it (under the HUD, which stays sharp), and the screen's shape on the model.
// Nothing here imports three (docs/PORTING.md §7): the demos go through the engine.
import * as Bundle from '../engine/core/bundle'
import * as GameAudio from '../game/gameAudio'
import type * as HudModel from '../hud/hudModel'
import * as GameHost from './gameHost'
import * as GameHostView from './gameHostView'
import * as LaunchOptions from './launchOptions'

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const hud = document.querySelector<HTMLDivElement>('#hud')!
const params = new URLSearchParams(location.search)

// The engine demos, `?demo=<name>`: one line each, loaded only when asked for.
const demos: Record<string, () => Promise<void>> = {
  render: async () => (await import('./demo/renderDemo')).start(canvas, hud, params),
  input: async () => (await import('./demo/inputDemo')).run(canvas),
  audio: async () => (await import('./demo/audioDemo')).run(hud),
}

async function boot(): Promise<void> {
  const name = LaunchOptions.create().demo
  const demo = name === null ? null : demos[name] ?? null
  if (demo !== null) return demo()
  await startGame()
}

// The HUD package's entry points (`src/hud/hud.ts`): `mount(root, model, actions = actions(model))`
// builds the DOM HUD once over the model, `update(mounted)` patches it once per displayed frame after
// the game has written the model, `setLoadProgress(mounted, done, total)` feeds its loading card.
// NOTE (merge): not on this branch yet. At the merge this stand-in (from `type HudStandIn` down to the
// line `const Hud = …`) becomes `import * as Hud from '../hud/hud'` (and `HudStandIn` in
// `started`'s signature becomes `Hud.Hud`). Until then it writes the status in a line of text (an
// error reloads when tapped, as the HUD's error card does) so the branch can be checked by itself.
type HudStandIn = { readonly root: HTMLElement; readonly model: HudModel.HudModel; readonly line: HTMLDivElement; progress: number }
function hudActions(_model: HudModel.HudModel): { reload: () => void } {
  return { reload: () => location.reload() }
}

function hudMount(root: HTMLElement, model: HudModel.HudModel, actions = hudActions(model)): HudStandIn {
  const line = document.createElement('div')
  line.className = 'fw-standin'
  line.onclick = () => {
    if (model.status.kind === 'error') actions.reload()
  }
  root.append(line)
  const mounted = { root, model, line, progress: 0 }
  hudUpdate(mounted)
  return mounted
}

function hudUpdate(mounted: HudStandIn): void {
  const s = mounted.model.status
  const text = s.kind === 'loading' ? `Loading… ${Math.round(mounted.progress * 100)}%` : s.kind === 'error' ? s.message : ''
  if (mounted.line.textContent !== text) mounted.line.textContent = text
}

function hudSetLoadProgress(mounted: HudStandIn, done: number, total: number): void {
  mounted.progress = total > 0 ? done / total : 0
  hudUpdate(mounted)
}

const Hud = { actions: hudActions, mount: hudMount, update: hudUpdate, setLoadProgress: hudSetLoadProgress }

// MARK: - The game

/** The asset index, the host and its audio (the Play card waits, disabled), then Play. */
async function startGame(): Promise<void> {
  installStyle()
  gameStage()
  const button = showPlayCard()
  await Bundle.init()
  const host = GameHost.shared()
  watchErrors(host)
  await GameHost.prepareAudio(host)
  if (errorShown) return
  button.textContent = 'Play'
  button.disabled = false
  button.addEventListener('click', () => play(host), { once: true })
  button.focus()
}

/**
 * The Play card's tap. First, synchronously, the audio and the music start (iPadOS lets audio and
 * the music's `<audio>` elements start only inside the tap); then the HUD is mounted (it shows its
 * loading card) and the start level loads.
 */
function play(host: GameHost.GameHost): void {
  if (host.audio !== null) GameAudio.start(host.audio)
  hideCard()
  hudMounted = true
  const mounted = Hud.mount(hud, host.hud)
  watchLayout(host.hud)
  host.onLoadProgress = (done, total) => Hud.setLoadProgress(mounted, done, total)
  host.onFailure = () => Hud.update(mounted)
  host.onFrameEnded = () => {
    applyRootView(host.hud)
    Hud.update(mounted)
  }
  const loading = GameHost.load(host, canvas)
  Hud.update(mounted)
  loading.then(() => started(host, mounted)).catch((error: unknown) => {
    GameHost.fail(host, describe(error))
    Hud.update(mounted)
  })
}

/** Loading has finished: the game shows, or the HUD says why it can't. */
function started(host: GameHost.GameHost, mounted: HudStandIn): void {
  Hud.update(mounted)
  if (host.failed || !host.ready) return
  GameHostView.makeUIView(GameHostView.create(host), canvas)
}

/** An error that escapes anywhere stops the game with its message (or, before the HUD, the boot's card). */
function watchErrors(host: GameHost.GameHost): void {
  const stop = (error: unknown): void => {
    if (hudMounted) GameHost.fail(host, describe(error))
    else showError(error)
  }
  window.addEventListener('error', (event) => stop(event.error ?? event.message))
  window.addEventListener('unhandledrejection', (event) => stop(event.reason))
}

// MARK: - RootView: the screen's shape, the game's blur and its whiteout

/** `EndingVeil.fullBlur` (points) and `maxBlur` (its share at the end), restated: the HUD owns the veil. */
const VEIL_FULL_BLUR = 30
const VEIL_MAX_BLUR = 0.8

let stage: HTMLDivElement | null = null
let white: HTMLDivElement | null = null
let shownBlur = 0
let shownWhite = 0

/** The screen's size and whether it's portrait, on the model (RootView's `onChange(of: geo.size)`). */
function watchLayout(model: HudModel.HudModel): void {
  const layout = (): void => {
    const width = window.innerWidth
    const height = window.innerHeight
    const portrait = height > width
    if (model.isPortrait !== portrait) model.isPortrait = portrait
    model.screenSize.width = width
    model.screenSize.height = height
  }
  layout()
  window.addEventListener('resize', layout)
  window.addEventListener('orientationchange', layout)
}

/**
 * After each frame, from the model the game has just written: the game's canvas blurs by
 * `EndingVeil.blurRadius(max(ending, whiteout))` and, during a whiteout, fades under white (the
 * HUD above stays sharp). iOS blurs the view as opaque (`.blur(radius:opaque: true)`): a CSS
 * `filter` would fade the edges toward the black page, so the canvas is scaled up past the edges by
 * twice the radius inside a wrapper that clips it, only while the radius isn't zero.
 */
function applyRootView(model: HudModel.HudModel): void {
  const progress = Math.min(1, Math.max(0, Math.max(model.ending, model.whiteout)))
  // Quarter-point steps: the canvas's filter changes only when the blur visibly does.
  const blur = Math.round(progress * VEIL_MAX_BLUR * VEIL_FULL_BLUR * 4) / 4
  if (blur !== shownBlur) {
    shownBlur = blur
    blurCanvas(blur)
  }
  const whiteness = Math.round(Math.min(1, Math.max(0, model.whiteout)) * 1000) / 1000
  if (whiteness !== shownWhite) {
    shownWhite = whiteness
    gameStage().white.style.opacity = String(whiteness)
  }
}

function blurCanvas(radius: number): void {
  gameStage()
  if (radius <= 0) {
    canvas.style.filter = ''
    canvas.style.transform = ''
    return
  }
  const sx = 1 + (4 * radius) / Math.max(1, canvas.clientWidth)
  const sy = 1 + (4 * radius) / Math.max(1, canvas.clientHeight)
  canvas.style.filter = `blur(${radius}px)`
  canvas.style.transform = `scale(${sx}, ${sy})`
}

/** The wrapper that clips the scaled, blurred canvas, and the white over it (made at boot, before the GPU context). */
function gameStage(): { stage: HTMLDivElement; white: HTMLDivElement } {
  if (stage !== null && white !== null) return { stage, white }
  stage = document.createElement('div')
  stage.className = 'fw-stage'
  canvas.before(stage)
  stage.append(canvas)
  white = document.createElement('div')
  white.className = 'fw-white'
  stage.append(white)
  return { stage, white }
}

// MARK: - The cards before the HUD: Play, and the error

let card: HTMLDivElement | null = null
/** The HUD is up: from now on it shows the loading and error cards. */
let hudMounted = false
/** An error card is up: nothing hides it any more (it reloads the page when tapped). */
let errorShown = false

/** The full-screen sky with a centred card (made once, filled per card). */
function cardLayer(): HTMLDivElement {
  if (card !== null) return card
  card = document.createElement('div')
  card.className = 'fw-boot'
  document.body.append(card)
  return card
}

/** The Play card, its button disabled ("Loading…") until the audio is ready. */
function showPlayCard(): HTMLButtonElement {
  const layer = cardLayer()
  layer.hidden = false
  layer.innerHTML = '<div class="fw-card fw-play"><div class="fw-name">Fairy Wings</div>' +
    '<button class="fw-button" type="button" disabled>Loading…</button></div>'
  return layer.querySelector<HTMLButtonElement>('.fw-button')!
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Before the HUD exists (no asset index, no HUD model, no audio): "The game can't start". */
function showError(error: unknown): void {
  console.error(error)
  if (errorShown || hudMounted) return
  errorShown = true
  const layer = cardLayer()
  layer.hidden = false
  layer.innerHTML = '<div class="fw-card fw-error"><div class="fw-mark">⚠︎</div>' +
    '<div class="fw-title">The game can\'t start</div><div class="fw-message"></div>' +
    '<div class="fw-hint">Tap to reload and try once more.</div></div>'
  layer.querySelector('.fw-message')!.textContent = describe(error)
  layer.onclick = null
  // From the next task on: a tap that failed must not reach it as it bubbles.
  setTimeout(() => {
    layer.onclick = () => location.reload()
  }, 0)
}

function hideCard(): void {
  if (card !== null && !errorShown) card.hidden = true
}

/** The cards' look (`LoadingAndErrorCards.swift`, `HudStyle`): the meadow's sky behind a deep violet card. */
function installStyle(): void {
  const style = document.createElement('style')
  style.textContent = `
.fw-boot { position: fixed; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center;
  background: rgb(30, 148, 251); font-family: ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif;
  color: #fff8fd; pointer-events: auto; }
.fw-boot[hidden] { display: none; }
.fw-card { background: rgba(36, 16, 72, 0.82); border: 1px solid rgba(255, 200, 250, 0.35); border-radius: 24px;
  padding: 24px 34px; box-shadow: 0 4px 12px rgba(40, 10, 80, 0.45); text-align: center; max-width: 460px; }
.fw-title { font-size: 26px; font-weight: 700; }
.fw-button:disabled { opacity: 0.55; cursor: default; }
.fw-standin { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font: 700 22px system-ui;
  color: #fff8fd; text-shadow: 0 1px 4px rgba(40, 10, 80, 0.8); pointer-events: auto; }
.fw-stage { position: fixed; inset: 0; overflow: hidden; background: rgb(30, 148, 251); }
.fw-white { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
.fw-name { font-size: 30px; font-weight: 800; margin-bottom: 18px; }
.fw-button { font: inherit; font-size: 28px; font-weight: 800; color: #fff8fd; border: 0; border-radius: 999px;
  padding: 14px 56px; background: linear-gradient(rgba(196, 92, 220, 0.9), rgba(120, 52, 200, 0.9)); cursor: pointer; }
.fw-error { padding: 28px 34px; cursor: pointer; }
.fw-mark { font-size: 34px; color: #ffb3ef; }
.fw-message { font-size: 18px; font-weight: 500; margin-top: 12px; }
.fw-hint { font-size: 15px; color: rgba(255, 236, 252, 0.72); margin-top: 12px; }
`
  document.head.append(style)
}

// Last, once every module-level binding above is made.
boot().catch(showError)
