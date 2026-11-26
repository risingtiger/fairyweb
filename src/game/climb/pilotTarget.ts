// Port of FairyWings/Game/Climb/ClimbPilot.swift (PilotTarget)
import type * as Perch from './perch'

/** Where the pilot is trying to land: a walkable stretch at a height (world units). */
export type PilotTarget = {
  left: number
  right: number
  y: number
}

/** Swift `init(left:right:y:)`. Load time (a new record). */
export function create(left: number, right: number, y: number): PilotTarget {
  return { left, right, y }
}

/** A perch's walkable surface now (Swift `init(_ perch:)`). Load time (a new record). */
export function createPerch(perch: Perch.Perch): PilotTarget {
  return create(perch.left, perch.right, perch.surfaceY)
}

/** `out = PilotTarget(left:right:y:)` into a kept record. Frame path (the autopilot's step). */
export function set(out: PilotTarget, left: number, right: number, y: number): PilotTarget {
  out.left = left
  out.right = right
  out.y = y
  return out
}

/** `out = PilotTarget(perch)` into a kept record. Frame path (the autopilot's step). */
export function setPerch(out: PilotTarget, perch: Perch.Perch): PilotTarget {
  return set(out, perch.left, perch.right, perch.surfaceY)
}

/** The middle x. */
export function middle(target: PilotTarget): number {
  return (target.left + target.right) / 2
}
