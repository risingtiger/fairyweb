// Port of FairyWings/Game/Climb/Fallback.swift
// SKELETON: signatures only
// `ClimbEvents` (a protocol with defaulted members) is its own module beside this one (`climbEvents.ts`).
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Player from '../actors/player'
import type * as SkyFrame from '../clouds/skyFrame'
import type * as ClimbEvents from './climbEvents'
import type * as Perch from './perch'
import { notPorted } from '../notPorted'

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
  // + private state
}

/** A fall-back whose history is just the ground. Load time. */
export function create(): Fallback {
  return notPorted('Fallback.create')
}

/** True while she's tumbling, floating or being set down. */
export function running(_fallback: Fallback): boolean {
  return notPorted('Fallback.running')
}

/** Forgets everything: the history is just the ground again. */
export function reset(_fallback: Fallback): void {
  return notPorted('Fallback.reset')
}

/**
 * She landed on `perch` (null = the ground). Sturdy perches join the history (landing on one
 * already in it winds the history back to it); every landing becomes "where she last stood".
 * Ignored while the fall-back runs. Frame path.
 */
export function landed(_fallback: Fallback, _perch: Perch.Perch | null): void {
  return notPorted('Fallback.landed')
}

/** A perch broke (the course says so). If it's the one she last stood on, she falls back on the next `update`. */
export function perchBroke(_fallback: Fallback, _perch: Perch.Perch): void {
  return notPorted('Fallback.perchBroke')
}

/**
 * Which history entry a fall-back would carry her to now (`broke`: her perch broke under her),
 * skipping perches that have gone; 0 is the ground. (Swift `targetIndex(broke:)`, beside the stored
 * `targetIndex`.)
 */
export function targetIndexBroke(_fallback: Fallback, _broke: boolean): number {
  return notPorted('Fallback.targetIndex')
}

/** One step: watch for a miss, run the tumble, the float and the settle. Frame path. */
export function update(_fallback: Fallback, _player: Player.Player, _dt: number): void {
  return notPorted('Fallback.update')
}

/**
 * Starts a fall-back now. Returns false (and does nothing) if the target would be the ground: then
 * she just falls and lands.
 */
export function start(_fallback: Fallback, _player: Player.Player, _broke: boolean): boolean {
  return notPorted('Fallback.start')
}

/** The sparkly parachute puff above her head while it carries her (drawn after her body). Frame path. */
export function draw(_fallback: Fallback, _r: Quads.Quads, _player: Player.Player): void {
  return notPorted('Fallback.draw')
}
