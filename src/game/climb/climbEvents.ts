// Port of FairyWings/Game/Climb/Fallback.swift (ClimbEvents)
import type * as Perch from './perch'

/**
 * What happens on the climb that the game turns into sounds, effects and Twinkle reactions
 * (DESIGN §4, §10). A record of functions (the climb story's, `ClimbStory.climbEvents`); every
 * member has an empty default in Swift, so build one with `withDefaults`.
 */
export type ClimbEvents = {
  /** She landed on a perch (null = the ground); `impact` is her downward speed, units/s. */
  climbLanded: (perch: Perch.Perch | null, impact: number) => void
  /** A crumbly or trap perch she landed on starts to shake. */
  climbPerchShakes: (perch: Perch.Perch) => void
  /** A perch broke (sounds `stomp` at rate 0.8 + `toss` at 0.6). */
  climbPerchBroke: (perch: Perch.Perch) => void
  /** A broken trap grew back, sturdy now (a sparkle). */
  climbPerchRegrew: (perch: Perch.Perch) => void
  /** She missed a hop (or her perch broke) and is tumbling: Twinkle reacts (curious / ouch). */
  climbFellOff: (x: number, y: number, broke: boolean) => void
  /** The sparkly puff caught her (sound `wings`, soft). */
  climbCaught: (x: number, y: number) => void
  /** The puff set her down above the perch two hops back (null = the ground) and let go. */
  climbSettled: (perch: Perch.Perch | null) => void
}

/** What `withDefaults` takes: any of the members. Load time. */
export type ClimbEventsParts = Partial<ClimbEvents>

/** A `ClimbEvents` with the members `parts` leaves out doing nothing (the Swift protocol extension). Load time. */
export function withDefaults(parts: ClimbEventsParts): ClimbEvents {
  return {
    climbLanded: parts.climbLanded ?? (() => {}),
    climbPerchShakes: parts.climbPerchShakes ?? (() => {}),
    climbPerchBroke: parts.climbPerchBroke ?? (() => {}),
    climbPerchRegrew: parts.climbPerchRegrew ?? (() => {}),
    climbFellOff: parts.climbFellOff ?? (() => {}),
    climbCaught: parts.climbCaught ?? (() => {}),
    climbSettled: parts.climbSettled ?? (() => {}),
  }
}
