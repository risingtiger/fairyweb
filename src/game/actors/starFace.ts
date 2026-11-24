// Port of FairyWings/Game/Actors/Sidekick.swift (StarFace)

/**
 * Twinkle's expressions: the frames of the star sheet (spec 3.5), in its reading order. Numbered
 * like Swift's `Int` raw values (the fallback frame index when the sheet lacks the name).
 */
export const StarFace = {
  idle: 0, happy: 1, curious: 2, float: 3, floatBack: 4, front: 5, twinkle: 6, dash: 7, cheer: 8, spin: 9, ouch: 10,
  sleep: 11,
} as const
export type StarFace = (typeof StarFace)[keyof typeof StarFace]

/** Every face in order (Swift `StarFace.allCases`). */
export const allStarFaces: readonly StarFace[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

/** Frame name in `star.json` (each face's own name). */
export function frameName(face: StarFace): string {
  return FRAME_NAMES[face]
}

const FRAME_NAMES: readonly string[] = [
  'idle', 'happy', 'curious', 'float', 'floatBack', 'front', 'twinkle', 'dash', 'cheer', 'spin', 'ouch', 'sleep',
]
