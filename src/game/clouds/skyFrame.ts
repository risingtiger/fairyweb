// Port of FairyWings/Game/Clouds/CloudsArt.swift (SkyFrame)
import type { Vec2 } from '../../engine/core/math'

/**
 * One frame of an atlas (the clouds', and the object atlases every level draws with since
 * scripts/assets/process_objects.py): where it is in the texture and the point it's placed by
 * (`anchor`, atlas pixels from its top-left), plus a stepping cloud's walking line.
 *
 * A Swift value type. The frames a `SkyAtlas` hands out are shared: never change one in place;
 * `copy` it into a record of your own first (`mirrored` writes into an `out`).
 */
export type SkyFrame = {
  /** The texture rectangle (Swift's `uv`: u0, v0, u1, v1). */
  u0: number
  v0: number
  u1: number
  v1: number
  /** Size, atlas pixels. */
  w: number
  h: number
  anchor: Vec2
  /**
   * The visible subject's width and height, atlas pixels (the frame without its clear border;
   * `CloudsArt.atlasPart` sizes a frame by it). The whole frame when the atlas doesn't say.
   */
  span: Vec2
  /**
   * A second measured point, atlas pixels from its top-left (where a hat sits on the owl, the top
   * of the bench's seat, a door leaf's hinge from the door's feet), valid while `hasMark` (Swift
   * `mark: Vec2?`): the frame's own record, copied field by field, never replaced.
   */
  readonly mark: Vec2
  hasMark: boolean
  /** The walking line (stepping clouds): its ends and its row, atlas pixels. */
  surfaceLeft: number
  surfaceRight: number
  surfaceY: number
}

/** Swift's memberwise `SkyFrame(uv:w:h:anchor:span:mark:surfaceLeft:surfaceRight:surfaceY:)`: `mark` is
 *  copied into the frame's own record (null: `hasMark` false). Load time. */
export function create(
  u0: number, v0: number, u1: number, v1: number, w: number, h: number, anchorX: number, anchorY: number,
  spanX: number, spanY: number, mark: Vec2 | null = null, surfaceLeft = 0, surfaceRight = 0, surfaceY = 0,
): SkyFrame {
  return {
    u0, v0, u1, v1, w, h, anchor: { x: anchorX, y: anchorY }, span: { x: spanX, y: spanY },
    mark: { x: mark?.x ?? 0, y: mark?.y ?? 0 }, hasMark: mark !== null, surfaceLeft, surfaceRight, surfaceY,
  }
}

/**
 * Copies every field of `from` into `into` (Swift's struct assignment), the vectors field by
 * field. Frame path.
 */
export function copy(from: SkyFrame, into: SkyFrame): SkyFrame {
  into.u0 = from.u0
  into.v0 = from.v0
  into.u1 = from.u1
  into.v1 = from.v1
  into.w = from.w
  into.h = from.h
  into.anchor.x = from.anchor.x
  into.anchor.y = from.anchor.y
  into.span.x = from.span.x
  into.span.y = from.span.y
  into.mark.x = from.mark.x
  into.mark.y = from.mark.y
  into.hasMark = from.hasMark
  into.surfaceLeft = from.surfaceLeft
  into.surfaceRight = from.surfaceRight
  into.surfaceY = from.surfaceY
  return into
}

/**
 * The frame mirrored left to right (its uv swapped; the anchor and mark mirrored), into `out`
 * (which may not be `f`). Frame path.
 */
export function mirrored(f: SkyFrame, out: SkyFrame): SkyFrame {
  copy(f, out)
  out.u0 = f.u1
  out.u1 = f.u0
  out.anchor.x = f.w - f.anchor.x
  if (f.hasMark) out.mark.x = f.w - f.mark.x
  return out
}
