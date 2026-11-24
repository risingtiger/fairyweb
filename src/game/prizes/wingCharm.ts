// Port of FairyWings/Game/Prizes/WingCharm.swift
import * as Damped from '../../engine/core/damped'
import { approach, lerp, sat, TAU } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Player from '../actors/player'
import type * as Wings from './wings'
import type * as WingStyle from './wingStyle'

/** Spec 10.11. */
export const Tuning = {
  /** Bob: ± world units at 2 rad/s. */
  bob: 18,
  /** Flap speed: base + per unit of excitement, rad/s. */
  flapBase: 5,
  flapExcited: 27,
  /** Flying away: smoothing x / y (s), sideways flutter (world units), hidden after (s). */
  awaySmoothingX: 0.9,
  awaySmoothingY: 1.1,
  awayFlutter: 30,
  awayHideAfter: 4,
  awayMaxExcite: 0.7,
  /** Emerging: grows per second, rises with this smoothing (s). */
  growRate: 1.4,
  emergeSmoothing: 0.45,
  /** Summoned: aims at her chest (this far above her feet); smoothing x / y (s); sway. */
  summonAbove: 170,
  summonSmoothingX: 0.7,
  summonSmoothingY: 1.3,
  summonSway: 110,
  summonFar: 450,
  /** Excitement rises to its target over this long, seconds. */
  exciteTime: 0.7,
  /** Touch box: |dx| < 150, |her y − 150 − charm y| < 190. */
  touchX: 150,
  touchAbove: 150,
  touchY: 190,
} as const

/**
 * A pair of wings floating in the air as a glowing pickup (spec 10.11, 10.9): it bobs and
 * flutters, can fly away to hide, emerge from a burst, get excited, be summoned to spiral down
 * to her, and be collected by touching her.
 *
 * Per step: `update(charm, dt, player)` (it checks the touch itself and calls `onCollected`).
 * Per frame: `draw(charm, r, alpha)`. Fields the Swift marks `private(set)` are read only
 * outside this module.
 */
export type WingCharm = {
  readonly style: WingStyle.WingStyle
  /** Base position (the bob is added on top), world units; last step's for interpolation. */
  x: number
  y: number
  prevX: number
  prevY: number
  /** Its own clock (starts at x × 0.001 so neighbours bob out of step). */
  time: number
  /** 0 calm … 1 thrilled. */
  excite: number
  /** 0 … 1 while it grows in after emerging. */
  grown: number
  flap: number
  /** Locked charms can't be grabbed (unless summoned). Writable. */
  locked: boolean
  /** Writable. */
  hidden: boolean
  collected: boolean
  /** Flying away to hide. */
  flying: boolean
  /** Spiralling down to her. */
  summoned: boolean
  /** Waiting where it rose to after emerging. */
  emerged: boolean
  /** If set, `excite` rises (or falls) toward it over 0.7 s (the ceremony's awaken). Writable. */
  excitement: number | null
  /** Called once when she touches it. Set once at load. */
  onCollected: ((charm: WingCharm) => void) | null
  // Private state (this module only).
  readonly art: Wings.Art | null
  readonly dx: Damped.Damped
  readonly dy: Damped.Damped
  awayX: number
  awayY: number
  awayTime: number
  riseTo: number
}

/**
 * Defaults: prevX, prevY = x, y; time x × 0.001; excite 0; grown 1; flap 0; hidden, collected, flying,
 * summoned, emerged false; excitement null; onCollected null.
 */
export function create(style: WingStyle.WingStyle, x: number, y: number, art: Wings.Art | null, locked = true): WingCharm {
  return {
    style, x, y, prevX: x, prevY: y, time: x * 0.001, excite: 0, grown: 1, flap: 0, locked, hidden: false,
    collected: false, flying: false, summoned: false, emerged: false, excitement: null, onCollected: null,
    art, dx: Damped.create(x), dy: Damped.create(y), awayX: 0, awayY: 0, awayTime: 0, riseTo: 0,
  }
}

/** Where it's drawn and touch-tested: the base y plus the bob. */
export function currentY(charm: WingCharm): number {
  return charm.y + Tuning.bob * Math.sin(2 * charm.time)
}

/** Flutters away to (x, y) and hides after 4 s. */
export function flyAway(charm: WingCharm, x: number, y: number): void {
  charm.flying = true
  charm.summoned = false
  charm.emerged = false
  charm.awayX = x
  charm.awayY = y
  charm.awayTime = 0
  Damped.reset(charm.dx, charm.x)
  Damped.reset(charm.dy, charm.y)
}

/** Grows out of a burst at (x, y), rising to `riseTo`, locked, and waits there to be summoned. */
export function emerge(charm: WingCharm, x: number, y: number, riseTo: number): void {
  charm.x = x
  charm.y = y
  charm.prevX = x
  charm.prevY = y
  Damped.reset(charm.dx, x)
  Damped.reset(charm.dy, y)
  charm.hidden = false
  charm.collected = false
  charm.flying = false
  charm.summoned = false
  charm.locked = true
  charm.grown = 0
  charm.emerged = true
  charm.riseTo = riseTo
}

/**
 * Spirals down to her (a wide lazy sway that narrows as it arrives); touching then collects it
 * even if locked.
 */
export function summon(charm: WingCharm, _player: Player.Player): void {
  charm.summoned = true
  charm.flying = false
  charm.emerged = false
  charm.hidden = false
  Damped.reset(charm.dx, charm.x)
  Damped.reset(charm.dy, charm.y)
}

/** True if she touches it and it can be taken (spec 10.11 "Touch"). */
export function touching(charm: WingCharm, player: Player.Player): boolean {
  if (charm.hidden || charm.collected || charm.flying || !(!charm.locked || charm.summoned)) return false
  return Math.abs(player.x - charm.x) < Tuning.touchX &&
    Math.abs(player.y - Tuning.touchAbove - currentY(charm)) < Tuning.touchY
}

/** Takes it (calls `onCollected` once). */
export function collect(charm: WingCharm): void {
  if (charm.collected) return
  charm.collected = true
  charm.summoned = false
  if (charm.onCollected !== null) charm.onCollected(charm)
}

/** One step. With a player, a touch collects it. */
export function update(charm: WingCharm, dt: number, player: Player.Player | null): void {
  charm.prevX = charm.x
  charm.prevY = charm.y
  charm.time += dt
  charm.flap += dt * (Tuning.flapBase + Tuning.flapExcited * charm.excite)
  if (charm.excitement !== null) charm.excite = approach(charm.excite, charm.excitement, dt / Tuning.exciteTime)

  if (charm.flying) {
    stepAway(charm, dt)
  } else if (charm.summoned && player !== null) {
    const target = player.y - Tuning.summonAbove
    const far = sat(Math.abs(target - charm.y) / Tuning.summonFar)
    charm.x = Damped.follow(charm.dx, player.x + Math.sin(2.1 * charm.time) * Tuning.summonSway * far,
      Tuning.summonSmoothingX, dt)
    charm.y = Damped.follow(charm.dy, target, Tuning.summonSmoothingY, dt)
  } else if (charm.emerged) {
    charm.y = Damped.follow(charm.dy, charm.riseTo, Tuning.emergeSmoothing, dt)
  }
  if (charm.grown < 1) charm.grown = Math.min(1, charm.grown + Tuning.growRate * dt)

  if (player !== null && touching(charm, player)) collect(charm)
}

// Swift keeps it in 32-bit `Float`s; flying away hides after exactly 480 steps, which ends on one
// side of 4 s in `Float` and on the other in doubles, so that clock counts in 32 bits to hide on
// the same step as on iOS (see Player.step).
const f32 = Math.fround

/** Flying away: flutters toward its hiding place, excited, and hides after 4 s. */
function stepAway(charm: WingCharm, dt: number): void {
  charm.awayTime = f32(charm.awayTime + f32(dt))
  charm.x = Damped.follow(charm.dx, charm.awayX + Math.sin(5 * charm.awayTime) * Tuning.awayFlutter,
    Tuning.awaySmoothingX, dt)
  charm.y = Damped.follow(charm.dy, charm.awayY, Tuning.awaySmoothingY, dt)
  charm.excite = Math.min(Tuning.awayMaxExcite, charm.awayTime)
  if (charm.awayTime < Tuning.awayHideAfter) return
  charm.hidden = true
  charm.flying = false
}

/** Colours (each drawn with the alpha given at the call). */
const COLUMN = Color.rgb(255, 210, 250)
const HOT = Color.rgb(255, 225, 252)
const EXCITED = Color.rgb(240, 225, 255)
const SPARKLE = Color.rgb(255, 245, 255)

/** Draws it (nothing while hidden or collected). */
export function draw(charm: WingCharm, r: Quads.Quads, alpha: number): void {
  if (charm.hidden || charm.collected) return
  const t = charm.time
  const excite = charm.excite
  const style = charm.style
  const cx = lerp(charm.prevX, charm.x, alpha)
  const cy = lerp(charm.prevY, charm.y, alpha) + Tuning.bob * Math.sin(2 * t)
  const pulse = 0.5 + 0.5 * Math.sin(3 * t)
  const g = charm.grown * (2 - charm.grown)
  const big = (style.tier > 1 ? 1 : 0.82) * (1 + 0.5 * excite) * g
  const every = 1.6 - 0.8 * excite
  const ring = (t % every) / every

  // A column of light so it reads from across the screen, its glow, a hot middle, a ring.
  Quads.shape(r, Shape.glow, cx, cy + 40, 150 * big, 900, COLUMN, 0.22 + 0.08 * pulse + 0.2 * excite, Blend.additive, 0.4)
  const gs = (380 + 40 * pulse) * big
  Quads.shape(r, Shape.glow, cx, cy, gs, gs, style.glow, 0.6, Blend.alpha, 0)
  Quads.shape(r, Shape.glow, cx, cy, 220 * big, 220 * big, HOT, 0.6, Blend.additive, 1)
  const rs = (120 + 320 * ring) * big
  Quads.shape(r, Shape.ring, cx, cy, rs, rs, style.glow, 0.7 * (1 - ring), Blend.alpha, 0.08)

  // Sparkles behind, the wings, sparkles in front.
  drawSparkles(charm, r, cx, cy, big, false)
  const art = charm.art
  if (art !== null) {
    const sweep = 1 - (0.3 + 0.28 * excite) * (0.5 - 0.5 * Math.cos(charm.flap))
    const sx = style.charmScale * sweep * g
    const sy = style.charmScale * g
    const rot = Math.sin(1.3 * t) * 0.08
    Quads.spriteScaled(r, art.sheet, art.frame, cx + 30, cy, sx, sy, Color.WHITE, 1, Blend.alpha, rot)
    if (excite > 0.001) {
      Quads.spriteScaled(r, art.sheet, art.frame, cx + 30, cy, sx, sy, EXCITED, excite * (0.3 + 0.2 * Math.sin(charm.flap)),
        Blend.additive, rot)
    }
  }
  drawSparkles(charm, r, cx, cy, big, true)
}

/** 3 sparkles always, 5 more as it gets excited, orbiting in a flat ellipse. */
function drawSparkles(charm: WingCharm, r: Quads.Quads, cx: number, cy: number, big: number, front: boolean): void {
  const t = charm.time
  const excite = charm.excite
  const spin = t * (1.8 + 2.4 * excite)
  for (let i = 0; i < 8; i++) {
    const extra = i >= 3
    const show = extra ? excite : 1
    if (!(show > 0.01)) continue
    const a = extra ? spin + 0.4 + (i - 3) * TAU / 8 : spin + i * TAU / 3
    const s = Math.sin(a)
    if ((s > 0) !== front) continue
    const size = (s > 0 ? 46 : 34) * (1 + 0.3 * excite)
    Quads.shape(r, Shape.sparkle, cx + Math.cos(a) * 150 * big, cy + s * 52 * big, size, size, SPARKLE, 0.95 * show,
      Blend.additive, 0, 2 * t)
  }
}
