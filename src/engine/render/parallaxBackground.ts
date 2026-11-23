// Port of FairyWings/Engine/Render/ParallaxBackground.swift
// `ParallaxLayer` has computed properties, so it is its own module (`parallaxLayer.ts`).
import type { Span } from '../core/span'
import type { CameraView } from './camera'
import * as Color from './color'
import * as ParallaxLayer from './parallaxLayer'
import * as Quads from './quads'
import { Blend } from './shape'

/** Tunables. */
export const Tuning = {
  /** Camera rest height, world units (layer `top`s are measured at it). */
  restY: -335,
  /** The ragged edge at each gap: band width and how far the ground runs into the gap (spec 2.5). */
  raggedWidth: 120,
  raggedOverhang: 60,
  /** Gaps further than this outside the view aren't sent to the GPU, world units. */
  gapMargin: 200,
} as const

/**
 * Draws a stack of looping parallax layers back to front (spec 2.3): each layer is one textured quad
 * spanning the view, sampled with repeat in U so it tiles seamlessly (one copy drawn, never more),
 * anchored to the world so it never crawls. The ground layer has the level's gaps cut out in the
 * shader with ragged hedge-like edges.
 *
 * Each layer gets its own view: centre x = cameraX × factorX, centre y = restY + (cameraY − restY) ×
 * factorY. After drawing, the renderer is back on the plain camera view.
 */
export type ParallaxBackground = {
  layers: ParallaxLayer.ParallaxLayer[]
  /** The gaps near the view this frame (copies, so `holes` can change freely). */
  readonly visibleGaps: Span[]
  visibleCount: number
  /** Scratch: the style handed to the renderer (read immediately, so one record serves every layer). */
  readonly style: Quads.ViewStyle
}

export function create(layers: ParallaxLayer.ParallaxLayer[]): ParallaxBackground {
  const visibleGaps: Span[] = []
  for (let i = 0; i < Quads.Tuning.maxGaps; i++) visibleGaps.push({ left: 0, right: 0 })
  return { layers, visibleGaps, visibleCount: 0, style: { ...Quads.PLAIN_STYLE } }
}

/**
 * Draws every layer; `drawBeneath` runs between the last non-ground layer and the ground (in the
 * plain camera view), for what shows through the gaps (sky fade, far clouds). Pass a function made
 * once (a module-level function or one built at load): a closure written at the call site would be
 * a new object every frame.
 */
export function draw(
  bg: ParallaxBackground, r: Quads.Quads, camera: CameraView, holes: Span[], drawBeneath: (r: Quads.Quads) => void,
): void {
  for (let i = 0; i < bg.layers.length; i++) {
    if (!bg.layers[i]!.isGround) drawLayer(bg, r, bg.layers[i]!, camera, holes)
  }
  Quads.setViewCamera(r, camera)
  drawBeneath(r)
  for (let i = 0; i < bg.layers.length; i++) {
    if (bg.layers[i]!.isGround) drawLayer(bg, r, bg.layers[i]!, camera, holes)
  }
  Quads.setViewCamera(r, camera)
}

/** Only the layers behind the ground (sky, hills, forest). Leaves the renderer on `camera`. */
export function drawBack(bg: ParallaxBackground, r: Quads.Quads, camera: CameraView): void {
  for (let i = 0; i < bg.layers.length; i++) {
    if (!bg.layers[i]!.isGround) drawLayer(bg, r, bg.layers[i]!, camera, NO_HOLES)
  }
  Quads.setViewCamera(r, camera)
}

/** Only the ground layer(s), with `holes` cut out. Leaves the renderer on `camera`. */
export function drawGround(bg: ParallaxBackground, r: Quads.Quads, camera: CameraView, holes: Span[]): void {
  for (let i = 0; i < bg.layers.length; i++) {
    if (bg.layers[i]!.isGround) drawLayer(bg, r, bg.layers[i]!, camera, holes)
  }
  Quads.setViewCamera(r, camera)
}

const NO_HOLES: Span[] = []

function drawLayer(bg: ParallaxBackground, r: Quads.Quads, layer: ParallaxLayer.ParallaxLayer, camera: CameraView, holes: Span[]): void {
  const cx = camera.x * layer.factorX
  const cy = Tuning.restY + (camera.y - Tuning.restY) * layer.factorY
  const h = ParallaxLayer.height(layer)
  const style = bg.style
  style.saturation = layer.saturation
  style.hazeColor = layer.fogColor
  style.hazeAmount = layer.fogAmount
  style.topFade = layer.fadeTop > 0 ? layer.fadeTop / layer.texture.height : 0
  style.imageHeight = h
  style.raggedWidth = Tuning.raggedWidth
  style.raggedOverhang = Tuning.raggedOverhang

  const w = camera.width
  const x0 = cx - w / 2
  if (layer.isGround) {
    collectVisibleGaps(bg, holes, x0 - Tuning.gapMargin, x0 + w + Tuning.gapMargin)
    Quads.setViewGaps(r, cx, cy, w, camera.height, style, bg.visibleGaps, bg.visibleCount)
  } else {
    Quads.setViewStyle(r, cx, cy, w, camera.height, style)
  }
  // u is anchored to the world: tile every tileWidth units; the fractional part is taken in double
  // precision so the GPU's UVs stay small however far she travels.
  const tile = ParallaxLayer.tileWidth(layer)
  const u0 = x0 / tile - Math.floor(x0 / tile)
  const u1 = u0 + w / tile
  Quads.image(r, layer.texture, cx, layer.top + h / 2, w, h, u0, 0, u1, 1, Color.WHITE, 1, Blend.alpha, 0, 0, true)
}

/** Copies the holes overlapping lo…hi (at most the renderer's gap limit). */
function collectVisibleGaps(bg: ParallaxBackground, holes: Span[], lo: number, hi: number): void {
  bg.visibleCount = 0
  for (let i = 0; i < holes.length && bg.visibleCount < Quads.Tuning.maxGaps; i++) {
    const g = holes[i]!
    if (g.right <= lo || g.left >= hi) continue
    const copy = bg.visibleGaps[bg.visibleCount]!
    copy.left = g.left
    copy.right = g.right
    bg.visibleCount += 1
  }
}
