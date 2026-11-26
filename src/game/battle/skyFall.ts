// Port of FairyWings/Game/Battle/BattleFriends.swift (SkyFall)
import { f32, f32Add, lerp, sat, smooth } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Glide from '../clouds/glide'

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
  /** Private: where the puff starts from; their fall speed; the carry home; where their hands hold
   *  the stalk, from their feet. */
  readonly puffStart: Vec2
  vy: number
  carry: Glide.Glide | null
  readonly hands: Vec2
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
export function create(fromX: number, fromY: number, handsX = Tuning.hands.x, handsY = Tuning.hands.y): SkyFall {
  const sx = fromX + Tuning.puffFrom.x
  const sy = fromY + Tuning.puffFrom.y
  return {
    stage: 'dropping', time: 0, feet: { x: fromX, y: fromY }, puff: { x: sx, y: sy }, spin: 0,
    puffStart: { x: sx, y: sy }, vy: -300, carry: null, hands: { x: handsX, y: handsY },
  }
}

export function done(f: SkyFall): boolean {
  return f.stage === 'done'
}

/** The puff shows (from the moment it starts coming up until they're home). */
export function puffShows(f: SkyFall): boolean {
  return f.stage !== 'done'
}

/** One step; they're carried home to `home` (feet). Frame path. */
export function step(f: SkyFall, dt: number, homeX: number, homeY: number): void {
  f.time = f32Add(f.time, dt)
  switch (f.stage) {
    case 'dropping':
      stepDropping(f, dt)
      return
    case 'caught':
      stepCaught(f, dt, homeX, homeY)
      return
    case 'carried':
      stepCarried(f, dt, homeX, homeY)
      return
    case 'done':
      return
  }
}

function stepDropping(f: SkyFall, dt: number): void {
  f.vy += Tuning.gravity * dt
  f.feet.y += f.vy * dt
  f.feet.x += Tuning.drift * dt
  f.spin += Tuning.tumble * dt
  // The puff swoops up from below to meet their hands as the drop ends.
  const u = smooth(sat(f.time / Tuning.dropFor))
  f.puff.x = lerp(f.puffStart.x, f.feet.x + f.hands.x, u)
  f.puff.y = lerp(f.puffStart.y, f.feet.y + f.hands.y, u)
  if (f.time >= f32(Tuning.dropFor)) {
    f.stage = 'caught'
    f.time = 0
  }
}

function stepCaught(f: SkyFall, dt: number, homeX: number, homeY: number): void {
  f.puff.x = f.feet.x + f.hands.x
  f.puff.y = f.feet.y + f.hands.y
  f.spin *= Math.max(0, 1 - 10 * dt)
  if (!(f.time >= f32(Tuning.catchFor))) return
  f.stage = 'carried'
  f.time = 0
  f.carry = Glide.create(f.feet.x, f.feet.y, homeX, homeY, Tuning.carryFor, 160)
}

function stepCarried(f: SkyFall, dt: number, homeX: number, homeY: number): void {
  const g = f.carry
  if (g === null) return
  g.to.x = homeX
  g.to.y = homeY
  Glide.step(g, dt, f.feet)
  f.puff.x = f.feet.x + f.hands.x
  f.puff.y = f.feet.y + f.hands.y
  f.spin *= Math.max(0, 1 - 8 * dt)
  if (Glide.done(g)) f.stage = 'done'
}
