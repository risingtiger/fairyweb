// The sentence sign's demo (`?demo=sign`). No Swift counterpart (the iOS ReadingDemoScene is not
// ported); it shows the reading package as the meadow does: "Jump To The Red Leaf That Is Big"
// tossed up over the meadow's sky and assembled, read along with the mouse or a finger (click the
// underlined sound, press K or Enter for the grown-up's ok; once every sound is said, drag across the
// word, K again), each word hopping when it is read and the whole sentence at the end.
//
// Drawn in the meadow's order: the parallax layers (camera at rest), then in the screen view the
// sentence's backdrop (shade, underline, hint, spotlight), then the sign. (The wand stream that
// flows between them in the game is fx/wandStream's; Crystal, the elf and Twinkle are other
// packages'.)
//
// For automated checks (hidden tabs throttle requestAnimationFrame): `window.__step(n)` runs n
// displayed frames (two steps each) by hand, and `window.__demo` reads and drives the reading:
// `tap(letter)`, `ok()`, `swipe(word)`, `readTo(word)`, `state()`, `pause()`.
import * as Bundle from '../../engine/core/bundle'
import * as GameLoop from '../../engine/core/gameLoop'
import { lerp } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as MetalContext from '../../engine/render/metalContext'
import * as ParallaxBackground from '../../engine/render/parallaxBackground'
import * as ParallaxLayer from '../../engine/render/parallaxLayer'
import * as Quads from '../../engine/render/quads'
import * as Texture from '../../engine/render/texture'
import * as ReadAlong from '../../game/reading/readAlong'
import * as SentenceSign from '../../game/reading/sentenceSign'

const Tuning = {
  /** The sentence. */
  words: ['Jump', 'To', 'The', 'Red', 'Leaf', 'That', 'Is', 'Big'],
  /** The meadow camera at rest (Meadow.swift `restY`), x about where she meets the elf. */
  cameraX: 420,
  cameraY: -335,
  /** The toss leaves from where the iOS sparkle arc starts (screenshot meadow/07), screen units, this
   *  long after the start, s. */
  tossX: -60,
  tossY: 130,
  tossAt: 0.6,
  /** The next word begins this long after one is read, s (ReadingQuest's 0.2). */
  nextWordAfter: 0.2,
} as const

const SKY = Color.rgb(30, 148, 251)
const FOG = Color.rgb(170, 205, 245)
const NO_GAPS: { left: number; right: number }[] = []

/** A scripted finger, for automation: held at `x, y` (pressed at `pressX, pressY`) for `steps`. */
type Scripted = { x: number; y: number; pressX: number; pressY: number; steps: number; fromX: number; total: number }

type Demo = {
  r: Quads.Quads
  bg: ParallaxBackground.ParallaxBackground
  view: Camera.CameraView
  sign: SentenceSign.SentenceSign
  reader: ReadAlong.ReadAlong
  time: number
  steps: number
  tossed: boolean
  started: boolean
  /** The word to begin next and when (−1: none waiting). */
  nextWord: number
  nextAt: number
  aim: ReadAlong.Aim
  pointerDown: boolean
  hasPointer: boolean
  pressSerial: number
  script: Scripted | null
  running: boolean
  lastFrame: number
}

let demo: Demo | null = null

/** Boots the demo on `canvas`. */
export async function run(canvas: HTMLCanvasElement): Promise<void> {
  const context = await MetalContext.create(canvas, new URLSearchParams(location.search).has('webgl'))
  const r = Quads.create(context.renderer)
  r.clearColor = SKY
  await Bundle.init()
  const loader = Texture.createLoader(r)
  const [sky, hills, forest, ground] = await Promise.all([
    Texture.loadRepeatingU(loader, 'scenes/meadow/sky'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/hills'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/forest'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/ground'),
  ])
  Texture.disposeLoader(loader)
  // Meadow.swift's layers.
  const bg = ParallaxBackground.create([
    ParallaxLayer.create(sky, 1080 / 724, -875, 0.04, 0.05),
    ParallaxLayer.create(hills, 1.15, -705, 0.22, 0.2, 0.82, FOG, 0.26),
    ParallaxLayer.create(forest, 1.61, -950, 0.5, 0.45, 0.88, FOG, 0.14, 110),
    ParallaxLayer.create(ground, 1.474, -366 * 1.474, 1, 1, 1, Color.WHITE, 0, 0, true),
  ])
  const sign = SentenceSign.create()
  SentenceSign.setSentence(sign, Tuning.words)
  const reader = ReadAlong.create(sign)
  const d: Demo = {
    r, bg, view: { x: Tuning.cameraX, y: Tuning.cameraY, width: 1440, height: 1080 }, sign, reader, time: 0, steps: 0,
    tossed: false, started: false, nextWord: -1, nextAt: 0, aim: ReadAlong.createAim(0, 0, false, 0, 0, 0),
    pointerDown: false, hasPointer: false, pressSerial: 0, script: null, running: true, lastFrame: performance.now(),
  }
  demo = d
  listen(canvas, d)
  expose(d)
  requestAnimationFrame(tick)
}

// MARK: - Frame

function tick(now: number): void {
  if (demo === null) return
  requestAnimationFrame(tick)
  const seconds = Math.min(0.1, (now - demo.lastFrame) / 1000)
  demo.lastFrame = now
  if (!demo.running) return
  frame(demo, Math.max(1, Math.min(6, Math.round(seconds / GameLoop.dt))))
}

function frame(d: Demo, steps: number): void {
  const viewWidth = Quads.screenWidth(d.r)
  for (let i = 0; i < steps; i++) step(d, viewWidth)
  const r = d.r
  Quads.beginFrame(r)
  d.view.width = Quads.screenWidth(r)
  ParallaxBackground.draw(d.bg, r, d.view, NO_GAPS, drawNothing)
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
  SentenceSign.drawBackdrop(d.sign, r, 1)
  SentenceSign.draw(d.sign, r, 1)
  Quads.endFrame(r)
}

function drawNothing(_r: Quads.Quads): void {}

function step(d: Demo, viewWidth: number): void {
  const dt = GameLoop.dt
  d.time += dt
  d.steps += 1
  const sign = d.sign
  if (!d.tossed && d.time >= Tuning.tossAt) {
    SentenceSign.toss(sign, Tuning.tossX, Tuning.tossY)
    d.tossed = true
  }
  if (d.tossed && !d.started && SentenceSign.settled(sign)) {
    d.started = true
    ReadAlong.begin(d.reader, 0, d.time)
  }
  if (d.nextWord >= 0 && d.time >= d.nextAt) {
    ReadAlong.begin(d.reader, d.nextWord, d.time)
    d.nextWord = -1
  }
  ReadAlong.update(d.reader, currentAim(d))
  SentenceSign.update(sign, dt, viewWidth)
}

/** This step's aim: the scripted finger, else the real one, else none. */
function currentAim(d: Demo): ReadAlong.Aim | null {
  const s = d.script
  if (s !== null) {
    const u = s.total > 1 ? 1 - (s.steps - 1) / (s.total - 1) : 1
    d.aim.x = lerp(s.fromX, s.x, u)
    d.aim.y = s.y
    d.aim.pressed = true
    d.aim.pressX = s.pressX
    d.aim.pressY = s.pressY
    d.aim.pressAt = d.pressSerial
    s.steps -= 1
    if (s.steps <= 0) d.script = null
    return d.aim
  }
  if (!d.hasPointer) return null
  d.aim.pressed = d.pointerDown
  return d.aim
}

// MARK: - The grown-up's ok and the words read

function ok(d: Demo): string {
  const result = ReadAlong.confirm(d.reader)
  if (result === 'word') wordRead(d)
  return result
}

/** The word just read (the read-along keeps `word` once it is done) hops; the next begins soon. */
function wordRead(d: Demo): void {
  const w = d.reader.word
  SentenceSign.celebrate(d.sign, w)
  if (w + 1 < d.sign.wordCount) {
    d.nextWord = w + 1
    d.nextAt = d.time + Tuning.nextWordAfter
    return
  }
  SentenceSign.celebrateAll(d.sign)
}

// MARK: - Input

function toScreen(d: Demo, canvas: HTMLCanvasElement, clientX: number, clientY: number): void {
  const rect = canvas.getBoundingClientRect()
  const w = Quads.screenWidth(d.r)
  d.aim.x = ((clientX - rect.left) / rect.width - 0.5) * w
  d.aim.y = ((clientY - rect.top) / rect.height - 0.5) * 1080
}

function listen(canvas: HTMLCanvasElement, d: Demo): void {
  canvas.style.touchAction = 'none'
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    toScreen(d, canvas, e.clientX, e.clientY)
    d.pressSerial += 1
    d.aim.pressX = d.aim.x
    d.aim.pressY = d.aim.y
    d.aim.pressAt = d.pressSerial
    d.pointerDown = true
    d.hasPointer = true
  })
  canvas.addEventListener('pointermove', (e) => {
    toScreen(d, canvas, e.clientX, e.clientY)
    d.hasPointer = true
  })
  const lift = (): void => {
    d.pointerDown = false
  }
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)
  canvas.addEventListener('pointerleave', () => {
    if (!d.pointerDown) d.hasPointer = false
  })
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyK' || e.code === 'Enter') ok(d)
  })
}

// MARK: - Automation

/** Holds a finger on letter `n` (0.2 H below its middle, as a finger would) for `steps` steps. */
function tap(d: Demo, n: number, steps = 8): void {
  const p = SentenceSign.slot(d.sign, n, { x: 0, y: 0 })
  const y = p.y + 0.2 * d.sign.letterHeight
  d.pressSerial += 1
  d.script = { x: p.x, y, pressX: p.x, pressY: y, steps, fromX: p.x, total: steps }
}

/** Drags a finger across word `w`, first letter to last, over `steps` steps. */
function swipe(d: Demo, w: number, steps = 24): void {
  const first = SentenceSign.firstLetter(d.sign, w)
  const last = first + SentenceSign.letterCountOfWord(d.sign, w) - 1
  const a = SentenceSign.slot(d.sign, first, { x: 0, y: 0 })
  const b = SentenceSign.slot(d.sign, last, { x: 0, y: 0 })
  const y = a.y + 0.2 * d.sign.letterHeight
  d.pressSerial += 1
  d.script = { x: b.x, y, pressX: a.x, pressY: y, steps, fromX: a.x, total: steps }
}

/** Reads every word before `w` at once (the grown-up's from-afar confirmation) and begins `w`. */
function readTo(d: Demo, w: number): void {
  for (let k = 0; k < w; k++) {
    ReadAlong.begin(d.reader, k, d.time)
    ReadAlong.confirmWord(d.reader)
  }
  ReadAlong.begin(d.reader, w, d.time)
  d.started = true
  d.nextWord = -1
}

function expose(d: Demo): void {
  const w = window as unknown as Record<string, unknown>
  w.__step = (n: number): void => {
    for (let i = 0; i < n; i++) frame(d, 2)
  }
  w.__demo = {
    tap: (n: number): void => tap(d, n),
    swipe: (word: number): void => swipe(d, word),
    ok: (): string => ok(d),
    readTo: (word: number): void => readTo(d, word),
    pause: (paused = true): void => {
      d.running = !paused
    },
    state: (): Record<string, unknown> => ({
      time: d.time, steps: d.steps, settled: SentenceSign.settled(d.sign), step: d.reader.step, word: d.reader.word,
      letter: ReadAlong.currentLetter(d.reader), lit: d.reader.lit, swipes: d.reader.swipes,
      letterHeight: d.sign.letterHeight, lines: d.sign.lineCount, top: d.sign.top, orbs: SentenceSign.orbCount(d.sign),
      quads: d.r.quadCount, draws: d.r.drawCount, cpuMs: d.r.cpuMilliseconds,
      drawable: [d.r.drawableWidth, d.r.drawableHeight],
    }),
  }
}
