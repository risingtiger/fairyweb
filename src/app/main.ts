// The page's boot: the web's `FairyWingsApp` and `RootView` (neither is ported as such). It routes
// `?demo=<name>` to an engine demo (loaded lazily, so the game never downloads one), and otherwise
// shows the meadow's sky, the Play card (browsers start audio only inside a tap), the loading card
// with the start level's real download progress, then the game and the HUD; any failure, a lost GPU
// included, ends on an error card that reloads the page when tapped — never a blank page.
// Nothing here imports three (docs/PORTING.md §7): the demo goes through the engine.
import * as Bundle from '../engine/core/bundle'
import * as GameAudio from '../game/gameAudio'
import type * as HudModel from '../hud/hudModel'
import * as GameHost from './gameHost'
import * as GameHostView from './gameHostView'

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const hud = document.querySelector<HTMLDivElement>('#hud')!
const params = new URLSearchParams(location.search)

async function boot(): Promise<void> {
  if (params.get('demo') === 'render') {
    const demo = await import('./demo/renderDemo')
    await demo.start(canvas, hud, params)
    return
  }
  await startGame()
}

// The HUD package's entry points (`src/hud/hud.ts`): `mount` builds the DOM HUD once over the
// model, `update` patches it from the model once a frame.
// NOTE: not on this branch yet; at the merge this line becomes `import * as Hud from '../hud/hud'`.
const Hud = { mount: (_root: HTMLElement, _model: HudModel.HudModel): void => {}, update: (_model: HudModel.HudModel): void => {} }

// MARK: - The game

/** The index of every asset, then the Play card. */
async function startGame(): Promise<void> {
  installStyle()
  showCard('Loading…', null)
  await Bundle.init()
  showPlayCard()
}

/**
 * The Play card's tap, synchronously (iPadOS lets audio and the music's `<audio>` elements start
 * only inside it): the host and the HUD are made, loading starts (its first, synchronous part makes
 * the audio), and the audio and the music start. Then the loading card until the game is ready.
 */
function play(): void {
  const host = GameHost.shared()
  Hud.mount(hud, host.hud)
  watchLayout(host.hud)
  host.onLoadProgress = showProgress
  host.onDeviceLost = (reason) => showError(new Error(`The graphics went away (${reason}).`))
  const loading = GameHost.load(host, canvas)
  if (host.audio !== null) GameAudio.start(host.audio)
  showCard('Loading…', 0)
  requestAnimationFrame(rootFrame)
  loading.then(() => started(host), (error: unknown) => {
    showError(error)
    console.error(error)
  })
}

/** Loading has finished: the game shows (or the reason it can't). */
function started(host: GameHost.GameHost): void {
  const status = host.hud.status
  if (status.kind === 'error') {
    showError(new Error(status.message))
    return
  }
  if (!host.ready) return
  GameHostView.makeUIView(GameHostView.create(host), canvas)
  hideCard()
}

// MARK: - RootView: the screen's shape, the game's blur and whiteout, the HUD each frame

let rootModel: HudModel.HudModel | null = null
let shownBlur = -1
let shownWhite = -1

/** The whole screen's size and whether it's portrait, for the HUD (RootView's `onChange(of: size)`). */
function watchLayout(model: HudModel.HudModel): void {
  rootModel = model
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

/** `EndingVeil.fullBlur` (points) and `maxBlur` (its share at the end), restated: the HUD owns the veil. */
const VEIL_FULL_BLUR = 30
const VEIL_MAX_BLUR = 0.8

/**
 * Once a frame: the game's ending blurs it out (and the HUD, under its own dusk veil); a whiteout
 * blurs it and fades it to white (`EndingVeil.blurRadius`: up to 0.8 of a 30-point blur); then the
 * HUD patches itself from the model.
 */
function rootFrame(): void {
  requestAnimationFrame(rootFrame)
  const model = rootModel
  if (model === null) return
  const progress = Math.min(1, Math.max(0, Math.max(model.ending, model.whiteout)))
  // Half-point steps: the canvas's filter changes only when the blur visibly does.
  const blur = Math.round(progress * VEIL_MAX_BLUR * VEIL_FULL_BLUR * 2) / 2
  if (blur !== shownBlur) {
    shownBlur = blur
    canvas.style.filter = blur > 0 ? `blur(${blur}px)` : ''
  }
  const whiteness = Math.round(model.whiteout * 100) / 100
  if (whiteness !== shownWhite) {
    shownWhite = whiteness
    whiteVeil().style.opacity = String(whiteness)
  }
  Hud.update(model)
}

let white: HTMLDivElement | null = null

/** The white over the game (not the HUD) while it whites out. */
function whiteVeil(): HTMLDivElement {
  if (white !== null) return white
  white = document.createElement('div')
  white.className = 'fw-white'
  canvas.after(white)
  return white
}

// MARK: - The cards: Play, Loading (with progress), the error

let card: HTMLDivElement | null = null

/** The full-screen sky with a centred card (made once, filled per card). */
function cardLayer(): HTMLDivElement {
  if (card !== null) return card
  card = document.createElement('div')
  card.className = 'fw-boot'
  document.body.append(card)
  return card
}

/** A card with a spinner and `title`, and a progress bar when `progress` (0…1) is given. */
function showCard(title: string, progress: number | null): void {
  const layer = cardLayer()
  layer.hidden = false
  layer.onclick = null
  layer.innerHTML = '<div class="fw-card"><div class="fw-row"><div class="fw-spinner"></div><div class="fw-title"></div></div>' +
    (progress === null ? '' : '<div class="fw-bar"><div></div></div>') + '</div>'
  layer.querySelector('.fw-title')!.textContent = title
  if (progress !== null) setProgress(progress)
}

function setProgress(fraction: number): void {
  const bar = card === null ? null : card.querySelector<HTMLDivElement>('.fw-bar > div')
  if (bar !== null) bar.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`
}

/** The start level's files downloaded so far. */
function showProgress(done: number, total: number): void {
  setProgress(total > 0 ? done / total : 0)
}

function showPlayCard(): void {
  const layer = cardLayer()
  layer.hidden = false
  layer.innerHTML = '<div class="fw-card fw-play"><div class="fw-name">Fairy Wings</div>' +
    '<button class="fw-button" type="button">Play</button></div>'
  const button = layer.querySelector<HTMLButtonElement>('.fw-button')!
  button.addEventListener('click', () => {
    try {
      play()
    } catch (error) {
      showError(error)
      throw error
    }
  }, { once: true })
  button.focus()
}

/** "The game can't start" with the reason; a tap reloads the page. */
function showError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  const layer = cardLayer()
  layer.hidden = false
  layer.innerHTML = '<div class="fw-card fw-error"><div class="fw-mark">⚠︎</div>' +
    '<div class="fw-title">The game can\'t start</div><div class="fw-message"></div>' +
    '<div class="fw-hint">Tap to reload and try once more.</div></div>'
  layer.querySelector('.fw-message')!.textContent = message
  layer.onclick = null
  // From the next task on: the tap that failed (the Play card's) must not reach it as it bubbles.
  setTimeout(() => {
    layer.onclick = () => location.reload()
  }, 0)
}

function hideCard(): void {
  if (card !== null) card.hidden = true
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
.fw-row { display: flex; align-items: center; justify-content: center; gap: 14px; }
.fw-title { font-size: 26px; font-weight: 700; }
.fw-spinner { width: 30px; height: 30px; box-sizing: border-box; border-radius: 50%;
  border: 4px solid rgba(255, 179, 239, 0.25); border-top-color: #ffb3ef; animation: fw-spin 0.9s linear infinite; }
@keyframes fw-spin { to { transform: rotate(360deg); } }
.fw-bar { margin-top: 16px; height: 8px; border-radius: 4px; background: rgba(255, 255, 255, 0.15); overflow: hidden; }
.fw-bar > div { height: 100%; width: 0; background: linear-gradient(90deg, #b47cff, #ffb3ef); transition: width 0.2s; }
.fw-name { font-size: 30px; font-weight: 800; margin-bottom: 18px; }
.fw-button { font: inherit; font-size: 28px; font-weight: 800; color: #fff8fd; border: 0; border-radius: 999px;
  padding: 14px 56px; background: linear-gradient(rgba(196, 92, 220, 0.9), rgba(120, 52, 200, 0.9)); cursor: pointer; }
.fw-error { padding: 28px 34px; cursor: pointer; }
.fw-mark { font-size: 34px; color: #ffb3ef; }
.fw-message { font-size: 18px; font-weight: 500; margin-top: 12px; }
.fw-hint { font-size: 15px; color: rgba(255, 236, 252, 0.72); margin-top: 12px; }
.fw-white { position: fixed; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
`
  document.head.append(style)
}

// Last, once every module-level binding above is made.
boot().catch((error: unknown) => {
  showError(error)
  throw error
})
