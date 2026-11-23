// Port of FairyWings/Game/Actors/Sidekick.swift
// SKELETON: signatures only
// `StarFace`, declared in Sidekick.swift, has a member of its own: actors/starFace.ts.
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as Player from './player'
import type * as StarFace from './starFace'

/** Spec 5.2. */
export const Tuning = {
  /** World units per sheet pixel. */
  scale: 0.4,
  /** Follow point from her feet: (−125 × facing, −345); asleep (−150 × facing) on the grass. */
  followX: -125,
  followY: -345,
  sleepX: -150,
  sleepY: -70,
  /** Follow smoothing x / y, awake and asleep, seconds. */
  smoothX: 0.42,
  smoothY: 0.5,
  sleepSmoothX: 1.2,
  sleepSmoothY: 1.4,
  /** Bob ± world units at 2.4 rad/s (asleep ±5 at 1.3 rad/s). */
  bob: 14,
  /** Falls asleep after this long without input, seconds. */
  sleepAfter: 8,
  /** Expressions: dash above this speed, float above 160, fidget below 200 (units/s). */
  dashSpeed: 560,
  floatSpeed: 160,
  fidgetBelow: 200,
  /** Clearance under the sentence zone, and the zone's side margin, world units. */
  clearance: 80,
  avoidMargin: 100,
  /** Faces its motion above this speed, units/s. */
  faceMotion: 60,
  /** Squash spring and kicks. */
  squashStiffness: 220,
  squashDamping: 12,
  turnKick: 2.5,
  reactKick: -3,
  talkKick: -1.4,
  talkEvery: 0.26,
  /** Blink (happy face) 0.16 s every random 2.5–5.5 s; fidgets every 5–9 s for 0.9–1.6 s. */
  blinkTime: 0.16,
  blinkEvery: closed(2.5, 5.5),
  fidgetEvery: closed(5, 9),
  fidgetFor: closed(0.9, 1.6),
  /** An `ouch` shakes it for this long, seconds. */
  shakeTime: 0.5,
  /** Trail sparkles while faster than this, units/s. */
  trailAbove: 140,
  /** RNG seed. */
  seed: 99,
} as const

/**
 * A world-space zone it keeps out of (under the sentence): x from `left` to `right`, above
 * `bottom`. The margins (100 either side, 80 below) are added for you.
 */
export type Avoid = {
  left: number
  right: number
  bottom: number
}

/**
 * Twinkle, the star sidekick (spec 5.2): floats behind her shoulder on soft springs, falls asleep
 * beside her when she idles, shows reactions, never floats in front of the sentence, and leaves a
 * sparkly trail when it zooms.
 *
 * Per step: `update(star, dt, player)` after the player. Per frame: `updatePose(star, alpha)`
 * (gives `px`, `py` for the star orbs), then `draw(star, r)`. Fields the Swift marks
 * `private(set)` are read only outside this module.
 */
export type Sidekick = {
  x: number
  y: number
  prevX: number
  prevY: number
  vx: number
  vy: number
  /** +1 right, −1 left. */
  face: number
  asleep: boolean
  /** What it shows this step. */
  expression: StarFace.StarFace
  /** Its interpolated position this frame (after `updatePose`), without bob or shake. */
  px: number
  py: number
  /** The sentence zone to keep out of (null = none). Writable. */
  avoid: Avoid | null
  /** It has lines of its own (none in the meadow): bounces while true. Writable. */
  talking: boolean
  /** Called with each trail sparkle's position (STAR_TRAIL). Set once at load. */
  onTrail: ((x: number, y: number) => void) | null
  readonly sheet: SpriteSheet.SpriteSheet | null
  // + private state
}

/**
 * Defaults: x, y, prevX, prevY, vx, vy 0; face 1; asleep false; expression `StarFace.idle`; px, py 0;
 * avoid null; talking false; onTrail null.
 */
export function create(sheet: SpriteSheet.SpriteSheet | null = null): Sidekick {
  void sheet
  return notPorted('Sidekick.init')
}

/** Jumps to its follow point beside the player, at rest. Swift `reset(near:)`. */
export function reset(star: Sidekick, player: Player.Player): void {
  void [star, player]
  return notPorted('Sidekick.reset')
}

/**
 * Shows a reaction for `seconds` (kicking its squash), optionally followed by another (`next`
 * for `nextSeconds`). `ouch` also shakes it. Reactions beat every other expression.
 */
export function react(star: Sidekick, kind: StarFace.StarFace, seconds: number, next: StarFace.StarFace | null = null, nextSeconds = 0): void {
  void [star, kind, seconds, next, nextSeconds]
  return notPorted('Sidekick.react')
}

/** True while a reaction shows. */
export function reacting(star: Sidekick): boolean {
  void star
  return notPorted('Sidekick.reacting')
}

/** One step: follow her on springs, pick the expression, shed trail sparkles. */
export function update(star: Sidekick, dt: number, player: Player.Player): void {
  void [star, dt, player]
  return notPorted('Sidekick.update')
}

/** Interpolated position for this frame (also what the star orbs swirl round). */
export function updatePose(star: Sidekick, alpha: number): void {
  void [star, alpha]
  return notPorted('Sidekick.updatePose')
}

/** Its warm glow, then the star. */
export function draw(star: Sidekick, r: Quads.Quads): void {
  void [star, r]
  return notPorted('Sidekick.draw')
}
