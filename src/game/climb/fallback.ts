// Port of FairyWings/Game/Climb/Fallback.swift
// `ClimbEvents` (a protocol with defaulted members) is its own module beside this one (`climbEvents.ts`).
import { f32, f32Add, fract, lerp, sat, smooth } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as Player from '../actors/player'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import type * as ClimbEvents from './climbEvents'
import * as Perch from './perch'

/** Tunables (DESIGN §4.4). */
export const Tuning = {
  /** A miss: her feet this far below the surface she last stood on, world units. */
  missBelow: 140,
  /** She's carried back this many hops of progress. */
  fallBackHops: 2,
  /**
   * The tumble lasts this long at most, seconds; it ends sooner (but not before `tumbleMin`) once
   * she has dropped to `catchAbove` above where the puff takes her, so it always floats her gently
   * *down* onto the perch.
   */
  tumbleTime: 0.7,
  tumbleMin: 0.3,
  catchAbove: 170,
  /** When the puff catches her she falls no faster than this, units/s. */
  catchSpeed: 450,
  /** The puff floats her to this far above the target's surface, world units, gliding there over `floatTime`… */
  floatAbove: 40,
  floatTime: 1.1,
  /** …and moves on once she's this close, or after `floatMax` at most, seconds, world units. */
  floatMax: 2,
  floatNearX: 24,
  floatNearY: 20,
  /** Then it lowers her to just above the surface over this long and lets go, seconds, world units. */
  settleTime: 0.4,
  settleAbove: 3,
  /** The puff fades in and out at these rates, 1/s. */
  puffIn: 5,
  puffOut: 2.5,
  /** The puff's canopy sits this far above her feet, world units; its rays and its glow. */
  puffAbove: 430,
  rays: 11,
  rayLength: 120,
  /** History entries kept (far more perches than the tree has). */
  historyCapacity: 128,
} as const

/**
 * Where the fall-back is. `idle`: watching for a miss. `tumble`: free fall through every perch.
 * `float`: the puff carries her to the target. `settle`: lowering her onto it.
 */
export type Phase = 'idle' | 'tumble' | 'float' | 'settle'

/** Level 3's painted dandelion seed (Swift's tuple `(texture, frame)`). */
export type SeedArt = { texture: Texture.Texture; frame: SkyFrame.SkyFrame }

/**
 * The fall-back rule (DESIGN §4.4): "lose a couple of hops, then float". It remembers the sturdy
 * perches she has landed on, in order (the landing history, starting with the ground). When she
 * misses a hop (not flying, moving down, feet more than 140 below where she last stood) or the
 * perch she stands on breaks, she tumbles through every perch for a moment, then a sparkly puff of
 * light — a dandelion-seed parachute — catches her and floats her down onto the perch two hops
 * back, following its drift, and lets go.
 *
 * "Two hops back" counts hops of progress: a miss from perch N lands her on N − 2; a perch that
 * broke under her counts as one more hop she had made (she lands two below it). If the history is
 * too short the target is the ground, and then there's no fall-back at all: she just falls and
 * lands.
 *
 * Per step, after the player steps: `landed` for each landing (the course does this), then
 * `update`. Per frame: `draw` after her body (the puff above her head).
 */
export type Fallback = {
  /** Hops of progress she loses (tunable per level). */
  fallBackHops: number
  /** The sturdy perches she has landed on, in order; null is the ground (always first). Read only. */
  readonly history: readonly (Perch.Perch | null)[]
  phase: Phase
  /** Seconds in the current phase. */
  phaseTime: number
  /** Where she's being carried (null = the ground), and its index in the history. */
  target: Perch.Perch | null
  targetIndex: number
  /** The perch she last stood on (null = the ground or nothing yet). */
  lastPerch: Perch.Perch | null
  /** How many fall-backs ran because she missed a hop, and because a perch broke under her. */
  misses: number
  breaks: number
  /** How many times she's been set down (the course regrows broken traps on each). */
  settledCount: number
  /** 0 … 1: how much of the puff shows. */
  puff: number
  /** Where it reports (Swift `weak`; the course sets it with its own `events`). */
  events: ClimbEvents.ClimbEvents | null
  /**
   * Level 3's painted dandelion seed (anchored where it's held, just under its parachute); null
   * draws the rays from shapes. Set once at load.
   */
  seedArt: SeedArt | null
  // Private state (this module only).
  pendingBreak: Perch.Perch | null
  /** Where she was set down (Swift `setDownY: Float?`), valid while `hasSetDownY`. */
  setDownY: number
  hasSetDownY: boolean
  catchX: number
  catchY: number
  time: number
  puffX: number
  puffY: number
}

/** `Fallback` with `history` writable (only this module changes it). */
type Writable = { -readonly [K in keyof Fallback]: Fallback[K] }

/** The history array (Swift's `ContiguousArray` with room reserved; truncated and pushed in place). */
function historyOf(fallback: Fallback): (Perch.Perch | null)[] {
  return (fallback as Writable).history as (Perch.Perch | null)[]
}

/** A fall-back whose history is just the ground. Load time. */
export function create(): Fallback {
  return {
    fallBackHops: Tuning.fallBackHops, history: [null], phase: 'idle', phaseTime: 0, target: null, targetIndex: 0,
    lastPerch: null, misses: 0, breaks: 0, settledCount: 0, puff: 0, events: null, seedArt: null,
    pendingBreak: null, setDownY: 0, hasSetDownY: false, catchX: 0, catchY: 0, time: 0, puffX: 0, puffY: 0,
  }
}

/** True while she's tumbling, floating or being set down. */
export function running(fallback: Fallback): boolean {
  return fallback.phase !== 'idle'
}

/** Forgets everything: the history is just the ground again. */
export function reset(fallback: Fallback): void {
  const history = historyOf(fallback)
  history.length = 0
  history.push(null)
  fallback.phase = 'idle'
  fallback.phaseTime = 0
  fallback.target = null
  fallback.targetIndex = 0
  fallback.lastPerch = null
  fallback.pendingBreak = null
  fallback.hasSetDownY = false
  fallback.puff = 0
}

/**
 * She landed on `perch` (null = the ground). Sturdy perches join the history (landing on one
 * already in it winds the history back to it); every landing becomes "where she last stood".
 * Ignored while the fall-back runs. Frame path.
 */
export function landed(fallback: Fallback, perch: Perch.Perch | null): void {
  if (running(fallback)) return
  fallback.lastPerch = perch
  const history = historyOf(fallback)
  if (perch === null) {
    history.length = 1
    return
  }
  if (perch.stability !== 'stable' || Perch.gone(perch)) return
  if (history[history.length - 1] === perch) return
  for (let i = 0; i < history.length; i++) {
    if (history[i] !== perch) continue
    history.length = i + 1
    return
  }
  if (history.length < Tuning.historyCapacity) history.push(perch)
}

/** A perch broke (the course says so). If it's the one she last stood on, she falls back on the next `update`. */
export function perchBroke(fallback: Fallback, perch: Perch.Perch): void {
  if (perch === fallback.lastPerch) fallback.pendingBreak = perch
}

/**
 * Which history entry a fall-back would carry her to now (`broke`: her perch broke under her),
 * skipping perches that have gone; 0 is the ground. (Swift `targetIndex(broke:)`, beside the stored
 * `targetIndex`.)
 */
export function targetIndexBroke(fallback: Fallback, broke: boolean): number {
  const history = fallback.history
  let i = history.length - 1 - fallback.fallBackHops + (broke ? 1 : 0)
  i = Math.min(Math.max(0, i), history.length - 1)
  return standableAtOrBelow(history, i)
}

/** The nearest history entry at or below `i` that she can still stand on (0, the ground, at worst). */
function standableAtOrBelow(history: readonly (Perch.Perch | null)[], from: number): number {
  let i = from
  for (let p = history[i]; i > 0 && p !== null && !Perch.standable(p); p = history[i]) i -= 1
  return i
}

// Timers count in 32 bits (docs/PORTING.md §5): `phaseTime` (each phase ends when it crosses its
// time) and the puff's fade (`puff`, a constant-rate ramp compared with 0). The clock `time` only
// feeds `sin`, so it stays a double.

/** Swift's `approach` in `Float`. */
function approach32(v: number, target: number, maxDelta: number): number {
  return v < target ? Math.min(f32(v + maxDelta), target) : Math.max(f32(v - maxDelta), target)
}

/** One step: watch for a miss, run the tumble, the float and the settle. Frame path. */
export function update(fallback: Fallback, player: Player.Player, dt: number): void {
  fallback.time += dt
  fallback.phaseTime = f32Add(fallback.phaseTime, dt)
  const carrying = fallback.phase === 'float' || fallback.phase === 'settle'
  fallback.puff = approach32(fallback.puff, carrying ? 1 : 0, f32((carrying ? Tuning.puffIn : Tuning.puffOut) * f32(dt)))
  switch (fallback.phase) {
    case 'idle':
      watchForMiss(fallback, player)
      break
    case 'tumble':
      stepTumble(fallback, player)
      break
    case 'float':
      stepFloat(fallback, player)
      break
    case 'settle':
      retarget(fallback)
      carry(fallback, player, Tuning.settleAbove)
      if (fallback.phaseTime >= f32(Tuning.settleTime)) finish(fallback, player)
      break
  }
  if (fallback.phase !== 'idle' || fallback.puff > 0) {
    fallback.puffX = player.x
    fallback.puffY = player.y
  }
}

function watchForMiss(fallback: Fallback, player: Player.Player): void {
  const p = fallback.pendingBreak
  if (p !== null) {
    // Her perch broke before she landed anywhere else (standing on it, or jumping off it too
    // late): back she goes.
    fallback.pendingBreak = null
    if (p === fallback.lastPerch) start(fallback, player, true)
    return
  }
  // Just set down, she measures from the perch she was set above until she lands.
  if (player.grounded) fallback.hasSetDownY = false
  const base = fallback.hasSetDownY ? fallback.setDownY : player.lastSurfaceY
  if (!player.flying && !player.levitating && !player.grounded && player.vy > 0 && player.y > base + Tuning.missBelow) {
    start(fallback, player, false)
  }
}

function stepTumble(fallback: Fallback, player: Player.Player): void {
  retarget(fallback)
  const gy = goalY(fallback, Tuning.floatAbove)
  const t = fallback.phaseTime
  if (!(t >= f32(Tuning.tumbleTime) || (t >= f32(Tuning.tumbleMin) && player.y >= gy - Tuning.catchAbove))) return
  fallback.phase = 'float'
  fallback.phaseTime = 0
  player.vy = Math.min(player.vy, Tuning.catchSpeed)
  fallback.catchX = player.x
  fallback.catchY = player.y
  glide(fallback, player)
  fallback.events?.climbCaught(player.x, player.y)
}

function stepFloat(fallback: Fallback, player: Player.Player): void {
  retarget(fallback)
  glide(fallback, player)
  const tx = goalX(fallback)
  const ty = goalY(fallback, Tuning.floatAbove)
  const t = fallback.phaseTime
  const near = Math.abs(player.x - tx) < Tuning.floatNearX && Math.abs(player.y - ty) < Tuning.floatNearY
  if (t >= f32(Tuning.floatMax) || (t >= f32(Tuning.floatTime) && near)) {
    fallback.phase = 'settle'
    fallback.phaseTime = 0
  }
}

/**
 * Starts a fall-back now. Returns false (and does nothing) if the target would be the ground: then
 * she just falls and lands.
 */
export function start(fallback: Fallback, player: Player.Player, broke: boolean): boolean {
  if (running(fallback)) return false
  const i = targetIndexBroke(fallback, broke)
  const t = fallback.history[i]
  if (i <= 0 || t === null) return false
  fallback.target = t
  fallback.targetIndex = i
  fallback.phase = 'tumble'
  fallback.phaseTime = 0
  if (broke) {
    fallback.breaks += 1
  } else {
    fallback.misses += 1
  }
  Player.stopFlying(player)
  player.ignoresPlatforms = true
  player.ignoresControls = true
  fallback.events?.climbFellOff(player.x, player.y, broke)
  return true
}

/** If the target went away meanwhile, aim for the entry below it. */
function retarget(fallback: Fallback): void {
  const t = fallback.target
  if (t === null || Perch.standable(t)) return
  const i = standableAtOrBelow(fallback.history, fallback.targetIndex)
  fallback.targetIndex = i
  fallback.target = fallback.history[i]
}

/** The point to carry her to: above the target's surface (or the ground). Swift's `goal(above:)` tuple, x… */
function goalX(fallback: Fallback): number {
  const t = fallback.target
  return t === null ? fallback.puffX : Perch.surfaceX(t)
}

/** …and y. */
function goalY(fallback: Fallback, above: number): number {
  const t = fallback.target
  return t === null ? -above : t.surfaceY - above
}

function carry(fallback: Fallback, player: Player.Player, above: number): void {
  const tx = goalX(fallback)
  Player.levitate(player, goalY(fallback, above), fallback.target === null ? null : tx)
}

/**
 * The float: the point she's carried toward glides from where the puff caught her to just above
 * the target (following its drift), eased, so she drifts there gently.
 */
function glide(fallback: Fallback, player: Player.Player): void {
  const tx = goalX(fallback)
  const ty = goalY(fallback, Tuning.floatAbove)
  const u = smooth(sat(fallback.phaseTime / Tuning.floatTime))
  Player.levitate(player, lerp(fallback.catchY, ty, u), fallback.target === null ? null : lerp(fallback.catchX, tx, u))
}

function finish(fallback: Fallback, player: Player.Player): void {
  Player.release(player)
  player.ignoresPlatforms = false
  player.ignoresControls = false
  const history = historyOf(fallback)
  if (fallback.targetIndex + 1 < history.length) history.length = fallback.targetIndex + 1
  fallback.lastPerch = fallback.target
  fallback.setDownY = player.y
  fallback.hasSetDownY = true
  fallback.phase = 'idle'
  fallback.phaseTime = 0
  fallback.settledCount += 1
  fallback.events?.climbSettled(fallback.target)
}

// MARK: Drawing

/** The puff's colours (their alphas are given at each draw). */
const GLOW = Color.rgb(255, 240, 210)
const STALK = Color.rgb(255, 250, 230)
const CANOPY = Color.rgb(255, 255, 255)
const TWINKLE = Color.rgb(255, 246, 220)
const MOTE = Color.rgb(255, 236, 255)

/** The sparkly parachute puff above her head while it carries her (drawn after her body). Frame path. */
export function draw(fallback: Fallback, r: Quads.Quads, player: Player.Player): void {
  if (!(fallback.puff > 0.001)) return
  const a = smooth(fallback.puff)
  const t = fallback.time
  const x = player.pose.x + Math.sin(1.7 * t) * 10
  const feet = player.pose.feetY
  const cy = feet - Tuning.puffAbove + Math.sin(2.3 * t) * 6
  const seed = fallback.seedArt
  if (seed !== null) {
    Quads.shape(r, Shape.glow, x, cy - 10, 340, 250, GLOW, 0.42 * a, Blend.additive, 0.3)
    CloudsArt.atlasPart(r, seed.texture, seed.frame, x, cy + 110, 300, null, 0.05 * Math.sin(1.7 * t), Color.WHITE, a)
    drawMotes(r, x, cy, t, a)
    return
  }
  // The stalk down to her hands.
  Quads.shape(r, Shape.box, x, cy + 110, 4, 120, STALK, 0.7 * a, Blend.alpha, 1)
  Quads.shape(r, Shape.glow, x, cy - 10, 340, 250, GLOW, 0.42 * a, Blend.additive, 0.3)
  Quads.shape(r, Shape.disc, x, cy - 30, 230, 96, CANOPY, 0.38 * a, Blend.alpha, 0.15)
  drawRays(r, x, cy + 50, t, a)
  drawMotes(r, x, cy, t, a)
}

/** The rays of the seed's parachute, fanned like a dome round the hub, each with a twinkle at its tip. */
function drawRays(r: Quads.Quads, hubX: number, hubY: number, t: number, a: number): void {
  for (let i = 0; i < Tuning.rays; i++) {
    const u = i / (Tuning.rays - 1)
    const angle = -Math.PI * (0.1 + 0.8 * u) + Math.sin(2 * t + i) * 0.04
    const len = Tuning.rayLength * (0.8 + 0.2 * Math.sin(Math.PI * u))
    const mx = hubX + Math.cos(angle) * len / 2
    const my = hubY + Math.sin(angle) * len / 2
    Quads.shape(r, Shape.box, mx, my, len, 3, CANOPY, 0.75 * a, Blend.alpha, 1, angle)
    const tx = hubX + Math.cos(angle) * len
    const ty = hubY + Math.sin(angle) * len
    const s = 30 * (0.7 + 0.3 * Math.sin(5 * t + 1.9 * i))
    Quads.shape(r, Shape.sparkle, tx, ty, s, s, TWINKLE, 0.9 * a, Blend.additive, 0, t + i)
  }
}

/** A few motes of light drifting off the parachute. */
function drawMotes(r: Quads.Quads, x: number, cy: number, t: number, a: number): void {
  for (let i = 0; i < 4; i++) {
    const u = fract(0.6 * t + i / 4)
    const s = 26 * Math.sin(u * Math.PI)
    Quads.shape(r, Shape.sparkle, x + Math.sin(3 * t + i * 1.7) * 90, cy + 60 + 200 * u, s, s, MOTE, 0.8 * a,
      Blend.additive, 0, 2 * t)
  }
}
