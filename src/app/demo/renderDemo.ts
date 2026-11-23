// The renderer's demo and verification tool (`?demo=render`). No Swift counterpart (the iOS demo
// scenes are not ported); it exercises everything `Quads` can draw:
//
// - the meadow's four parallax layers (Meadow.swift values) panning on their own and with the arrow
//   keys, with gaps cut in the ground and a sky fade drawn beneath them;
// - a labelled grid of all 21 shapes at three params each, orbs, the fairy sheet animating with
//   flip, rotation, skew, flash and hue, `imagePaint`, a skin;
// - a glow layer of big soft additive quads (`?noGlowLayer` draws them inline to compare);
// - `&quads=8000` adds that many quads (one batch), `&batches=N` adds N quads alternating two
//   textures (N batches), `&renderScale=0.75` pins the scale, `?webgl` forces WebGL2;
// - an overlay with the backend, fps, CPU ms per frame (build + submit), quads, draws, glow layers,
//   drawable size and render scale.
//
// For automated checks (background tabs throttle requestAnimationFrame) it exposes
// `window.__step(n)` (run n frames by hand) and `window.__demo` (test scenes, pixel readback).
// Allowed to allocate in its overlay (four times a second); its frame path does not.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as Bundle from '../../engine/core/bundle'
import * as RenderScale from '../../engine/core/renderScale'
import type { Span } from '../../engine/core/span'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as MetalContext from '../../engine/render/metalContext'
import * as ParallaxBackground from '../../engine/render/parallaxBackground'
import * as ParallaxLayer from '../../engine/render/parallaxLayer'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Texture from '../../engine/render/texture'
import * as SelfTest from './selfTest'

/** Tunables. */
const Tuning = {
  /** Simulation step, seconds (the game steps at 120 Hz). */
  step: 1 / 120,
  /** Automatic pan speed, world units per second, and the arrow keys' speed. */
  panSpeed: 140,
  keySpeed: 900,
  /** Frames between overlay updates. */
  overlayEvery: 15,
  /** World x of the first two gaps, and the spacing at which the pattern repeats. */
  gapRepeat: 2600,
} as const

const FOG = Color.rgb(170, 205, 245)
const SKY = Color.rgb(30, 148, 251)
const PANEL = Color.rgba(20, 16, 48, 0.62)
const VIOLET = Color.rgba(120, 70, 220, 1)
const GOLD = Color.rgb(255, 214, 120)
const PINK = Color.rgb(255, 150, 210)
const MINT = Color.rgb(140, 255, 200)
const SKY_BLUE = Color.rgb(130, 200, 255)
const RED = Color.rgb(255, 0, 0)
const HALF_BLUE = Color.rgba(0, 0, 255, 0.5)
const MID_GREY = Color.rgb(128, 128, 128)
const BLACK = Color.rgb(0, 0, 0)
const PAINTS = [Color.rgb(255, 120, 170), Color.rgb(120, 190, 255), Color.rgb(255, 220, 90), Color.rgb(150, 230, 140)]

/** One column of the shape grid: the shape, its colour and blend, and the param of each row. */
type GridShape = { name: string; shape: Shape; color: Color.Color; blend: Blend; params: number[]; aspect: number }

const GRID: GridShape[] = [
  { name: 'texture', shape: Shape.texture, color: Color.WHITE, blend: Blend.alpha, params: [0, 0.5, 1], aspect: 1 },
  { name: 'glow', shape: Shape.glow, color: GOLD, blend: Blend.additive, params: [-1, 0.2, 1], aspect: 1 },
  { name: 'sparkle', shape: Shape.sparkle, color: Color.WHITE, blend: Blend.additive, params: [0, 0, 0], aspect: 1 },
  { name: 'ring', shape: Shape.ring, color: MINT, blend: Blend.alpha, params: [0.05, 0.1, 0.15], aspect: 1 },
  { name: 'crescent', shape: Shape.crescent, color: SKY_BLUE, blend: Blend.additive, params: [0, 0, 0], aspect: 1 },
  { name: 'orb', shape: Shape.orb, color: PINK, blend: Blend.alpha, params: [0, 0.25, 0.6], aspect: 1 },
  { name: 'disc', shape: Shape.disc, color: GOLD, blend: Blend.alpha, params: [0, 0.5, 1], aspect: 1 },
  { name: 'beam', shape: Shape.beam, color: GOLD, blend: Blend.additive, params: [0, 0.4, 1], aspect: 2 },
  { name: 'heart', shape: Shape.heart, color: PINK, blend: Blend.alpha, params: [0, 0.5, 1], aspect: 1 },
  { name: 'box', shape: Shape.box, color: SKY_BLUE, blend: Blend.alpha, params: [0, 0.3, 1], aspect: 1.4 },
  { name: 'star', shape: Shape.star, color: GOLD, blend: Blend.alpha, params: [0, 0.5, 0.25], aspect: 1 },
  { name: 'island', shape: Shape.island, color: Color.WHITE, blend: Blend.alpha, params: [1, 2, 3], aspect: 2.5 },
  { name: 'fade', shape: Shape.fade, color: MINT, blend: Blend.alpha, params: [0.2, 0.5, 1], aspect: 1 },
  { name: 'cloud', shape: Shape.cloud, color: Color.WHITE, blend: Blend.alpha, params: [0, 0.55, 1], aspect: 1.5 },
  { name: 'arrow', shape: Shape.arrow, color: Color.WHITE, blend: Blend.alpha, params: [0, 0, 0], aspect: 1 },
  { name: 'hand', shape: Shape.hand, color: Color.WHITE, blend: Blend.alpha, params: [0, 0, 0], aspect: 1 },
  { name: 'wand', shape: Shape.wand, color: Color.WHITE, blend: Blend.alpha, params: [0, 0, 0], aspect: 1 },
  { name: 'twinkles', shape: Shape.twinkles, color: GOLD, blend: Blend.alpha, params: [0, 0, 0], aspect: 1 },
  { name: 'butterfly', shape: Shape.butterfly, color: PINK, blend: Blend.alpha, params: [0, 0, 0], aspect: 1 },
  { name: 'moon', shape: Shape.moon, color: GOLD, blend: Blend.alpha, params: [0, 0.06, 0.12], aspect: 1 },
  { name: 'fish', shape: Shape.fish, color: SKY_BLUE, blend: Blend.alpha, params: [0, 0.06, 0.12], aspect: 1.4 },
]

/** Cell sizes of the grid's three rows, as fractions of the column width. */
const ROW_SIZES = [0.45, 0.7, 0.92]

type Overlay = { root: HTMLDivElement; text: HTMLPreElement; labels: HTMLDivElement }

type Demo = {
  r: Quads.Quads
  loader: Texture.Loader
  fairy: SpriteSheet.SpriteSheet
  walk: number[]
  atlas: Texture.Texture
  /** 622 × 569 in a 624 × 572 file: drawn to check the content scale. */
  padded: Texture.Texture
  bytes: Texture.Texture
  bg: ParallaxBackground.ParallaxBackground
  camera: Camera.Camera
  view: Camera.CameraView
  target: Camera.CameraTarget
  holes: Span[]
  scale: RenderScale.RenderScale
  backend: string
  time: number
  frames: number
  keyLeft: boolean
  keyRight: boolean
  stress: number
  batches: number
  /** null: the full scene; otherwise a fixed scene for pixel checks. */
  test: string | null
  overlay: Overlay
  labelsWidth: number
  lastFrame: number
  fps: number
  cpuAverage: number
  /** Sums since `__demo.resetTiming` (CPU = build + submit; submit = `endFrame`). */
  timing: { frames: number; cpuMs: number; submitMs: number }
  running: boolean
}

let demo: Demo | null = null

export async function start(canvas: HTMLCanvasElement, hud: HTMLDivElement, params: URLSearchParams): Promise<void> {
  hud.textContent = 'Loading the render demo…'
  const context = await MetalContext.create(canvas, params.has('webgl'))
  context.onDeviceLost = (reason) => {
    hud.textContent = `The GPU was lost (${reason}). Reload the page.`
  }
  const renderer = context.renderer
  const r = Quads.create(renderer)
  r.glowLayersEnabled = !params.has('noGlowLayer')
  r.clearColor = SKY
  await Bundle.init()
  const loader = Texture.createLoader(r)
  const [sky, hills, forest, ground, fairy, atlas, padded] = await Promise.all([
    Texture.loadRepeatingU(loader, 'scenes/meadow/sky'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/hills'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/forest'),
    Texture.loadRepeatingU(loader, 'scenes/meadow/ground'),
    SpriteSheet.load(loader, 'sprites/fairy/fairy'),
    Texture.load(loader, 'sprites/sky-sights/sky-sights'),
    Texture.load(loader, 'sprites/pip-wings/pip-wings'),
  ])
  const bg = ParallaxBackground.create([
    ParallaxLayer.create(sky, 1080 / 724, -875, 0.04, 0.05),
    ParallaxLayer.create(hills, 1.15, -705, 0.22, 0.2, 0.82, FOG, 0.26),
    ParallaxLayer.create(forest, 1.61, -950, 0.5, 0.45, 0.88, FOG, 0.14, 110),
    ParallaxLayer.create(ground, 1.474, -366 * 1.474, 1, 1, 1, Color.WHITE, 0, 0, true),
  ])
  hud.textContent = ''
  const pinned = params.get('renderScale')
  demo = {
    r, loader, fairy, walk: fairy.clips.get('walk')?.frames ?? [0], atlas, padded, bytes: makeByteTexture(loader), bg,
    camera: Camera.create(0), view: { x: 0, y: 0, width: 1440, height: 1080 },
    target: { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null },
    holes: makeHoles(), scale: RenderScale.create(pinned === null ? null : Number(pinned)),
    backend: context.backend, time: 0, frames: 0, keyLeft: false, keyRight: false,
    stress: Number(params.get('quads') ?? 0), batches: Math.min(Number(params.get('batches') ?? 0), 250),
    test: params.get('test'), overlay: makeOverlay(hud), labelsWidth: 0, lastFrame: performance.now(), fps: 60,
    cpuAverage: 0, timing: { frames: 0, cpuMs: 0, submitMs: 0 }, running: !params.has('paused'),
  }
  listenToKeys(demo)
  exposeHooks(demo)
  if (params.has('selftest')) await showSelfTest(demo)
  requestAnimationFrame(tick)
}

// MARK: - Loading

/** 16 × 16 premultiplied bytes for the byte-exact readback: every value appears somewhere. */
function makeByteTexture(loader: Texture.Loader): Texture.Texture {
  const bytes = new Uint8Array(16 * 16 * 4)
  for (let i = 0; i < 256; i++) {
    bytes[i * 4] = i
    bytes[i * 4 + 1] = 255 - i
    bytes[i * 4 + 2] = (i * 37) & 255
    bytes[i * 4 + 3] = 255
  }
  return Texture.fromBytes(loader, 'bytes', 16, 16, bytes)
}

/** Two gaps (one wide, under an island) every `gapRepeat` units, both ways. */
function makeHoles(): Span[] {
  const holes: Span[] = []
  for (let k = -20; k < 400; k++) {
    holes.push({ left: k * Tuning.gapRepeat + 900, right: k * Tuning.gapRepeat + 1060 })
    holes.push({ left: k * Tuning.gapRepeat + 1700, right: k * Tuning.gapRepeat + 2300 })
  }
  return holes
}

// MARK: - Frame

function tick(now: number): void {
  if (demo === null) return
  requestAnimationFrame(tick)
  if (!demo.running) return
  const seconds = (now - demo.lastFrame) / 1000
  demo.lastFrame = now
  if (seconds > 0 && seconds < 0.25) demo.fps += (1 / seconds - demo.fps) * 0.05
  demo.r.renderScale = RenderScale.update(demo.scale, seconds)
  frame(demo, Math.min(seconds, 0.1))
}

/** One displayed frame: two (or so) simulation steps, then build and submit the quads. */
function frame(d: Demo, seconds: number): void {
  const steps = Math.max(1, Math.round(seconds / Tuning.step))
  for (let i = 0; i < steps; i++) stepWorld(d, Tuning.step)
  const r = d.r
  Quads.beginFrame(r)
  if (d.test === null) drawScene(d)
  else drawTest(d, d.test)
  const built = performance.now()
  Quads.endFrame(r)
  const submitMs = performance.now() - built
  d.frames += 1
  d.cpuAverage += (r.cpuMilliseconds - d.cpuAverage) * 0.05
  d.timing.frames += 1
  d.timing.cpuMs += r.cpuMilliseconds
  d.timing.submitMs += submitMs
  if (d.frames % Tuning.overlayEvery === 0) updateOverlay(d)
}

function stepWorld(d: Demo, dt: number): void {
  d.time += dt
  const speed = d.keyRight ? Tuning.keySpeed : d.keyLeft ? -Tuning.keySpeed : Tuning.panSpeed
  d.target.vx = speed
  d.target.facing = speed < 0 ? -1 : 1
  d.target.x += speed * dt
  Camera.update(d.camera, dt, d.target)
}

function drawScene(d: Demo): void {
  const r = d.r
  const aspect = r.drawableWidth / r.drawableHeight
  Camera.frame(d.camera, 1, aspect, d.view)
  ParallaxBackground.draw(d.bg, r, d.view, d.holes, drawBeneath)
  drawWorld(d)
  drawGlow(d)
  drawScreen(d)
  drawStress(d)
  drawBatchTest(d)
}

/** What shows through the gaps: the sky fading to a lighter blue and a far cloud. Module-level, so
 *  passing it costs nothing. */
function drawBeneath(r: Quads.Quads): void {
  if (demo === null) return
  const v = demo.view
  Quads.shape(r, Shape.fade, v.x, 150, v.width, 500, SKY_BLUE, 1, Blend.alpha, 0.8)
  Quads.shape(r, Shape.cloud, v.x - 200, 260, 420, 220, Color.WHITE, 0.8, Blend.alpha, 0.55)
}

/** The fairy walking where the camera follows, and an island over every wide gap in view. */
function drawWorld(d: Demo): void {
  const r = d.r
  const frameIndex = d.walk[Math.floor(d.time * 8) % d.walk.length]!
  Quads.sprite(r, d.fairy, frameIndex, d.target.x, 0, 0.9, d.target.facing < 0)
  const first = Math.floor((d.view.x - d.view.width) / Tuning.gapRepeat)
  for (let k = first; k <= first + 2; k++) {
    const x = k * Tuning.gapRepeat + 2000
    Quads.shape(r, Shape.island, x, -120 + Math.sin(d.time + k) * 20, 420, 160, Color.WHITE, 1, Blend.alpha, k)
  }
}

/** Big soft things: a violet tint, a sun bloom, god rays and a glow on the fairy. */
function drawGlow(d: Demo): void {
  const r = d.r
  const w = Quads.screenWidth(r)
  Quads.beginGlowLayer(r)
  Quads.setView(r, 0, 0, w, 1080)
  const pulse = 0.5 + 0.5 * Math.sin(d.time * 1.3)
  Quads.shape(r, Shape.disc, 0, 0, 2.2 * w, 2.2 * 1080, VIOLET, 0.12 + 0.08 * pulse, Blend.alpha, 1)
  Quads.shape(r, Shape.glow, w * 0.36, -380, 1100, 1100, GOLD, 0.7, Blend.additive, 0.2)
  for (let i = 0; i < 5; i++) {
    const angle = 0.35 + i * 0.16 + Math.sin(d.time * 0.4 + i) * 0.04
    const len = 1500
    Quads.shape(r, Shape.beam, -w / 2 + Math.cos(angle) * len / 2, -560 + Math.sin(angle) * len / 2, len, 260,
      Color.WHITE, 0.22, Blend.additive, 0.4, angle)
  }
  Quads.setViewCamera(r, d.view)
  Quads.shape(r, Shape.glow, d.target.x, -140, 700, 700, PINK, 0.35 + 0.15 * pulse, Blend.additive, 0.2)
  Quads.endGlowLayer(r)
}

/** The screen-space panels: the shape grid, the fairy variants, orbs, painting and a skin. */
function drawScreen(d: Demo): void {
  const r = d.r
  const w = Quads.screenWidth(r)
  Quads.setView(r, 0, 0, w, 1080)
  const cell = gridCell(w)
  const left = -w / 2 + 20
  const top = -540 + 40
  Quads.shape(r, Shape.box, 0, top + cell * 1.6, w - 16, cell * 3.4, PANEL, 1, Blend.alpha, 0.04)
  for (let c = 0; c < GRID.length; c++) {
    for (let row = 0; row < 3; row++) drawGridCell(d, GRID[c]!, row, left + (c + 0.5) * cell, top + (row + 0.5) * cell * 1.05, cell)
  }
  drawFairyRow(d, w)
  drawOrbs(d, w)
}

function gridCell(w: number): number {
  return Math.min(100, (w - 40) / GRID.length)
}

function drawGridCell(d: Demo, g: GridShape, row: number, x: number, y: number, cell: number): void {
  const r = d.r
  const size = cell * ROW_SIZES[row]!
  const sw = g.aspect > 1 ? size : size * g.aspect
  const sh = g.aspect > 1 ? size / g.aspect : size
  if (g.shape === Shape.texture) {
    Quads.sprite(r, d.fairy, 0, x, y + size * 0.45, size / d.fairy.cellH, false, Color.WHITE, 1, Blend.alpha, 0, 0, g.params[row]!)
    return
  }
  const rotation = g.shape === Shape.beam ? 0 : 0
  Quads.shape(r, g.shape, x, y, sw, sh, g.color, 1, g.blend, g.params[row]!, rotation)
}

/** The fairy sheet: walking, flipped, turning, sheared, flashing, hue-turning; and a skinned heart. */
function drawFairyRow(d: Demo, w: number): void {
  const r = d.r
  const y = 140
  const step = w / 9
  const frame = d.walk[Math.floor(d.time * 8) % d.walk.length]!
  const s = 0.55
  const x0 = -w / 2 + step
  Quads.shape(r, Shape.box, 0, y - 80, w - 16, 230, PANEL, 1, Blend.alpha, 0.1)
  Quads.sprite(r, d.fairy, frame, x0, y, s)
  Quads.sprite(r, d.fairy, frame, x0 + step, y, s, true)
  Quads.sprite(r, d.fairy, frame, x0 + step * 2, y, s, false, Color.WHITE, 1, Blend.alpha, d.time * 1.5)
  Quads.sprite(r, d.fairy, frame, x0 + step * 3, y, s, false, Color.WHITE, 1, Blend.alpha, 0, Math.sin(d.time * 2) * 0.6)
  Quads.sprite(r, d.fairy, frame, x0 + step * 4, y, s, false, Color.WHITE, 1, Blend.alpha, 0, 0, 0.5 + 0.5 * Math.sin(d.time * 4))
  Quads.spriteScaled(r, d.fairy, frame, x0 + step * 5, y, s, s, Color.WHITE, 1, Blend.alpha, 0, 0, 0, d.time * 0.25)
  // imagePaint: a picture from the atlas painted four colours, keeping its light and shade.
  for (let i = 0; i < 4; i++) {
    Quads.imagePaint(r, d.atlas, x0 + step * 6 + (i % 2) * 70 - 35, y - 120 + Math.floor(i / 2) * 90, 64, 64,
      0, 0, 0.25, 0.25, PAINTS[i]!, 1, 0.6)
  }
  // A skin: hearts drawn with Pip's wings (a padded texture: 622 × 569 in 624 × 572).
  Quads.setSkin(r, Shape.heart, { texture: d.padded, u0: 0, v0: 0, u1: 1, v1: 1, w: 1, h: 1 })
  Quads.shape(r, Shape.heart, x0 + step * 7, y - 80, 90, 90, PINK, 1)
  Quads.setSkin(r, Shape.heart, null)
  Quads.shape(r, Shape.heart, x0 + step * 7 + 90, y - 80, 60, 60, PINK, 1)
}

/** Letter orbs: halo + core in one quad, at a few core ratios and falloffs. */
function drawOrbs(d: Demo, w: number): void {
  const r = d.r
  const y = 360
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + 140 + i * 150
    Quads.orb(r, x, y, 130, PINK, 0.85, Color.WHITE, 0.9, 0.25 + i * 0.08, 0.1 + i * 0.25)
  }
  Quads.shape(r, Shape.orb, -w / 2 + 140 + 6 * 150, y, 130, 130, MINT, 1, Blend.alpha, 0.5)
  Quads.image(r, d.atlas, w / 2 - 170, y, 240, 240 * (d.atlas.height / d.atlas.width))
}

/** `&quads=N`: N small sprites and shapes in one batch (they share the fairy texture). */
function drawStress(d: Demo): void {
  if (d.stress <= 0) return
  const r = d.r
  const w = Quads.screenWidth(r)
  const t = d.time
  for (let i = 0; i < d.stress; i++) {
    const x = Math.sin(i * 12.9898 + t * 0.3) * w * 0.48
    const y = Math.cos(i * 78.233 + t * 0.2) * 520
    if (i % 3 === 0) {
      Quads.sprite(r, d.fairy, d.walk[i & 3]!, x, y, 0.08, (i & 4) !== 0)
      continue
    }
    Quads.shape(r, i % 3 === 1 ? Shape.sparkle : Shape.glow, x, y, 24, 24, GOLD, 0.8, Blend.additive, 0.3)
  }
}

/** `&batches=N`: N quads alternating two textures, so N batches. */
function drawBatchTest(d: Demo): void {
  if (d.batches <= 0) return
  const r = d.r
  for (let i = 0; i < d.batches; i++) {
    const texture = i % 2 === 0 ? d.padded : d.fairy.texture
    Quads.image(r, texture, -600 + (i % 50) * 24, -200 + Math.floor(i / 50) * 24, 22, 22)
  }
}

// MARK: - Pixel-check scenes

/** Fixed scenes whose pixels have known values (see `__demo` and docs/engine/render.md). */
function drawTest(d: Demo, test: string): void {
  if (test === 'blend') drawBlendTest(d)
  if (test === 'glow') drawGlowTest(d)
  if (test.startsWith('shapes')) drawShapePage(d, Number(test.slice(6)))
  if (test === 'edges') drawEdgeTest(d)
  if (test === 'edgesZoom') drawEdgeZoom(d)
  if (test === 'texels') drawTexelTest(d)
  if (test === 'parallax') drawParallaxOnly(d)
  if (test === 'padded') drawPaddedTest(d)
}

/** pip-wings (622 × 569 inside a 624 × 572 file) at one image pixel per drawable pixel over black,
 *  its top-left at (floor(dw / 2) − 311, floor(dh / 2) − 284): each pixel must be its texel. */
function drawPaddedTest(d: Demo): void {
  const r = d.r
  r.clearColor = BLACK
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
  const upp = 1080 / r.drawableHeight
  const cx = Math.floor(r.drawableWidth / 2) - r.drawableWidth / 2
  const cy = Math.floor(r.drawableHeight / 2) - r.drawableHeight / 2 + 0.5 // 569 rows: the centre is half a pixel down
  Quads.image(r, d.padded, cx * upp, cy * upp, 622 * upp, 569 * upp)
}

/** Only the parallax layers, at the camera `moveTo` left (for seam checks). */
function drawParallaxOnly(d: Demo): void {
  const r = d.r
  r.clearColor = SKY
  Camera.frame(d.camera, 1, r.drawableWidth / r.drawableHeight, d.view)
  ParallaxBackground.draw(d.bg, r, d.view, NO_HOLES, drawNothing)
}

const NO_HOLES: Span[] = []

function drawNothing(_r: Quads.Quads): void {}

/** The fairy's first cell (352 × 308 texels, KTX2 → ASTC/BC7) at one texel per pixel over black,
 *  its top-left texel at pixel (floor(dw / 2) − 176, floor(dh / 2) − 154): each pixel is then that
 *  texel's premultiplied colour, so the readback can be compared with the source PNG. */
function drawTexelTest(d: Demo): void {
  const r = d.r
  r.clearColor = BLACK
  const w = Quads.screenWidth(r)
  Quads.setView(r, 0, 0, w, 1080)
  const upp = 1080 / r.drawableHeight
  const cx = Math.floor(r.drawableWidth / 2) - r.drawableWidth / 2
  const cy = Math.floor(r.drawableHeight / 2) - r.drawableHeight / 2
  const f = d.fairy.frames[0]!
  Quads.image(d.r, d.fairy.texture, cx * upp, cy * upp, 352 * upp, 308 * upp, f.u0, f.v0, f.u1, f.v1)
}

/** The top of the fairy's head enlarged 9×, half over white, half over black: the soft edge must go
 *  straight from the hair colour to the background, never through a darker or lighter rim. */
function drawEdgeZoom(d: Demo): void {
  const r = d.r
  r.clearColor = BLACK
  const w = Quads.screenWidth(r)
  Quads.setView(r, 0, 0, w, 1080)
  Quads.shape(r, Shape.box, -w / 4, 0, w / 2 + 40, 1200, Color.WHITE)
  Quads.sprite(r, d.fairy, 0, -80, 2200, 9)
}

/** `shapesN`: seven grid columns (page N of three) drawn large, for looking at each shape closely. */
function drawShapePage(d: Demo, page: number): void {
  const r = d.r
  r.clearColor = Color.rgb(28, 24, 60)
  const w = Quads.screenWidth(r)
  Quads.setView(r, 0, 0, w, 1080)
  const cell = Math.min(w / 7, 1080 / 3)
  for (let c = 0; c < 7; c++) {
    const g = GRID[page * 7 + c]
    if (g === undefined) continue
    for (let row = 0; row < 3; row++) drawGridCell(d, g, row, (c - 3) * cell, (row - 1) * cell, cell)
  }
}

/** The fairy enlarged 3× over white, black and the sky, alpha-blended and additive: no fringe may
 *  show at her edges. */
function drawEdgeTest(d: Demo): void {
  const r = d.r
  r.clearColor = SKY
  const w = Quads.screenWidth(r)
  Quads.setView(r, 0, 0, w, 1080)
  Quads.shape(r, Shape.box, -w / 3, 0, w / 3, 1080, Color.WHITE)
  Quads.shape(r, Shape.box, 0, 0, w / 3, 1080, BLACK)
  Quads.sprite(r, d.fairy, 0, -w / 3, 300, 2.2)
  Quads.sprite(r, d.fairy, 0, 0, 300, 2.2)
  Quads.sprite(r, d.fairy, 0, w / 3, 300, 2.2, false, Color.WHITE, 1, Blend.additive)
}

/**
 * Left half: opaque red; top-left quarter then gets blue at 0.5 alpha-blended ("over"), the
 * bottom-left quarter blue at 0.5 additive (alpha 0). Right top: mid grey (128). Right bottom: the
 * 16 × 16 byte texture at exactly one texel per pixel, top-left texel at pixel (dw/2 + 8, dh/2 + 8).
 */
function drawBlendTest(d: Demo): void {
  const r = d.r
  r.clearColor = BLACK
  const w = Quads.screenWidth(r)
  Quads.setView(r, 0, 0, w, 1080)
  Quads.shape(r, Shape.box, -w / 4, 0, w / 2, 1080, RED)
  Quads.shape(r, Shape.box, -w / 4, -270, w / 2, 540, HALF_BLUE)
  Quads.shape(r, Shape.box, -w / 4, 270, w / 2, 540, HALF_BLUE, 1, Blend.additive)
  Quads.shape(r, Shape.box, w / 4, -270, w / 2, 540, MID_GREY)
  const upp = 1080 / r.drawableHeight
  Quads.image(r, d.bytes, (8 + 8) * upp, (8 + 8) * upp, 16 * upp, 16 * upp)
}

/** The parallax meadow at a fixed spot with big soft glows: drawn once through the glow layer and
 *  once inline (`r.glowLayersEnabled`), for comparing the two. */
function drawGlowTest(d: Demo): void {
  const r = d.r
  r.clearColor = SKY
  const aspect = r.drawableWidth / r.drawableHeight
  Camera.reset(d.camera, 1500, Camera.Tuning.restY)
  Camera.frame(d.camera, 1, aspect, d.view)
  ParallaxBackground.draw(d.bg, r, d.view, d.holes, drawBeneath)
  const savedTime = d.time
  const savedX = d.target.x
  d.time = 1
  d.target.x = 1500
  drawGlow(d)
  d.time = savedTime
  d.target.x = savedX
}

// MARK: - Overlay, keys, hooks

function makeOverlay(hud: HTMLDivElement): Overlay {
  const root = document.createElement('div')
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:12px ui-monospace,Menlo,monospace;color:#fff'
  const text = document.createElement('pre')
  text.style.cssText = 'position:absolute;right:8px;bottom:8px;margin:0;padding:6px 8px;background:rgba(0,0,0,.55);border-radius:6px'
  const labels = document.createElement('div')
  labels.style.cssText = 'position:absolute;inset:0'
  root.append(labels, text)
  hud.append(root)
  return { root, text, labels }
}

function updateOverlay(d: Demo): void {
  const r = d.r
  d.overlay.text.textContent = [
    `${d.backend}  ${d.fps.toFixed(1)} fps`,
    `cpu ${d.cpuAverage.toFixed(2)} ms (build + submit)`,
    `quads ${r.quadCount}  dropped ${r.droppedQuads}`,
    `draws ${r.drawCount}  (glow ${r.glowDrawCount})`,
    `glow layers ${r.glowLayerCount}  area ${r.glowCompositeArea.toFixed(2)}`,
    `drawable ${r.drawableWidth}×${r.drawableHeight}  scale ${r.renderScale}`,
  ].join('\n')
  const w = Quads.screenWidth(r)
  if (w !== d.labelsWidth && d.test === null) layoutLabels(d, w)
}

/** Column names over the shape grid, in CSS % of the canvas (rebuilt when the aspect changes). */
function layoutLabels(d: Demo, w: number): void {
  d.labelsWidth = w
  const cell = gridCell(w)
  const left = -w / 2 + 20
  d.overlay.labels.replaceChildren(...GRID.map((g, c) => {
    const label = document.createElement('div')
    const x = left + (c + 0.5) * cell
    label.textContent = g.name
    label.style.cssText = `position:absolute;left:${(x / w + 0.5) * 100}%;top:${((-540 + 22) / 1080 + 0.5) * 100}%;` +
      'transform:translate(-50%,-50%);font-size:10px;text-shadow:0 1px 2px #000'
    return label
  }))
}

function listenToKeys(d: Demo): void {
  const set = (event: KeyboardEvent, down: boolean): void => {
    if (event.code === 'ArrowLeft') d.keyLeft = down
    if (event.code === 'ArrowRight') d.keyRight = down
    if (event.code === 'KeyG' && down) d.r.glowLayersEnabled = !d.r.glowLayersEnabled
  }
  window.addEventListener('keydown', (e) => set(e, true))
  window.addEventListener('keyup', (e) => set(e, false))
}

type Hooks = {
  __step: (n: number) => number
  __demo: {
    r: Quads.Quads
    setTest: (test: string | null) => void
    setRunning: (running: boolean) => void
    setStress: (quads: number, batches: number) => void
    moveTo: (x: number) => void
    disposeCheck: () => Promise<Record<string, unknown>>
    selfTest: () => Promise<SelfTest.Result[]>
    capture: () => { width: number; height: number; data: Uint8ClampedArray }
    timeFrames: (n: number) => { cpuMs: number; wallMs: number; quads: number; draws: number }
    heap: () => number
    resetTiming: () => void
    timing: () => { frames: number; cpuMs: number; buildMs: number; submitMs: number; fps: number; quads: number; draws: number }
    textures: () => Record<string, string>
  }
}

/** `__step(n)` runs n frames now (returns the last frame's CPU ms); `__demo` drives the checks. */
function exposeHooks(d: Demo): void {
  const hooks = window as unknown as Hooks
  hooks.__step = (n) => {
    for (let i = 0; i < n; i++) frame(d, 1 / 60)
    return d.r.cpuMilliseconds
  }
  hooks.__demo = {
    r: d.r,
    setTest: (test) => {
      d.test = test
      d.overlay.labels.replaceChildren()
      d.labelsWidth = 0
    },
    setRunning: (running) => {
      d.running = running
    },
    setStress: (quads, batches) => {
      d.stress = quads
      d.batches = Math.min(batches, 250)
    },
    moveTo: (x) => {
      d.target.x = x
      Camera.reset(d.camera, x, Camera.Tuning.restY)
    },
    capture: () => capture(d),
    disposeCheck: () => disposeCheck(d),
    selfTest: () => runSelfTest(d),
    timeFrames: (n) => timeFrames(d, n),
    resetTiming: () => {
      d.timing.frames = 0
      d.timing.cpuMs = 0
      d.timing.submitMs = 0
    },
    timing: () => {
      const t = d.timing
      return {
        frames: t.frames, cpuMs: t.cpuMs / t.frames, buildMs: (t.cpuMs - t.submitMs) / t.frames, submitMs: t.submitMs / t.frames,
        fps: d.fps, quads: d.r.quadCount, draws: d.r.drawCount,
      }
    },
    heap: () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? -1,
    textures: () => textureFormats(d),
  }
}

/** Loads a texture, draws it, disposes it: GPU textures go back down, drawing it again throws, and
 *  its batch meshes serve the next texture. */
async function disposeCheck(d: Demo): Promise<Record<string, unknown>> {
  const info = d.r.renderer!.info.memory
  const before = info.textures
  const extra = await Texture.load(d.loader, 'sprites/pip-wings/pip-wings')
  const loaded = info.textures
  Quads.beginFrame(d.r)
  Quads.image(d.r, extra, 0, 0, 100, 100)
  Quads.endFrame(d.r)
  const spareBefore = d.r.passes!.spare.length
  Texture.dispose(extra)
  let threw = ''
  Quads.beginFrame(d.r)
  try {
    Quads.image(d.r, extra, 0, 0, 100, 100)
  } catch (error) {
    threw = String(error)
  }
  Quads.endFrame(d.r)
  return { before, loaded, after: info.textures, threw, spareBefore, spareAfter: d.r.passes!.spare.length }
}

/** Runs the self-test (selfTest.ts) with the demo paused, then restores the scene. */
async function runSelfTest(d: Demo): Promise<SelfTest.Result[]> {
  const running = d.running
  const test = d.test
  const glow = d.r.glowLayersEnabled
  d.running = false
  const results = await SelfTest.run({
    r: d.r,
    loader: d.loader,
    renderAndRead: (draw) => {
      Quads.beginFrame(d.r)
      draw(d.r)
      Quads.endFrame(d.r)
      return readCanvas(d)
    },
    readGlowScene: (glowLayer) => {
      d.test = 'glow'
      d.r.glowLayersEnabled = glowLayer
      return capture(d)
    },
  })
  d.test = test
  d.r.glowLayersEnabled = glow
  d.running = running
  return results
}

/** Prints the self-test's results in the overlay (`?selftest`). */
async function showSelfTest(d: Demo): Promise<void> {
  const results = await runSelfTest(d)
  const box = document.createElement('pre')
  box.style.cssText = 'position:absolute;left:8px;top:8px;margin:0;padding:8px;background:rgba(0,0,0,.8);border-radius:6px;' +
    'white-space:pre-wrap;max-width:calc(100% - 32px)'
  const passed = results.filter((t) => t.pass).length
  box.textContent = [`self-test ${d.backend}: ${passed}/${results.length} pass`,
    ...results.map((t) => `${t.pass ? 'PASS' : 'FAIL'} ${t.name}: ${t.detail}`)].join('\n')
  d.overlay.root.append(box)
}

/** Renders one frame and copies the canvas into bytes in the same task (before it is presented). */
function capture(d: Demo): { width: number; height: number; data: Uint8ClampedArray } {
  frame(d, 1 / 60)
  return readCanvas(d)
}

/** The canvas as bytes, in the task that rendered it (before it is presented). */
function readCanvas(d: Demo): { width: number; height: number; data: Uint8ClampedArray } {
  const canvas = d.r.renderer!.domElement
  const copy = new OffscreenCanvas(canvas.width, canvas.height)
  const context = copy.getContext('2d', { colorSpace: 'srgb' })!
  context.drawImage(canvas, 0, 0)
  return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data }
}

/** Mean CPU ms (build + submit, as `Quads` measures it) and wall ms per frame over n frames. */
function timeFrames(d: Demo, n: number): { cpuMs: number; wallMs: number; quads: number; draws: number } {
  let cpu = 0
  const started = performance.now()
  for (let i = 0; i < n; i++) {
    frame(d, 1 / 60)
    cpu += d.r.cpuMilliseconds
  }
  return { cpuMs: cpu / n, wallMs: (performance.now() - started) / n, quads: d.r.quadCount, draws: d.r.drawCount }
}

/** The GPU formats the textures ended up in (WebGPU backend internals; a debug check only). */
function textureFormats(d: Demo): Record<string, string> {
  const backend = d.r.renderer!.backend as unknown as { get(object: object): { texture?: { format?: string } } }
  const out: Record<string, string> = {}
  for (const t of [d.fairy.texture, d.atlas, d.padded, d.bytes, d.bg.layers[0]!.texture]) {
    out[t.name] = `${backend.get(t.gpu!).texture?.format ?? 'unknown (WebGL)'} ${t.width}×${t.height} uMax ${t.uMax} vMax ${t.vMax}`
  }
  return out
}
