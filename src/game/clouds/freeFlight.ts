// Port of FairyWings/Game/Clouds/TwinkleFairy.swift (FreeFlight)
import { approach, clamp, type Vec2 } from '../../engine/core/math'
import * as InputState from '../../engine/input/inputState'
import * as Controls from '../config/controls'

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
export function create(speed: number, accel: number): FreeFlight {
  return { speed, accel, velocity: { x: 0, y: 0 } }
}

/** How hard `action` is pushed (0 when it isn't held). */
function push(input: InputState.InputState, action: number): number {
  return InputState.isDown(input, action) ? InputState.strength(input, action) : 0
}

/**
 * Moves on `dt` from (fromX, fromY) the way `input` pushes (`Action.left`/`right`/`down` by
 * strength, up by `forward` or `jump`; null: no push) and returns where she is now, in `out`,
 * clamped to the bounds. Frame path.
 */
export function step(
  f: FreeFlight, fromX: number, fromY: number, input: InputState.InputState | null, dt: number, left: number,
  right: number, top: number, bottom: number, out: Vec2,
): Vec2 {
  let ax = 0
  let ay = 0
  if (input !== null) {
    ax = push(input, Controls.Action.right) - push(input, Controls.Action.left)
    const up = Math.max(push(input, Controls.Action.forward), InputState.isDown(input, Controls.Action.jump) ? 1 : 0)
    ay = push(input, Controls.Action.down) - up
  }
  const mag = Math.sqrt(ax * ax + ay * ay)
  if (mag > 1) {
    ax /= mag
    ay /= mag
  }
  const v = f.velocity
  v.x = approach(v.x, ax * f.speed, f.accel * dt)
  v.y = approach(v.y, ay * f.speed, f.accel * dt)
  const x = clamp(fromX + v.x * dt, left, right)
  const y = clamp(fromY + v.y * dt, top, bottom)
  if ((x <= left && v.x < 0) || (x >= right && v.x > 0)) v.x = 0
  if ((y <= top && v.y < 0) || (y >= bottom && v.y > 0)) v.y = 0
  out.x = x
  out.y = y
  return out
}
