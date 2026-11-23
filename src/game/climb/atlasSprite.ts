// Port of FairyWings/Game/Climb/AtlasPerchPainter.swift (AtlasSprite)
// SKELETON: signatures only
import type * as Texture from '../../engine/render/texture'
import type * as PerchAtlasFile from './perchAtlasFile'
import { notPorted } from '../notPorted'

/** A texture rectangle: Swift's `SIMD4<Float>` uv (`x, y, z, w` → `u0, v0, u1, v1`). */
export type UvRect = { u0: number; v0: number; u1: number; v1: number }

/** A zeroed rectangle for a caller's reusable `out`. Load time. */
export function makeUvRect(): UvRect {
  return notPorted('AtlasSprite.makeUvRect')
}

/**
 * One drawable frame of an atlas, worked out once at load: its texture, its UV rectangle and its
 * geometry in pixels.
 */
export type AtlasSprite = {
  /** The texture it's in. */
  readonly texture: Texture.Texture
  /** The frame's whole rectangle. */
  readonly uv: Readonly<UvRect>
  /** Pixel size. */
  readonly w: number
  readonly h: number
  /** The anchor, pixels inside the frame. */
  readonly ax: number
  readonly ay: number
  /** The walkable line, pixels inside the frame (perches only; for extras, the whole width). */
  readonly surfaceLeft: number
  readonly surfaceRight: number
}

/** The sprite for an atlas frame, or null if there is no frame or it is empty. Load time. */
export function create(_frame: PerchAtlasFile.Frame | null, _texture: Texture.Texture): AtlasSprite | null {
  return notPorted('AtlasSprite.create')
}

/** The walkable line's width, pixels (at least 1). */
export function surfaceWidth(_sprite: AtlasSprite): number {
  return notPorted('AtlasSprite.surfaceWidth')
}

/**
 * The UV rectangle of the pixel columns `from`…`to` (inside the frame) and rows `top`…`bottom`
 * (null: the frame's height), into `out`. Frame path. Swift `uv(columns:_:rows:_:)`; its defaults
 * (`top` 0, `bottom` nil) are spelt out because `out` comes last.
 */
export function uvColumns(
  _sprite: AtlasSprite,
  _from: number,
  _to: number,
  _top: number,
  _bottom: number | null,
  _out: UvRect,
): UvRect {
  return notPorted('AtlasSprite.uv')
}
