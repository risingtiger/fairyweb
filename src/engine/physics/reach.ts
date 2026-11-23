// Port of FairyWings/Engine/Physics/Terrain.swift (Reach)
import type { Reachable } from './terrain'

/** Defaults from the spec. */
export const Tuning = {
  /** How far ahead a target may be, beyond its half width, world units. */
  reach: 220,
  /** How far behind still counts, world units. */
  behind: 50,
  /** Vertical tolerance, world units. */
  height: 200,
  /** Extra vertical tolerance per unit of half width. */
  heightPerWidth: 0,
} as const

/** Swift's `Float.greatestFiniteMagnitude`, the starting "best so far". */
const GREATEST_FINITE_FLOAT = 3.4028234663852886e38

/**
 * "What's in front of me?" (spec 4.9): the index of the nearest active target in front of (x, y)
 * facing ±1, or null. A target counts if ahead = (target.x − x) × facing is within
 * [−halfWidth − behind, halfWidth + reach] and |centreY − y| ≤ height + halfWidth × heightPerWidth;
 * the smallest `ahead` wins (the first of equals).
 */
export function nearestInFront(
  targets: readonly Reachable[], x: number, y: number, facing: number, reach: number = Tuning.reach,
  behind: number = Tuning.behind, height: number = Tuning.height, heightPerWidth: number = Tuning.heightPerWidth,
): number | null {
  let best: number | null = null
  let bestAhead = GREATEST_FINITE_FLOAT
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    if (!t.isActive) continue
    const ahead = (t.x - x) * facing
    if (
      ahead >= -t.halfWidth - behind && ahead <= t.halfWidth + reach &&
      Math.abs(t.centreY - y) <= height + t.halfWidth * heightPerWidth && ahead < bestAhead
    ) {
      best = i
      bestAhead = ahead
    }
  }
  return best
}
