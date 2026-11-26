// Port of FairyWings/Game/FX/BetweenWorlds.swift

// The space between worlds she floats into through the door at the end of every level: dark, with
// giant glowing orbs of colour drifting out past her as if she were flying between them, streaks
// of light rushing out from the middle, slow turning beams, rings pulsing out round her and
// twinkling stars.
//
// Everything is laid out round the camera view's middle (it covers the whole view; the game draws
// nothing of the level under it). The giant orbs' halos, the nebula and the beams are big soft
// quads, so they go through one glow layer; the streaks, orb cores, rings and stars are small and
// crisp, drawn inline.
//
// Per step: `update(bw, dt)`. Draw `draw` in the world view, then her on top.

import { closed } from '../../engine/core/closedRange'
import * as GameLoop from '../../engine/core/gameLoop'
import { f32Add, fract, lerp, sat, smooth, TAU } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'

/** Tunables. */
export const Tuning = {
  /** The colour of the space itself. */
  space: Color.rgb(7, 3, 20),
  /** Giant orbs: how many, their size from far to near (× view height), and how many seconds one
   *  takes to drift from the middle out past her (the range across orbs). */
  orbs: 11,
  orbSize: closed(0.08, 1.05),
  orbTrip: closed(9, 15),
  /** Rushing streaks: how many and how many seconds one takes from the middle to the edge. */
  streaks: 72,
  streakTrip: closed(1.4, 2.6),
  /** Turning beams from the middle. */
  beams: 6,
  /** A ring pulses out round her this often, seconds, and lives this long. */
  ringEvery: 1.7,
  ringLife: 3.4,
  /** Twinkling stars dotted about. */
  stars: 44,
  /** The orbs' colours (hues, turns): magenta, cyan, gold, violet, teal, pink, blue. */
  hues: [0.86, 0.52, 0.12, 0.76, 0.46, 0.94, 0.62] as readonly number[],
  /** Everything fades in over this long, seconds. */
  fadeIn: 1.2,
} as const

export type BetweenWorlds = {
  /** Seconds since she arrived (0 before). Read only. */
  time: number
  /** The last step's dt, to draw between steps. Private. */
  lastDt: number
  /** The giant orbs (structure of arrays, `Tuning.orbs` long): drift direction, trip time, phase,
   *  hue. Private, laid out once. */
  readonly orbDirX: Float64Array
  readonly orbDirY: Float64Array
  readonly orbTrip: Float64Array
  readonly orbPhase: Float64Array
  readonly orbHue: Float64Array
  /** The rushing streaks (`Tuning.streaks` long): angle, trip time, phase, hue. Private. */
  readonly streakAngle: Float64Array
  readonly streakTrip: Float64Array
  readonly streakPhase: Float64Array
  readonly streakHue: Float64Array
  /** Stars: position as fractions of the view (−0.5…0.5), size and twinkle phase (the Swift's
   *  `SIMD4` x, y, z, w). Private. */
  readonly starX: Float64Array
  readonly starY: Float64Array
  readonly starSize: Float64Array
  readonly starPhase: Float64Array
}

/** A giant orb's place now (the Swift's `SIMD4` x, y, size z, strength w): filled by `orbPlace`. */
type OrbPlace = { x: number; y: number; size: number; strength: number }
const place: OrbPlace = { x: 0, y: 0, size: 0, strength: 0 }
/** Per-frame colours (read at once by the renderer). */
const tint = Color.rgb(0, 0, 0)
const core = Color.rgb(0, 0, 0)
const STAR = Color.rgb(255, 245, 255)

export function create(): BetweenWorlds {
  const rng = Rng.create(0xbe7e)
  const bw: BetweenWorlds = {
    time: 0, lastDt: GameLoop.dt,
    orbDirX: new Float64Array(Tuning.orbs), orbDirY: new Float64Array(Tuning.orbs),
    orbTrip: new Float64Array(Tuning.orbs), orbPhase: new Float64Array(Tuning.orbs), orbHue: new Float64Array(Tuning.orbs),
    streakAngle: new Float64Array(Tuning.streaks), streakTrip: new Float64Array(Tuning.streaks),
    streakPhase: new Float64Array(Tuning.streaks), streakHue: new Float64Array(Tuning.streaks),
    starX: new Float64Array(Tuning.stars), starY: new Float64Array(Tuning.stars),
    starSize: new Float64Array(Tuning.stars), starPhase: new Float64Array(Tuning.stars),
  }
  for (let i = 0; i < Tuning.orbs; i++) {
    const a = (i / Tuning.orbs) * TAU + Rng.spread(rng, 0.35)
    bw.orbDirX[i] = Math.cos(a)
    bw.orbDirY[i] = Math.sin(a) * 0.8
    bw.orbTrip[i] = Rng.range(rng, Tuning.orbTrip.lowerBound, Tuning.orbTrip.upperBound)
    bw.orbPhase[i] = i / Tuning.orbs + Rng.spread(rng, 0.04)
    bw.orbHue[i] = Tuning.hues[i % Tuning.hues.length] + Rng.spread(rng, 0.03)
  }
  for (let i = 0; i < Tuning.streaks; i++) {
    bw.streakAngle[i] = Rng.range(rng, 0, TAU)
    bw.streakTrip[i] = Rng.range(rng, Tuning.streakTrip.lowerBound, Tuning.streakTrip.upperBound)
    bw.streakPhase[i] = Rng.next(rng)
    bw.streakHue[i] = Tuning.hues[Rng.int(rng, Tuning.hues.length)]
  }
  for (let i = 0; i < Tuning.stars; i++) {
    bw.starX[i] = Rng.spread(rng, 0.5)
    bw.starY[i] = Rng.spread(rng, 0.5)
    bw.starSize[i] = Rng.range(rng, 14, 34)
    bw.starPhase[i] = Rng.range(rng, 0, TAU)
  }
  return bw
}

/** Starts over (she has just arrived). */
export function reset(bw: BetweenWorlds): void {
  bw.time = 0
}

export function update(bw: BetweenWorlds, dt: number): void {
  bw.lastDt = dt
  // A timer (docs/PORTING.md §5): the rings show and hide as it crosses multiples of `ringEvery`.
  bw.time = f32Add(bw.time, dt)
}

/** The space, filling the view. Draw it after clearing to `Tuning.space`, before her. */
export function draw(bw: BetweenWorlds, r: Quads.Quads, view: Camera.CameraView, alpha = 1): void {
  const t = Math.max(0, bw.time - (1 - alpha) * bw.lastDt)
  const fade = smooth(sat(t / Tuning.fadeIn))
  const reach = 0.62 * Math.hypot(view.width, view.height)
  // Big and soft: the nebula, the giant orbs' halos, the turning beams.
  Quads.beginGlowLayer(r)
  drawNebula(r, view, t, fade)
  drawBeams(r, view, t, fade, reach)
  drawOrbHalos(bw, r, view, t, fade, reach)
  Quads.endGlowLayer(r)
  // Crisp: stars, the orbs' hot cores, the rushing streaks, the rings round her.
  drawStars(bw, r, view, t, fade)
  drawOrbCores(bw, r, view, t, fade, reach)
  drawStreaks(bw, r, view, t, fade, reach)
  drawRings(r, view, t, fade)
}

function drawNebula(r: Quads.Quads, view: Camera.CameraView, t: number, fade: number): void {
  const vw = view.width
  const vh = view.height
  for (let i = 0; i < 3; i++) {
    const a = 0.07 * t + (i * TAU) / 3
    Color.hslInto(tint, 0.72 + 0.12 * i + 0.03 * t, 0.85, 0.32, 0.55 * fade)
    Quads.shape(r, Shape.glow, view.x + Math.cos(a) * 0.28 * vw, view.y + Math.sin(a) * 0.22 * vh, 1.4 * vw, 1.2 * vh,
      tint, 1, Blend.additive, -0.4)
  }
}

function drawBeams(r: Quads.Quads, view: Camera.CameraView, t: number, fade: number, reach: number): void {
  for (let i = 0; i < Tuning.beams; i++) {
    const a = 0.12 * t + (i * TAU) / Tuning.beams
    const length = 1.15 * reach
    Color.hslInto(tint, Tuning.hues[i % Tuning.hues.length] + 0.05 * t, 0.9, 0.7,
      (0.12 + 0.06 * Math.sin(1.3 * t + i)) * fade)
    Quads.shape(r, Shape.beam, view.x + (Math.cos(a) * length) / 2, view.y + (Math.sin(a) * length) / 2, length, 260,
      tint, 1, Blend.additive, 0.35, a)
  }
}

function drawOrbHalos(
  bw: BetweenWorlds, r: Quads.Quads, view: Camera.CameraView, t: number, fade: number, reach: number,
): void {
  for (let i = 0; i < Tuning.orbs; i++) {
    const p = orbPlace(bw, i, t, view.x, view.y, view.height, reach)
    Color.hslInto(tint, bw.orbHue[i], 0.95, 0.6, 0.75 * p.strength * fade)
    Quads.shape(r, Shape.glow, p.x, p.y, 2.2 * p.size, 2.2 * p.size, tint, 1, Blend.additive, 0.25)
  }
}

function drawStars(bw: BetweenWorlds, r: Quads.Quads, view: Camera.CameraView, t: number, fade: number): void {
  for (let i = 0; i < Tuning.stars; i++) {
    const phase = bw.starPhase[i]
    const tw = 0.5 + 0.5 * Math.sin(2.3 * t + phase)
    const size = bw.starSize[i] * (0.6 + 0.6 * tw)
    Quads.shape(r, Shape.sparkle, view.x + bw.starX[i] * view.width, view.y + bw.starY[i] * view.height, size, size,
      STAR, (0.35 + 0.65 * tw) * fade, Blend.additive, 0, 0.3 * t + phase)
  }
}

function drawOrbCores(
  bw: BetweenWorlds, r: Quads.Quads, view: Camera.CameraView, t: number, fade: number, reach: number,
): void {
  for (let i = 0; i < Tuning.orbs; i++) {
    const p = orbPlace(bw, i, t, view.x, view.y, view.height, reach)
    Color.hslInto(tint, bw.orbHue[i], 0.95, 0.66, 0.8 * p.strength * fade)
    Color.hslInto(core, bw.orbHue[i], 0.6, 0.92, p.strength * fade)
    Quads.orb(r, p.x, p.y, p.size, tint, 1, core, 1, 0.55, 0.6, Blend.additive)
  }
}

function drawStreaks(
  bw: BetweenWorlds, r: Quads.Quads, view: Camera.CameraView, t: number, fade: number, reach: number,
): void {
  for (let i = 0; i < Tuning.streaks; i++) {
    const angle = bw.streakAngle[i]
    const u = fract(t / bw.streakTrip[i] + bw.streakPhase[i])
    const d = u * u * reach
    const length = 20 + 300 * u * u
    const a = Math.sin(Math.PI * u) * fade
    Color.hslInto(tint, bw.streakHue[i], 0.7, 0.85, 0.85 * a)
    Quads.shape(r, Shape.glow, view.x + Math.cos(angle) * (d + 40), view.y + Math.sin(angle) * (d + 40), length,
      5 + 7 * u, tint, 1, Blend.additive, 1, angle)
  }
}

/** Rings pulse out round the middle (where she floats). */
function drawRings(r: Quads.Quads, view: Camera.CameraView, t: number, fade: number): void {
  const k = Math.trunc(t / Tuning.ringEvery)
  for (let j = 0; j < 3; j++) {
    const born = (k - j) * Tuning.ringEvery
    if (born < 0) continue
    const u = (t - born) / Tuning.ringLife
    if (u >= 1) continue
    const size = 160 + 1.5 * view.height * u
    Color.hslInto(tint, 0.8 + 0.1 * (k - j), 0.9, 0.75, 0.55 * (1 - u) * fade)
    Quads.shape(r, Shape.ring, view.x, view.y, size, size, tint, 1, Blend.additive, 0.04)
  }
}

/** A giant orb's place now: x, y, size and strength, into the module's scratch. It starts small
 *  near the middle and swells as it drifts out past the edge, as if she flew between them. */
function orbPlace(bw: BetweenWorlds, i: number, t: number, cx: number, cy: number, vh: number, reach: number): OrbPlace {
  const u = fract(t / bw.orbTrip[i] + bw.orbPhase[i])
  const near = u * u
  const d = (0.06 + 0.95 * Math.pow(u, 1.6)) * reach
  place.x = cx + bw.orbDirX[i] * d
  place.y = cy + bw.orbDirY[i] * d
  place.size = vh * lerp(Tuning.orbSize.lowerBound, Tuning.orbSize.upperBound, near)
  place.strength = sat(u / 0.15) * sat((1 - u) / 0.12)
  return place
}
