// Port of FairyWingsTests/FinaleTests.swift: the finale back at the foot of the tree. Every Swift
// test plays the headless finale (`Game.create(treeFoot, Assets.headless())`), so they are written
// in full and marked `test.todo` until those bodies land. They also need `PipWings.create` and
// `TreeBackdrop.create` to accept the headless null sheet and segments (Swift's `SpriteSheet?` and
// `TreeSegments?`): the web skeleton dropped those stand-ins, so `FinaleStory.create` throws on
// headless assets today. What runs today checks the finale's own tables.
import { describe, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Camera from '../../../src/engine/render/camera'
import * as Pointer from '../../../src/engine/input/pointer'
import * as InputState from '../../../src/engine/input/inputState'
import * as Npc from '../../../src/game/actors/npc'
import * as PipWings from '../../../src/game/climb/pipWings'
import * as AudioMix from '../../../src/game/config/audioMix'
import * as Game from '../../../src/game/game'
import * as FinaleStory from '../../../src/game/quest/finaleStory'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as LevelRegistry from '../../../src/game/world/levelRegistry'
import * as Tree from '../../../src/game/world/tree'
import * as TreeFoot from '../../../src/game/world/treeFoot'
import * as FinaleAutopilot from '../../../src/app/finaleAutopilot'
import {
  finale, finaleHarness, finaleRun, finaleUntil, reachAnswers, tapAnswer,
} from './harness'

const near = (a: number, b: number, eps: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps)
const NEEDS = 'needs Game, the actors, PipWings, TreeBackdrop and SentenceSign (and headless PipWings/TreeBackdrop)'
const viewOf = (game: Game.Game): Camera.CameraView => Game.view(game, { x: 0, y: 0, width: 0, height: 0 })

describe('the finale\'s tables (run today)', () => {
  test('the phases in order and the tunables as the Swift has them', () => {
    expect(FinaleStory.phaseNames).toEqual(['arrive', 'gift', 'party', 'thanks', 'choose', 'yes', 'flyOff', 'end'])
    const T = FinaleStory.Tuning
    expect([T.viewX, T.viewY, T.startY, T.landX, T.floatFor, T.releaseAbove, T.releaseWithin, T.releaseLate])
      .toEqual([70, -470, -1400, -80, 3.2, 24, 10, 0.8])
    expect([T.giftAfter, T.lineAfter, T.tossAfter, T.flyOffBeforeEnd]).toEqual([0.5, 1.0, 0.3, 0.8])
    expect(T.answers).toEqual(['Yes', 'No'])
    expect(T.flyTo).toEqual({ x: 1700, y: -2000 })
    expect(T.pipLag).toEqual({ x: -150, y: 120 })
    expect([T.herSpeed, T.pipSpeed, T.liftFor, T.fadeAfter, T.fadeFor]).toEqual([560, 600, 0.6, 1.0, 2.5])
    expect([T.hopSpeed, T.hopGravity]).toEqual([ReadingQuest.Tuning.hopSpeed, ReadingQuest.Tuning.hopGravity])
    expect([T.wingsResting, T.wingsFlying]).toEqual([0.3, 1])
  })

  test('talking and the skip, on a stand-in finale', () => {
    const skips: number[] = []
    const f = {
      phase: 'thanks', clock: 10, lineEnds: 15, voice: { say: () => {}, skip: () => void skips.push(1), isTalking: () => false },
      elf: null,
    } as unknown as FinaleStory.FinaleStory
    expect(FinaleStory.talking(f)).toBe(true)
    expect(FinaleStory.pipSpeaking(f)).toBe(true)
    f.phase = 'yes'
    expect(FinaleStory.talking(f)).toBe(true)
    FinaleStory.skipTalk(f)
    expect(skips.length).toBe(1)
    expect(f.lineEnds).toBe(Math.fround(10 + Math.fround(FinaleStory.Tuning.flyOffBeforeEnd)))
    expect(FinaleStory.pipSpeaking(f)).toBe(false)
    f.phase = 'choose'
    expect(FinaleStory.talking(f)).toBe(false)
    FinaleStory.skipTalk(f)
    expect(skips.length).toBe(1)
  })
})

describe('FinaleTests', () => {
  test.todo('the finale follows the tree and leads into the clouds (needs LevelRegistry.next)', () => {
    expect(LevelRegistry.all().map((l) => l.id)).toEqual(['meadow', 'tree', 'treeFoot', 'clouds', 'castle', 'dragons'])
    expect(LevelRegistry.next(Tree.tree())?.id).toBe('treeFoot')
    expect(LevelRegistry.next(TreeFoot.treeFoot())?.id).toBe('clouds')
    expect(TreeFoot.treeFoot().story).toBe('finale')
    expect(TreeFoot.treeFoot().world).toBe('tree')
    expect(TreeFoot.treeFoot().startWings).toEqual(['purple'])
  })

  test.todo(`she floats down out of the sky and lands beside Pip (${NEEDS})`, () => {
    const h = finaleHarness()
    const view = viewOf(h.game)
    expect(h.game.player.y).toBeLessThan(Camera.top(view) - 100)
    expect(PipWings.isKeepsake(finale(h).pipWings)).toBe(true)
    finaleRun(h, 1)
    expect(h.game.player.levitating).toBe(true)
    expect(h.game.player.y).toBeGreaterThan(FinaleStory.Tuning.startY)
    expect(finaleUntil(h, 6, () => h.game.player.grounded)).toBe(true)
    near(h.game.player.x, FinaleStory.Tuning.landX, 20)
    expect(h.game.elf.facing).toBe(-1)
    expect(viewOf(h.game)).toEqual(view)
  })

  test.todo(`Pip's wings glide over and fasten, then he thanks her a second into the party (${NEEDS})`, () => {
    const h = finaleHarness()
    expect(finaleUntil(h, 10, () => finale(h).phase === 'gift')).toBe(true)
    expect(finaleUntil(h, 5, () => finale(h).phase === 'party')).toBe(true)
    expect(PipWings.isWorn(finale(h).pipWings)).toBe(true)
    const back = Npc.backPoint(h.game.elf, { x: 0, y: 0 })
    near(finale(h).pipWings.x, back.x, 30)
    near(finale(h).pipWings.y, back.y, 30)
    expect(h.game.party.running).toBe(true)
    expect(h.sound.count('wings')).toBeGreaterThanOrEqual(1)
    expect(h.voice.lines.some((l) => l.name === AudioMix.Voice.youDidIt.file)).toBe(false)
    finaleRun(h, 1.05)
    expect(h.voice.lines.at(-1)!.name).toBe(AudioMix.Voice.youDidIt.file)
    expect(finale(h).phase).toBe('thanks')
    expect(FinaleStory.talking(finale(h))).toBe(true)
    finaleRun(h, 1)
    expect(h.game.elf.talking).toBe(true)
    expect(finaleUntil(h, AudioMix.Voice.youDidIt.seconds + 1, () => finale(h).phase === 'choose')).toBe(true)
    expect(SentenceSign.visible(finale(h).answers)).toBe(true)
    expect(finale(h).answers.wordCount).toBe(2)
    expect(h.hud.starGoal).toBe(0)
  })

  test.todo(`No, then Yes, flies them off and ends the game (${NEEDS})`, () => {
    const h = finaleHarness()
    const pilot = FinaleAutopilot.create(false)
    const out = Pointer.createPointerAim()
    let left = Math.trunc(90 / GameLoop.dt)
    let sawNo = false
    let now = 2000
    while (left > 0 && !FinaleAutopilot.finished(pilot)) {
      now += GameLoop.dt
      const aimed = FinaleAutopilot.drive(pilot, h.game, h.input, GameLoop.dt, now, out)
      Game.step(h.game, GameLoop.dt, now, h.input, aimed ? out : null)
      InputState.clearEdges(h.input)
      if (finale(h).answer === 1) sawNo = true
      left -= 1
    }
    expect(FinaleAutopilot.finished(pilot)).toBe(true)
    expect(sawNo).toBe(true)
    expect(finale(h).answer).toBe(0)
    expect(h.voice.lines.some((l) => l.name === AudioMix.Voice.crystalScary.file)).toBe(true)
    expect(finale(h).phase).toBe('end')
    expect(finale(h).ending).toBe(1)
    Game.syncHud(h.game)
    expect(h.hud.ending).toBe(1)
    const view = viewOf(h.game)
    expect(h.game.player.x).toBeGreaterThan(Camera.right(view))
    expect(h.game.player.y).toBeLessThan(Camera.top(view) + 200)
    expect(h.game.elf.x).toBeGreaterThan(Camera.right(view))
    expect(PipWings.isWorn(finale(h).pipWings)).toBe(true)
  })

  test.todo(`No only lights, and Yes carries on (${NEEDS})`, () => {
    const h = finaleHarness()
    reachAnswers(h)
    expect(finale(h).phase).toBe('choose')
    const headOnScreen = h.game.player.y - 380 - viewOf(h.game).y
    expect(finale(h).answers.bottom).toBeLessThan(headOnScreen)
    tapAnswer(h, 1)
    expect(finale(h).answer).toBe(1)
    expect(finale(h).answers.highlightWord).toBe(1)
    expect(finale(h).phase).toBe('choose')
    tapAnswer(h, 0)
    expect(finale(h).answers.highlightWord).toBe(0)
    expect(finale(h).phase).toBe('yes')
    expect(h.voice.lines.at(-1)!.name).toBe(AudioMix.Voice.crystalScary.file)
    expect(finale(h).ending).toBe(0)
    expect(finaleUntil(h, AudioMix.Voice.crystalScary.seconds, () => finale(h).phase === 'flyOff')).toBe(true)
    finaleRun(h, FinaleStory.Tuning.fadeAfter + 0.1)
    expect(finale(h).ending).toBeGreaterThan(0)
  })
})
