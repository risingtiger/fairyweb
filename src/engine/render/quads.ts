// Port of FairyWings/Engine/Render/QuadRenderer.swift
//
// The one instanced quad renderer. Every frame:
//
// 1. `beginFrame(r)` resets the quad list and selects the screen view,
// 2. `setView…` then any number of `sprite`/`shape`/`image`/`quad` calls, switching views as often
//    as needed (a view switch costs nothing: the view index travels with each quad),
// 3. `endFrame(r)` uploads the frame's views and quads with one buffer write and draws one call per
//    batch, glow-layer passes first.
//
// Quads draw in submission order, alpha and additive mixed freely. Big soft glows can go into the
// half-resolution glow layer with `beginGlowLayer`/`endGlowLayer`.
//
// This module is the CPU half and works without a GPU (`create(null)`, tests). The three.js half
// (meshes, render targets, the passes) is `quadPasses.ts`; the shaders are `shaders/`.
//
// Differences from iOS, all forced by WebGPU/three.js and documented in docs/engine/render.md:
// a batch binds ONE texture (iOS: 8 slots), so a run breaks when a quad needs a different texture;
// `endGlowLayer` opens a fresh main batch instead of copying the slots; the U address mode belongs
// to the texture (`Texture.loadRepeatingU`), not to the quad.
import type { WebGPURenderer } from 'three/webgpu'
import type * as SpriteSheet from '../anim/spriteSheet'
import { fract } from '../core/math'
import type { Span } from '../core/span'
import type { CameraView } from './camera'
import * as Color from './color'
import * as QuadPasses from './quadPasses'
import {
  FLAGS_SHIFT, GAPS_BASE, MAX_GAPS, MAX_QUADS, MAX_VIEWS, QUAD_VEC4S, QUADS_BASE, VIEW_SHIFT, VIEW_VEC4S, VIEWS_BASE,
} from './shaderTypes'
import { Blend, QuadFlags, Shape } from './shape'
import * as Texture from './texture'

/** Tunables. */
export const Tuning = {
  /** Quads per frame; extra quads are dropped (and counted in `droppedQuads`). */
  maxQuads: MAX_QUADS,
  /** Runs of quads (draw calls) per frame. */
  maxBatches: 256,
  /** Views per frame (MAX_VIEWS in shaderTypes.ts). */
  maxViews: MAX_VIEWS,
  /** Gap spans per frame across all views (MAX_GAPS in shaderTypes.ts). */
  maxGaps: MAX_GAPS,
  /** Glow layers per frame (behind + front). */
  maxGlowLayers: 2,
  /** Glow-layer resolution relative to the drawable. */
  glowScale: 0.5,
  /** The view height every view is drawn at, world units. */
  viewHeight: 1080,
} as const

/** How a view's textured quads are styled (parallax layers use it; the world and screen views use
 *  `PLAIN_STYLE`). See spec 2.3 and 11.2. */
export type ViewStyle = {
  /** 1 = full colour, 0 = grey (desaturates toward luma 0.299, 0.587, 0.114). */
  saturation: number
  /** Haze colour (rgb used, alpha ignored) and how strongly to pull toward it (0…1). */
  hazeColor: Color.Color
  hazeAmount: number
  /** Soft ramp from transparent at the quad's top edge to opaque this fraction of the height down
   *  (0 = none). */
  topFade: number
  /** World height of the image drawn through this view (scales the ragged-edge noise). */
  imageHeight: number
  /** Width of the ragged band at each gap edge and how far ground runs into the gap, world units. */
  raggedWidth: number
  raggedOverhang: number
}

/** No styling at all. */
export const PLAIN_STYLE: Readonly<ViewStyle> = Object.freeze({
  saturation: 1, hazeColor: Color.WHITE, hazeAmount: 0, topFade: 0, imageHeight: 1080, raggedWidth: 120, raggedOverhang: 60,
})

/** A painted picture drawn instead of a procedural shape wherever that shape is asked for (the
 *  touch pad's icons, the heart particles): `u0…v1` of `texture`, `w` × `h` times the shape's quad.
 *  Only the alpha of the shape's colour is kept: the picture has its own colours. */
export type Skin = { texture: Texture.Texture; u0: number; v0: number; u1: number; v1: number; w: number; h: number }

/** The quad renderer's state. Called `r` everywhere. */
export type Quads = {
  // Game code writes `clearColor` and `glowLayersEnabled`; the frame driver writes `renderScale`;
  // tests may zero `quadCount`. Everything else is read-only outside this module (written through
  // `Mutable`).
  /** Background colour the main pass clears to (opaque). Assign a constant Color. */
  clearColor: Color.Color
  /** Set false to draw glow-layer quads inline at full resolution instead (a fallback, and handy
   *  for comparing the two). */
  glowLayersEnabled: boolean
  /** Fraction of the CSS × device-pixel size the canvas is backed by (`core/renderScale.ts` decides;
   *  the frame driver copies it here). Read at `beginFrame`. */
  renderScale: number
  /** The drawable's size in pixels (iOS `drawableSize`). Kept current at `beginFrame` from the
   *  canvas; headless, `setDrawableSize`. */
  readonly drawableWidth: number
  readonly drawableHeight: number
  /** The current view's size, world units (width follows the aspect; height is 1080). */
  readonly viewWidth: number
  readonly viewHeight: number

  // Stats (last frame, after `endFrame`).
  /** Quads submitted (the glow composites included). Reset by `beginFrame`; the one stat left
   *  writable, because tests zero it to count what a single draw call adds. */
  quadCount: number
  /** Draw calls, all passes together. */
  readonly drawCount: number
  /** Of those, draw calls inside glow-layer passes. */
  readonly glowDrawCount: number
  /** Glow layers rendered. */
  readonly glowLayerCount: number
  /** Screen area the glow-layer composites covered, in screens (1 = one full-screen blend). */
  readonly glowCompositeArea: number
  /** Quads dropped for lack of room (should stay 0). */
  readonly droppedQuads: number
  /** Textured quads lost because all 256 batches were used (should stay 0). */
  readonly lostQuads: number
  /** Views used. */
  readonly viewCount: number
  /** CPU time from `beginFrame` to the end of `endFrame` (building + submitting), milliseconds. */
  readonly cpuMilliseconds: number

  /** The renderer (null headless). */
  readonly renderer: WebGPURenderer | null
  /** The three.js half (null headless). */
  readonly passes: QuadPasses.Passes | null

  // Internals below: written only by this module and quadPasses.ts.
  /** The frame's views, gaps and quads exactly as the GPU reads them (shaderTypes.ts). */
  readonly data: Float32Array
  /** Batches: which pass (0 = main, 1 / 2 = glow layer 0 / 1), first quad, quad count, texture
   *  (null = only shapes so far: the first textured quad claims it). */
  readonly batchTarget: Int32Array
  readonly batchStart: Int32Array
  readonly batchCount: Int32Array
  readonly batchTexture: (Texture.Texture | null)[]
  readonly batchesUsed: number
  /** The batch quads currently go to, and its pass. */
  readonly open: number
  readonly target: number
  /** Painted pictures standing in for shapes, by shape value (`setSkin`). */
  readonly skins: (Skin | null)[]
  readonly viewCentreX: number
  readonly viewCentreY: number
  readonly currentView: number
  /** The current view has a non-plain style: its quads carry `QuadFlags.styled`. */
  readonly viewStyled: boolean
  /** The current view's world-to-clip scale (2 / width, −2 / height). */
  readonly viewScaleX: number
  readonly viewScaleY: number
  readonly gapCount: number
  /** The glow layers' textures (render targets; headless: stand-ins with no GPU texture). */
  readonly glowTextures: Texture.Texture[]
  readonly glowWidth: number
  readonly glowHeight: number
  readonly glowLayersUsed: number
  readonly glowQuadsInLayer: number
  /** Clip-space bounds of what the open glow layer has drawn (its composite covers only these). */
  readonly glowMinX: number
  readonly glowMinY: number
  readonly glowMaxX: number
  readonly glowMaxY: number
  readonly frameBegan: number
  readonly warnedDrop: boolean
  readonly warnedViews: boolean
  readonly warnedBatches: boolean
}

/** The fields this module (and quadPasses.ts, through `beginFrame`) writes. */
type Mutable = { -readonly [K in keyof Quads]: Quads[K] }

/** Made once. With no renderer it is headless: quads are built, batched and counted but nothing is
 *  drawn. The renderer must come from `MetalContext.create` (initialised, set up for
 *  gamma-space premultiplied drawing). */
export function create(renderer: WebGPURenderer | null = null): Quads {
  const data = new Float32Array((QUADS_BASE + MAX_QUADS * QUAD_VEC4S) * 4)
  const passes = renderer === null ? null : QuadPasses.create(renderer, data, Tuning.maxGlowLayers)
  const glowTextures = passes !== null ? passes.glowTextures : headlessGlowTextures()
  return {
    clearColor: Color.rgb(30, 148, 251), glowLayersEnabled: true, renderScale: 1,
    drawableWidth: 2732, drawableHeight: 2048, viewWidth: 1440, viewHeight: 1080,
    quadCount: 0, drawCount: 0, glowDrawCount: 0, glowLayerCount: 0, glowCompositeArea: 0, droppedQuads: 0, lostQuads: 0,
    viewCount: 0, cpuMilliseconds: 0,
    renderer, passes, data,
    batchTarget: new Int32Array(Tuning.maxBatches), batchStart: new Int32Array(Tuning.maxBatches),
    batchCount: new Int32Array(Tuning.maxBatches), batchTexture: new Array<Texture.Texture | null>(Tuning.maxBatches).fill(null),
    batchesUsed: 0, open: 0, target: 0,
    skins: new Array<Skin | null>(256).fill(null),
    viewCentreX: 0, viewCentreY: 0, currentView: 0, viewStyled: false, viewScaleX: 2 / 1440, viewScaleY: -2 / 1080,
    gapCount: 0,
    glowTextures, glowWidth: 0, glowHeight: 0, glowLayersUsed: 0, glowQuadsInLayer: 0,
    glowMinX: Infinity, glowMinY: Infinity, glowMaxX: -Infinity, glowMaxY: -Infinity,
    frameBegan: 0, warnedDrop: false, warnedViews: false, warnedBatches: false,
  }
}

/** Stand-ins for the glow layers' render targets (headless: they only need an identity). */
function headlessGlowTextures(): Texture.Texture[] {
  const textures: Texture.Texture[] = []
  for (let i = 0; i < Tuning.maxGlowLayers; i++) textures.push(Texture.create(null, `Glow layer ${i}`, 1, 1))
  return textures
}

// MARK: - Frame

/** Starts a frame: resizes the canvas if its size or the render scale changed, resets the quad
 *  list and selects the screen view. Call once per displayed frame, before any drawing. */
export function beginFrame(quads: Quads): void {
  const r: Mutable = quads
  if (r.passes !== null) {
    QuadPasses.fitCanvas(r.passes, r.renderScale)
    r.drawableWidth = r.passes.renderer.domElement.width
    r.drawableHeight = r.passes.renderer.domElement.height
  }
  r.frameBegan = performance.now()
  // Last frame's batch textures: forget them, so a disposed texture is not kept reachable.
  for (let b = 0; b < r.batchesUsed; b++) r.batchTexture[b] = null
  r.quadCount = 0
  r.droppedQuads = 0
  r.lostQuads = 0
  r.viewCount = 0
  r.gapCount = 0
  r.glowLayersUsed = 0
  r.glowCompositeArea = 0
  r.target = 0
  r.batchesUsed = 0
  openBatch(r, 0)
  const aspect = r.drawableHeight > 0 ? r.drawableWidth / r.drawableHeight : 4 / 3
  setView(r, 0, 0, Tuning.viewHeight * aspect, Tuning.viewHeight)
  ensureGlowTextures(r)
}

/** The drawable's size in pixels for a headless `Quads` (tests); with a renderer `beginFrame`
 *  takes it from the canvas. */
export function setDrawableSize(r: Quads, width: number, height: number): void {
  const m: Mutable = r
  m.drawableWidth = width
  m.drawableHeight = height
}

/** The width of a 1080-tall view at the drawable's aspect ratio (world units). */
export function screenWidth(r: Quads): number {
  return r.drawableHeight > 0 ? Tuning.viewHeight * (r.drawableWidth / r.drawableHeight) : 1440
}

/** Draws the frame: the glow-layer passes first (if any were used), then the main pass to the
 *  canvas (headless: only the stats). A glow layer left open is closed first. Call once per
 *  `beginFrame`. */
export function endFrame(quads: Quads): void {
  const r: Mutable = quads
  if (r.target !== 0) endGlowLayer(r)
  r.drawCount = 0
  r.glowDrawCount = 0
  r.glowLayerCount = 0
  for (let layer = 0; layer < r.glowLayersUsed; layer++) {
    const n = drawsFor(r, layer + 1)
    r.glowDrawCount += n
    r.drawCount += n
    r.glowLayerCount += 1
  }
  r.drawCount += drawsFor(r, 0)
  if (r.passes !== null) QuadPasses.submit(r.passes, r)
  r.cpuMilliseconds = performance.now() - r.frameBegan
}

/** Draw calls one pass makes: its batches that hold quads. */
function drawsFor(r: Mutable, target: number): number {
  let draws = 0
  for (let b = 0; b < r.batchesUsed; b++) {
    if (r.batchTarget[b] === target && r.batchCount[b]! > 0) draws += 1
  }
  return draws
}

// MARK: - Views

/** Draws what follows through a camera centred on (x, y) showing `width` × `height` world units
 *  (x right, y down). The screen-space view is `setView(r, 0, 0, screenWidth(r), 1080)`. */
export function setView(r: Quads, x: number, y: number, width: number, height: number): void {
  setViewInternal(r, x, y, width, height, PLAIN_STYLE, null, 0)
}

/** Re-selects a camera view (handy after drawing the parallax background). */
export function setViewCamera(r: Quads, view: CameraView): void {
  setView(r, view.x, view.y, view.width, view.height)
}

/** A view whose textured quads get `style` (saturation, haze, top fade). */
export function setViewStyle(r: Quads, x: number, y: number, width: number, height: number, style: ViewStyle): void {
  setViewInternal(r, x, y, width, height, style, null, 0)
}

/** A styled view whose textured quads also have the first `gapCount` world spans of `gaps` cut out
 *  with ragged, hedge-like edges (the ground layer). At most 16 gaps per frame across all views. */
export function setViewGaps(
  r: Quads, x: number, y: number, width: number, height: number, style: ViewStyle, gaps: Span[], gapCount: number,
): void {
  setViewInternal(r, x, y, width, height, style, gaps, gapCount)
}

function setViewInternal(
  r: Mutable, x: number, y: number, width: number, height: number, style: ViewStyle, gaps: Span[] | null, gapCount: number,
): void {
  if (r.viewCount >= Tuning.maxViews) {
    warnViewsOnce(r)
    return
  }
  const index = r.viewCount
  r.viewCount += 1
  const start = r.gapCount
  const count = writeGaps(r, x, gaps, gapCount)
  const d = r.data
  const o = (VIEWS_BASE + index * VIEW_VEC4S) * 4
  d[o] = 2 / width
  d[o + 1] = -2 / height
  d[o + 2] = style.imageHeight
  d[o + 3] = style.topFade
  d[o + 4] = style.hazeColor.r
  d[o + 5] = style.hazeColor.g
  d[o + 6] = style.hazeColor.b
  d[o + 7] = style.hazeAmount
  d[o + 8] = style.saturation
  d[o + 9] = count > 0 ? start : 0
  d[o + 10] = count
  d[o + 11] = style.raggedWidth
  d[o + 12] = style.raggedOverhang
  r.currentView = index
  r.viewStyled = style.topFade > 0 || count > 0 || style.saturation !== 1 || style.hazeAmount > 0
  r.viewScaleX = 2 / width
  r.viewScaleY = -2 / height
  r.viewCentreX = x
  r.viewCentreY = y
  r.viewWidth = width
  r.viewHeight = height
}

/** Appends the view's gaps (relative to its centre x) while room lasts; returns how many. */
function writeGaps(r: Mutable, x: number, gaps: Span[] | null, gapCount: number): number {
  if (gaps === null) return 0
  let count = 0
  for (let i = 0; i < gapCount && r.gapCount < Tuning.maxGaps; i++) {
    const g = gaps[i]!
    // The seed comes from the gap's own position, so its ragged edges never change as gaps scroll
    // in and out of the list.
    const seed = roundHalfAway(g.left / 7) % 113
    const o = (GAPS_BASE + r.gapCount) * 4
    r.data[o] = g.left - x
    r.data[o + 1] = g.right - x
    r.data[o + 2] = seed
    r.data[o + 3] = 0
    r.gapCount += 1
    count += 1
  }
  return count
}

function warnViewsOnce(r: Mutable): void {
  if (r.warnedViews) return
  r.warnedViews = true
  console.log(`QuadRenderer: more than ${Tuning.maxViews} views in one frame; reusing the last one.`)
}

// MARK: - Glow layer

/**
 * Everything drawn until `endGlowLayer` goes into a half-resolution off-screen layer, which is then
 * laid over the frame with one quad at the point `endGlowLayer` was called. Use it for big soft
 * things (tints, blooms, god rays, aurora, spotlights, pulses): they look the same at half
 * resolution and cost a quarter of the fill. At most two per frame; a third (or with
 * `glowLayersEnabled` off) just draws inline.
 */
export function beginGlowLayer(quads: Quads): void {
  const r: Mutable = quads
  if (!r.glowLayersEnabled || r.target !== 0 || r.glowLayersUsed >= Tuning.maxGlowLayers) return
  r.target = r.glowLayersUsed + 1
  r.glowQuadsInLayer = 0
  r.glowMinX = Infinity
  r.glowMinY = Infinity
  r.glowMaxX = -Infinity
  r.glowMaxY = -Infinity
  openBatch(r, r.target)
}

/**
 * Ends the glow layer begun by `beginGlowLayer` and queues its composite here. The composite covers
 * only the screen rectangle the layer's quads reach (the sentence's dusk cloud is a band across the
 * top, not the whole screen), so the full-resolution blend costs only what it shows.
 */
export function endGlowLayer(quads: Quads): void {
  const r: Mutable = quads
  if (r.target === 0) return
  const layer = r.target - 1
  r.target = 0
  r.glowLayersUsed += 1
  // The layer's quads sit between in the buffer, so the main pass needs a new run.
  openBatch(r, 0)
  // Two glow-layer pixels of margin, so the linear filter's edge is inside the rectangle.
  const padX = 4 / Math.max(r.glowWidth, 1)
  const padY = 4 / Math.max(r.glowHeight, 1)
  const loX = Math.max(r.glowMinX - padX, -1)
  const loY = Math.max(r.glowMinY - padY, -1)
  const hiX = Math.min(r.glowMaxX + padX, 1)
  const hiY = Math.min(r.glowMaxY + padY, 1)
  if (r.glowQuadsInLayer === 0 || hiX <= loX || hiY <= loY || !textureFor(r, r.glowTextures[layer]!)) {
    r.glowLayersUsed -= 1 // nothing drawn on screen: skip its pass and reuse its texture
    return
  }
  const sizeX = hiX - loX
  const sizeY = hiY - loY
  r.glowCompositeArea += (sizeX * sizeY) / 4
  // Round the size up a hair so the rectangle never shrinks below the bounds.
  write(r, Shape.texture, QuadFlags.fullScreen, (loX + hiX) / 2, (loY + hiY) / 2, sizeX * 1.002, sizeY * 1.002,
    0, 0, 0, 0, 0, 1, 1, Color.WHITE, 1, Blend.alpha)
}

/** True when `beginGlowLayer` will really render off-screen. */
export function isGlowLayerAvailable(r: Quads): boolean {
  return r.glowLayersEnabled
}

function ensureGlowTextures(r: Mutable): void {
  const w = Math.max(1, Math.ceil(r.drawableWidth * Tuning.glowScale))
  const h = Math.max(1, Math.ceil(r.drawableHeight * Tuning.glowScale))
  if (w === r.glowWidth && h === r.glowHeight) return
  r.glowWidth = w
  r.glowHeight = h
  if (r.passes !== null) QuadPasses.sizeGlowTargets(r.passes, w, h)
}

// MARK: - Skins

/** Paints `shape` with `skin` from now on (null: the shader's own look again). */
export function setSkin(r: Quads, shape: Shape, skin: Skin | null): void {
  r.skins[shape] = skin
}

// MARK: - Drawing

/** A procedural shape centred at (x, y), `w` × `h` world units, rotated clockwise by `rotation`.
 *  `color` is straight (× `alpha`); `blend` picks alpha or additive; `param` is the shape's k (see
 *  `Shape`). A shape with a skin (`setSkin`) draws its picture instead. */
export function shape(
  r: Quads, shape: Shape, x: number, y: number, w: number, h: number, color: Color.Color, alpha = 1,
  blend: Blend = Blend.alpha, param = 0, rotation = 0,
): void {
  const skin = r.skins[shape]
  if (skin) {
    image(r, skin.texture, x, y, w * skin.w, h * skin.h, skin.u0, skin.v0, skin.u1, skin.v1, Color.WHITE, color.a * alpha,
      Blend.alpha, rotation)
    return
  }
  if (shape === Shape.island) {
    write(r, shape, 0, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, 0, 0,
      Math.abs(w) / Math.max(Math.abs(h), 0.0001), roundHalfAway(param), 0, 0, color, alpha, blend)
    return
  }
  if (shape === Shape.orb) {
    // The core: the colour 30 % toward white at the colour's alpha, premultiplied.
    const a = color.a * alpha
    write(r, shape, 0, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, 0, 0.2,
      (color.r + (1 - color.r) * 0.3) * a, (color.g + (1 - color.g) * 0.3) * a, (color.b + (1 - color.b) * 0.3) * a,
      param > 0 ? param : 0.4, color, alpha, blend)
    return
  }
  write(r, shape, 0, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, 0, param, 0, 0, 0, 0, color, alpha, blend)
}

/**
 * One complete glowing orb in a single quad (the reading game's letter orbs).
 * `size`: the halo's diameter. `halo`: halo colour (× `haloAlpha`), alpha-blended so it reads on
 * bright sky. `core`: core colour (× `coreAlpha`), additive so it burns bright. `coreRatio`: core
 * diameter as a fraction of the halo's. `falloff`: halo falloff k as in `glow`.
 */
export function orb(
  r: Quads, x: number, y: number, size: number, halo: Color.Color, haloAlpha: number, core: Color.Color,
  coreAlpha: number, coreRatio = 0.4, falloff = 0.2, haloBlend: Blend = Blend.alpha,
): void {
  const a = core.a * coreAlpha
  write(r, Shape.orb, 0, x - r.viewCentreX, y - r.viewCentreY, size, size, 0, 0, falloff,
    core.r * a, core.g * a, core.b * a, coreRatio, halo, haloAlpha, haloBlend)
}

/** One frame of a sprite sheet, anchored at its pivot on (x, y) (the feet, usually), drawn `scale`
 *  world units per sheet pixel. `flipX` mirrors it around the pivot (art faces right). */
export function sprite(
  r: Quads, sheet: SpriteSheet.SpriteSheet, frame: number, x: number, y: number, scale = 1, flipX = false,
  color: Color.Color = Color.WHITE, alpha = 1, blend: Blend = Blend.alpha, rotation = 0, skew = 0, flash = 0,
): void {
  spriteScaled(r, sheet, frame, x, y, flipX ? -scale : scale, scale, color, alpha, blend, rotation, skew, flash, 0)
}

/** The general sprite call: independent x and y scale (negative `sx` mirrors around the pivot),
 *  horizontal `skew` (each point moves right by its y offset × skew), `flash` toward white 0…1, and
 *  its colours turned `hue` of the way round the colour wheel on the GPU (0: as painted; a hue turn
 *  has no flash, so draw a flashing copy over it instead). */
export function spriteScaled(
  r: Quads, sheet: SpriteSheet.SpriteSheet, frame: number, x: number, y: number, sx: number, sy: number,
  color: Color.Color = Color.WHITE, alpha = 1, blend: Blend = Blend.alpha, rotation = 0, skew = 0, flash = 0, hue = 0,
): void {
  if (frame < 0 || frame >= sheet.frames.length) return
  const f = sheet.frames[frame]!
  const w = sheet.cellW * sx
  const h = sheet.cellH * sy
  // Offset from the pivot to the quad centre, sheared and rotated like the quad itself.
  let ox = (0.5 - sheet.pivotFractionX) * w
  let oy = (0.5 - sheet.pivotFractionY) * h
  ox += oy * skew
  if (rotation !== 0) {
    const s = Math.sin(rotation)
    const c = Math.cos(rotation)
    const rx = ox * c - oy * s
    oy = ox * s + oy * c
    ox = rx
  }
  if (!textureFor(r, sheet.texture)) return
  const t = sheet.texture
  write(r, Shape.texture, hue !== 0 ? QuadFlags.hue : 0, x + ox - r.viewCentreX, y + oy - r.viewCentreY, w, h, rotation,
    skew, hue !== 0 ? fract(hue) : flash, f.u0 * t.uMax, f.v0 * t.vMax, f.u1 * t.uMax, f.v1 * t.vMax, color, alpha, blend)
}

/** A textured quad centred at (x, y), `w` × `h` world units, showing (u0, v0)–(u1, v1) of
 *  `texture` (0…1 of the original image, as everywhere: `Quads` scales them to the file). `wrapU` lets u run past 0…1 on a texture loaded with `Texture.loadRepeatingU`
 *  (looping strips); asking it of a clamped texture is an Error. */
export function image(
  r: Quads, texture: Texture.Texture, x: number, y: number, w: number, h: number, u0 = 0, v0 = 0, u1 = 1, v1 = 1,
  color: Color.Color = Color.WHITE, alpha = 1, blend: Blend = Blend.alpha, rotation = 0, flash = 0, wrapU = false,
): void {
  if (wrapU && !texture.repeatU) throwNotRepeating(texture)
  if (!textureFor(r, texture)) return
  write(r, Shape.texture, 0, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, 0, flash,
    u0 * texture.uMax, v0 * texture.vMax, u1 * texture.uMax, v1 * texture.vMax, color, alpha, blend)
}

/** A textured quad like `image`, painted `paint`'s colour keeping its light and shade: texels
 *  `lightness` light become the colour itself. `paint`'s alpha (× `alpha`) fades it. */
export function imagePaint(
  r: Quads, texture: Texture.Texture, x: number, y: number, w: number, h: number, u0: number, v0: number, u1: number,
  v1: number, paint: Color.Color, alpha: number, lightness: number, rotation = 0,
): void {
  if (!textureFor(r, texture)) return
  write(r, Shape.texture, QuadFlags.paint, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, 0, lightness,
    u0 * texture.uMax, v0 * texture.vMax, u1 * texture.uMax, v1 * texture.vMax, paint, alpha, Blend.alpha)
}

/** The raw call: a fully specified quad. `x, y` is its centre in the current view; `u0…v1` is the
 *  texture rectangle (or a shape's extra floats); `texture` is required for `Shape.texture` and
 *  ignored otherwise. */
export function quad(
  r: Quads, shape: Shape, x: number, y: number, w: number, h: number, rotation: number, skew: number, u0: number,
  v0: number, u1: number, v1: number, color: Color.Color, alpha = 1, blend: Blend = Blend.alpha, param = 0,
  texture: Texture.Texture | null = null, wrapU = false,
): void {
  if (shape === Shape.texture) {
    if (texture === null) return
    if (wrapU && !texture.repeatU) throwNotRepeating(texture)
    if (!textureFor(r, texture)) return
    write(r, shape, 0, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, skew, param,
      u0 * texture.uMax, v0 * texture.vMax, u1 * texture.uMax, v1 * texture.vMax, color, alpha, blend)
    return
  }
  write(r, shape, 0, x - r.viewCentreX, y - r.viewCentreY, w, h, rotation, skew, param, u0, v0, u1, v1, color, alpha, blend)
}

function throwNotRepeating(texture: Texture.Texture): never {
  throw new Error(`wrapU needs a texture loaded with Texture.loadRepeatingU: ${texture.name}`)
}

// MARK: - Internals

/** Appends one quad: `cx, cy` relative to the view centre, the colour premultiplied (× `alpha`;
 *  additive writes alpha 0). Drops it (and counts it) when the frame is full. */
function write(
  r: Mutable, shape: number, flags: number, cx: number, cy: number, w: number, h: number, rotation: number, skew: number,
  param: number, u0: number, v0: number, u1: number, v1: number, color: Color.Color, alpha: number, blend: Blend,
): void {
  if (r.quadCount >= Tuning.maxQuads) {
    dropQuad(r)
    return
  }
  const a = color.a * alpha
  const d = r.data
  const o = (QUADS_BASE + r.quadCount * QUAD_VEC4S) * 4
  d[o] = u0
  d[o + 1] = v0
  d[o + 2] = u1
  d[o + 3] = v1
  d[o + 4] = cx
  d[o + 5] = cy
  d[o + 6] = w
  d[o + 7] = h
  d[o + 8] = color.r * a
  d[o + 9] = color.g * a
  d[o + 10] = color.b * a
  d[o + 11] = blend === Blend.additive ? 0 : a
  d[o + 12] = rotation
  d[o + 13] = skew
  d[o + 14] = param
  d[o + 15] = shape + (r.currentView << VIEW_SHIFT) + ((r.viewStyled ? flags | QuadFlags.styled : flags) << FLAGS_SHIFT)
  r.quadCount += 1
  r.batchCount[r.open]! += 1
  if (r.target !== 0) growGlowBounds(r, cx, cy, w, h, rotation, skew)
}

function dropQuad(r: Mutable): void {
  r.droppedQuads += 1
  if (r.warnedDrop) return
  r.warnedDrop = true
  console.log(`QuadRenderer: more than ${Tuning.maxQuads} quads in one frame; dropping the rest.`)
}

/** Grows the open glow layer's clip-space bounds by the quad's rotated (and skewed) bounding box. */
function growGlowBounds(r: Mutable, cx: number, cy: number, w: number, h: number, rotation: number, skew: number): void {
  r.glowQuadsInLayer += 1
  const halfX = 0.5 * Math.abs(w)
  const halfY = 0.5 * Math.abs(h)
  const hx = halfX + Math.abs(skew) * halfY
  let extX = hx
  let extY = halfY
  if (rotation !== 0) {
    const c = Math.abs(Math.cos(rotation))
    const s = Math.abs(Math.sin(rotation))
    extX = hx * c + halfY * s
    extY = hx * s + halfY * c
  }
  const x = cx * r.viewScaleX
  const y = cy * r.viewScaleY
  const ex = extX * Math.abs(r.viewScaleX)
  const ey = extY * Math.abs(r.viewScaleY)
  r.glowMinX = Math.min(r.glowMinX, x - ex)
  r.glowMinY = Math.min(r.glowMinY, y - ey)
  r.glowMaxX = Math.max(r.glowMaxX, x + ex)
  r.glowMaxY = Math.max(r.glowMaxY, y + ey)
}

/** Makes `texture` the open batch's texture: kept if it already is, claimed if the batch has none
 *  yet (shapes only), otherwise a new batch starts. False when out of batches (the quad is lost
 *  and counted in `lostQuads`). */
function textureFor(r: Mutable, texture: Texture.Texture): boolean {
  if (texture.disposed) throw new Error(`Drawing a disposed texture: ${texture.name}`)
  const current = r.batchTexture[r.open]
  if (current === texture) return true
  if (current === null) {
    r.batchTexture[r.open] = texture
    return true
  }
  if (!openBatch(r, r.target)) {
    loseQuad(r)
    return false
  }
  r.batchTexture[r.open] = texture
  return true
}

/** A textured quad with no batch left for its texture: counted, warned about once. */
function loseQuad(r: Mutable): void {
  r.lostQuads += 1
  if (r.warnedBatches) return
  r.warnedBatches = true
  console.log(`QuadRenderer: more than ${Tuning.maxBatches} batches in one frame; textured quads are lost.`)
}

/** Starts a new batch (no texture yet) at the end of the quad list. False when out of batches. */
function openBatch(r: Mutable, target: number): boolean {
  if (r.batchesUsed >= Tuning.maxBatches) return false
  const b = r.batchesUsed
  r.batchTarget[b] = target
  r.batchStart[b] = r.quadCount
  r.batchCount[b] = 0
  r.batchTexture[b] = null
  r.batchesUsed += 1
  r.open = b
  return true
}

/** Swift's `rounded()`: half away from zero. */
function roundHalfAway(x: number): number {
  return x < 0 ? -Math.round(-x) : Math.round(x)
}
