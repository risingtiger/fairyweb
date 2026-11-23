// Port of ElfPose in FairyWings/Game/Actors/Npc.swift
// SKELETON: signatures only
import { notPorted } from '../notPorted'

/**
 * A held pose from the elf's idle sheet (spec 3.3). Numbered like Swift's `Int` raw values,
 * which index `ElfRig.poses`.
 * - wave: waving with his right hand, smiling (greeting / waving).
 * - ponder: finger to chin.
 * - cheer: both fists raised, cheering.
 * - read: reading a green book.
 * - point: pointing to the side.
 * - smile: eyes closed, smiling.
 */
export const ElfPose = { wave: 0, ponder: 1, cheer: 2, read: 3, point: 4, smile: 5 } as const
export type ElfPose = (typeof ElfPose)[keyof typeof ElfPose]

/** Every pose in order (Swift `ElfPose.allCases`). */
export const allElfPoses: readonly ElfPose[] = [0, 1, 2, 3, 4, 5]

/** Frame name in `elf.json` ("idle1" … "idle6"). Load time (it builds a string). */
export function frameName(pose: ElfPose): string {
  void pose
  return notPorted('ElfPose.frameName')
}
