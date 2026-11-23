// Port of FairyWings/Game/Battle/BattleFriends.swift (BattlePip)
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import type * as Npc from '../actors/npc'
import { notPorted } from '../notPorted'

/**
 * Pip in the dragon fights (docs/level4/DESIGN.md §3.3): the game's `Npc`, flying side-on with
 * his emerald wings on his back. He hovers in his place beside Crystal (his hover loop), flies in
 * to throw a glowing magic seed at the dragon (his fight frames once they're painted, his throw
 * clip until then), tumbles when the fire catches him and cheers when it's down. The story moves
 * him; this keeps his wings beating and draws him.
 */
export type BattlePip = {
  readonly elf: Npc.Npc
  /** What he shows now. Change it with `show` (writing it skips the pose's start). */
  pose: Pose
  /** He faces left (the end of the final dragon, in the ring round the light); else right, at the dragon. */
  facesLeft: boolean
  /** Read only. */
  poseTime: number
  /** Where he hovers when nothing moves him, feet. Read only. */
  readonly home: Vec2
  /** He turns head over heels as he tumbles (radians; only his painted frames can show it). Read only. */
  spin: number
  // + private state (wings, hover loop, fight sheet and its frames and sockets, glide, flap, time)
}

/** What he shows now. */
export type Pose = 'flying' | 'ready' | 'throwing' | 'hurt' | 'tumbling' | 'cheering'

export function create(
  _elf: Npc.Npc, _wings: SpriteSheet.SpriteSheet | null, _hover: SpriteSheet.SpriteSheet | null, _fight: SpriteSheet.SpriteSheet | null,
): BattlePip {
  return notPorted('BattlePip.create')
}

/** `elf.x`. */
export function x(_p: BattlePip): number {
  return notPorted('BattlePip.x')
}

/** `elf.y`. */
export function y(_p: BattlePip): number {
  return notPorted('BattlePip.y')
}

/** His feet, into `out`. */
export function feet(_p: BattlePip, _out: Vec2): Vec2 {
  return notPorted('BattlePip.feet')
}

/** His chest (what the fire hits, where things he's given go), world units, into `out`. Frame path. */
export function chest(_p: BattlePip, _out: Vec2): Vec2 {
  return notPorted('BattlePip.chest')
}

/** His throwing hand, world units, into `out`: where the seed leaves it (his painted throw, else his clip's). */
export function hand(_p: BattlePip, _out: Vec2): Vec2 {
  return notPorted('BattlePip.hand')
}

/** His tumble is painted (the frames turn him over; nothing else needs to). */
export function paintedTumble(_p: BattlePip): boolean {
  return notPorted('BattlePip.paintedTumble')
}

/** On his way somewhere. */
export function moving(_p: BattlePip): boolean {
  return notPorted('BattlePip.moving')
}

/** Puts him hovering at `at` (feet) at once. */
export function put(_p: BattlePip, _atX: number, _atY: number): void {
  return notPorted('BattlePip.put')
}

/** Flies him to `to` (feet) in `time` seconds; he hovers there. */
export function fly(_p: BattlePip, _toX: number, _toY: number, _time: number, _arc = 0): void {
  return notPorted('BattlePip.fly')
}

/** Hovers in a place that moves (flying along with the others): `p` unless he's gliding. */
export function hold(_p: BattlePip, _atX: number, _atY: number): void {
  return notPorted('BattlePip.hold')
}

/** Shows `pose` from now. */
export function show(_p: BattlePip, _pose: Pose): void {
  return notPorted('BattlePip.show')
}

/** One step. `carried` (a fall or a rescue: pass the fall's own `feet` record, read at once and
 *  never kept) puts his feet there instead of his own flight. Frame path. */
export function update(_p: BattlePip, _dt: number, _carried: Readonly<Vec2> | null = null, _spin = 0): void {
  return notPorted('BattlePip.update')
}

/** His wings on his back, then him. Frame path. */
export function draw(_p: BattlePip, _r: Quads.Quads, _alpha: number): void {
  return notPorted('BattlePip.draw')
}
