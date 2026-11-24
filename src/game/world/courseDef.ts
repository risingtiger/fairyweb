// Port of FairyWings/Game/World/Level.swift (CourseDef)
import type * as Level from './level'

/** An obstacle course as data (spec 2.5): its gaps and the RNG seed for clouds and island timing. */
export type CourseDef = {
  gaps: readonly Level.CourseGap[]
  /** Seed for cloud placement and island timing offsets (a UInt32). */
  seed: number
  /** The field of clue things starts this far past the course's end, world units. */
  fieldAhead: number
}

/** No obstacle course at all (a level whose ground is solid all the way, like the tall tree). */
export const none: CourseDef = { gaps: [], seed: 0, fieldAhead: 0 }

/** Where the course ends relative to X0 (the right edge of the last gap; 0 with none). */
export function length(def: CourseDef): number {
  const n = def.gaps.length
  return n === 0 ? 0 : def.gaps[n - 1]!.right
}
