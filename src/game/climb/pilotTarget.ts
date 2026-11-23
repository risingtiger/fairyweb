// Port of FairyWings/Game/Climb/ClimbPilot.swift (PilotTarget)
// SKELETON: signatures only
import type * as Perch from './perch'
import { notPorted } from '../notPorted'

/** Where the pilot is trying to land: a walkable stretch at a height (world units). */
export type PilotTarget = {
  left: number
  right: number
  y: number
}

/** Swift `init(left:right:y:)`. Load time (a new record). */
export function create(_left: number, _right: number, _y: number): PilotTarget {
  return notPorted('PilotTarget.create')
}

/** A perch's walkable surface now (Swift `init(_ perch:)`). Load time (a new record). */
export function createPerch(_perch: Perch.Perch): PilotTarget {
  return notPorted('PilotTarget.createPerch')
}

/** `out = PilotTarget(left:right:y:)` into a kept record. Frame path (the autopilot's step). */
export function set(_out: PilotTarget, _left: number, _right: number, _y: number): PilotTarget {
  return notPorted('PilotTarget.set')
}

/** `out = PilotTarget(perch)` into a kept record. Frame path (the autopilot's step). */
export function setPerch(_out: PilotTarget, _perch: Perch.Perch): PilotTarget {
  return notPorted('PilotTarget.setPerch')
}

/** The middle x. */
export function middle(_target: PilotTarget): number {
  return notPorted('PilotTarget.middle')
}
