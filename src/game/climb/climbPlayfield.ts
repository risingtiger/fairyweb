// Port of FairyWings/Game/Climb/Perch.swift (ClimbPlayfield)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import { notPorted } from '../notPorted'

// The tall tree's playfield (docs/level2/DESIGN.md §2): two 4:3 screens wide, soft walls at both
// edges, solid ground at y = 0.

/** The left and right walls, world x. */
export const left = -1440
export const right = 1440
/** Half the width, world units. */
export const halfWidth = 1440
/** Where Crystal starts (facing right) and Pip stands, world units. */
export const start: Readonly<Vec2> = { x: -260, y: 0 }
export const pipStart: Readonly<Vec2> = { x: 220, y: 0 }

/** The wall on a side (−1 left, +1 right), world x. */
export function edge(_side: number): number {
  return notPorted('ClimbPlayfield.edge')
}
