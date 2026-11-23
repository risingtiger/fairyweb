// Port of FairyWings/App/StoryAutopilot.swift
// SKELETON: signatures only
// `Autopilots`, declared in StoryAutopilot.swift, is its own module: app/autopilots.ts.
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Game from '../game/game'
import { notPorted } from '../game/notPorted'

/**
 * A script that plays one level's story by itself with synthetic input (`?autopilot`): the app
 * asks it every step for the actions to hold and the reading finger. Each story can have its
 * own (`Autopilots`); a level without one is played by hand. A record of functions: each
 * autopilot module's `levelAutopilot(pilot)` makes its own.
 */
export type LevelAutopilot = {
  /** True while the game should hold still (a beat pause with `?beatPause`); counts it down. */
  holding: (dt: number) => boolean
  /**
   * One step: holds this step's actions on `input` (source script) and fills `out` with the
   * reading aim, returning true; false when the finger is up (`out` untouched). Frame path.
   */
  drive: (game: Game.Game, input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim) => boolean
  /** The beats seen so far (each logged once as `[beat] <name>`). */
  beatsSeen: () => ReadonlySet<string>
  /**
   * The script has played to its end (the app may then move on to the next level).
   */
  finished: () => boolean
}

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `?beatPause`, seconds. */
  beatHold: 1.4,
  /** She stands this far before a clue thing to catch it, world units. */
  catchFrom: 140,
  /** Jumpable gaps: she takes off this far before the edge, running. */
  jumpBefore: 110,
  /**
   * Island gaps: she waits this far before the edge, and jumps while the island is fresh
   * at its near end.
   */
  islandWait: 110,
  islandFresh: 0.6,
  /** She lets the elf lead, staying this far behind him unless he waits for her. */
  followGap: 260,
} as const

/** Actions the script holds, as bit flags (Swift `Keys: OptionSet`, raw `UInt8`). */
export const Keys = { left: 1, right: 2, down: 4, jump: 8, run: 16, capture: 32 } as const

/**
 * Plays the whole meadow story by itself (`?autopilot`) with synthetic input, so it
 * can be watched, screenshotted and measured:
 *
 * walk to the elf → wait through the hello and her reply (or `?skipTalk`) → tap each letter and
 * say "ok", swipe each word and say "ok" → the party → follow the elf, jumping the gaps and riding the
 * islands → walk past the decoys, catch a wrong thing, then the right one → the ceremony → the
 * elf's line and her answer → they walk off together as the scene blurs out. (With the meadow's
 * door on, `ReadingQuest.Tuning.usesDoor`: fly twice while the elf follows → on to the floating
 * island, fly up onto it, open the door with a catch → through it, into the space between worlds.)
 *
 * It logs a `[beat] <name>` line at each story beat; with `?beatPause` the game also holds
 * still for a moment there so a screenshot catches it.
 */
export type StoryAutopilot = {
  // + private state (the beat pause, the beats, the held keys, the reader and filler, the course,
  //   the field, free play, the door)
}

/** Logs "[autopilot] on" (with " (pausing at beats)"). */
export function create(beatPause: boolean): StoryAutopilot {
  void beatPause
  return notPorted('StoryAutopilot.init')
}

/** True while the game should hold still (a beat pause); counts it down. */
export function holding(pilot: StoryAutopilot, dt: number): boolean {
  void [pilot, dt]
  return notPorted('StoryAutopilot.holding')
}

/**
 * One step: holds this step's actions and fills `out` with the reading aim (returns false when
 * the finger is up). It only knows the meadow's story (`game.readingQuest`); given any other it
 * holds nothing. Frame path.
 */
export function drive(
  pilot: StoryAutopilot, game: Game.Game, input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  void [pilot, game, input, dt, now, out]
  return notPorted('StoryAutopilot.drive')
}

/** The beats seen so far. */
export function beatsSeen(pilot: StoryAutopilot): ReadonlySet<string> {
  void pilot
  return notPorted('StoryAutopilot.beatsSeen')
}

/** The script has played to its end (the "done" beat). */
export function finished(pilot: StoryAutopilot): boolean {
  void pilot
  return notPorted('StoryAutopilot.finished')
}

/** The script as a `LevelAutopilot` (the conformance). Load time. */
export function levelAutopilot(pilot: StoryAutopilot): LevelAutopilot {
  void pilot
  return notPorted('StoryAutopilot.levelAutopilot')
}
