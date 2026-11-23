// Port of FairyWings/Game/ClimbReading/ClueProtocols.swift
// SKELETON: signatures only
// How the climb's reading stops talk to the world (DESIGN §6.3). The reading package doesn't own
// perches: the climb story implements `ClueStage`, the perch conforms to `ClueCandidate`
// (`Perch.clue`, made by `PerchClue.clueCandidate`), and the story tells the challenge when she
// lands and when a candidate breaks. `ReadingCast` has methods, so it is its own module beside this
// one (`readingCast.ts`).
import type * as PerchLook from '../climb/perchLook'
import type * as SkySight from '../pool/skySight'

/**
 * A perch a clue can point at. A record of functions bound to one perch, made once per perch
 * (`Perch.clue`): the reading finds its candidates by identity (`===`), so always pass that record.
 */
export type ClueCandidate = {
  look: () => PerchLook.PerchLook
  /** The middle of its walking surface now, world units. */
  surfaceX: () => number
  surfaceY: () => number
  /** It has finished drifting / growing into place. */
  arrived: () => boolean
  /** It broke or was dismissed. */
  gone: () => boolean
  /** 0…1: the confirmation wash (the challenge drives it, the painter draws it). Swift `glow { get set }`. */
  glow: () => number
  setGlow: (glow: number) => void
}

/** What a reading stop asks of the level (the climb story implements it: `ClimbStory.clueStage`). */
export type ClueStage = {
  /**
   * Bring this stop's candidates in, in slot order, with the given looks, each carrying its picture
   * (`pictures`, slot order); `target` is the slot of the right one (the others are crumbly).
   * Returns them in slot order. Event time.
   */
  bringCandidates: (
    stop: number,
    looks: readonly PerchLook.PerchLook[],
    target: number,
    pictures: readonly SkySight.SkySight[],
  ) => ClueCandidate[]
  /** The right one was landed on: the others go away harmlessly. */
  dismissDecoys: (stop: number) => void
  /** Raise the view this far above the normal framing (eased by the camera); 0 = normal. */
  lookUp: (amount: number) => void
  /** Hold her for reading (true) or let her go (false); also selects the reading framing. */
  holdForReading: (on: boolean) => void
}

/**
 * What the climb's reading tells the game it runs in (the story forwards these to its own
 * `StoryEvents` and the HUD: `ClimbStory.climbReadingEvents`). Stops are numbered from 0
 * (DESIGN §6.1's stop 1 is stop 0).
 */
export type ClimbReadingEvents = {
  /** The stars earned at this stop changed (`count` of `goal`, one per word), for the star row. */
  readingStars: (count: number, goal: number) => void
  /** A stop's sentence was picked (`locked` false) or went up into the sky (`locked` true). */
  readingSentence: (id: string, locked: boolean) => void
  /**
   * Stop `stop` is over: for a clue stop she landed on the right perch and the confirmation has
   * played; for the final stop the words have dissolved (the story brings the wings perch in).
   */
  readingFinished: (stop: number) => void
}
