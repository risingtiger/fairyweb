// Port of FairyWings/Game/Clouds/TwinkleFairy.swift
// The file's other types are their own modules: `Glide` (glide.ts), `FreeFlight`
// (freeFlight.ts), `HoverLoop` (hoverLoop.ts).
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { fract, lerp, TAU, type Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend } from '../../engine/render/shape'
import * as Glide from './glide'
import * as HoverLoop from './hoverLoop'

/** Tunables. */
export const Tuning = {
  /**
   * World units per sheet pixel: `process_castle.py` makes her standing figure 640 px tall, so
   * she stands 345 units (Crystal and Pip are about 305).
   */
  scale: 345.0 / 640,
  /** Her wings: world units per wing-sheet pixel, and how far they fold as they beat. */
  wingsScale: 0.62,
  fold: 0.3,
  /** Wingbeats per second, flying and standing. */
  flapFlying: 3.2,
  flapResting: 0.6,
  /** Hovering, she bobs this high at this rate (rad/s). */
  bob: 14,
  bobRate: 2.1,
  /** Her mouth (talking): frames swap this many times a second. */
  chatter: 7,
  /** The back socket when the sheet has none: from her feet, sheet pixels (facing right). */
  backFallback: { x: -45, y: -422 },
  /** The stand-in's height, world units. */
  height: 345,
} as const

/**
 * Twinkle the fairy (docs/level3/DESIGN.md §10.2), whose castle it is: Pip's friend, a little
 * taller and more delicate than Crystal, all in yellow, with big see-through wings dotted with
 * every colour. She waits on her balcony, flies up to meet them, talks, flies back down with them
 * and points out the dragon. In the air she plays her hover loop (her fly frames without it).
 * Drawn side-on (facing right in the art, mirrored to face left), her wings (`twinkle-wings`, one
 * frame with its pivot at the root) on her back socket, flapping.
 */
export type TwinkleFairy = {
  /**
   * Her fight frames (`twinkle-fight`: drawn at her scale, the pivot on her feet like her own
   * sheet's), with their back and spine sockets (her wings tilt with her spine).
   */
  readonly fightSheet: SpriteSheet.SpriteSheet | null
  /** The dragon fights: a frame of `fightSheet` shown instead of her own (null: her own, the start). */
  fightFrame: number | null
  /** Feet, world units, now and a step ago. Read only. All start 0. */
  x: number
  y: number
  prevX: number
  prevY: number
  /** Starts 1. */
  facing: number
  /** In the air (flying or hovering) rather than standing. Read only. The four flags below start false. */
  flying: boolean
  /** Saying a line. */
  talking: boolean
  /** Saying hello: her hand goes up and stays up until the greeting is over. */
  greeting: boolean
  /** Pointing out the dragon (standing). */
  pointing: boolean
  sheet: SpriteSheet.SpriteSheet | null
  wingsSheet: SpriteSheet.SpriteSheet | null
  fStand: number
  fStand2: number
  fTalk: number
  fFly1: number
  fFly2: number
  fFlyTalk: number
  fPoint: number
  backSocket: number | null
  hoverLoop: HoverLoop.HoverLoop | null
  fightBack: number | null
  fightSpine: number | null
  glide: Glide.Glide | null
  /** Where she hovers when no glide moves her. */
  hoverAt: Vec2
  landing: boolean
  /** Swift `landFacing: Float?`. */
  landFacing: number | null
  time: number
  flap: number
}

/**
 * Her sheet, her wings' and (the dragon fights) her fight sheet. A null sheet is not drawn (the
 * Swift's stand-in is not ported: the art exists). Load time.
 */
export function create(
  sheet: SpriteSheet.SpriteSheet | null, wings: SpriteSheet.SpriteSheet | null,
  fight: SpriteSheet.SpriteSheet | null = null,
): TwinkleFairy {
  const f = (n: string): number | null => (sheet === null ? null : SpriteSheet.frame(sheet, n))
  const fStand = f('stand') ?? 0
  const fTalk = f('talk') ?? fStand
  const fFly1 = f('fly-1') ?? fStand
  return {
    fightSheet: fight, fightFrame: null, x: 0, y: 0, prevX: 0, prevY: 0, facing: 1,
    flying: false, talking: false, greeting: false, pointing: false,
    sheet, wingsSheet: wings,
    fStand, fStand2: f('stand-2') ?? fStand, fTalk, fFly1, fFly2: f('fly-2') ?? fFly1, fFlyTalk: f('fly-talk') ?? fFly1,
    fPoint: f('point') ?? fTalk,
    backSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'back'),
    hoverLoop: HoverLoop.create(sheet, 717),
    fightBack: fight === null ? null : SpriteSheet.socketID(fight, 'back'),
    fightSpine: fight === null ? null : SpriteSheet.socketID(fight, 'spine'),
    glide: null, hoverAt: { x: 0, y: 0 }, landing: false, landFacing: null, time: 0, flap: 0,
  }
}

/** Stands her at (x, y) (feet). */
export function put(t: TwinkleFairy, x: number, y: number, facing: number): void {
  t.x = x
  t.y = y
  t.prevX = x
  t.prevY = y
  t.facing = facing
  t.flying = false
  t.glide = null
}

/** Flies her to (toX, toY) (feet) in `time` seconds; she hovers there (or `land`s on it). */
export function fly(t: TwinkleFairy, toX: number, toY: number, time: number, arc = 0, launch = false): void {
  t.glide = Glide.create(t.x, t.y, toX, toY, time, arc, launch)
  t.hoverAt.x = toX
  t.hoverAt.y = toY
  t.flying = true
  t.landing = false
}

/** Flies her down to stand at (toX, toY), turning to face `facing` once she's down (if given). */
export function land(
  t: TwinkleFairy, toX: number, toY: number, time: number, arc = 0, facing: number | null = null,
): void {
  fly(t, toX, toY, time, arc)
  t.landing = true
  t.landFacing = facing
}

/** Hovers her at (px, py) (feet) from now, bobbing (no glide; moving the point each step carries her). */
export function hover(t: TwinkleFairy, px: number, py: number): void {
  t.glide = null
  t.hoverAt.x = px
  t.hoverAt.y = py
  t.flying = true
  t.landing = false
}

/** A cutscene puts her feet at (x, y) this step, after `update` (her tumble out of the sky). */
export function place(t: TwinkleFairy, x: number, y: number): void {
  t.x = x
  t.y = y
}

/** On her way somewhere (not hovering or standing). */
export function moving(t: TwinkleFairy): boolean {
  return t.glide !== null
}

const p = { x: 0, y: 0 }

export function update(t: TwinkleFairy, dt: number): void {
  t.time += dt
  t.prevX = t.x
  t.prevY = t.y
  t.flap = fract(t.flap + (t.flying ? Tuning.flapFlying : Tuning.flapResting) * dt)
  if (t.hoverLoop !== null) HoverLoop.step(t.hoverLoop, dt)
  const g = t.glide
  if (g !== null) {
    Glide.step(g, dt, p)
    if (Math.abs(p.x - t.x) > 0.5) t.facing = p.x > t.x ? 1 : -1
    t.x = p.x
    t.y = p.y
    const finished = Glide.done(g)
    t.glide = finished ? null : g
    if (finished && t.landing) {
      t.flying = false
      t.landing = false
      if (t.landFacing !== null) t.facing = t.landFacing
    }
    return
  }
  if (t.flying) {
    t.x = t.hoverAt.x
    t.y = t.hoverAt.y - Tuning.bob * Math.sin(Tuning.bobRate * t.time)
  }
}

// MARK: Drawing

/**
 * Her talking frames have her hand raised too, so they're only used for the greeting, held for the
 * whole of it (swapping them to move her mouth would wave her hand up and down).
 */
function frame(t: TwinkleFairy): number {
  if (t.greeting) return t.flying ? t.fFlyTalk : t.fTalk
  if (t.flying) {
    if (t.hoverLoop !== null) return HoverLoop.frame(t.hoverLoop)
    return t.flap < 0.5 ? t.fFly1 : t.fFly2
  }
  if (t.pointing) return t.fPoint
  return Math.sin(1.2 * t.time) > 0 ? t.fStand : t.fStand2
}

const back = { x: 0, y: 0 }
const spine = { x: 0, y: 0 }

/**
 * Her wings (behind her), then her; with a `fightFrame`, that frame of her fight sheet instead,
 * `rotation` turning her whole (tumbling). Frame path.
 */
export function draw(t: TwinkleFairy, r: Quads.Quads, alpha: number, rotation = 0): void {
  const px = lerp(t.prevX, t.x, alpha)
  const py = lerp(t.prevY, t.y, alpha)
  const k = 0.5 + 0.5 * Math.sin(TAU * t.flap)
  if (t.fightFrame !== null && t.fightSheet !== null) {
    drawFighting(t, r, t.fightSheet, t.fightFrame, px, py, k, rotation)
    return
  }
  const sheet = t.sheet
  // NOTE: without her sheet Swift draws a stand-in (`drawStandIn`); the art exists, so it is not ported.
  if (sheet === null) return
  const f = frame(t)
  back.x = Tuning.backFallback.x
  back.y = Tuning.backFallback.y
  if (t.backSocket !== null) SpriteSheet.socket(sheet, t.backSocket, f, back)
  const rootX = px + back.x * Tuning.scale * t.facing
  const rootY = py + back.y * Tuning.scale
  // NOTE: without the wings' sheet Swift draws stand-in wings; the art exists, so they are not ported.
  if (t.wingsSheet !== null) {
    const fold = 1 - Tuning.fold * k * (t.flying ? 1 : 0.4)
    Quads.spriteScaled(r, t.wingsSheet, 0, rootX, rootY, Tuning.wingsScale * fold * t.facing, Tuning.wingsScale)
  }
  Quads.sprite(r, sheet, f, px, py, Tuning.scale, t.facing < 0)
}

/**
 * A fight frame: her wings on its back socket, tilted half as far as her spine leans (the whole
 * lean looks wrong on the dash), then the frame; `rotation` turns her whole (tumbling).
 */
function drawFighting(
  t: TwinkleFairy, r: Quads.Quads, fight: SpriteSheet.SpriteSheet, f: number, px: number, py: number, k: number,
  rotation: number,
): void {
  back.x = Tuning.backFallback.x
  back.y = Tuning.backFallback.y
  if (t.fightBack !== null) SpriteSheet.socket(fight, t.fightBack, f, back)
  let tilt = 0
  if (t.fightSpine !== null && SpriteSheet.socket(fight, t.fightSpine, f, spine)) {
    const upX = spine.x - back.x
    const upY = spine.y - back.y
    tilt = 0.5 * Math.atan2(upX, -upY) * t.facing
  }
  const bx = back.x * Tuning.scale * t.facing
  const by = back.y * Tuning.scale
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  const rootX = px + (bx * c - by * s)
  const rootY = py + (bx * s + by * c)
  if (t.wingsSheet !== null) {
    const fold = 1 - Tuning.fold * k
    Quads.spriteScaled(r, t.wingsSheet, 0, rootX, rootY, Tuning.wingsScale * fold * t.facing, Tuning.wingsScale,
      Color.WHITE, 1, Blend.alpha, tilt + rotation)
  }
  Quads.sprite(r, fight, f, px, py, Tuning.scale, t.facing < 0, Color.WHITE, 1, Blend.alpha, rotation)
}
