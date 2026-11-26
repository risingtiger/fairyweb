// Port of FairyWings/Game/World/SideWalls.swift
import type * as ClosedRange from '../../engine/core/closedRange'
import * as GameLoop from '../../engine/core/gameLoop'
import { fract, sat } from '../../engine/core/math'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Player from '../actors/player'

/** Tunables. */
export const Tuning = {
  /** Her feet stay this far inside each playfield edge, world units. */
  inset: 70,
  /** A wall shows once she's within this far of it, world units. */
  showWithin: 600,
  /** Sparkles drifting up each wall. */
  sparkles: 12,
} as const

/**
 * Soft walls at both edges of a level's playfield (a level with a `playfield`, like Level 2's
 * tall tree, two screens wide): curtains of light, like the meadow's `LeftWall`, that keep her
 * inside. Her feet stay `inset` inside each edge, so with the camera never showing past the edge
 * all of her stays on screen.
 *
 * Per step: `update(walls, player)` after the player moves. Per frame: `draw` after the
 * characters, before effects.
 */
export type SideWalls = {
  /** The walls she can't pass, world x. */
  readonly leftX: number
  readonly rightX: number
  /** Seconds of shimmer (private). */
  time: number
}

/** The curtains' colours (their alphas are given at each draw). */
const CURTAIN = Color.rgb(236, 120, 230)
const CORE = Color.rgb(255, 235, 255)
const SPARKLE = Color.rgb(255, 240, 255)

/** Walls `inset` inside both ends of `playfield`. */
export function create(playfield: ClosedRange.ClosedRange, inset: number = Tuning.inset): SideWalls {
  return { leftX: playfield.lowerBound + inset, rightX: playfield.upperBound - inset, time: 0 }
}

/** One step: keep her between the walls. */
export function update(walls: SideWalls, player: Player.Player, dt: number = GameLoop.dt): void {
  walls.time += dt
  Player.clampLeft(player, walls.leftX)
  Player.clampRight(player, walls.rightX)
}

/** 0 far away … 1 right against a wall (`side` −1 left, +1 right). */
export function nearness(walls: SideWalls, playerX: number, side: number): number {
  const gap = side < 0 ? playerX - walls.leftX : walls.rightX - playerX
  return sat(1 - gap / Tuning.showWithin)
}

/** Both curtains of light, when she's near and they're on screen. */
export function draw(walls: SideWalls, r: Quads.Quads, view: Camera.CameraView, playerX: number): void {
  drawWall(walls, r, view, walls.leftX - Tuning.inset * 0.5, -1, nearness(walls, playerX, -1))
  drawWall(walls, r, view, walls.rightX + Tuning.inset * 0.5, 1, nearness(walls, playerX, 1))
}

function drawWall(walls: SideWalls, r: Quads.Quads, view: Camera.CameraView, x: number, side: number, near: number): void {
  if (!(near > 0 && x + 200 > Camera.left(view) && x - 200 < Camera.right(view))) return
  const t = walls.time
  const cy = view.y
  Quads.shape(r, Shape.glow, x + side * 30, cy, 240, 1512, CURTAIN, 0.3 * near, Blend.alpha, 0.2)
  Quads.shape(r, Shape.glow, x, cy, 64, 1404, CORE, 0.4 * near, Blend.additive, 0.5)
  for (let i = 0; i < Tuning.sparkles; i++) {
    const u = fract(t * (0.12 + 0.02 * (i % 5)) + 0.137 * i + (side > 0 ? 0.5 : 0))
    const size = (22 + 20 * (0.5 + 0.5 * Math.sin(4 * t + 2.3 * i))) * near
    Quads.shape(r, Shape.sparkle, x + side * 14 + 28 * Math.sin(1.3 * t + 1.9 * i), cy + 1080 * (0.55 - 1.1 * u),
      size, size, SPARKLE, 0.85 * near, Blend.additive, 0, 2 * t + i)
  }
}
