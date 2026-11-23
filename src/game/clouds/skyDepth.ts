// Port of FairyWings/Game/Clouds/SkyDepth.swift
// SKELETON: signatures only
import { notPorted } from '../notPorted'

// The fake depth of the cloud level (docs/level3/DESIGN.md §2). Every row of clouds is a flat 2D
// world of its own (x right, y down, the clouds' tops near y = 0), set at a **depth**: row k at
// depth k. The camera sits at a depth too and glides forward; something `Δ` rows ahead of it is
// drawn `scale(Δ)` times its size, pulled toward the horizon point, as in a perspective picture:
//
//     screen x = (x − camera x) × s
//     screen y = horizonY + (y − eyeY) × s          s = scale(depth − camera depth)
//
// (screen units: the 1080-tall view, centred on the screen). So a row just ahead of the camera
// is big and low on the screen, and rows further off shrink up toward the horizon.
// The frame's projection is `SkyFrameView` (skyFrameView.ts); the camera is `SkyCamera`
// (skyCamera.ts).

/** Tunables. */
export const Tuning = {
  /** The perspective's softness: s = (1 + z0) / (Δ + z0), so s = 1 one row ahead. */
  z0: 0.6,
  /** The horizon's height on the screen (screen units, y down from the middle). */
  horizonY: -170,
  /** The eye's height in every row's own units (above the clouds' tops). */
  eyeY: -420,
  /** Nothing nearer than this many rows is drawn (it's behind the camera). */
  nearest: 0.06,
} as const

/** How many times its size something `delta` rows ahead of the camera is drawn. Frame path. */
export function scale(_delta: number): number {
  return notPorted('SkyDepth.scale')
}

/** How many rows ahead something drawn `s` times its size is (`scale`'s inverse). Frame path. */
export function delta(_s: number): number {
  return notPorted('SkyDepth.delta')
}
