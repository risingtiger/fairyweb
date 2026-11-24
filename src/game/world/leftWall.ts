// Port of FairyWings/Game/World/LeftWall.swift
import * as GameLoop from '../../engine/core/gameLoop'
import { fract, sat } from '../../engine/core/math'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Player from '../actors/player'

/** Spec 10.12. */
export const Tuning = {
  /** The wall shows once she's within this far of it, world units. */
  showWithin: 700,
  /** Sparkles drifting up it. */
  sparkles: 14,
} as const

/**
 * The soft wall of light behind her (spec 2.1, 10.12): she can never go more than one screen
 * width left of the furthest x she has reached.
 *
 * Per step: `update(wall, player, viewWidth)` after the player moves. Per frame: `draw` after the
 * characters and near clouds, before effects. Fields are read only outside this module.
 */
export type LeftWall = {
  /** The furthest right she has been (starts at `start`, 0). */
  furthest: number
  /** Where the wall is: furthest − view width (−1440 until the first update). */
  wallX: number
  /** Seconds of shimmer (private). */
  time: number
}

/** The curtain's colours (their alphas are given at each draw). */
const CURTAIN = Color.rgb(236, 120, 230)
const CORE = Color.rgb(255, 235, 255)
const SPARKLE = Color.rgb(255, 240, 255)

export function create(start = 0): LeftWall {
  return { furthest: start, wallX: -1440, time: 0 }
}

/** Forgets how far she got. */
export function reset(wall: LeftWall, start = 0): void {
  wall.furthest = start
}

/** One step: move the wall and keep her right of it. */
export function update(wall: LeftWall, player: Player.Player, viewWidth: number, dt: number = GameLoop.dt): void {
  wall.time += dt
  wall.furthest = Math.max(wall.furthest, player.x)
  wall.wallX = wall.furthest - viewWidth
  Player.clampLeft(player, wall.wallX)
}

/** 0 far away … 1 right against it. */
export function nearness(wall: LeftWall, playerX: number): number {
  return sat(1 - (playerX - wall.wallX) / Tuning.showWithin)
}

/** The curtain of light, once she's near and it's on screen. */
export function draw(wall: LeftWall, r: Quads.Quads, view: Camera.CameraView, playerX: number): void {
  const near = nearness(wall, playerX)
  const wallX = wall.wallX
  if (!(near > 0 && wallX + 200 > Camera.left(view) && wallX - 200 < Camera.right(view))) return
  const t = wall.time
  const cy = view.y
  Quads.shape(r, Shape.glow, wallX - 40, cy, 260, 1512, CURTAIN, 0.32 * near, Blend.alpha, 0.2)
  Quads.shape(r, Shape.glow, wallX - 10, cy, 70, 1404, CORE, 0.4 * near, Blend.additive, 0.5)
  for (let i = 0; i < Tuning.sparkles; i++) {
    const u = fract(t * (0.12 + 0.02 * (i % 5)) + 0.137 * i)
    const size = (22 + 20 * (0.5 + 0.5 * Math.sin(4 * t + 2.3 * i))) * near
    Quads.shape(r, Shape.sparkle, wallX - 20 + 30 * Math.sin(1.3 * t + 1.9 * i), cy + 1080 * (0.55 - 1.1 * u),
      size, size, SPARKLE, 0.85 * near, Blend.additive, 0, 2 * t + i)
  }
}
