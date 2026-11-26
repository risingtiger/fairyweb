// Port of FairyWings/Game/Climb/AtlasPerchPainter.swift (AtlasSprite)
import type * as Texture from '../../engine/render/texture'
import type * as PerchAtlasFile from './perchAtlasFile'

/** A texture rectangle: Swift's `SIMD4<Float>` uv (`x, y, z, w` → `u0, v0, u1, v1`). */
export type UvRect = { u0: number; v0: number; u1: number; v1: number }

/** A zeroed rectangle for a caller's reusable `out`. Load time. */
export function makeUvRect(): UvRect {
  return { u0: 0, v0: 0, u1: 0, v1: 0 }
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
export function create(frame: PerchAtlasFile.Frame | null, texture: Texture.Texture): AtlasSprite | null {
  if (frame === null || !(frame.w > 0) || !(frame.h > 0)) return null
  const f = frame
  const tw = Math.max(1, texture.width)
  const th = Math.max(1, texture.height)
  return {
    texture,
    uv: { u0: f.x / tw, v0: f.y / th, u1: (f.x + f.w) / tw, v1: (f.y + f.h) / th },
    w: f.w,
    h: f.h,
    ax: f.anchor.length > 0 ? f.anchor[0] : f.w / 2,
    ay: f.anchor.length > 1 ? f.anchor[1] : f.h,
    surfaceLeft: f.surface?.left ?? 0,
    surfaceRight: f.surface?.right ?? f.w,
  }
}

/** The walkable line's width, pixels (at least 1). */
export function surfaceWidth(sprite: AtlasSprite): number {
  return Math.max(1, sprite.surfaceRight - sprite.surfaceLeft)
}

/**
 * The UV rectangle of the pixel columns `from`…`to` (inside the frame) and rows `top`…`bottom`
 * (null: the frame's height), into `out`. Frame path. Swift `uv(columns:_:rows:_:)`; its defaults
 * (`top` 0, `bottom` nil) are spelt out because `out` comes last.
 */
export function uvColumns(
  sprite: AtlasSprite,
  from: number,
  to: number,
  top: number,
  bottom: number | null,
  out: UvRect,
): UvRect {
  const uv = sprite.uv
  const du = (uv.u1 - uv.u0) / Math.max(1, sprite.w)
  const dv = (uv.v1 - uv.v0) / Math.max(1, sprite.h)
  out.u0 = uv.u0 + from * du
  out.v0 = uv.v0 + top * dv
  out.u1 = uv.u0 + to * du
  out.v1 = uv.v0 + (bottom ?? sprite.h) * dv
  return out
}
