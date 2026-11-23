// Port of FairyWings/Game/Battle/BattleFriends.swift (SkyFall)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import { notPorted } from '../notPorted'

/**
 * A friend knocked out of the sky by the fire (docs/level4/DESIGN.md §3.4): they drop, tumbling,
 * a dandypuff swoops in under them and catches them, and carries them back up to their place.
 * It costs them their next turn. (A Swift struct: made at event time, stepped in place.)
 */
export type SkyFall = {
  /** Read only. */
  stage: Stage
  /** Seconds into the stage. Read only. */
  time: number
  /** Their feet now; where the puff is (its stalk's end), world units. Read only: kept records, updated in place. */
  readonly feet: Vec2
  readonly puff: Vec2
  /** Their tumble, radians. Read only. */
  spin: number
  // + private state (puffStart, vy, carry glide, hands)
}

export const Tuning = {
  /** They drop for this long (gravity, units/s², pulled back this fast as they go). */
  dropFor: 1.0,
  gravity: 1900,
  drift: -160,
  /** The puff comes up from this far below them (and behind); catching takes this long; the
   *  carry home. They hang from its stalk by their hands, this far above their feet. */
  puffFrom: { x: -380, y: 950 } as Readonly<Vec2>,
  hands: { x: 0, y: -250 } as Readonly<Vec2>,
  catchFor: 0.3,
  carryFor: 2.0,
  /** They tumble this fast while they drop (rad/s). */
  tumble: 7,
} as const

export type Stage = 'dropping' | 'caught' | 'carried' | 'done'

/** Swift `init(from:hands:)`: dropping from `feet`; `hands` is where their hands hold the stalk, from their feet. Event time. */
export function create(_fromX: number, _fromY: number, _handsX = Tuning.hands.x, _handsY = Tuning.hands.y): SkyFall {
  return notPorted('SkyFall.create')
}

export function done(_f: SkyFall): boolean {
  return notPorted('SkyFall.done')
}

/** The puff shows (from the moment it starts coming up until they're home). */
export function puffShows(_f: SkyFall): boolean {
  return notPorted('SkyFall.puffShows')
}

/** One step; they're carried home to `home` (feet). Frame path. */
export function step(_f: SkyFall, _dt: number, _homeX: number, _homeY: number): void {
  return notPorted('SkyFall.step')
}
