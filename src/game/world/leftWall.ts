// Port of FairyWings/Game/World/LeftWall.swift
// SKELETON: signatures only
import * as GameLoop from '../../engine/core/gameLoop'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import { notPorted } from '../notPorted'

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
  // + private state
}

export function create(start = 0): LeftWall {
  void start
  return notPorted('LeftWall.init')
}

/** Forgets how far she got. */
export function reset(wall: LeftWall, start = 0): void {
  void [wall, start]
  return notPorted('LeftWall.reset')
}

/** One step: move the wall and keep her right of it. */
export function update(wall: LeftWall, player: Player.Player, viewWidth: number, dt: number = GameLoop.dt): void {
  void [wall, player, viewWidth, dt]
  return notPorted('LeftWall.update')
}

/** 0 far away … 1 right against it. */
export function nearness(wall: LeftWall, playerX: number): number {
  void [wall, playerX]
  return notPorted('LeftWall.nearness')
}

/** The curtain of light, once she's near and it's on screen. */
export function draw(wall: LeftWall, r: Quads.Quads, view: Camera.CameraView, playerX: number): void {
  void [wall, r, view, playerX]
  return notPorted('LeftWall.draw')
}
