// Port of FairyWings/Game/Clouds/CloudCourse.swift (SteppingCloud)
import { clamp, f32, f32Add } from '../../engine/core/math'

/**
 * One stepping cloud: a one-way platform (`Terrain.Platform`) in its row's own units
 * (`SkyDepth`), at depth `row`. Her feet stand a little way into its soft top (`standIn`), so its
 * front can be drawn again over them. Shared by reference (the terrain finds it by identity).
 */
export type SteppingCloud = {
  /**
   * Its row (= its depth) and its place along the whole path (row by row, in the order she
   * crosses them; −1: a decoy, not on the path).
   */
  readonly row: number
  readonly index: number
  /** Which of the six stepping-cloud pictures, and how much bigger or smaller than usual. */
  readonly look: number
  readonly size: number
  /** The middle of its walking surface and the surface itself (where her feet are), row units. */
  readonly x: number
  readonly y: number
  /** Half the walkable width, row units. */
  readonly halfWalk: number
  /** How far her feet sink below the cloud's drawn top line, row units. */
  readonly standIn: number
  /** Row units per atlas pixel. */
  readonly artScale: number
  /**
   * Which way it lies from the cloud before it: −1 diagonally ahead to the left, 0 straight
   * ahead, +1 diagonally ahead to the right.
   */
  readonly lean: number
  /**
   * The walkable extent, `x ∓ halfWalk` (Swift's computed `left`/`right`: stored here, made once
   * in `create`, because `Terrain.Platform` reads them as fields and they never change).
   */
  readonly left: number
  readonly right: number
  /** It never moves (`Terrain.Platform`). */
  readonly moved: number
  readonly movedY: number
  /** Seconds since something landed on it (the squash), and how hard. */
  squashTime: number
  squashAmount: number
}

/** Swift's `init(row:index:look:size:x:y:halfWalk:standIn:artScale:lean:)`; `squashTime` 10, `squashAmount` 0. */
export function create(
  row: number, index: number, look: number, size: number, x: number, y: number, halfWalk: number,
  standIn: number, artScale: number, lean = 0,
): SteppingCloud {
  return {
    row, index, look, size, x, y, halfWalk, standIn, artScale, lean,
    left: f32(x - halfWalk), right: f32(x + halfWalk), moved: 0, movedY: 0,
    squashTime: 10, squashAmount: 0,
  }
}

/** Something landed: a soft squash. */
export function landed(c: SteppingCloud, impact: number): void {
  c.squashTime = 0
  c.squashAmount = clamp(impact / 2000, 0.25, 1)
}

/** How squashed it is now (0 … ~0.06), for drawing. */
export function squash(c: SteppingCloud): number {
  const t = c.squashTime
  if (!(t < f32(0.9))) return 0
  return c.squashAmount * 0.06 * Math.exp(-5 * t) * Math.cos(14 * t)
}

export function update(c: SteppingCloud, dt: number): void {
  c.squashTime = f32Add(c.squashTime, dt)
}

/** Distance from x to its walkable stretch (0 on it). */
export function distance(c: SteppingCloud, px: number): number {
  return Math.max(0, Math.abs(px - c.x) - c.halfWalk)
}
