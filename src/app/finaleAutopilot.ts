// Port of FairyWings/App/FinaleAutopilot.swift
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import { f32, f32Add, f32Sub } from '../engine/core/math'
import type { Vec2 } from '../engine/core/math'
import type * as Game from '../game/game'
import * as FinaleStory from '../game/quest/finaleStory'
import * as Story from '../game/quest/story'
import * as SentenceSign from '../game/reading/sentenceSign'
import type * as StoryAutopilot from './storyAutopilot'

/** Tunables. */
export const Tuning = {
  /** How long the game holds still at a beat with `?beatPause`, seconds. */
  beatHold: 1.4,
  /**
   * Once the answers are in place: tap "No" after this long, "Yes" this long after that,
   * each held this long, seconds.
   */
  noAfter: 0.8,
  yesAfter: 1.6,
  tapHold: 0.25,
} as const

/**
 * Plays the finale by itself (after the tall tree with `?autopilot`, or
 * `?level=treeFoot&autopilot`), so it can be watched and screenshotted: she floats down beside
 * Pip, his wings go on, he thanks her (or `?skipTalk`) → tap "No" (it lights), then "Yes" → her
 * answer → they fly off and the scene fades and blurs out.
 *
 * It logs a `[beat] <name>` line at each story beat; with `?beatPause` the game holds still a
 * moment there so a screenshot catches it.
 */
export type FinaleAutopilot = {
  // Private.
  readonly beatPause: boolean
  pauseLeft: number
  readonly beats: Set<string>
  chooseClock: number
  tapAt: number
  tapping: number
  tapLeft: number
  /** Scratch: the middle of the answer being tapped. */
  readonly point: Vec2
  record: StoryAutopilot.LevelAutopilot | null
}

/** Logs "[autopilot] on (the finale)" (with " (pausing at beats)"). */
export function create(beatPause: boolean): FinaleAutopilot {
  console.log(`[autopilot] on (the finale)${beatPause ? ' (pausing at beats)' : ''}`)
  return {
    beatPause, pauseLeft: 0, beats: new Set(), chooseClock: 0, tapAt: 0, tapping: -1, tapLeft: 0, point: { x: 0, y: 0 },
    record: null,
  }
}

export function holding(pilot: FinaleAutopilot, dt: number): boolean {
  if (pilot.pauseLeft <= 0) return false
  pilot.pauseLeft = f32Sub(pilot.pauseLeft, dt)
  return true
}

/** Logs a beat the first time it's seen (event time) and, with `?beatPause`, holds the game. */
function beat(pilot: FinaleAutopilot, name: string, game: Game.Game): void {
  if (pilot.beats.has(name)) return
  pilot.beats.add(name)
  console.log(`[beat] ${name} t=${game.time.toFixed(2)} phase=${Story.phaseName(game.story)} ` +
    `x=${game.player.x.toFixed(0)} y=${game.player.y.toFixed(0)}`)
  if (pilot.beatPause) pilot.pauseLeft = f32(Tuning.beatHold)
}

/**
 * One step: the finale's beats, and the taps on "No" then "Yes" once the answers have settled
 * (into `out`; false while the finger is up). Nothing for any other story
 * (`FinaleStory.fromStory`). Frame path.
 */
export function drive(
  pilot: FinaleAutopilot, game: Game.Game, _input: InputState.InputState, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  const story = FinaleStory.fromStory(game.story)
  if (story === null) return false
  const t = story.phaseTime
  switch (story.phase) {
    case 'arrive':
      if (game.player.levitating && t > f32(1.4)) beat(pilot, 'floatingDown', game)
      if (game.player.grounded) beat(pilot, 'landed', game)
      return false
    case 'gift':
      if (t > f32(0.6)) beat(pilot, 'wingsGlide', game)
      return false
    case 'party':
      if (t > f32(0.5)) beat(pilot, 'wingsOn', game)
      return false
    case 'thanks':
      if (t > f32(1.5)) beat(pilot, 'pipThanks', game)
      return false
    case 'choose':
      return choose(pilot, story, game, dt, now, out)
    case 'yes':
      if (t > 1) beat(pilot, 'yes', game)
      return false
    case 'flyOff':
      if (t > f32(0.8)) beat(pilot, 'flyingOff', game)
      if (story.ending > 0.5) beat(pilot, 'fading', game)
      return false
    case 'end':
      beat(pilot, 'done', game)
      return false
  }
}

/** Taps "No", then "Yes", on the answers once they're in place. */
function choose(
  pilot: FinaleAutopilot, story: FinaleStory.FinaleStory, game: Game.Game, dt: number, now: number, out: Pointer.PointerAim,
): boolean {
  const answers = story.answers
  if (!SentenceSign.settled(answers)) return false
  beat(pilot, 'answers', game)
  pilot.chooseClock = f32Add(pilot.chooseClock, dt)
  if (pilot.tapping < 0) {
    const next = pilot.chooseClock >= f32(Tuning.yesAfter) ? 0
      : pilot.chooseClock >= f32(Tuning.noAfter) && story.answer !== 1 ? 1 : -1
    if (next < 0) return false
    pilot.tapping = next
    pilot.tapAt = now
    pilot.tapLeft = f32(Tuning.tapHold)
  }
  pilot.tapLeft = f32Sub(pilot.tapLeft, dt)
  const w = pilot.tapping
  if (pilot.tapLeft <= 0) {
    pilot.tapping = -1
    if (w === 1) beat(pilot, 'noLit', game)
    return false
  }
  const p = SentenceSign.wordMiddle(answers, w, pilot.point)
  out.x = p.x
  out.y = p.y
  out.pressX = p.x
  out.pressY = p.y
  out.pressed = true
  out.pressedAt = pilot.tapAt
  return true
}

/** The beats seen so far. */
export function beatsSeen(pilot: FinaleAutopilot): ReadonlySet<string> {
  return pilot.beats
}

/** The script has played to its end (the scene has faded out: the "done" beat). */
export function finished(pilot: FinaleAutopilot): boolean {
  return pilot.beats.has('done')
}

/** The script as a `LevelAutopilot` (the conformance). Load time. */
export function levelAutopilot(pilot: FinaleAutopilot): StoryAutopilot.LevelAutopilot {
  if (pilot.record !== null) return pilot.record
  pilot.record = {
    holding: (dt) => holding(pilot, dt),
    drive: (game, input, dt, now, out) => drive(pilot, game, input, dt, now, out),
    beatsSeen: () => beatsSeen(pilot),
    finished: () => finished(pilot),
  }
  return pilot.record
}
