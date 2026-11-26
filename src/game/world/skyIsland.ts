// Port of FairyWings/Game/World/LevelExit.swift (SkyIsland)
import { approach, lerp, smooth, TAU } from '../../engine/core/math'

/** Tunables. */
export const Tuning = {
  /** Drawn size, world units. */
  width: 540,
  height: 340,
  /**
   * Standable half width either side of the centre, world units (the meadow's island;
   * `ExitDef.reach` can make another level's wider).
   */
  reach: 230,
  /** The island quad's centre sits this far below the walking surface (0.19 × height). */
  centreBelowSurface: 0.19 * 340,
  /** Its look's seed (the shader's leafy island). */
  seed: 23,
  /** Coming to rest after `settle()` takes about this long, seconds. */
  settleTime: 1.6,
} as const

/**
 * A floating island up at flying height that glides to and fro on a long slow sway: the exit
 * door stands on it. A one-way platform like the course's islands (it satisfies `Terrain.Platform`:
 * Swift's computed `left`/`right`/`y` are fields here, refreshed as it moves); whoever stands on it
 * is carried. `settle()` brings it gently
 * to rest in the middle of its sway (once the door opens). Fields the Swift marks `private(set)`
 * are read only outside this module.
 */
export type SkyIsland = {
  // Terrain.Platform (structurally): refreshed by `create` and `update`; read only outside this module.
  /** Standable edges (x ∓ reach) and the walking surface (`surfaceY`), world units. */
  left: number
  right: number
  y: number
  /** How far it moved this step (sideways; it never moves up or down: `movedY` is 0). */
  moved: number
  movedY: number
  /**
   * The middle of its sway (centre x), how far it sways either side and how long one sway
   * there and back takes, seconds.
   */
  readonly middle: number
  readonly swing: number
  readonly period: number
  /** The walking surface, world y. */
  readonly surfaceY: number
  /** How far either side of its centre she can stand, world units. */
  readonly reach: number
  /** Centre x now and one step ago. */
  x: number
  prevX: number
  /** Seconds into its sway. */
  time: number
  /** 1 swaying fully … 0 at rest. */
  sway: number
  /** Easing to rest (`settle`). */
  settling: boolean
}

/**
 * Defaults: x, prevX = middle; time 0; sway 1; moved, movedY 0; left, right, y from x, reach,
 * surfaceY.
 */
export function create(middle: number, swing: number, period: number, surfaceY: number, reach: number = Tuning.reach): SkyIsland {
  return {
    left: middle - reach, right: middle + reach, y: surfaceY, moved: 0, movedY: 0,
    middle, swing, period, surfaceY, reach, x: middle, prevX: middle, time: 0, sway: 1, settling: false,
  }
}

/** Where the centre is `t` seconds into the sway at strength `sway`. */
export function position(middle: number, swing: number, period: number, sway: number, t: number): number {
  return middle + swing * sway * Math.sin(TAU * t / period)
}

/** One step: sway (easing to rest once settling), and remember how far it moved. */
export function update(island: SkyIsland, dt: number): void {
  island.prevX = island.x
  island.time += dt
  if (island.settling) island.sway = approach(island.sway, 0, dt / Tuning.settleTime)
  island.x = position(island.middle, island.swing, island.period, smooth(island.sway), island.time)
  island.moved = island.x - island.prevX
  // Swift's computed `left`/`right` (the platform's edges follow the centre).
  island.left = island.x - island.reach
  island.right = island.x + island.reach
}

/** Comes gently to rest. */
export function settle(island: SkyIsland): void {
  island.settling = true
}

/** The centre x to draw at. */
export function drawX(island: SkyIsland, alpha: number): number {
  return lerp(island.prevX, island.x, alpha)
}
