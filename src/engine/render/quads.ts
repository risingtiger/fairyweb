// Port of FairyWings/Engine/Render/QuadRenderer.swift
// PROVISIONAL STUB of the shared contract (docs/ENGINE-API.md Part 1): the signatures are fixed,
// the bodies only count quads. The render package implements this file.
import type * as SpriteSheet from '../anim/spriteSheet'
import type { Span } from '../core/span'
import type { CameraView } from './camera'
import * as Color from './color'
import { Blend, type Shape } from './shape'
import type { Texture } from './texture'

/** A view whose textured quads get saturation, haze and a top fade (parallax layers). */
export type ViewStyle = {
  saturation: number
  hazeColor: Color.Color
  hazeAmount: number
  /** Fraction of the quad's height. */
  topFade: number
  imageHeight: number
  raggedWidth: number
  raggedOverhang: number
}

export const PLAIN_STYLE: ViewStyle = {
  saturation: 1, hazeColor: Color.WHITE, hazeAmount: 0, topFade: 0, imageHeight: 1080, raggedWidth: 120, raggedOverhang: 60,
}

/** A painted picture drawn wherever a shape is asked for: `uv` of `texture`, `w` × `h` times the shape's quad. */
export type Skin = { texture: Texture; u0: number; v0: number; u1: number; v1: number; w: number; h: number }

/** The quad renderer's state. Called `r` everywhere. */
export type Quads = {
  /** The main pass clears to it (opaque). Assign a constant Color. */
  clearColor: Color.Color
  /** Size of the current view, world units. */
  viewWidth: number
  viewHeight: number
  glowLayersEnabled: boolean
  // Stats (last frame).
  quadCount: number
  drawCount: number
  glowDrawCount: number
  glowLayerCount: number
  glowCompositeArea: number
  droppedQuads: number
  viewCount: number
}

/** Headless: builds quads and counts them without a GPU (tests). The render package adds the GPU half. */
export function create(): Quads {
  return {
    clearColor: Color.rgb(30, 148, 251), viewWidth: 1440, viewHeight: 1080, glowLayersEnabled: true,
    quadCount: 0, drawCount: 0, glowDrawCount: 0, glowLayerCount: 0, glowCompositeArea: 0, droppedQuads: 0, viewCount: 0,
  }
}

export function beginFrame(r: Quads): void {
  r.quadCount = 0
  r.viewCount = 0
}

export function endFrame(_r: Quads): void {}

/** Width of a 1080-tall view at the drawable's aspect. */
export function screenWidth(_r: Quads): number {
  return 1440
}

export function setView(r: Quads, _x: number, _y: number, width: number, height: number): void {
  r.viewWidth = width
  r.viewHeight = height
  r.viewCount += 1
}

export function setViewCamera(r: Quads, view: CameraView): void {
  setView(r, view.x, view.y, view.width, view.height)
}

export function setViewStyle(r: Quads, x: number, y: number, width: number, height: number, _style: ViewStyle): void {
  setView(r, x, y, width, height)
}

export function setViewGaps(
  r: Quads, x: number, y: number, width: number, height: number, _style: ViewStyle, _gaps: Span[], _gapCount: number,
): void {
  setView(r, x, y, width, height)
}

export function beginGlowLayer(_r: Quads): void {}

export function endGlowLayer(_r: Quads): void {}

export function isGlowLayerAvailable(r: Quads): boolean {
  return r.glowLayersEnabled
}

export function setSkin(_r: Quads, _shape: Shape, _skin: Skin | null): void {}

/** A procedural shape centred at (x, y), w × h world units, rotated clockwise by `rotation`. */
export function shape(
  r: Quads, _shape: Shape, _x: number, _y: number, _w: number, _h: number, _color: Color.Color, _alpha = 1,
  _blend: Blend = Blend.alpha, _param = 0, _rotation = 0,
): void {
  r.quadCount += 1
}

/** One complete glowing orb in a single quad: alpha-blended halo plus additive core. */
export function orb(
  r: Quads, _x: number, _y: number, _size: number, _halo: Color.Color, _haloAlpha: number, _core: Color.Color,
  _coreAlpha: number, _coreRatio = 0.4, _falloff = 0.2, _haloBlend: Blend = Blend.alpha,
): void {
  r.quadCount += 1
}

/** One sheet frame anchored at its pivot on (x, y), `scale` world units per sheet pixel. */
export function sprite(
  r: Quads, _sheet: SpriteSheet.SpriteSheet, _frame: number, _x: number, _y: number, _scale = 1, _flipX = false,
  _color: Color.Color = Color.WHITE, _alpha = 1, _blend: Blend = Blend.alpha, _rotation = 0, _skew = 0, _flash = 0,
): void {
  r.quadCount += 1
}

/** The general sprite call: independent scales (negative `sx` mirrors), skew, flash, hue turn. */
export function spriteScaled(
  r: Quads, _sheet: SpriteSheet.SpriteSheet, _frame: number, _x: number, _y: number, _sx: number, _sy: number,
  _color: Color.Color = Color.WHITE, _alpha = 1, _blend: Blend = Blend.alpha, _rotation = 0, _skew = 0, _flash = 0, _hue = 0,
): void {
  r.quadCount += 1
}

/** A textured quad centred at (x, y) showing the rectangle (u0, v0)–(u1, v1) of `texture`. */
export function image(
  r: Quads, _texture: Texture, _x: number, _y: number, _w: number, _h: number, _u0 = 0, _v0 = 0, _u1 = 1, _v1 = 1,
  _color: Color.Color = Color.WHITE, _alpha = 1, _blend: Blend = Blend.alpha, _rotation = 0, _flash = 0, _wrapU = false,
): void {
  r.quadCount += 1
}

/** Like `image`, painted `paint`'s colour keeping the texture's light and shade. */
export function imagePaint(
  r: Quads, _texture: Texture, _x: number, _y: number, _w: number, _h: number, _u0: number, _v0: number, _u1: number,
  _v1: number, _paint: Color.Color, _alpha: number, _lightness: number, _rotation = 0,
): void {
  r.quadCount += 1
}

/** The raw call: a fully specified quad. */
export function quad(
  r: Quads, _shape: Shape, _x: number, _y: number, _w: number, _h: number, _rotation: number, _skew: number, _u0: number,
  _v0: number, _u1: number, _v1: number, _color: Color.Color, _alpha = 1, _blend: Blend = Blend.alpha, _param = 0,
  _texture: Texture | null = null, _wrapU = false,
): void {
  r.quadCount += 1
}
