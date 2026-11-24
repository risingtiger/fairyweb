// Port of FairyWings/Game/FX/Party.swift

// The party when every word is read (spec 10.7): 1.85 s (a third of the spec's 5.5 s, so she's
// moving again quickly) of fireworks, confetti from the top and twinkles everywhere, over a violet
// dim with five sweeping disco spotlights, and a disco pulse over everything (two beats a second).
//
// The dim, the spotlights and the pulse are big soft quads, so they go through the renderer's
// half-resolution glow layer (one layer behind, one in front). Fireworks, confetti and twinkles are
// ordinary particles in the world effects pool.
//
// Per step: `update(p, dt, view)`. Draw `drawBehind` after the islands (before the wing charms and
// clue things) and `drawFront` last in the world view (after the ceremony's front layer).

import { closed } from '../../engine/core/closedRange'
import { f32, f32Add } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import { spawnCount } from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Effects from './effects'

/** Tunables (spec 10.7). */
export const Tuning = {
  /** How long it runs, seconds (a third of the spec's 5.5 s). */
  duration: 1.85,
  /** Strength eases toward 1 at this rate while running, toward 0 at the other after (1/s). */
  riseRate: 4,
  fallRate: 1.5,
  /** When fireworks go off, seconds from the start. (The spec's thirteen, a third as far apart.) */
  fireworkTimes: [0.03, 0.15, 0.27, 0.37, 0.47, 0.58, 0.7, 0.8, 0.93, 1.03, 1.17, 1.3, 1.43] as readonly number[],
  /** Firework size range. */
  fireworkSize: closed(0.8, 1.15),
  /** Confetti per second from the top (spec 70; 56 keeps the look, ~150 alive at once). */
  confettiPerSecond: 56,
  /** Twinkles per second anywhere in the view. */
  twinklesPerSecond: 26,
  /** Spotlights: how many, beam width (units), length (× view height). */
  spotlights: 5,
  beamWidth: 420,
  beamLength: 1.6,
  /** Below this strength nothing is drawn. */
  visibleFrom: 0.004,
} as const

export type Party = {
  readonly effects: Effects.Effects
  /** Seconds since `start` (keeps counting while it fades out). Read only. */
  time: number
  /** Spawning fireworks, confetti and twinkles (the first `Tuning.duration` seconds). Read only. */
  running: boolean
  /** 0...1: how strongly the dim, spotlights and pulse show. Read only. */
  strength: number
  /** Fireworks fired so far this party. Read only. */
  fireworksFired: number
  /** The last step's dt, to draw between steps. Private. */
  lastDt: number
  /** Private (seed 1077). */
  readonly rng: Rng.Rng
}

/** The violet dim behind everything. */
const DIM = Color.rgba(40, 16, 90, 0.42)
/** Per-frame colours (read at once by the renderer). */
const spotColor = Color.rgb(0, 0, 0)
const pulseColor = Color.rgb(0, 0, 0)

export function create(effects: Effects.Effects): Party {
  return { effects, time: 0, running: false, strength: 0, fireworksFired: 0, lastDt: 1 / 120, rng: Rng.create(1077) }
}

/** Starts the party (the beginning of the quest's party phase). */
export function start(p: Party): void {
  p.time = 0
  p.running = true
  p.fireworksFired = 0
}

/** True while anything shows (running, or still fading out). */
export function isVisible(p: Party): boolean {
  return p.running || p.strength > Tuning.visibleFrom
}

/** One step: strength, the firework schedule, confetti and twinkles round the camera view. */
export function update(p: Party, dt: number, view: Camera.CameraView): void {
  p.lastDt = dt
  if (!isVisible(p)) return
  // A timer: 32 bits, so the fireworks and the end fall on iOS's steps (docs/PORTING.md §5).
  p.time = f32Add(p.time, dt)
  if (p.running && p.time >= f32(Tuning.duration)) p.running = false
  const target = p.running ? 1 : 0
  p.strength += (target - p.strength) * Math.min(1, (p.running ? Tuning.riseRate : Tuning.fallRate) * dt)
  if (!p.running && p.strength < Tuning.visibleFrom) p.strength = 0
  if (!p.running) return
  fireFireworks(p, view)
  spawnConfettiAndTwinkles(p, dt, view)
}

/** Every firework whose time has come. */
function fireFireworks(p: Party, view: Camera.CameraView): void {
  const rng = p.rng
  while (p.fireworksFired < Tuning.fireworkTimes.length && p.time >= f32(Tuning.fireworkTimes[p.fireworksFired])) {
    p.fireworksFired += 1
    Effects.firework(p.effects, view.x + Rng.spread(rng, 0.42) * view.width,
      view.y + Rng.range(rng, -0.44, 0) * view.height,
      Rng.range(rng, Tuning.fireworkSize.lowerBound, Tuning.fireworkSize.upperBound))
  }
}

/** Confetti from the top and twinkles anywhere in the view. */
function spawnConfettiAndTwinkles(p: Party, dt: number, view: Camera.CameraView): void {
  const rng = p.rng
  const particles = p.effects.particles
  const confetti = spawnCount(Tuning.confettiPerSecond * dt, rng)
  for (let i = 0; i < confetti; i++) {
    ParticlePool.spray(particles, view.x + Rng.spread(rng, 0.55) * view.width, view.y - 0.55 * view.height,
      Effects.Recipe.partyConfetti)
  }
  const twinkles = spawnCount(Tuning.twinklesPerSecond * dt, rng)
  for (let i = 0; i < twinkles; i++) {
    ParticlePool.spray(particles, view.x + Rng.spread(rng, 0.5) * view.width,
      view.y + Rng.range(rng, -0.5, 0.45) * view.height, Effects.Recipe.partyTwinkle)
  }
}

/** Behind the characters, in the world camera view: the violet dim and the five spotlights,
 *  through a glow layer. */
export function drawBehind(p: Party, r: Quads.Quads, view: Camera.CameraView, alpha = 1): void {
  if (!(p.strength > Tuning.visibleFrom)) return
  const t = p.time - (1 - alpha) * p.lastDt
  const s = p.strength
  Quads.beginGlowLayer(r)
  Quads.shape(r, Shape.disc, view.x, view.y, 1.3 * view.width, 1.3 * view.height, DIM, s, Blend.alpha, 1)
  const length = Tuning.beamLength * view.height
  for (let i = 0; i < Tuning.spotlights; i++) {
    const u = (i + 0.5) / Tuning.spotlights - 0.5
    const dir = i % 2 === 0 ? 1 : -1
    const a = -Math.PI / 2 + 0.55 * Math.sin(1.7 * t + 1.3 * i) * dir - 0.5 * u
    const bx = view.x + 0.95 * u * view.width
    const by = view.y + 0.55 * view.height
    Color.hslInto(spotColor, i / Tuning.spotlights + 0.2 * t, 0.95, 0.72, 0.62 * s)
    Quads.shape(r, Shape.beam, bx + (Math.cos(a) * length) / 2, by + (Math.sin(a) * length) / 2, length, Tuning.beamWidth,
      spotColor, 1, Blend.additive, 0.3, a)
  }
  Quads.endGlowLayer(r)
}

/** Over everything in the world view: the disco pulse, through a glow layer. */
export function drawFront(p: Party, r: Quads.Quads, view: Camera.CameraView, alpha = 1): void {
  if (!(p.strength > Tuning.visibleFrom)) return
  const t = p.time - (1 - alpha) * p.lastDt
  const beat = 0.5 + 0.5 * Math.cos(4 * Math.PI * t)
  const a = 0.1 * beat * beat * beat * p.strength
  if (!(a > 0.002)) return
  Quads.beginGlowLayer(r)
  Color.hslInto(pulseColor, 0.35 * t, 0.9, 0.6, a)
  Quads.shape(r, Shape.disc, view.x, view.y, 1.2 * view.width, 1.2 * view.height, pulseColor, 1, Blend.additive, 1)
  Quads.endGlowLayer(r)
}
