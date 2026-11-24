// The page's boot: the web's `FairyWingsApp` and `RootView` (neither is ported as such). It routes
// `?demo=<name>` to an engine demo (loaded lazily, so the game never downloads one). Otherwise it
// shows the meadow's sky and the Play card, disabled until the audio and the voice lines are in
// (browsers start audio only inside a tap, after its files have loaded); the tap starts the audio,
// mounts the HUD (which shows the loading and error cards from `hud.status`, as the iOS HUD does)
// and loads the start level; then the game runs. Failures before the HUD exists, and a game that
// stops for good (a lost GPU, a frame that throws, an escaped error), end on this file's own card,
// which reloads the page when tapped: never a blank page or a frozen one.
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

// The HUD package's entry points (`src/hud/hud.ts`): `mount(root, model, actions)` builds the DOM HUD
// once over the model, `update(mounted)` patches it once per displayed frame, after the game has
// written the model. It shows the loading and error cards from `hud.status`.
// NOTE (merge): not on this branch yet. At the merge this stand-in (the type and the `const`, down to
// the next blank line) becomes `import * as Hud from '../hud/hud'`. Until then it writes the status
// in a line of text so the branch can be checked by itself.
type HudStandIn = { readonly root: HTMLElement; readonly model: HudModel.HudModel; readonly line: HTMLDivElement }
const Hud = {
  actions: (_model: HudModel.HudModel): Record<string, never> => ({}),
  mount: (root: HTMLElement, model: HudModel.HudModel, _actions: Record<string, never>): HudStandIn => {
    const line = document.createElement('div')
    line.className = 'fw-standin'
    root.append(line)
    return { root, model, line }
  },
  update: (mounted: HudStandIn): void => {
    const s = mounted.model.status
    const text = s.kind === 'loading' ? `Loading… ${Math.round(loadProgress * 100)}%` : s.kind === 'error' ? s.message : ''
    if (mounted.line.textContent !== text) mounted.line.textContent = text
  },
}

/**
 * The start level's download progress, 0…1 (`GameHost.onLoadProgress`).
 * NOTE (merge): the HUD's loading card has no progress yet; the integrator routes this to it.
 */
let loadProgress = 0

// MARK: - The game

/** The asset index, the host and its audio (the Play card waits, disabled), then Play. */
async function startGame(): Promise<void> {
  installStyle()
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
 * the music's `<audio>` elements start only inside the tap); then the HUD is mounted and the start
 * level loads, the HUD showing its loading card until the game is ready.
 */
function play(host: GameHost.GameHost): void {
  if (host.audio !== null) GameAudio.start(host.audio)
  hideCard()
  const mounted = Hud.mount(hud, host.hud, Hud.actions(host.hud))
  host.onLoadProgress = (done, total) => {
    loadProgress = total > 0 ? done / total : 0
    Hud.update(mounted)
  }
  host.onFailure = (message, deviceLost) => {
    Hud.update(mounted)
    showStopped(message, deviceLost)
  }
  host.onFrameEnded = () => Hud.update(mounted)
  const loading = GameHost.load(host, canvas)
  Hud.update(mounted)
  loading.then(() => started(host, mounted)).catch(showAndLogError)
}

/** Loading has finished: the game shows, or the HUD says why it can't. */
function started(host: GameHost.GameHost, mounted: HudStandIn): void {
  Hud.update(mounted)
  if (errorShown || host.failed || !host.ready) return
  GameHostView.makeUIView(GameHostView.create(host), canvas)
}

/** An error that escapes anywhere stops the game with its message (or, before it loads, the boot). */
function watchErrors(host: GameHost.GameHost): void {
  const stop = (error: unknown): void => {
    if (host.started) GameHost.fail(host, describe(error))
    else showError(error)
  }
  window.addEventListener('error', (event) => stop(event.error ?? event.message))
  window.addEventListener('unhandledrejection', (event) => stop(event.reason))
}

// MARK: - The cards: Play, and this file's error cards

let card: HTMLDivElement | null = null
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

/** Before the game could start (no asset index, no HUD model, no audio): "The game can't start". */
function showError(error: unknown): void {
  showErrorCard('The game can\'t start', describe(error), 'Tap to reload and try once more.')
}

function showAndLogError(error: unknown): void {
  showError(error)
  console.error(error)
}

/** The game stopped for good once it was going: what happened, and a tap reloads. */
function showStopped(message: string, deviceLost: boolean): void {
  showErrorCard(deviceLost ? 'The graphics went away' : 'The game stopped', message, 'Tap to reload.')
}

function showErrorCard(title: string, message: string, hint: string): void {
  if (errorShown) return
  errorShown = true
  const layer = cardLayer()
  layer.hidden = false
  layer.innerHTML = '<div class="fw-card fw-error"><div class="fw-mark">⚠︎</div><div class="fw-title"></div>' +
    '<div class="fw-message"></div><div class="fw-hint"></div></div>'
  layer.querySelector('.fw-title')!.textContent = title
  layer.querySelector('.fw-message')!.textContent = message
  layer.querySelector('.fw-hint')!.textContent = hint
  layer.onclick = null
  // From the next task on: a tap that failed (the Play card's) must not reach it as it bubbles.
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
  color: #fff8fd; text-shadow: 0 1px 4px rgba(40, 10, 80, 0.8); }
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
boot().catch(showAndLogError)
