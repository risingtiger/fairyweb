// Port of FairyWings/Game/Actors/Npc.swift (ElfRig)
// (the spec's tables are data, ported in full)
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as ElfMove from './elfMove'
import * as ElfPose from './elfPose'

/**
 * Which frames of the two elf sheets are which (spec 3.3, 3.4). `spec` uses the sheets' reading
 * order; `createSheets` reads the loaded sheets. Made at load, never edited.
 */
export type ElfRig = {
  /** Idle-sheet frame per `ElfPose`. */
  readonly poses: readonly number[]
  /** Moves-sheet clip per `ElfMove`. */
  readonly moves: readonly SpriteSheet.Clip[]
}

/** Swift `ElfRig(poses:moves:)`. Load time. */
export function create(poses: readonly number[], moves: readonly SpriteSheet.Clip[]): ElfRig {
  return { poses, moves }
}

/** The spec's tables: idle1–6 = frames 0–5; moves 7 per row in the listed order. */
export const spec: ElfRig = create([0, 1, 2, 3, 4, 5], [
  SpriteSheet.makeClip('walk', [0, 1, 2, 3], 8, true), SpriteSheet.makeClip('run', [4, 5, 6, 7], 12, true),
  SpriteSheet.makeClip('crouch', [8], 1, true), SpriteSheet.makeClip('jumpStart', [9], 12, false),
  SpriteSheet.makeClip('jumpUp', [10], 1, true), SpriteSheet.makeClip('fall', [11], 1, true),
  SpriteSheet.makeClip('land', [12], 12, false), SpriteSheet.makeClip('throw', [13, 14, 15], 12, false),
  SpriteSheet.makeClip('catch', [16, 17], 10, false), SpriteSheet.makeClip('liftOff', [18, 19], 10, false),
  SpriteSheet.makeClip('fly', [20, 21], 4, true), SpriteSheet.makeClip('levitate', [22, 23], 2, true),
  SpriteSheet.makeClip('flyFast', [24, 25], 8, true), SpriteSheet.makeClip('flyLand', [26, 27], 10, false),
])

/** Reads both sheets (load time), falling back to the spec for anything missing. Swift `ElfRig(idle:moves:)`. */
export function createSheets(idle: SpriteSheet.SpriteSheet, moves: SpriteSheet.SpriteSheet): ElfRig {
  const s = spec
  const poses = ElfPose.allElfPoses.map((p) => SpriteSheet.frame(idle, ElfPose.frameName(p)) ?? s.poses[p])
  const clips = ElfMove.allElfMoves.map((m) => SpriteSheet.clip(moves, ElfMove.clipName(m)) ?? s.moves[m])
  return create(poses, clips)
}
