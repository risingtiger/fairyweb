// The headless dragon fights (FairyWingsTests/DragonsTests.swift's `DragonsHarness`): Level 4's
// fights, or the final dragon, with no art (unless given) and no audio, on a fake clock, with
// helpers to play it.
import * as Bundle from '../../../src/engine/core/bundle'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Assets from '../../../src/game/assets'
import * as DragonStory from '../../../src/game/battle/dragonStory'
import * as FightDragon from '../../../src/game/battle/fightDragon'
import * as GemSky from '../../../src/game/battle/gemSky'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Dragons from '../../../src/game/world/dragons'
import type * as Level from '../../../src/game/world/level'
import * as HudModel from '../../../src/hud/hudModel'
import { recordingSound, recordingVoice, type RecordingSound, type RecordingVoice } from '../quest/harness'

export type DragonsHarness = {
  hud: HudModel.HudModel
  sound: RecordingSound
  voice: RecordingVoice
  input: InputState.InputState
  game: Game.Game
  now: number
}

/** `pool`: the grown-up's say over the reading pool (seeded by default, so the fights read the
 *  same phrases every time). */
export function dragonsHarness(
  pool: PhraseSettings.PhraseSettings = PhraseSettings.create(false, 1), level: Level.Level = Dragons.dragons(),
  assets: Assets.Assets = Assets.headless(),
): DragonsHarness {
  // No asset index, whatever an earlier test file left installed: no line has a recording, so
  // every line shows its caption (the final dragon asks the index at load time).
  Bundle.use('./assets/', {})
  const hud = HudModel.create(PhonicsSettings.create(), pool)
  const sound = recordingSound()
  const voice = recordingVoice()
  const game = Game.create(level, assets, hud, null, sound, voice)
  return { hud, sound, voice, input: InputState.create(Controls.ACTION_COUNT), game, now: 1000 }
}

export function story(h: DragonsHarness): DragonStory.DragonStory {
  const s = DragonStory.fromStory(h.game.story)
  if (s === null) throw new Error('not the dragon fights')
  return s
}

export function dragon(h: DragonsHarness): FightDragon.FightDragon {
  return story(h).dragon
}

export function step(h: DragonsHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Game.step(h.game, GameLoop.dt, h.now, h.input, aim)
    InputState.clearEdges(h.input)
  }
}

export function run(h: DragonsHarness, seconds: number): void {
  step(h, Math.round(seconds / GameLoop.dt))
}

/** Steps until `condition` holds (true) or `seconds` pass (false). */
export function until(h: DragonsHarness, seconds: number, condition: () => boolean): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    step(h)
    left -= 1
  }
  return condition()
}

export function hold(h: DragonsHarness, action: Controls.Action, held: boolean): void {
  InputState.set(h.input, action, held, InputState.InputSource.script, 1, h.now)
}

/** A press of the wand button, and the swing firing. */
export function zap(h: DragonsHarness): void {
  hold(h, Controls.Action.attack, true)
  step(h)
  hold(h, Controls.Action.attack, false)
  run(h, 0.4)
}

const p: Vec2 = { x: 0, y: 0 }
const q: Vec2 = { x: 0, y: 0 }

/** Puts her chest right in front of the dragon's (within reach). */
export function flyClose(h: DragonsHarness): void {
  const s = story(h)
  FightDragon.chest(s.dragon, p)
  DragonStory.feet(s, p.x - 0.4 * FightDragon.Tuning.width * s.dragon.size, p.y, q)
  DragonStory.putHer(s, q.x, q.y)
}

/** Puts her chest at `x, y`. */
export function putChest(h: DragonsHarness, x: number, y: number): void {
  const s = story(h)
  DragonStory.feet(s, x, y, q)
  DragonStory.putHer(s, q.x, q.y)
}

/** A press of the hand button. */
export function grab(h: DragonsHarness): void {
  hold(h, Controls.Action.capture, true)
  step(h)
  hold(h, Controls.Action.capture, false)
  step(h)
}

/** Flies up to each gem she sees and catches it with the hand button, until the potion's full. */
export function catchGems(h: DragonsHarness): void {
  const s = story(h)
  const view = { x: 0, y: 0, width: 0, height: 0 }
  until(h, 60, () => {
    Game.view(h.game, view)
    const g = s.gems.gems.find((e) => !e.drifting && e.x < view.x + 0.4 * view.width) ?? null
    if (g !== null) {
      GemSky.at(s.gems, g, p)
      putChest(h, p.x, p.y)
      grab(h)
    }
    return s.phase !== 'gems'
  })
}

/** After a knock-out: waits for Twinkle's well done and skips it. */
export function skipPraise(h: DragonsHarness): void {
  const s = story(h)
  until(h, 12, () => s.phase === 'victory')
  until(h, 4, () => DragonStory.talking(s))
  DragonStory.skipTalk(s)
}

/** Waits for her turn, flies close and zaps (keeping her out of the fire meanwhile). */
export function zapOnHerTurn(h: DragonsHarness): void {
  const s = story(h)
  until(h, 40, () => {
    if (s.phase === 'breath') {
      FightDragon.mouth(s.dragon, p)
      putChest(h, p.x, p.y + 700)
    }
    return s.phase === 'herTurn' && !s.zapped
  })
  flyClose(h)
  step(h)
  zap(h)
}

/** One whole cycle the quick way: three zaps, the talk skipped, every gem caught, the reading
 *  skipped, the right thing, the new wand. */
export function playCycle(h: DragonsHarness): void {
  const s = story(h)
  for (let i = 0; i < 3; i++) zapOnHerTurn(h)
  skipPraise(h)
  until(h, 12, () => s.phase === 'shower')
  DragonStory.skipTalk(s)
  until(h, 12, () => s.phase === 'gems')
  catchGems(h)
  until(h, 6, () => s.phase === 'read' || s.phase === 'fill')
  DragonStory.skipReading(s)
  until(h, 20, () => s.phase === 'choose')
  run(h, 3)
  const right = s.choices.findIndex((c) => c.right)
  if (right >= 0) {
    DragonStory.choiceMiddle(s, right, p)
    putChest(h, p.x, p.y)
  }
  step(h, 2)
  until(h, 10, () => s.phase !== 'wand')
}
