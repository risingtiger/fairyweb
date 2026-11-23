// Port of FairyWings/Engine/Physics/Terrain.swift (AABB)
import type { Vec2 } from '../core/math'

/** An axis-aligned box in world units (y down). Swift's is a value type: copy, never alias. */
export type AABB = { minX: number; minY: number; maxX: number; maxY: number }

export function create(minX: number, minY: number, maxX: number, maxY: number): AABB {
  return { minX, minY, maxX, maxY }
}

/** A box around a centre with half extents (Swift's `init(centerX:centerY:halfWidth:halfHeight:)`). */
export function createCenterX(centerX: number, centerY: number, halfWidth: number, halfHeight: number): AABB {
  return create(centerX - halfWidth, centerY - halfHeight, centerX + halfWidth, centerY + halfHeight)
}

export function width(a: AABB): number {
  return a.maxX - a.minX
}

export function height(a: AABB): number {
  return a.maxY - a.minY
}

/** The centre, written into `out`. */
export function center(a: AABB, out: Vec2): Vec2 {
  out.x = (a.minX + a.maxX) / 2
  out.y = (a.minY + a.maxY) / 2
  return out
}

/** True if the boxes overlap (touching edges count). */
export function intersects(a: AABB, o: AABB): boolean {
  return a.minX <= o.maxX && a.maxX >= o.minX && a.minY <= o.maxY && a.maxY >= o.minY
}

/** True if the point is inside (edges count). */
export function contains(a: AABB, x: number, y: number): boolean {
  return x >= a.minX && x <= a.maxX && y >= a.minY && y <= a.maxY
}

/** The box grown by `d` on every side, written into `out` (which may be `a` itself). */
export function expanded(a: AABB, d: number, out: AABB): AABB {
  const minX = a.minX - d
  const minY = a.minY - d
  const maxX = a.maxX + d
  const maxY = a.maxY + d
  out.minX = minX
  out.minY = minY
  out.maxX = maxX
  out.maxY = maxY
  return out
}
