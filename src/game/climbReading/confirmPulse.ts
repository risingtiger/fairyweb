// Port of FairyWings/Game/ClimbReading/ConfirmPulse.swift
import { closed } from '../../engine/core/closedRange'
import { f32, f32Add, f32Sub, lerp } from '../../engine/core/math'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import type * as ClueProtocols from './clueProtocols'
import * as ReadingCast from './readingCast'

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
  // Private state (this module only).
  candidate: ClueProtocols.ClueCandidate | null
  /** Where her feet are (latest step), world units: the rings spread from here. */
  feetX: number
  feetY: number
  previousFeetX: number
  previousFeetY: number
}

/** Load time. */
export function create(cast: ReadingCast.ReadingCast): ConfirmPulse {
  return { cast, active: false, time: 0, washes: 0, candidate: null, feetX: 0, feetY: 0, previousFeetX: 0, previousFeetY: 0 }
}

/** The perch's glow `t` seconds in: three soft washes (0 → 1 → 0), then 0. (Swift's static `glow(at:)`.) */
export function glow(t: number): number {
  if (!(t > 0 && t < f32(Tuning.duration))) return 0
  const s = Math.sin(Tuning.pulses * Math.PI * t / Tuning.duration)
  return s * s
}

/** When wash `k` (0…2) begins, seconds (a `Float`, as the Swift: the wash clock is compared with it). */
export function washStart(k: number): number {
  return f32(f32(k * f32(Tuning.duration)) / Tuning.pulses)
}

/** The right perch was landed on: off it goes (chimes, Twinkle, the first wash and ring). Event time. */
export function start(pulse: ConfirmPulse, candidate: ClueProtocols.ClueCandidate): void {
  const old = pulse.candidate
  if (old !== null && old !== candidate) old.setGlow(0)
  pulse.candidate = candidate
  pulse.active = true
  pulse.time = 0
  pulse.washes = 0
  const p = pulse.cast.player
  pulse.feetX = p.x
  pulse.feetY = p.y
  pulse.previousFeetX = p.x
  pulse.previousFeetY = p.y
  ReadingCast.play(pulse.cast, 'star')
  ReadingCast.play(pulse.cast, 'collect')
  Sidekick.react(pulse.cast.star, StarFace.StarFace.spin, Tuning.spinFor, StarFace.StarFace.cheer, Tuning.cheerFor)
  wash(pulse)
}

/** One step: the washes, the rings, the perch's glow. Frame path. */
export function update(pulse: ConfirmPulse, dt: number): void {
  if (!pulse.active) return
  pulse.time = f32Add(pulse.time, dt)
  pulse.previousFeetX = pulse.feetX
  pulse.previousFeetY = pulse.feetY
  const p = pulse.cast.player
  pulse.feetX = p.x
  pulse.feetY = p.y
  while (pulse.washes < Tuning.pulses && pulse.time >= washStart(pulse.washes)) wash(pulse)
  pulse.candidate?.setGlow(glow(pulse.time))
  if (pulse.time >= f32(f32(Tuning.duration) + f32(Tuning.ringLife))) {
    pulse.active = false
    pulse.candidate?.setGlow(0)
    pulse.candidate = null
  }
}

const WASH = Color.rgb(255, 240, 190)
const RING = Color.rgb(255, 226, 120)
const RING_INNER = Color.rgb(255, 250, 235)

/** The rings spreading from her feet and the soft column of light over the perch. Frame path. */
export function draw(pulse: ConfirmPulse, r: Quads.Quads, alpha: number): void {
  if (!pulse.active) return
  const fx = lerp(pulse.previousFeetX, pulse.feetX, alpha)
  const fy = lerp(pulse.previousFeetY, pulse.feetY, alpha)
  const g = glow(pulse.time)
  if (g > 0.01) {
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, fx, fy - 0.35 * Tuning.washHeight, Tuning.washWidth, Tuning.washHeight, WASH, 0.55 * g,
      Blend.alpha, 0)
    Quads.endGlowLayer(r)
  }
  for (let k = 0; k < pulse.washes; k++) {
    const age = f32Sub(pulse.time, washStart(k))
    if (!(age >= 0 && age < f32(Tuning.ringLife))) continue
    const u = age / Tuning.ringLife
    const e = 1 - (1 - u) * (1 - u)
    const w = lerp(80, Tuning.ringSize, e)
    Quads.shape(r, Shape.ring, fx, fy, w, w * Tuning.ringFlat, RING, 0.9 * (1 - u), Blend.alpha, 0.07)
    const w2 = 0.7 * w
    Quads.shape(r, Shape.ring, fx, fy, w2, w2 * Tuning.ringFlat, RING_INNER, 0.8 * (1 - u), Blend.additive, 0.06)
  }
}

/** A wash begins: a fountain of sparkles from her feet (a big one first). */
function wash(pulse: ConfirmPulse): void {
  ParticlePool.spray(pulse.cast.effects.particles, pulse.feetX, pulse.feetY, Tuning.fountain,
    pulse.washes === 0 ? 1 : Tuning.laterFountain)
  pulse.washes += 1
}
