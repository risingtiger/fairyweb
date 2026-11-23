// Port of ElfMove in FairyWings/Game/Actors/Npc.swift
// SKELETON: signatures only
import { notPorted } from '../notPorted'

/** A clip from the elf's moves sheet (spec 3.4). Numbered like Swift's `Int` raw values, which index `ElfRig.moves`. */
export const ElfMove = {
  walk: 0, run: 1, crouch: 2, jumpStart: 3, jumpUp: 4, fall: 5, land: 6, toss: 7, catchIt: 8, liftOff: 9, fly: 10,
  levitate: 11, flyFast: 12, flyLand: 13,
} as const
export type ElfMove = (typeof ElfMove)[keyof typeof ElfMove]

/** Every move in order (Swift `ElfMove.allCases`). */
export const allElfMoves: readonly ElfMove[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]

/** Clip name in `elf-moves.json` (toss is "throw", catchIt is "catch"; the rest their own names). */
export function clipName(move: ElfMove): string {
  void move
  return notPorted('ElfMove.clipName')
}
