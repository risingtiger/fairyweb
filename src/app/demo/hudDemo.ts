// The HUD's demo and verification tool (`?demo=hud`). No Swift counterpart (the SwiftUI previews
// are not ported). The HUD over a still picture of the game, with a strip of buttons that put the
// model in each state the reference screenshots (docs/reference/ios/hud/) show, so the two can be
// compared side by side at 1366 × 1024.
//
// Query:
// - `state=<name>`: start in that state (the strip's names: 01-loading, 02-grown-ups, …).
// - `backdrop=<url>`: a still of the game behind the HUD (e.g. one of the reference shots served
//   from elsewhere; nothing is copied into the repository). Without it, the meadow's sky blue.
// - `safe=top,right,bottom,left`: the safe-area insets to use instead of the page's (the iPad Pro
//   simulator's are 10,0,20,0; shot 09 was taken with 0,0,20,0). Each state sets its shot's own.
// - `font=<url>`: a font file to use as "SF Pro Rounded" (Chromium has no `ui-rounded`; Safari does).
// - `clean`: no strip (for screenshots).
// - `still`: no transitions or animations (headless screenshots take the picture before a
//   compositor transition ends).
// - `trak`: emulate the SF fonts' size-specific tracking (their `trak` tables, which Core Text, and so
//   iOS and Safari, apply and Chromium does not), so a Chromium screenshot lines up with the iOS one.
//
// For measurements it puts `hudDemo` on `window`: `bench(n)` times `Hud.update` with an unchanged
// model and counts the DOM mutations it made; `veilCost(seconds)` measures frame times over a
// full-screen animated canvas with the veils off, the ending at 0.5 and 1, and the whiteout at 1.
// `bench=veil` (and `seconds=`) runs `veilCost` at once and writes its result into
// `<pre id="bench">`, for a headless browser to read.
// Allowed to allocate (it is a tool, not the frame path).
import * as Bundle from '../../engine/core/bundle'
import * as Rng from '../../engine/core/rng'
import * as PhonicsSettings from '../../game/config/phonicsSettings'
import * as PhrasePool from '../../game/pool/phrasePool'
import * as PhraseSettings from '../../game/pool/phraseSettings'
import * as EndingVeil from '../../hud/endingVeil'
import * as Hud from '../../hud/hud'
import * as HudModel from '../../hud/hudModel'
import * as SentenceOption from '../../hud/sentenceOption'

type State = { name: string; safe: readonly number[]; apply: (m: HudModel.HudModel) => void; after?: (hud: Hud.Hud) => void }

const SIMULATOR = [10, 0, 20, 0]

/** Every level's title as the grown-ups panel lists them (shot 03), until LevelRegistry is ported. */
const LEVELS: readonly HudModel.LevelOption[] = [
  { id: 'meadow', title: 'Level 1: The meadow' }, { id: 'tree', title: 'Level 2: The tall tree' },
  { id: 'treeFoot', title: 'Level 2: Pip gets his wings' }, { id: 'clouds', title: 'Level 3: Across the clouds' },
  { id: 'castle', title: "Level 4: Twinkle's castle" }, { id: 'dragons', title: 'Level 4: The dragon fights' },
  { id: 'dragonBoss', title: 'Level 4: The final dragon' },
]

function meadow(m: HudModel.HudModel, words: number): void {
  m.status = { kind: 'ready' }
  m.levelId = 'meadow'
  HudModel.setStarGoal(m, words)
  HudModel.setStars(m, 0)
}

function setPhonics(m: HudModel.HudModel, mode: PhonicsSettings.ReadingMode | null, group: boolean, outline: boolean): void {
  const p = m.phonics as { mode: PhonicsSettings.ReadingMode | null; groupSounds: boolean; outlineGaps: boolean }
  p.mode = mode
  p.groupSounds = group
  p.outlineGaps = outline
}

function grownUps(m: HudModel.HudModel): void {
  meadow(m, 6)
  m.sentenceId = 'a-slow-snail-on-a-leaf'
  m.showGrownUps = true
  setPhonics(m, 'fillGaps', true, true)
}

function scrollPanel(fraction: number): (hud: Hud.Hud) => void {
  return (hud) => {
    const panel = hud.view.grownUps.panel
    // After the fonts (and `trak`) have settled the panel's height.
    setTimeout(() => {
      panel.scrollTop = fraction < 0 ? panel.scrollHeight : fraction
    }, 800)
  }
}

const STATES: readonly State[] = [
  { name: '01-loading', safe: SIMULATOR, apply: (m) => { m.status = { kind: 'loading' } } },
  { name: '02-grown-ups', safe: SIMULATOR, apply: grownUps },
  {
    name: '03-level-menu', safe: SIMULATOR, apply: (m) => { grownUps(m); HudModel.setStarGoal(m, 5) },
    after: (hud) => requestAnimationFrame(() => hud.view.grownUps.levelField.click()),
  },
  { name: '04-scrolled-middle', safe: SIMULATOR, apply: (m) => { grownUps(m); HudModel.setStarGoal(m, 5) }, after: scrollPanel(349) },
  { name: '05-scrolled-bottom', safe: SIMULATOR, apply: (m) => { grownUps(m); HudModel.setStarGoal(m, 5) }, after: scrollPanel(-1) },
  { name: '06-controls-help', safe: SIMULATOR, apply: (m) => { meadow(m, 8); m.showHelp = true } },
  {
    name: '07-stats', safe: SIMULATOR, apply: (m) => {
      meadow(m, 5)
      m.showDebug = true
      HudModel.setStats(m, {
        fps: 60, cpuMs: 0.87, quads: 105, draws: 2, particles: 0, renderScale: 1, resolution: '2732×2048', playerState: 'idle',
        playerX: 0, playerHeight: 0,
      })
    },
  },
  { name: '08-phrase-table', safe: SIMULATOR, apply: (m) => { meadow(m, 5); m.showPhrases = true } },
  { name: '09-phonics-sounds', safe: [0, 0, 20, 0], apply: (m) => { meadow(m, 6); setPhonics(m, 'fillGaps', true, true); m.showSounds = true } },
  {
    name: '12-caption', safe: SIMULATOR, apply: (m) => {
      m.status = { kind: 'ready' }
      m.levelId = 'dragons'
      m.wingName = 'Rainbow Wings'
      m.wingsWorn = true
      m.orbs = 0
      m.talking = true
      m.captionWho = 'Pip'
      m.caption = "Crystal, you're knocking these dragons out of the sky! We might have actually defeated them all!"
    },
  },
  { name: '13-touchpad', safe: SIMULATOR, apply: (m) => meadow(m, 8) },
  { name: 'stars-2-of-8', safe: SIMULATOR, apply: (m) => { meadow(m, 8); HudModel.setStars(m, 2) } },
  { name: 'skip-talking', safe: SIMULATOR, apply: (m) => { meadow(m, 8); m.talking = true } },
  {
    name: 'badge-flight-orbs', safe: SIMULATOR, apply: (m) => {
      m.status = { kind: 'ready' }
      m.levelId = 'castle'
      m.wingName = 'Purple Wings'
      m.wingsWorn = true
      HudModel.setFlight(m, 1)
      HudModel.setFlight(m, 0.5)
      m.orbs = 31
    },
  },
  {
    name: 'spell-word', safe: SIMULATOR, apply: (m) => {
      m.status = { kind: 'ready' }
      m.wingName = 'Rainbow Wings'
      m.wingsWorn = true
      m.orbs = 0
      m.spellWord = 'zap'
      m.spellLetter = 0
    },
  },
  { name: 'loading-40', safe: SIMULATOR, apply: (m) => { m.status = { kind: 'loading' } }, after: (hud) => Hud.setLoadProgress(hud, 4, 10) },
  { name: 'error', safe: SIMULATOR, apply: (m) => { m.status = { kind: 'error', message: "This browser can't draw the game: WebGPU isn't available." } } },
  { name: 'turn-sideways', safe: SIMULATOR, apply: (m) => { meadow(m, 8); m.isPortrait = true } },
  { name: 'keyboard', safe: SIMULATOR, apply: (m) => { meadow(m, 8); m.touch = false; m.wingName = 'Purple Wings'; m.wingsWorn = true; m.talking = true; HudModel.setFlight(m, 0.22) } },
  { name: 'ending-0.5', safe: SIMULATOR, apply: (m) => { meadow(m, 8); m.ending = 0.5 } },
  { name: 'ending-1', safe: SIMULATOR, apply: (m) => { meadow(m, 8); m.ending = 1 } },
  { name: 'whiteout', safe: SIMULATOR, apply: (m) => { m.status = { kind: 'ready' }; m.orbs = 12; m.wingName = 'Rainbow Wings'; m.wingsWorn = true; m.whiteout = 1 } },
]

/** The real settings when their modules are ported; plain records of their defaults until then. */
function settings(): { phonics: PhonicsSettings.PhonicsSettings; pool: PhraseSettings.PhraseSettings } {
  let phonics: PhonicsSettings.PhonicsSettings
  let pool: PhraseSettings.PhraseSettings
  try {
    phonics = PhonicsSettings.create()
  } catch {
    phonics = { mode: null, groupSounds: false, outlineGaps: true }
  }
  try {
    pool = PhraseSettings.create()
  } catch {
    pool = { entries: new Map(), difficultyFrom: 1, difficultyTo: 10, sounds: null, recent: [], rng: Rng.create(1) }
  }
  return { phonics, pool }
}

function sentences(): SentenceOption.SentenceOption[] {
  try {
    return PhrasePool.sentenceOptions()
  } catch {
    return [SentenceOption.createText('A Slow Snail On A Leaf', 'a slow snail on a leaf')]
  }
}

function freshModel(): HudModel.HudModel {
  const { phonics, pool } = settings()
  const m = HudModel.create(phonics, pool)
  m.levels = [...LEVELS]
  m.hintSentences = sentences()
  return m
}

/** Starts the demo in `root` (the page's `#hud`). */
export async function run(root: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search)
  await Bundle.init()
  if (params.has('still')) {
    const style = document.createElement('style')
    style.textContent = '#hud *, #hud *::before, #hud *::after { transition: none !important; animation: none !important; }'
    document.head.appendChild(style)
  }
  const font = params.get('font')
  if (font !== null) await loadFont(font)
  const backdrop = params.get('backdrop')
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  canvas.style.background = backdrop === null ? 'rgb(30, 148, 251)' : `center / cover no-repeat url("${backdrop}")`

  let model = freshModel()
  let hud = Hud.mount(root, model, logged(Hud.actions(model)))
  const show = (name: string): void => {
    const state = STATES.find((s) => s.name === name) ?? STATES[0]!
    Hud.unmount(hud)
    model = freshModel()
    state.apply(model)
    setSafe(root, params.get('safe')?.split(',').map(Number) ?? state.safe)
    hud = Hud.mount(root, model, logged(Hud.actions(model)))
    state.after?.(hud)
    history.replaceState(null, '', withState(name))
  }
  show(params.get('state') ?? '02-grown-ups')
  if (!params.has('clean')) strip(show)
  if (params.has('trak')) setInterval(() => emulateTracking(root), 200)
  const frame = (): void => {
    rootView(canvas, model)
    Hud.update(hud)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  if (params.get('bench') === 'veil') {
    setTimeout(async () => {
      const pre = document.createElement('pre')
      pre.id = 'bench'
      pre.textContent = JSON.stringify({ dpr: devicePixelRatio, size: [innerWidth, innerHeight], ...(await veilCost(hud, Number(params.get('seconds') ?? 3))) })
      document.body.appendChild(pre)
    }, 1000)
  }
  Object.assign(window, { hudDemo: { model: () => model, hud: () => hud, show, bench: () => bench(hud), veilCost: (s: number) => veilCost(hud, s) } })
}

let shownBlur = -1
let shownWhite = -1
let white: HTMLElement | null = null

/** RootView's part, which the app's boot does over the real canvas: the game blurs by
 *  `EndingVeil.blurRadius(max(ending, whiteout))` and a white layer under the HUD fades in with the
 *  whiteout. Here the "game" is the backdrop. */
function rootView(canvas: HTMLCanvasElement, model: HudModel.HudModel): void {
  const blur = EndingVeil.blurRadius(Math.max(model.ending, model.whiteout))
  if (blur !== shownBlur) {
    shownBlur = blur
    canvas.style.filter = blur > 0 ? `blur(${blur}px)` : ''
  }
  if (model.whiteout === shownWhite) return
  shownWhite = model.whiteout
  if (white === null) {
    white = document.createElement('div')
    white.style.cssText = 'position:fixed;inset:0;background:#fff;pointer-events:none'
    canvas.after(white)
  }
  white.style.opacity = String(model.whiteout)
  white.style.display = model.whiteout > 0 ? 'block' : 'none'
}

function withState(name: string): string {
  const q = new URLSearchParams(location.search)
  q.set('state', name)
  return `?${q.toString()}`
}

function setSafe(root: HTMLElement, safe: readonly number[]): void {
  const names = ['top', 'right', 'bottom', 'left']
  names.forEach((n, i) => root.style.setProperty(`--hud-safe-${n}`, `${safe[i] ?? 0}px`))
}

async function loadFont(url: string): Promise<void> {
  const face = new FontFace('SF Pro Rounded', `url("${url}")`, { weight: '1 1000' })
  await face.load()
  document.fonts.add(face)
}

/** Logs each action, then does it. */
function logged(actions: Hud.Actions): Hud.Actions {
  const out: Record<string, unknown> = {}
  for (const [name, f] of Object.entries(actions) as [string, (...args: unknown[]) => void][]) {
    out[name] = (...args: unknown[]) => {
      console.log(`[hud] ${name}`, ...args)
      try {
        f(...args)
      } catch (error) {
        console.warn(`[hud] ${name} failed: ${String(error)}`)
      }
    }
  }
  return out as Hud.Actions
}

function strip(show: (name: string) => void): void {
  const bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:10;display:flex;flex-wrap:wrap;gap:4px;max-width:900px;'
    + 'font:11px system-ui;pointer-events:auto'
  for (const state of STATES) {
    const b = document.createElement('button')
    b.textContent = state.name
    b.style.cssText = 'padding:3px 6px;border-radius:6px;border:1px solid #fff6;background:#0008;color:#fff'
    b.onclick = () => show(state.name)
    bar.appendChild(b)
  }
  document.body.appendChild(bar)
}

// MARK: SF tracking

/** The `trak` tables' track 0 (font units per em of 2048 added to each advance) by point size: SF
 *  Pro Rounded (SFNSRounded.ttf) and SF Pro (SFNS.ttf), read from the macOS fonts. */
const TRAK_SIZES_ROUNDED = [6, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 22, 28, 32, 36, 50, 64, 80, 100, 138]
const TRAK_ROUNDED = [174, 130, 116, 104, 92, 80, 70, 60, 52, 45, 37, 32, 26, 24, 22, 14, 6, 0, 0, 0]
const TRAK_SIZES_PRO = [6, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 22, 24, 28, 32, 36, 50, 64, 80, 100, 138]
const TRAK_PRO = [82, 38, 24, 12, 0, -12, -22, -32, -40, -52, -46, -24, 6, 28, 26, 21, 14, 7, 0, 0, 0]

function track(sizes: readonly number[], values: readonly number[], size: number): number {
  for (let i = 1; i < sizes.length; i++) {
    if (size > sizes[i]!) continue
    const t = (size - sizes[i - 1]!) / (sizes[i]! - sizes[i - 1]!)
    return values[i - 1]! + (values[i]! - values[i - 1]!) * t
  }
  return values[values.length - 1]!
}

function emulateTracking(root: HTMLElement): void {
  for (const node of root.querySelectorAll<HTMLElement>('*')) {
    if (!Array.from(node.childNodes).some((c) => c.nodeType === Node.TEXT_NODE && c.textContent!.trim() !== '')) continue
    const style = getComputedStyle(node)
    if (style.fontFamily.includes('monospace')) continue
    const size = parseFloat(style.fontSize)
    const rounded = style.fontFamily.startsWith('ui-rounded')
    const units = rounded ? track(TRAK_SIZES_ROUNDED, TRAK_ROUNDED, size) : track(TRAK_SIZES_PRO, TRAK_PRO, size)
    const spacing = `${(units / 2048).toFixed(4)}em`
    if (node.style.letterSpacing !== spacing) node.style.letterSpacing = spacing
  }
}

// MARK: Measurements

/** Times `Hud.update` with an unchanged model and counts the DOM mutations it caused. */
async function bench(hud: Hud.Hud): Promise<{ updates: number; microsPerUpdate: number; mutations: number }> {
  Hud.update(hud)
  await new Promise((r) => setTimeout(r, 50))
  const records: MutationRecord[] = []
  const observer = new MutationObserver((list) => records.push(...list))
  observer.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true })
  const n = 100_000
  const t0 = performance.now()
  for (let i = 0; i < n; i++) Hud.update(hud)
  const t1 = performance.now()
  records.push(...observer.takeRecords())
  observer.disconnect()
  return { updates: n, microsPerUpdate: ((t1 - t0) * 1000) / n, mutations: records.length }
}

/**
 * Frame intervals over the full-screen canvas redrawn every frame (so its blur filter has to run anew
 * each frame, as over the game), for each veil setting. Returns mean and 95th-percentile
 * intervals, milliseconds, and frames over 20 ms.
 */
async function veilCost(hud: Hud.Hud, seconds: number): Promise<Record<string, { mean: number; p95: number; slow: number }>> {
  // The game's own canvas, drawn anew every frame at the full backing size, under the HUD.
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  canvas.width = innerWidth * devicePixelRatio
  canvas.height = innerHeight * devicePixelRatio
  const ctx = canvas.getContext('2d')!
  const out: Record<string, { mean: number; p95: number; slow: number }> = {}
  const settings: [string, number, number][] = [['off', 0, 0], ['ending 0.5', 0.5, 0], ['ending 1', 1, 0], ['whiteout 1', 0, 1]]
  for (const [name, ending, whiteout] of settings) {
    hud.model.ending = ending
    hud.model.whiteout = whiteout
    out[name] = await frames(ctx, canvas, hud, seconds)
  }
  hud.model.ending = 0
  hud.model.whiteout = 0
  return out
}

function frames(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, hud: Hud.Hud, seconds: number): Promise<{ mean: number; p95: number; slow: number }> {
  return new Promise((resolve) => {
    const gaps: number[] = []
    let last = -1
    const start = performance.now()
    const tick = (t: number): void => {
      const hue = (t / 10) % 360
      ctx.fillStyle = `hsl(${hue} 70% 50%)`
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#fff'
      for (let i = 0; i < 40; i++) ctx.fillRect(((t / 4 + i * 97) % canvas.width), (i * 53) % canvas.height, 60, 60)
      rootView(document.querySelector<HTMLCanvasElement>('#game')!, hud.model)
      Hud.update(hud)
      if (last >= 0) gaps.push(t - last)
      last = t
      if (t - start < seconds * 1000) {
        requestAnimationFrame(tick)
        return
      }
      gaps.sort((a, b) => a - b)
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
      resolve({ mean: round(mean), p95: round(gaps[Math.floor(gaps.length * 0.95)] ?? 0), slow: gaps.filter((g) => g > 20).length })
    }
    requestAnimationFrame(tick)
  })
}

function round(v: number): number {
  return Math.round(v * 100) / 100
}
