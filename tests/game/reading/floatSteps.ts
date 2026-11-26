// The step on which an iOS timer ends: Swift counts it in `Float` (docs/PORTING.md §5 "Timers count
// in 32 bits"), 1/120 s a step. The turn's tests pin each transition to the literal step and check
// here that the Float arithmetic gives it.
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { f32, f32Add, f32Sub } from '../../../src/engine/core/math'

/** The step (1-based) on which a Float clock starting at `start` and adding 1/120 s a step first
 *  reaches `limit` (`>=`, or `>` when `strict`). */
export function floatStep(limit: number, strict = false, start = 0): number {
  let t = f32(start)
  for (let k = 1; k < 1_000_000; k++) {
    t = f32Add(t, GameLoop.dt)
    if (strict ? t > f32(limit) : t >= f32(limit)) return k
  }
  throw new Error('never')
}

/** The step on which a Float countdown from `from`, less 1/120 s a step, first reaches 0 or below. */
export function floatCountdown(from: number): number {
  let t = f32(from)
  for (let k = 1; k < 1_000_000; k++) {
    t = f32Sub(t, GameLoop.dt)
    if (t <= 0) return k
  }
  throw new Error('never')
}
