// Port of FairyWings/Game/Actors/Sidekick.swift
// `StarFace`, declared in Sidekick.swift, has a member of its own: actors/starFace.ts.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import * as Damped from '../../engine/core/damped'
import { clamp, lerp } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Spring from '../../engine/core/spring'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Player from './player'
import * as StarFace from './starFace'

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
  // Private state (this module only).
  readonly dx: Damped.Damped
  readonly dy: Damped.Damped
  readonly squash: Spring.Spring
  readonly rng: Rng.Rng
  time: number
  reaction: StarFace.StarFace | null
  reactionLeft: number
  nextReaction: StarFace.StarFace | null
  nextSeconds: number
  shakeLeft: number
  blinkIn: number
  blinkLeft: number
  fidgetIn: number
  fidget: StarFace.StarFace | null
  fidgetLeft: number
  trailClock: number
  talkClock: number
  /** Sheet frame per `StarFace`. */
  readonly frames: readonly number[]
}

/**
 * Defaults: x, y, prevX, prevY, vx, vy 0; face 1; asleep false; expression `StarFace.idle`; px, py 0;
 * avoid null; talking false; onTrail null.
 */
export function create(sheet: SpriteSheet.SpriteSheet | null = null): Sidekick {
  const rng = Rng.create(Tuning.seed)
  const frames = StarFace.allStarFaces.map((f) => (sheet === null ? null : SpriteSheet.frame(sheet, StarFace.frameName(f))) ?? f)
  const blinkIn = Rng.range(rng, Tuning.blinkEvery.lowerBound, Tuning.blinkEvery.upperBound)
  const fidgetIn = Rng.range(rng, Tuning.fidgetEvery.lowerBound, Tuning.fidgetEvery.upperBound)
  return {
    x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, face: 1, asleep: false, expression: StarFace.StarFace.idle, px: 0, py: 0,
    avoid: null, talking: false, onTrail: null, sheet,
    dx: Damped.create(), dy: Damped.create(), squash: Spring.create(Tuning.squashStiffness, Tuning.squashDamping), rng,
    time: 0, reaction: null, reactionLeft: 0, nextReaction: null, nextSeconds: 0, shakeLeft: 0, blinkIn, blinkLeft: 0,
    fidgetIn, fidget: null, fidgetLeft: 0, trailClock: 0, talkClock: 0, frames,
  }
}

/** Jumps to its follow point beside the player, at rest. Swift `reset(near:)`. */
export function reset(star: Sidekick, player: Player.Player): void {
  star.x = player.x + Tuning.followX * player.facing
  star.y = player.y + Tuning.followY
  star.prevX = star.x
  star.prevY = star.y
  star.px = star.x
  star.py = star.y
  star.vx = 0
  star.vy = 0
  Damped.reset(star.dx, star.x)
  Damped.reset(star.dy, star.y)
  star.face = player.facing
}

/**
 * Shows a reaction for `seconds` (kicking its squash), optionally followed by another (`next`
 * for `nextSeconds`). `ouch` also shakes it. Reactions beat every other expression.
 */
export function react(star: Sidekick, kind: StarFace.StarFace, seconds: number, next: StarFace.StarFace | null = null, nextSeconds = 0): void {
  star.reaction = kind
  star.reactionLeft = f32(seconds)
  star.nextReaction = next
  star.nextSeconds = nextSeconds
  Spring.kick(star.squash, Tuning.reactKick)
  if (kind === StarFace.StarFace.ouch) star.shakeLeft = Tuning.shakeTime
}

/** True while a reaction shows. */
export function reacting(star: Sidekick): boolean {
  return star.reaction !== null
}

// Swift keeps it in 32-bit `Float`s; a reaction's countdown runs whole numbers of 1/120 s steps
// (0.5 s is 60), which end on one side of 0 in `Float` and on the other in doubles, so it counts in
// 32 bits to end on the same step as on iOS (see Player.step).
const f32 = Math.fround

/** One step: follow her on springs, pick the expression, shed trail sparkles. */
export function update(star: Sidekick, dt: number, player: Player.Player): void {
  star.prevX = star.x
  star.prevY = star.y
  star.time += dt

  // Reactions count down (and hand over to a queued follow-up).
  if (star.reaction !== null) countDownReaction(star, dt)
  star.shakeLeft = Math.max(0, star.shakeLeft - dt)

  star.asleep = !star.talking && player.idleTime > Tuning.sleepAfter && player.grounded && star.reaction === null

  // Where it wants to be.
  followHer(star, dt, player)
  const speed = Math.sqrt(star.vx * star.vx + star.vy * star.vy)

  // Facing: its motion when moving, else toward her (or her facing).
  turnToFace(star, player)

  // Blinks and fidgets.
  stepBlink(star, dt)
  stepFidget(star, dt, speed)

  // The expression, in priority order.
  star.expression = pickExpression(star, speed)

  if (star.talking) {
    star.talkClock += dt
    if (star.talkClock >= Tuning.talkEvery) {
      star.talkClock -= Tuning.talkEvery
      Spring.kick(star.squash, Tuning.talkKick)
    }
  }
  Spring.update(star.squash, dt)

  // The trail.
  shedTrail(star, dt, speed)
}

function countDownReaction(star: Sidekick, dt: number): void {
  star.reactionLeft = f32(star.reactionLeft - f32(dt))
  if (star.reactionLeft > 0) return
  const n = star.nextReaction
  if (n === null) {
    star.reaction = null
    return
  }
  star.reaction = n
  star.reactionLeft = f32(star.nextSeconds)
  star.nextReaction = null
  Spring.kick(star.squash, Tuning.reactKick)
}

/** Glides toward its follow point (or its sleeping spot), kept under the sentence zone. */
function followHer(star: Sidekick, dt: number, player: Player.Player): void {
  let tx: number
  let ty: number
  let sx: number
  let sy: number
  if (star.asleep) {
    tx = player.x + Tuning.sleepX * player.facing
    ty = Tuning.sleepY
    sx = Tuning.sleepSmoothX
    sy = Tuning.sleepSmoothY
  } else {
    tx = player.x + Tuning.followX * player.facing
    ty = player.y + Tuning.followY
    sx = Tuning.smoothX
    sy = Tuning.smoothY
  }
  const a = star.avoid
  if (a !== null && tx > a.left - Tuning.avoidMargin && tx < a.right + Tuning.avoidMargin) {
    ty = Math.max(ty, a.bottom + Tuning.clearance)
  }
  star.x = Damped.follow(star.dx, tx, sx, dt)
  star.y = Damped.follow(star.dy, ty, sy, dt)
  star.vx = star.dx.velocity
  star.vy = star.dy.velocity
}

function turnToFace(star: Sidekick, player: Player.Player): void {
  let newFace: number
  if (Math.abs(star.vx) > Tuning.faceMotion) {
    newFace = star.vx > 0 ? 1 : -1
  } else if (Math.abs(player.x - star.x) > 10) {
    newFace = player.x > star.x ? 1 : -1
  } else {
    newFace = player.facing
  }
  if (newFace === star.face) return
  star.face = newFace
  Spring.kick(star.squash, Tuning.turnKick)
}

function stepBlink(star: Sidekick, dt: number): void {
  if (star.blinkLeft > 0) {
    star.blinkLeft -= dt
    return
  }
  star.blinkIn -= dt
  if (star.blinkIn > 0) return
  star.blinkLeft = Tuning.blinkTime
  star.blinkIn = Rng.range(star.rng, Tuning.blinkEvery.lowerBound, Tuning.blinkEvery.upperBound)
}

function stepFidget(star: Sidekick, dt: number, speed: number): void {
  if (star.fidgetLeft > 0) {
    star.fidgetLeft -= dt
    if (star.fidgetLeft <= 0) star.fidget = null
    return
  }
  star.fidgetIn -= dt
  if (star.fidgetIn > 0) return
  star.fidgetIn = Rng.range(star.rng, Tuning.fidgetEvery.lowerBound, Tuning.fidgetEvery.upperBound)
  if (!(speed < Tuning.fidgetBelow)) return
  star.fidget = Rng.chance(star.rng, 0.6) ? StarFace.StarFace.curious : StarFace.StarFace.twinkle
  star.fidgetLeft = Rng.range(star.rng, Tuning.fidgetFor.lowerBound, Tuning.fidgetFor.upperBound)
}

function pickExpression(star: Sidekick, speed: number): StarFace.StarFace {
  if (star.reaction !== null) return star.reaction
  if (star.asleep) return StarFace.StarFace.sleep
  if (speed > Tuning.dashSpeed) return StarFace.StarFace.dash
  if (star.blinkLeft > 0) return StarFace.StarFace.happy
  if (star.fidget !== null && speed < Tuning.fidgetBelow) return star.fidget
  return speed > Tuning.floatSpeed ? StarFace.StarFace.float : StarFace.StarFace.idle
}

function shedTrail(star: Sidekick, dt: number, speed: number): void {
  if (!(speed > Tuning.trailAbove)) {
    star.trailClock = 0
    return
  }
  star.trailClock -= dt
  if (star.trailClock > 0) return
  star.trailClock = clamp(28 / speed, 0.03, 0.12)
  if (star.onTrail !== null) star.onTrail(star.x - (star.vx >= 0 ? 1 : -1) * 30, star.y + 10)
}

/** Interpolated position for this frame (also what the star orbs swirl round). */
export function updatePose(star: Sidekick, alpha: number): void {
  star.px = lerp(star.prevX, star.x, alpha)
  star.py = lerp(star.prevY, star.y, alpha)
}

/** Its warm glow's colour (alpha 0.42 awake, 0.25 asleep). */
const GLOW = Color.rgb(255, 196, 236)

/** Its warm glow, then the star. */
export function draw(star: Sidekick, r: Quads.Quads): void {
  const t = star.time
  const shake = star.shakeLeft / Tuning.shakeTime
  const bob = star.asleep ? Math.sin(1.3 * t) * 5 : Math.sin(2.4 * t) * Tuning.bob
  const dx = star.px + Math.sin(70 * t) * 6 * shake
  const dy = star.py + bob
  const gs = 210 + 30 * (0.5 + 0.5 * Math.sin(3.1 * t))
  Quads.shape(r, Shape.glow, dx, dy, gs, gs, GLOW, star.asleep ? 0.25 : 0.42, Blend.additive, 0.5)
  const sheet = star.sheet
  if (sheet === null) return
  const s = star.squash.value
  const rot = clamp(star.vy * 0.0004, -0.3, 0.3) * star.face + Math.sin(1.7 * t) * 0.05
  Quads.spriteScaled(r, sheet, star.frames[star.expression], dx, dy, Tuning.scale * (1 + 0.05 * s) * star.face,
    Tuning.scale * (1 - 0.05 * s), Color.WHITE, 1, Blend.alpha, rot)
}
