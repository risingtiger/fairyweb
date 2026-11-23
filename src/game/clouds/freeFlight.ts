// Port of FairyWings/Game/Clouds/TwinkleFairy.swift (FreeFlight)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import { notPorted } from '../notPorted'

/**
 * Flying about the sky with the stick (the castle's balcony, the dragon fights): she speeds up to
 * `speed` at `accel` the way it's pushed, staying inside the bounds given each step. An edge only
 * stops her going further into it, so she can always fly away from it again, even when the edge
 * is moving (the scene panning on).
 */
export type FreeFlight = {
  /** Units/s. */
  readonly speed: number
  /** Units/s². */
  readonly accel: number
  /** Units/s; set its fields directly to stop her. Starts (0, 0). */
  velocity: Vec2
}

/** Swift's `init(speed:accel:)`, at rest. */
export function create(_speed: number, _accel: number): FreeFlight {
  return notPorted('FreeFlight.create')
}

/**
 * Moves on `dt` from (fromX, fromY) the way `input` pushes (`Action.left`/`right`/`down` by
 * strength, up by `forward` or `jump`; null: no push) and returns where she is now, in `out`,
 * clamped to the bounds. Frame path.
 */
export function step(
  _f: FreeFlight, _fromX: number, _fromY: number, _input: InputState.InputState | null, _dt: number, _left: number,
  _right: number, _top: number, _bottom: number, _out: Vec2,
): Vec2 {
  return notPorted('FreeFlight.step')
}
