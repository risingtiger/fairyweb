// Port of FairyWings/Game/Clouds/CloudsArt.swift
// The file's other types are their own modules: `SkyFrame` (skyFrame.ts), `SkyAtlas`
// (skyAtlas.ts). Its extensions live here: `QuadRenderer.skyFrame` / `.atlasPart` and
// `SpriteSheet.framePair`.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { clamp } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import type * as SkyFrame from './skyFrame'

// Level 3's art (docs/level3/DESIGN.md §9): where each file lives and the names the story looks
// them up by. `scripts/assets/process_level3.py` makes every one of them from ChatGPT's delivery.

/**
 * The horizon, back to front (`scenes/clouds`), and its manifest (`clouds.json`: where each cut
 * sits in its 1536×1024 canvas).
 */
export const sceneFolder = 'scenes/clouds'
export const sky = 'sky'
export const castles = 'castles'
export const seas: readonly string[] = ['cloudsea-far', 'cloudsea-mid', 'cloudsea-near']
export const manifest = 'clouds'
/** Atlases (a JSON of frames with anchors, and its PNG), each in its own folder. */
export const perches = 'cloud-perches'
export const things = 'sky-things'
export const wingsOpen = 'wings-open'
/** Sheets (the engine's format). */
export const crystalBack = 'crystal-back'
export const pipBack = 'pip-back'
export const emerald = 'pip-wings-emerald'

/** `sprites/<name>`. (Ported: the level data calls it at load.) */
export function folder(name: string): string {
  return `sprites/${name}`
}

/**
 * Draws an atlas frame with its anchor at (x, y), `scale` units per atlas pixel, optionally cut
 * to rows `fromRow`… (atlas pixels from the frame's top: the front of a cloud redrawn over feet),
 * `flash` toward white (far-off haze). Swift's `QuadRenderer.skyFrame`. Frame path.
 */
export function skyFrame(
  r: Quads.Quads, texture: Texture.Texture, f: SkyFrame.SkyFrame, x: number, y: number, scale: number,
  color: Color.Color = Color.WHITE, alpha = 1, fromRow = 0, rotation = 0, flash = 0,
): void {
  const top = clamp(fromRow, 0, f.h)
  if (!(top < f.h)) return
  const w = f.w * scale
  const h = (f.h - top) * scale
  const cx = x + (f.w / 2 - f.anchor.x) * scale
  const cy = y + (top + (f.h - top) / 2 - f.anchor.y) * scale
  const v0 = f.v0 + ((f.v1 - f.v0) * top) / f.h
  Quads.image(r, texture, cx, cy, w, h, f.u0, v0, f.u1, f.v1, color, alpha, Blend.alpha, rotation, flash)
}

/**
 * Draws an atlas frame with its anchor at (x, y), sized so its visible subject (`span`) is
 * `width` world units across and `height` tall (null: in proportion), turned `rotation` about the
 * anchor (radians, clockwise), `flash` toward white; with a `paint` (faded by `paintAlpha` and by
 * `color`'s alpha × `alpha`) the picture is painted that colour at `lightness` instead
 * (`Quads.imagePaint`). Swift's `QuadRenderer.atlasPart`. Frame path.
 */
export function atlasPart(
  r: Quads.Quads, texture: Texture.Texture, f: SkyFrame.SkyFrame, x: number, y: number, width: number,
  height: number | null = null, rotation = 0, color: Color.Color = Color.WHITE, alpha = 1, flash = 0,
  paint: Color.Color | null = null, paintAlpha = 1, lightness = 0.8,
): void {
  const sx = width / f.span.x
  const sy = height !== null ? height / f.span.y : sx
  const ox = (f.w / 2 - f.anchor.x) * sx
  const oy = (f.h / 2 - f.anchor.y) * sy
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  const cx = x + ox * c - oy * s
  const cy = y + ox * s + oy * c
  if (paint !== null) {
    // Swift's `paint.withAlpha(paint.a * color.a)`, with the web's alphas folded in.
    Quads.imagePaint(r, texture, cx, cy, f.w * sx, f.h * sy, f.u0, f.v0, f.u1, f.v1, paint,
      paintAlpha * color.a * alpha, lightness, rotation)
    return
  }
  Quads.image(r, texture, cx, cy, f.w * sx, f.h * sy, f.u0, f.v0, f.u1, f.v1, color, alpha, Blend.alpha, rotation, flash)
}

/** Swift's `(Int, Int)` from `framePair`: frames `<name>-1` and `<name>-2`. */
export type FramePair = { first: number; second: number }

/**
 * Frames `<name>-1` and `<name>-2` of `sheet` (the second falls back to the first), or null
 * without the first (art not delivered yet). Swift's `SpriteSheet.framePair`. Load time.
 */
export function framePair(sheet: SpriteSheet.SpriteSheet, name: string): FramePair | null {
  const a = SpriteSheet.frame(sheet, `${name}-1`)
  if (a === null) return null
  return { first: a, second: SpriteSheet.frame(sheet, `${name}-2`) ?? a }
}
