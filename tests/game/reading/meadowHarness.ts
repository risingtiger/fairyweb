// A slim headless meadow for the pick-the-word cases (FairyWingsTests/QuestTests.swift's
// `StoryHarness`, the parts PickWordTests.swift uses), written against the skeleton APIs of the game,
// the quest and the HUD. Nothing here runs until those packages are filled in (the tests using it
// are todos naming them).
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Assets from '../../../src/game/assets'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as Meadow from '../../../src/game/world/meadow'
import * as HudModel from '../../../src/hud/hudModel'

export type MeadowHarness = { hud: HudModel.HudModel; input: InputState.InputState; game: Game.Game; now: number; pressClock: number }

export function meadowHarness(): MeadowHarness {
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  const game = Game.create(Meadow.meadow(), Assets.headless(), hud)
  return { hud, input: InputState.create(Controls.ACTION_COUNT), game, now: 1000, pressClock: 500 }
}

export function quest(h: MeadowHarness): ReadingQuest.ReadingQuest {
  const q = h.game.readingQuest
  if (q === null) throw new Error('the meadow has no reading quest')
  return q
}

export function step(h: MeadowHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Game.step(h.game, GameLoop.dt, h.now, h.input, aim)
  }
}

export function run(h: MeadowHarness, seconds: number): void {
  step(h, Math.round(seconds / GameLoop.dt))
}

/** Steps until `condition` holds (true) or `seconds` pass (false); `aim` gives each step's finger. */
export function until(h: MeadowHarness, seconds: number, condition: () => boolean,
  aim: (() => Pointer.PointerAim | null) | null = null): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    step(h, 1, aim === null ? null : aim())
    left -= 1
  }
  return condition()
}

/** Walks her right until she's within talking range of the elf. */
export function walkToElf(h: MeadowHarness): void {
  InputState.set(h.input, Controls.Action.right, true, InputState.InputSource.script, 1, h.now)
  until(h, 10, () => h.game.elf.x - h.game.player.x < 200)
  InputState.set(h.input, Controls.Action.right, false, InputState.InputSource.script, 1, h.now)
  until(h, 1, () => quest(h).phase !== 'greet')
}

/** Skips the hello and Crystal's reply, on to the toss. */
export function skipToToss(h: MeadowHarness): void {
  ReadingQuest.skipTalk(quest(h))
  until(h, 1, () => quest(h).phase === 'reply')
  ReadingQuest.skipTalk(quest(h))
  until(h, 1, () => quest(h).phase === 'toss')
}

/** From the start to the reading of word 0. */
export function reachReading(h: MeadowHarness): void {
  walkToElf(h)
  skipToToss(h)
  until(h, 5, () => quest(h).phase === 'read')
}

function aimAt(x: number, y: number, pressX: number, pressY: number, pressedAt: number): Pointer.PointerAim {
  return { x, y, pressX, pressY, pressed: true, pressedAt }
}

/** Reads the current word: every sound (a tap and the ok), then the swipe and the ok. */
export function readCurrentWord(h: MeadowHarness): void {
  const q = quest(h)
  const sign = ReadingQuest.sign(q)
  const w = ReadingQuest.reader(q).word
  const first = SentenceSign.firstLetter(sign, w)
  const down = 0.15 * sign.letterHeight
  for (let k = 0; k < SentenceSign.letterCountOfWord(sign, w); k++) {
    h.pressClock += 1
    const p = SentenceSign.slot(sign, first + k, { x: 0, y: 0 })
    step(h, 6, aimAt(p.x, p.y + down, p.x, p.y + down, h.pressClock))
    step(h, 2)
    ReadingQuest.grownUpOk(q)
    step(h)
  }
  if (q.phase !== 'read') return
  h.pressClock += 1
  const s = SentenceSign.slot(sign, first, { x: 0, y: 0 })
  const e = SentenceSign.slot(sign, first + SentenceSign.letterCountOfWord(sign, w) - 1, { x: 0, y: 0 })
  for (let k = 0; k <= 20; k++) {
    step(h, 1, aimAt(s.x + ((e.x - s.x) * k) / 20, s.y + down, s.x, s.y + down, h.pressClock))
  }
  step(h, 2)
  ReadingQuest.grownUpOk(q)
  step(h)
}

/** Her finger presses at `from`, glides to `to` over 20 steps and lets go. */
export function drag(h: MeadowHarness, fromX: number, fromY: number, toX: number, toY: number): void {
  const at = h.now
  for (let k = 0; k <= 20; k++) {
    step(h, 1, aimAt(fromX + ((toX - fromX) * k) / 20, fromY + ((toY - fromY) * k) / 20, fromX, fromY, at))
  }
  step(h)
}
