// Port of FairyWings/Game/Clouds/Dragon.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { f32, f32Add, f32Sub, lerp, sat, smooth, TAU } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'

/** Tunables. */
export const Tuning = {
  /** Its whole frame is this wide at full size, world units (the trio stand about 320 tall). */
  width: 1300,
  /** Wingbeats per second (big and slow), and how far it rises and sinks with each. */
  flapRate: 1.1,
  heave: 26,
  /** It sways gently while it hovers, this far at this rate (rad/s). */
  sway: 30,
  swayRate: 0.7,
  /** A roar lasts this long, seconds. */
  roarFor: 1.6,
  /** The throat's glow: size (world units at full size) and its pulse (rad/s). */
  throatGlow: 200,
  throatPulse: 3.4,
  /**
   * The sockets when the sheet has none: fractions of the cell from the pivot (its middle), where
   * the brief puts them.
   */
  throatFallback: { x: -0.23, y: -0.05 },
  eyeFallback: { x: -0.33, y: -0.21 },
} as const

/**
 * The red dragon (docs/level3/DESIGN.md §10.2): it flies in slowly from the right, from far off
 * (small) to hovering not far from the balcony (big), wings beating slowly, its throat glowing
 * and its eyes gleaming; once it lifts its head and roars (no fire). The art faces left (head on
 * the left, coming toward us); `sprites/dragon` has the flap frames `fly-1` (wings up), `fly-2`,
 * `fly-3` (wings down) and `roar`, all one cell, the pivot on its body, with `throat` and `eye`
 * sockets.
 */
export type Dragon = {
  /** Its body (the pivot), world units, and how big it's drawn (1: full size, close by). Read only. Start 0, 0, 0.2. */
  x: number
  y: number
  size: number
  /** −1 faces left (the art's way). Starts −1. */
  facing: number
  /** Shown at all (from `approach` on). Read only. Starts false. */
  visible: boolean
  /** Wingbeats so far (a downstroke whooshes). Read only. Starts 0. */
  strokes: number
  sheet: SpriteSheet.SpriteSheet | null
  fFly: readonly number[]
  fRoar: number
  throatSocket: number | null
  eyeSocket: number | null
  prevX: number
  prevY: number
  prevSize: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  farDistance: number
  /** The approach's clock and length (Swift `Float`s: `arrived` changes on their crossing). */
  approachTime: number
  approachFor: number
  time: number
  /** The wingbeat's phase, 0…1 (a Swift `Float`: its wrap is a stroke). */
  flap: number
  roarLeft: number
}

/** A null sheet is not drawn (the Swift's red stand-in is not ported: the art exists). Load time. */
export function create(sheet: SpriteSheet.SpriteSheet | null): Dragon {
  const f = (n: string): number | null => (sheet === null ? null : SpriteSheet.frame(sheet, n))
  const fly1 = f('fly-1') ?? 0
  const fly2 = f('fly-2') ?? fly1
  const fly3 = f('fly-3') ?? fly2
  return {
    x: 0, y: 0, size: 0.2, facing: -1, visible: false, strokes: 0,
    sheet, fFly: [fly1, fly2, fly3, fly2], fRoar: f('roar') ?? fly2,
    throatSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'throat'),
    eyeSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'eye'),
    prevX: 0, prevY: 0, prevSize: 0.2, fromX: 0, fromY: 0, toX: 0, toY: 0, farDistance: 5,
    approachTime: 0, approachFor: 1, time: 0, flap: 0, roarLeft: 0,
  }
}

/**
 * Flies in from (fromX, fromY) (drawn `fromSize` big: far away) to hover at (toX, toY) (full
 * size), taking `time` seconds: it comes on like something nearing, slowly at first.
 */
export function approach(
  d: Dragon, fromX: number, fromY: number, fromSize: number, toX: number, toY: number, time: number,
): void {
  d.fromX = fromX
  d.fromY = fromY
  d.toX = toX
  d.toY = toY
  d.farDistance = 1 / Math.max(fromSize, 0.05)
  d.approachTime = 0
  d.approachFor = f32(time)
  d.x = fromX
  d.y = fromY
  d.size = fromSize
  d.prevX = d.x
  d.prevY = d.y
  d.prevSize = d.size
  d.visible = true
}

/** Has reached where it hovers. */
export function arrived(d: Dragon): boolean {
  return d.visible && d.approachTime >= d.approachFor
}

export function roaring(d: Dragon): boolean {
  return d.roarLeft > 0
}

export function roar(d: Dragon): void {
  d.roarLeft = f32(Tuning.roarFor)
}

export function update(d: Dragon, dt: number): void {
  if (!d.visible) return
  d.time += dt
  d.prevX = d.x
  d.prevY = d.y
  d.prevSize = d.size
  const before = d.flap
  const v = f32(d.flap + f32(f32(Tuning.flapRate) * f32(dt)))
  d.flap = f32(v - Math.floor(v))
  if (d.flap < before) d.strokes += 1
  d.roarLeft = Math.max(0, f32Sub(d.roarLeft, dt))
  d.approachTime = f32Add(d.approachTime, dt)
  const e = smooth(sat(d.approachTime / d.approachFor))
  // Its distance shrinks steadily; its size (and its pull toward the hover point) follow.
  const dist = lerp(d.farDistance, 1, e)
  d.size = 1 / dist
  const k = (d.farDistance - dist) / Math.max(d.farDistance - 1, 0.001)
  const sway = Tuning.sway * Math.sin(Tuning.swayRate * d.time) * k
  // Up on the downstroke, sinking as the wings lift.
  const heave = Tuning.heave * d.size * Math.sin(TAU * d.flap)
  d.x = lerp(d.fromX, d.toX, k) + sway
  d.y = lerp(d.fromY, d.toY, k) - heave
}

// MARK: Drawing

function frame(d: Dragon): number {
  if (roaring(d)) return d.fRoar
  return d.fFly[Math.min(3, Math.trunc(d.flap * 4))]
}

const THROAT = Color.rgb(255, 140, 40)
const EYE = Color.rgb(255, 220, 80)
const throat = { x: 0, y: 0 }
const eye = { x: 0, y: 0 }

/** Its frame, then the glowing throat and the gleam in its eye. Frame path. */
export function draw(d: Dragon, r: Quads.Quads, alpha: number): void {
  if (!d.visible) return
  const px = lerp(d.prevX, d.x, alpha)
  const py = lerp(d.prevY, d.y, alpha)
  const s = lerp(d.prevSize, d.size, alpha)
  const sheet = d.sheet
  // NOTE: without its sheet Swift draws a red stand-in (`drawStandIn`); the art exists, so it is not ported.
  if (sheet === null) return
  const scale = (Tuning.width / sheet.cellW) * s
  const f = frame(d)
  Quads.sprite(r, sheet, f, px, py, scale, d.facing > 0)
  const flip = d.facing > 0 ? -1 : 1
  throat.x = Tuning.throatFallback.x * sheet.cellW
  throat.y = Tuning.throatFallback.y * sheet.cellH
  if (d.throatSocket !== null) SpriteSheet.socket(sheet, d.throatSocket, f, throat)
  eye.x = Tuning.eyeFallback.x * sheet.cellW
  eye.y = Tuning.eyeFallback.y * sheet.cellH
  if (d.eyeSocket !== null) SpriteSheet.socket(sheet, d.eyeSocket, f, eye)
  drawGlows(d, r, px + throat.x * scale * flip, py + throat.y * scale, px + eye.x * scale * flip, py + eye.y * scale, s)
}

/** The glowing throat (pulsing, flaring as it roars) and a gleam in its eye. */
function drawGlows(d: Dragon, r: Quads.Quads, tx: number, ty: number, ex: number, ey: number, s: number): void {
  const pulse = 0.55 + 0.45 * Math.sin(Tuning.throatPulse * d.time)
  const roar = roaring(d) ? Math.sin(Math.PI * sat(1 - d.roarLeft / Tuning.roarFor)) : 0
  const g = Tuning.throatGlow * s * (1 + 0.6 * roar)
  Quads.shape(r, Shape.glow, tx, ty, g, g * 0.8, THROAT, 0.35 + 0.25 * pulse + 0.3 * roar, Blend.additive, 0.35)
  Quads.shape(r, Shape.glow, ex, ey, 46 * s, 34 * s, EYE, 0.45 + 0.2 * pulse, Blend.additive, 0.3)
}
