// The headless clouds (FairyWingsTests/CloudsTests.swift's `CloudsHarness`): Level 3, or Twinkle's
// castle, with no art and no audio, on a fake clock, with helpers to play it.
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Assets from '../../../src/game/assets'
import * as CloudCourse from '../../../src/game/clouds/cloudCourse'
import * as CloudsStory from '../../../src/game/clouds/cloudsStory'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Clouds from '../../../src/game/world/clouds'
import type * as Level from '../../../src/game/world/level'
import * as HudModel from '../../../src/hud/hudModel'
import { recordingSound, recordingVoice, type RecordingSound, type RecordingVoice } from '../quest/harness'

export type CloudsHarness = {
  hud: HudModel.HudModel
  sound: RecordingSound
  voice: RecordingVoice
  input: InputState.InputState
  game: Game.Game
  now: number
}

/** The clouds (Level 3), or Twinkle's castle (`Clouds.castle()`, Level 4). `pool`: the grown-up's say
 *  over the reading pool (seeded by default, so the challenges are always the same). */
export function cloudsHarness(
  level: Level.Level = Clouds.clouds(), pool: PhraseSettings.PhraseSettings = PhraseSettings.create(false, 1),
  assets: Assets.Assets = Assets.headless(),
): CloudsHarness {
  const hud = HudModel.create(PhonicsSettings.create(), pool)
  const sound = recordingSound()
  const voice = recordingVoice()
  const game = Game.create(level, assets, hud, null, sound, voice)
  return { hud, sound, voice, input: InputState.create(Controls.ACTION_COUNT), game, now: 1000 }
}

export function story(h: CloudsHarness): CloudsStory.CloudsStory {
  const s = CloudsStory.fromStory(h.game.story)
  if (s === null) throw new Error('not the clouds\' story')
  return s
}

export function course(h: CloudsHarness): CloudCourse.CloudCourse {
  return story(h).course
}

export function step(h: CloudsHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Game.step(h.game, GameLoop.dt, h.now, h.input, aim)
    InputState.clearEdges(h.input)
  }
}

export function run(h: CloudsHarness, seconds: number): void {
  step(h, Math.round(seconds / GameLoop.dt))
}

/** Steps until `condition` holds (true) or `seconds` pass (false). */
export function until(h: CloudsHarness, seconds: number, condition: () => boolean): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    step(h)
    left -= 1
  }
  return condition()
}

export function hold(h: CloudsHarness, action: Controls.Action, held: boolean): void {
  InputState.set(h.input, action, held, InputState.InputSource.script, 1, h.now)
}

/** They fly in and land; the grown-up skips their lines, so the hopping starts. */
export function arrive(h: CloudsHarness): void {
  until(h, 6, () => story(h).phase === 'intro')
  CloudsStory.skipTalk(story(h))
  step(h)
}

/** Puts her just above cloud `i` (its row hers) and lets her land on it. */
export function land(h: CloudsHarness, i: number): void {
  CloudsStory.put(story(h), i)
  until(h, 2, () => h.game.player.grounded)
}

/** Lands her on cloud `i` and waits there until Pip is standing on the next one. */
export function settle(h: CloudsHarness, i: number): void {
  land(h, i)
  until(h, 4, () => story(h).pip.hop === 'none' && story(h).pip.at === i + 1)
}

/** Jump with the stick pushed forward that way (−1 up-left, 0 up, +1 up-right; null: not forward at all), for `seconds`. */
export function hop(h: CloudsHarness, lean: number | null, seconds = 0.2): void {
  const A = Controls.Action
  hold(h, A.forward, lean !== null)
  hold(h, A.left, lean === -1)
  hold(h, A.right, lean === 1)
  hold(h, A.jump, true)
  run(h, seconds)
  hold(h, A.jump, false)
  hold(h, A.forward, false)
  hold(h, A.left, false)
  hold(h, A.right, false)
}

/** Hops her onto the first challenge's cloud and waits until its reading begins (true: it did). */
export function reachFirstReading(h: CloudsHarness): boolean {
  arrive(h)
  const row = CloudsStory.Tuning.readFirst
  land(h, row - 1)
  until(h, 4, () => story(h).pip.hop === 'none' && story(h).pip.at === row)
  hop(h, course(h).clouds[row].lean)
  until(h, 4, () => story(h).flight === 'none' && h.game.player.grounded)
  return until(h, 4, () => story(h).phase === 'read')
}

/** Runs until the story reaches `phase` (true) or `seconds` pass. */
export function reach(h: CloudsHarness, phase: CloudsStory.Phase, seconds = 60): boolean {
  return until(h, seconds, () => story(h).phase === phase)
}
