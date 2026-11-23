// Port of FairyWings/Game/Clouds/CloudsArt.swift
// SKELETON: signatures only
// The file's other types are their own modules: `SkyFrame` (skyFrame.ts), `SkyAtlas`
// (skyAtlas.ts). Its extensions live here: `QuadRenderer.skyFrame` / `.atlasPart` and
// `SpriteSheet.framePair`.
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import { notPorted } from '../notPorted'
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
  _r: Quads.Quads, _texture: Texture.Texture, _f: SkyFrame.SkyFrame, _x: number, _y: number, _scale: number,
  _color: Color.Color = Color.WHITE, _alpha = 1, _fromRow = 0, _rotation = 0, _flash = 0,
): void {
  return notPorted('CloudsArt.skyFrame')
}

/**
 * Draws an atlas frame with its anchor at (x, y), sized so its visible subject (`span`) is
 * `width` world units across and `height` tall (null: in proportion), turned `rotation` about the
 * anchor (radians, clockwise), `flash` toward white; with a `paint` (faded by `paintAlpha` and by
 * `color`'s alpha × `alpha`) the picture is painted that colour at `lightness` instead
 * (`Quads.imagePaint`). Swift's `QuadRenderer.atlasPart`. Frame path.
 */
export function atlasPart(
  _r: Quads.Quads, _texture: Texture.Texture, _f: SkyFrame.SkyFrame, _x: number, _y: number, _width: number,
  _height: number | null = null, _rotation = 0, _color: Color.Color = Color.WHITE, _alpha = 1, _flash = 0,
  _paint: Color.Color | null = null, _paintAlpha = 1, _lightness = 0.8,
): void {
  return notPorted('CloudsArt.atlasPart')
}

/** Swift's `(Int, Int)` from `framePair`: frames `<name>-1` and `<name>-2`. */
export type FramePair = { first: number; second: number }

/**
 * Frames `<name>-1` and `<name>-2` of `sheet` (the second falls back to the first), or null
 * without the first (art not delivered yet). Swift's `SpriteSheet.framePair`. Load time.
 */
export function framePair(_sheet: SpriteSheet.SpriteSheet, _name: string): FramePair | null {
  return notPorted('CloudsArt.framePair')
}
