// Port of FairyWings/Game/Clouds/CloudsArt.swift (SkyFrame)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import { notPorted } from '../notPorted'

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
  _u0: number, _v0: number, _u1: number, _v1: number, _w: number, _h: number, _anchorX: number, _anchorY: number,
  _spanX: number, _spanY: number, _mark: Vec2 | null = null, _surfaceLeft = 0, _surfaceRight = 0, _surfaceY = 0,
): SkyFrame {
  return notPorted('SkyFrame.create')
}

/**
 * Copies every field of `from` into `into` (Swift's struct assignment), the vectors field by
 * field. Frame path.
 */
export function copy(_from: SkyFrame, _into: SkyFrame): SkyFrame {
  return notPorted('SkyFrame.copy')
}

/**
 * The frame mirrored left to right (its uv swapped; the anchor and mark mirrored), into `out`
 * (which may not be `f`). Frame path.
 */
export function mirrored(_f: SkyFrame, _out: SkyFrame): SkyFrame {
  return notPorted('SkyFrame.mirrored')
}
