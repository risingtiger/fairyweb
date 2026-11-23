// Port of FairyWings/Game/World/SideWalls.swift
// SKELETON: signatures only
import type * as ClosedRange from '../../engine/core/closedRange'
import * as GameLoop from '../../engine/core/gameLoop'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import { notPorted } from '../notPorted'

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
  // + private state
}

/** Walls `inset` inside both ends of `playfield`. */
export function create(playfield: ClosedRange.ClosedRange, inset: number = Tuning.inset): SideWalls {
  void [playfield, inset]
  return notPorted('SideWalls.init')
}

/** One step: keep her between the walls. */
export function update(walls: SideWalls, player: Player.Player, dt: number = GameLoop.dt): void {
  void [walls, player, dt]
  return notPorted('SideWalls.update')
}

/** 0 far away … 1 right against a wall (`side` −1 left, +1 right). */
export function nearness(walls: SideWalls, playerX: number, side: number): number {
  void [walls, playerX, side]
  return notPorted('SideWalls.nearness')
}

/** Both curtains of light, when she's near and they're on screen. */
export function draw(walls: SideWalls, r: Quads.Quads, view: Camera.CameraView, playerX: number): void {
  void [walls, r, view, playerX]
  return notPorted('SideWalls.draw')
}
