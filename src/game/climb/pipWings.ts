// Port of FairyWings/Game/Climb/PipWings.swift
// NOTE: iOS draws a procedural stand-in (leaf-green butterfly shapes) when `pip-wings.png` is not
// in the bundle; the art exists, so the stand-in and its colours (`leaf`, `leafDeep`, `gold`) and
// size (`height`) are not ported. Without the sheet (headless assets in tests) only the glow and the
// sparkles are drawn. `width` stays: the glow and the sparkles are sized by it.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as Damped from '../../engine/core/damped'
import { f32, f32Add, fract, lerp, sat, smooth, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import * as Perch from './perch'
import * as TreeArt from './treeArt'

/**
 * Where the wings are in their little story. Numbered in order because the Swift enum is
 * `Comparable` by raw value (`state >= .waking`, `state < .summoned`): compare the numbers.
 * - `hidden`: not there yet (before the wings perch comes in).
 * - `resting`: resting on the wings perch, glowing, riding its drift.
 * - `waking`: caught: rising above the perch and glowing brighter (the ceremony's awaken).
 * - `summoned`: gliding to her chest (the ceremony's descend).
 * - `shrinking`: they touched her: shrinking on their way to Twinkle.
 * - `keepsake`: a little glowing keepsake floating beside Twinkle.
 * - `toPip`: gliding from beside Twinkle to Pip's back, growing to full size (the finale).
 * - `worn`: fastened on Pip's back: his wings now.
 */
export const State = { hidden: 0, resting: 1, waking: 2, summoned: 3, shrinking: 4, keepsake: 5, toPip: 6, worn: 7 } as const
export type State = (typeof State)[keyof typeof State]

/** Tunables. */
export const Tuning = {
  /** Resting, the wing roots sit this far above the perch's walking surface, world units. */
  restAbove: 130,
  /** Waking, they rise to this far above it, world units, easing there over this long, s. */
  riseAbove: 330,
  riseSmoothing: 0.7,
  /**
   * Summoned, they glide to her chest with this smoothing, seconds, swaying this far either side at
   * first (narrowing as they come), world units.
   */
  glideSmoothing: 0.45,
  glideSway: 160,
  glideNarrowFor: 2.2,
  /** They touch her once within this far of her chest, world units. */
  touchWithin: 90,
  /** The sheet is drawn this many world units per sheet pixel (like the purple wings). */
  sheetScale: 0.42,
  /** Their width, world units (sizes the glow and the sparkles' circle). */
  width: 320,
  /** A keepsake is this many times their size, reached over this long, seconds. */
  keepsakeScale: 0.3,
  shrinkFor: 1.1,
  /**
   * The keepsake floats this far from Twinkle (x away from her facing, y above), world units,
   * following with this smoothing, seconds, bobbing this far, world units.
   */
  keepsakeBehind: 74,
  keepsakeAbove: -54,
  keepsakeSmoothing: 0.35,
  keepsakeBob: 9,
  /**
   * Gliding to Pip: smoothing, seconds, arcing this high at first (flattening as they come), world
   * units; they're on his back once within this far, world units.
   */
  toPipSmoothing: 0.4,
  toPipArc: 140,
  toPipArcFor: 1.2,
  fastenWithin: 24,
  /** On Pip they're this many times their full size (he's a little smaller than she is). */
  wornScale: 0.82,
  /** Flapping: beats per second resting and fully excited; how deep (0…1). */
  flapRest: 0.6,
  flapExcited: 4.5,
  flapDepth: 0.16,
  /** Cream (Pip's palette, DESIGN §9.1): the sparkles. */
  cream: Color.rgb(250, 244, 214),
  /** Their glow. */
  glow: Color.rgb(200, 255, 170),
  /** Sparkles round them. */
  sparkles: 6,
} as const

/**
 * Pip's wings (DESIGN §1 beats 7–8, §7): stuck at the very top of the tall tree, resting on the
 * golden wings perch, glowing. When Crystal catches them they rise and glow (the wing ceremony's
 * awaken), glide to her (its descend) and, at contact, shrink into a little glowing keepsake that
 * floats beside Twinkle from then on — Crystal keeps her own purple wings; these are for Pip. Back
 * at the foot of the tree (the finale) the keepsake glides over to Pip, growing back to full size,
 * and fastens on his back.
 *
 * Drawn from `sprites/pip-wings/pip-wings` (the wings sheet format, one frame `w01` with its pivot
 * at the wing roots).
 *
 * Per step: `update` (after Twinkle). Per frame: `draw` — behind the cast while they rest
 * (`inFront` false), in front of her once they wake.
 */
export type PipWings = {
  /** The art (null: headless assets, only the glow and sparkles are drawn). */
  readonly sheet: SpriteSheet.SpriteSheet | null
  /** The sheet frame drawn (`w01`). */
  readonly frame: number
  state: State
  /** Seconds in the current state. */
  stateTime: number
  /** The wing roots now and a step ago, world units. */
  x: number
  y: number
  prevX: number
  prevY: number
  /** 0…1: how awake they are (the ceremony raises it while they wake): brighter, faster flaps. */
  excitement: number
  /** 1 full size … `keepsakeScale` as a keepsake. */
  size: number
  // Private state (this module only).
  perch: Perch.Perch | null
  /** Who they glide to and are worn by (the finale's Pip). */
  wearer: Npc.Npc | null
  /** +1: drawn as in the sheet (behind someone facing right); −1 mirrored. */
  facing: number
  growFrom: number
  readonly fx: Damped.Damped
  readonly fy: Damped.Damped
  readonly shrinkFrom: Vec2
  time: number
  flapPhase: number
}

/**
 * Pip's wings, drawn from `sheet` (frame `w01`; Swift falls back to frame 0 if it is missing; null:
 * no art, see the header). Load time.
 */
export function create(sheet: SpriteSheet.SpriteSheet | null): PipWings {
  return {
    sheet, frame: sheet === null ? 0 : SpriteSheet.frame(sheet, TreeArt.pipWingsFrame) ?? 0, state: State.hidden,
    stateTime: 0, x: 0, y: 0, prevX: 0, prevY: 0, excitement: 0, size: 1, perch: null, wearer: null, facing: 1,
    growFrom: Tuning.keepsakeScale, fx: Damped.create(0), fy: Damped.create(0), shrinkFrom: { x: 0, y: 0 }, time: 0,
    flapPhase: 0,
  }
}

/** True once they're in the world (resting or later). */
export function shown(wings: PipWings): boolean {
  return wings.state !== State.hidden
}

/** Draw them in front of her (after they wake, until Pip wears them), not behind the cast. */
export function inFront(wings: PipWings): boolean {
  return wings.state >= State.waking && wings.state !== State.worn
}

/** They're a keepsake now (or shrinking into one). */
export function isKeepsake(wings: PipWings): boolean {
  return wings.state === State.shrinking || wings.state === State.keepsake
}

/** On Pip's back. */
export function isWorn(wings: PipWings): boolean {
  return wings.state === State.worn
}

// MARK: What happens to them

/** They appear resting on `perch` (the golden wings perch drifting in). */
export function rest(wings: PipWings, perch: Perch.Perch): void {
  wings.perch = perch
  wings.state = State.resting
  wings.stateTime = 0
  place(wings, Perch.surfaceX(perch), perch.surfaceY - Tuning.restAbove)
}

/** Caught: they rise above the perch and glow (the ceremony's awaken). */
export function wake(wings: PipWings): void {
  if (wings.state !== State.resting) return
  enter(wings, State.waking)
}

/** They glide to her chest (the ceremony's descend). */
export function summon(wings: PipWings): void {
  if (!(wings.state < State.summoned)) return
  enter(wings, State.summoned)
}

const point: Vec2 = { x: 0, y: 0 }

/** True once they're close enough to her chest to count as touching her. Frame path. */
export function touching(wings: PipWings, player: Player.Player): boolean {
  if (wings.state >= State.shrinking) return true
  const c = Player.chest(player, point)
  const dx = wings.x - c.x
  const dy = wings.y - c.y
  return dx * dx + dy * dy <= Tuning.touchWithin * Tuning.touchWithin
}

/** They touched her (the ceremony's "collected"): they shrink into a keepsake that floats beside Twinkle. */
export function becomeKeepsake(wings: PipWings): void {
  if (!(wings.state < State.shrinking)) return
  wings.shrinkFrom.x = wings.x
  wings.shrinkFrom.y = wings.y
  enter(wings, State.shrinking)
}

/** They're already a keepsake floating beside Twinkle (the finale begins with them there). (Swift `startAsKeepsake(beside:)`.) */
export function startAsKeepsake(wings: PipWings, star: Sidekick.Sidekick): void {
  wings.size = Tuning.keepsakeScale
  wings.excitement = 0.6
  wings.facing = 1
  place(wings, star.x - star.face * Tuning.keepsakeBehind, star.y + Tuning.keepsakeAbove)
  enter(wings, State.keepsake)
}

/** The keepsake glides over to `elf`'s back, growing back to full size. (Swift `glide(to:)`.) */
export function glide(wings: PipWings, elf: Npc.Npc): void {
  if (wings.state !== State.keepsake && wings.state !== State.shrinking) return
  wings.wearer = elf
  wings.growFrom = wings.size
  enter(wings, State.toPip)
}

/** True once they've reached the back of whoever they glide to. Frame path. */
export function reachedWearer(wings: PipWings): boolean {
  const w = wings.wearer
  if (w === null || wings.state !== State.toPip) return wings.state === State.worn
  const b = Npc.backPoint(w, point)
  const dx = wings.x - b.x
  const dy = wings.y - b.y
  return dx * dx + dy * dy <= Tuning.fastenWithin * Tuning.fastenWithin
}

/** They fasten on his back: his wings now, following him wherever he goes. */
export function fasten(wings: PipWings): void {
  if (wings.state !== State.toPip || wings.wearer === null) return
  wings.size = Tuning.wornScale
  enter(wings, State.worn)
}

function enter(wings: PipWings, s: State): void {
  wings.state = s
  wings.stateTime = 0
}

function place(wings: PipWings, x: number, y: number): void {
  wings.x = x
  wings.y = y
  wings.prevX = x
  wings.prevY = y
  Damped.reset(wings.fx, x)
  Damped.reset(wings.fy, y)
}

// MARK: Step

/** One step: ride the perch, rise, glide to her, shrink, follow Twinkle. Frame path. */
export function update(wings: PipWings, dt: number, player: Player.Player, star: Sidekick.Sidekick): void {
  wings.prevX = wings.x
  wings.prevY = wings.y
  if (wings.state === State.hidden) return
  wings.time += dt
  wings.stateTime = f32Add(wings.stateTime, dt)
  const rate = lerp(Tuning.flapRest, Tuning.flapExcited, sat(wings.excitement))
  wings.flapPhase = fract(wings.flapPhase + rate * dt)
  switch (wings.state) {
    case State.resting:
      if (wings.perch === null) return
      wings.x = Perch.surfaceX(wings.perch)
      wings.y = wings.perch.surfaceY - Tuning.restAbove
      Damped.reset(wings.fx, wings.x)
      Damped.reset(wings.fy, wings.y)
      return
    case State.waking:
      if (wings.perch === null) return
      wings.x = Damped.follow(wings.fx, Perch.surfaceX(wings.perch), Tuning.riseSmoothing, dt)
      wings.y = Damped.follow(wings.fy, wings.perch.surfaceY - Tuning.riseAbove, Tuning.riseSmoothing, dt)
      return
    case State.summoned:
      glideToHer(wings, dt, player)
      return
    case State.toPip:
      glideToPip(wings, dt)
      return
    case State.worn: {
      const w = wings.wearer
      if (w === null) return
      const b = Npc.backPoint(w, point)
      wings.x = b.x
      wings.y = b.y
      Damped.reset(wings.fx, wings.x)
      Damped.reset(wings.fy, wings.y)
      wings.facing = w.facing
      return
    }
    case State.shrinking:
    case State.keepsake:
      followTwinkle(wings, dt, star)
      return
  }
}

function glideToHer(wings: PipWings, dt: number, player: Player.Player): void {
  const c = Player.chest(player, point)
  const narrow = 1 - sat(wings.stateTime / Tuning.glideNarrowFor)
  const sway = Tuning.glideSway * narrow * Math.sin(2.4 * wings.stateTime)
  wings.x = Damped.follow(wings.fx, c.x + sway, Tuning.glideSmoothing, dt)
  wings.y = Damped.follow(wings.fy, c.y, Tuning.glideSmoothing, dt)
}

function glideToPip(wings: PipWings, dt: number): void {
  const w = wings.wearer
  if (w === null) return
  const b = Npc.backPoint(w, point)
  const arc = Tuning.toPipArc * (1 - sat(wings.stateTime / Tuning.toPipArcFor))
  wings.x = Damped.follow(wings.fx, b.x, Tuning.toPipSmoothing, dt)
  wings.y = Damped.follow(wings.fy, b.y - arc, Tuning.toPipSmoothing, dt)
  wings.size = lerp(wings.growFrom, Tuning.wornScale, smooth(sat(wings.stateTime / Tuning.toPipArcFor)))
  wings.excitement = Math.max(wings.excitement, 0.8)
  wings.facing = w.facing
}

function followTwinkle(wings: PipWings, dt: number, star: Sidekick.Sidekick): void {
  if (wings.state === State.shrinking && wings.stateTime >= f32(Tuning.shrinkFor)) enter(wings, State.keepsake)
  const k = wings.state === State.keepsake ? 1 : smooth(sat(wings.stateTime / Tuning.shrinkFor))
  wings.size = lerp(1, Tuning.keepsakeScale, k)
  wings.excitement = Math.max(wings.excitement, 0.6)
  const tx = star.x - star.face * Tuning.keepsakeBehind
  const ty = star.y + Tuning.keepsakeAbove + Tuning.keepsakeBob * Math.sin(2.1 * wings.time)
  wings.x = Damped.follow(wings.fx, tx, Tuning.keepsakeSmoothing, dt)
  wings.y = Damped.follow(wings.fy, ty, Tuning.keepsakeSmoothing, dt)
}

// MARK: Drawing

/**
 * The wings with their glow and sparkles (world view). Worn, they follow his back exactly, between
 * steps too. Frame path.
 */
export function draw(wings: PipWings, r: Quads.Quads, alpha: number): void {
  if (wings.state === State.hidden) return
  let px = lerp(wings.prevX, wings.x, alpha)
  let py = lerp(wings.prevY, wings.y, alpha)
  if (wings.state === State.worn && wings.wearer !== null) {
    const b = Npc.backPointAlpha(wings.wearer, alpha, point)
    px = b.x
    py = b.y
  }
  const s = wings.size
  const e = sat(wings.excitement)
  const t = wings.time
  const flap = 1 - Tuning.flapDepth * (0.5 + 0.5 * Math.sin(TAU * wings.flapPhase)) * (0.6 + 0.4 * e)
  const pulse = 0.5 + 0.5 * Math.sin(3 * t)
  const keepsake = isKeepsake(wings)
  const worn = isWorn(wings)
  // The glow (brighter as they wake; a keepsake glows hardest for its size; worn, softly).
  const gs = (Tuning.width * 1.7 + 80 * e) * s * (keepsake ? 1.6 : 1)
  const glowAlpha = (0.35 + 0.25 * e + 0.1 * pulse) * (worn ? 0.45 : 1)
  Quads.shape(r, Shape.glow, px, py - 20 * s, gs, gs * 0.85, Tuning.glow, glowAlpha, Blend.additive, 0.4)
  if (wings.sheet !== null) {
    const sc = Tuning.sheetScale * s
    Quads.spriteScaled(r, wings.sheet, wings.frame, px, py, sc * flap * wings.facing, sc, Color.WHITE, 1, Blend.alpha, 0, 0,
      0.15 * e * pulse)
  }
  // Sparkles circling them.
  const n = keepsake || worn ? 3 : Tuning.sparkles
  for (let i = 0; i < n; i++) {
    const a = TAU * i / n + 0.9 * t
    const rr = (Tuning.width * 0.55 + 20 * Math.sin(2 * t + i)) * s
    const ss = (30 + 14 * Math.sin(4 * t + 1.7 * i)) * Math.max(s, 0.5)
    Quads.shape(r, Shape.sparkle, px + Math.cos(a) * rr, py - 30 * s + Math.sin(a) * rr * 0.6, ss, ss, Tuning.cream, 0.85,
      Blend.additive, 0, t + i)
  }
}
