// Port of FairyWings/Game/ClimbReading/ConfirmPulse.swift
// SKELETON: signatures only
import { closed } from '../../engine/core/closedRange'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { Shape } from '../../engine/render/shape'
import type * as ClueProtocols from './clueProtocols'
import type * as ReadingCast from './readingCast'
import { notPorted } from '../notPorted'

/** Tunables (DESIGN §6.2.9). */
export const Tuning = {
  /** The perch's glow washes over it this many times… */
  pulses: 3,
  /** …in this long, seconds. */
  duration: 1.2,
  /**
   * Each ring spreads to this wide (world units) over `ringLife` seconds, flattened to this fraction
   * of its width (it lies on the perch, seen from the side).
   */
  ringSize: 620,
  ringLife: 0.75,
  ringFlat: 0.34,
  /** A soft column of light over the perch at each wash (glow layer): wide and tall, world units. */
  washWidth: 520,
  washHeight: 700,
  /** Twinkle spins for this long, then cheers for this long, seconds. */
  spinFor: 1.2,
  cheerFor: 1.4,
  /** The fountain of sparkles from her feet at the start (later washes: this scale of it). */
  fountain: ParticlePool.makeSpray({
    count: 34,
    shape: Shape.sparkle,
    direction: -Math.PI / 2,
    spread: 0.75,
    speed: closed(380, 1050),
    life: closed(0.8, 1.4),
    size: closed(36, 64),
    end: closed(10, 10),
    drag: 1.3,
    gravity: 820,
    spin: 7,
    colors: [
      ...Array.from({ length: 6 }, (_, i) => Color.hsl(0.1 + (0.05 * i) / 5, 1, 0.6)),
      ...Array.from({ length: 12 }, (_, i) => Color.hsl(i / 12, 0.95, 0.62)),
    ],
    shine: [Color.rgb(255, 252, 230)],
    shineChance: 0.35,
  }),
  laterFountain: 0.45,
} as const

/**
 * "Yes, this one!" (DESIGN §6.2.9): she landed on the right perch. The perch's `glow` washes over it
 * three times in 1.2 s (the painter draws the wash), a ring spreads out from her feet with each
 * wash, a fountain of sparkles rises, the `star` and `collect` chimes play and Twinkle spins and
 * cheers.
 *
 * World space. `start` once; `update` every step (it drives the perch's `glow` and lets go of it,
 * back at 0, when done); draw with `draw` in the world camera view. Nothing here allocates after
 * `create`.
 */
export type ConfirmPulse = {
  /** Who it cheers with (Twinkle), what it plays on and where its sparkles go. */
  readonly cast: ReadingCast.ReadingCast
  /** True from `start` until the last ring has faded. */
  active: boolean
  /** Seconds since it started. */
  time: number
  /** Washes begun so far (0…3). */
  washes: number
  // + private state
}

/** Load time. */
export function create(_cast: ReadingCast.ReadingCast): ConfirmPulse {
  return notPorted('ConfirmPulse.create')
}

/** The perch's glow `t` seconds in: three soft washes (0 → 1 → 0), then 0. (Swift's static `glow(at:)`.) */
export function glow(_t: number): number {
  return notPorted('ConfirmPulse.glow')
}

/** When wash `k` (0…2) begins, seconds. */
export function washStart(_k: number): number {
  return notPorted('ConfirmPulse.washStart')
}

/** The right perch was landed on: off it goes (chimes, Twinkle, the first wash and ring). Event time. */
export function start(_pulse: ConfirmPulse, _candidate: ClueProtocols.ClueCandidate): void {
  return notPorted('ConfirmPulse.start')
}

/** One step: the washes, the rings, the perch's glow. Frame path. */
export function update(_pulse: ConfirmPulse, _dt: number): void {
  return notPorted('ConfirmPulse.update')
}

/** The rings spreading from her feet and the soft column of light over the perch. Frame path. */
export function draw(_pulse: ConfirmPulse, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ConfirmPulse.draw')
}
