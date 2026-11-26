// FairyWingsTests/ClimbQuestTests.swift's `ClimbHarness`: a headless game of the tall tree (no art,
// no audio) on a fake clock, with helpers to play it.
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Player from '../../../src/game/actors/player'
import * as Assets from '../../../src/game/assets'
import * as ClimbAutopilot from '../../../src/app/climbAutopilot'
import * as Perch from '../../../src/game/climb/perch'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as ClimbStory from '../../../src/game/quest/climbStory'
import * as Tree from '../../../src/game/world/tree'
import * as HudModel from '../../../src/hud/hudModel'
import { recordingSound, recordingVoice } from './harness'
import type { RecordingSound, RecordingVoice } from './harness'

export type ClimbHarness = {
  hud: HudModel.HudModel
  sound: RecordingSound
  voice: RecordingVoice
  input: InputState.InputState
  game: Game.Game
  story: ClimbStory.ClimbStory
  /** The fake clock (seconds, like `CACurrentMediaTime`). */
  now: number
}

/** `pool`: the grown-up's say over the reading pool (seeded by default, so a climb is always the same). */
export function climbHarness(
  pool: PhraseSettings.PhraseSettings = PhraseSettings.create(false, 1), assets: Assets.Assets = Assets.headless(),
): ClimbHarness {
  const hud = HudModel.create(PhonicsSettings.create(), pool)
  const sound = recordingSound()
  const voice = recordingVoice()
  const game = Game.create(Tree.tree(), assets, hud, null, sound, voice)
  const story = ClimbStory.fromStory(game.story)
  if (story === null) throw new Error('the tree\'s story is not the climb')
  return { hud, sound, voice, input: InputState.create(Controls.ACTION_COUNT), game, story, now: 1000 }
}

export function step(h: ClimbHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Game.step(h.game, GameLoop.dt, h.now, h.input, aim)
    InputState.clearEdges(h.input)
  }
}

export function run(h: ClimbHarness, seconds: number): void {
  step(h, Math.round(seconds / GameLoop.dt))
}

/** Steps until `condition` holds (true) or `seconds` pass (false). */
export function until(h: ClimbHarness, seconds: number, condition: () => boolean): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    step(h)
    left -= 1
  }
  return condition()
}

/** Pip's talk skipped and she has walked in: she can climb. */
export function skipIntro(h: ClimbHarness): void {
  ClimbStory.skipTalk(h.story)
  step(h)
  until(h, 6, () => h.story.walkedIn)
}

/** Puts her just above `perch` and lets her land on it. */
export function stand(h: ClimbHarness, perch: Perch.Perch): void {
  Player.reset(h.game.player, Perch.surfaceX(perch), perch.surfaceY - 2, 1)
  until(h, 1, () => h.game.player.grounded && h.story.course.standingOn === perch)
}

/**
 * Lets the autopilot play until `condition` holds (true) or `seconds` of game time pass. `frame`,
 * if given, runs after every step (the test draws there).
 */
export function autopilot(
  h: ClimbHarness, pilot: ClimbAutopilot.ClimbAutopilot, seconds: number, condition: () => boolean,
  frame: (() => void) | null = null,
): boolean {
  const out = Pointer.createPointerAim()
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    h.now += GameLoop.dt
    if (!ClimbAutopilot.holding(pilot, GameLoop.dt)) {
      const aimed = ClimbAutopilot.drive(pilot, h.game, h.input, GameLoop.dt, h.now, out)
      Game.step(h.game, GameLoop.dt, h.now, h.input, aimed ? out : null)
      InputState.clearEdges(h.input)
    }
    if (frame !== null) frame()
    left -= 1
  }
  return condition()
}
