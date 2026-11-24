// Port of FairyWingsTests/QuestTests.swift (the meadow's story, spec 8) and the meadow cases of
// ReadingModeTests.swift. Every Swift test needs the whole headless game (`Game.create`, the HUD
// model, the reading pool, the reading turn, the actors…), so each is written in full and marked
// `test.todo` until those bodies land; what runs today checks the story's own tables.
import { describe, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Camera from '../../../src/engine/render/camera'
import * as StarFace from '../../../src/game/actors/starFace'
import type * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import * as Assets from '../../../src/game/assets'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Controls from '../../../src/game/config/controls'
import * as Party from '../../../src/game/fx/party'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as Game from '../../../src/game/game'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as Phrases from '../../../src/game/pool/phrases'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import type * as Story from '../../../src/game/quest/story'
import * as ClueThing from '../../../src/game/reading/clueThing'
import * as GapSentence from '../../../src/game/reading/gapSentence'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as PhonicsChallenge from '../../../src/game/reading/phonicsChallenge'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as ThingLook from '../../../src/game/reading/thingLook'
import * as LevelExit from '../../../src/game/world/levelExit'
import * as Meadow from '../../../src/game/world/meadow'
import * as ObstacleCourse from '../../../src/game/world/obstacleCourse'
import * as HudModel from '../../../src/hud/hudModel'
import * as StoryAutopilot from '../../../src/app/storyAutopilot'
import * as AutoFiller from '../../../src/app/autoFiller'
import * as Pointer from '../../../src/engine/input/pointer'
import {
  hold, phase, press, quest, reachLead, reachReading, readCurrentWord, readEverything, recordingSound, recordingVoice, run,
  skipToToss, step, storyHarness, swipe, tap, until, walkToElf, type StoryHarness,
} from './harness'

const Action = Controls.Action
const near = (a: number, b: number, eps: number): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps)
const NEEDS_GAME = 'needs Game, HudModel, PhrasePool, ReadingTurn, the actors and the course'

describe('the meadow story\'s tables (run today)', () => {
  test('the phases in order, and the sets that say what each allows', () => {
    expect(ReadingQuest.phaseNames).toEqual([
      'greet', 'hello', 'reply', 'toss', 'read', 'wordCheer', 'party', 'lead', 'seek', 'opening', 'wings', 'wingsTalk',
      'wingsReply', 'walkOff', 'free', 'farewell',
    ])
    expect([...ReadingQuest.stillPhases]).toEqual(['reply', 'toss', 'read', 'wordCheer', 'party', 'walkOff'])
    expect([...ReadingQuest.elfOwnPhases]).toEqual(['lead', 'seek', 'opening', 'wings', 'walkOff', 'free', 'farewell'])
    expect([...ReadingQuest.talkPhases]).toEqual(['hello', 'reply', 'wingsTalk', 'wingsReply'])
    expect([...ReadingQuest.beforeReadPhases]).toEqual(['greet', 'hello', 'reply', 'toss', 'read', 'wordCheer'])
    expect([...ReadingQuest.catchPhases]).toEqual(['lead', 'seek'])
  })

  test('every timer of spec 8.1 as the Swift has it', () => {
    const T = ReadingQuest.Tuning
    expect([T.wingsLeaveAfter, T.movedFrom, T.wingsLeaveStagger, T.wingsHideRight, T.wingsHideY]).toEqual([1.6, 20, 0.35, 1500, -1700])
    expect(T.wingsHideStep).toEqual({ x: 350, y: -150 })
    expect([T.talkRange, T.talkBelow, T.greetRange, T.greetLeave, T.greetBelow]).toEqual([230, -260, 420, 520, -500])
    expect([T.helloFor, T.waveAfterHello, T.replyPause]).toEqual([23.15, 15, 0.35])
    near(T.replyFor, 2.77 + 0.35, 1e-9)
    near(T.wingsReplyFor, 6.35 + 0.35, 1e-9)
    expect([T.wordCheerFor, T.wordWave, T.allWordsAt, T.partyFor]).toEqual([0.2, 2.4, 1.0, Party.Tuning.duration])
    expect([T.hopSpeed, T.hopGravity, T.hopEvery, T.firstHop, T.hopUntil]).toEqual([1050, 3200, 0.75, 0.3, 1.1])
    expect([T.goalShort, T.fieldAhead, T.followBehind, T.followSpeed, T.elfRunSpeed]).toEqual([250, 800, 240, 980, 980])
    expect([T.wingsTalkFor, T.wingsTalkWalkFor, T.wingsTalkWave, T.usesDoor]).toEqual([4.6, 2, 2, false])
    expect([T.walkOffBy, T.walkOffBehind, T.walkOffFadeAfter, T.walkOffFadeFor, T.farewellBack]).toEqual([2600, 200, 3.0, 2.2, 420])
  })

  test('while they walk off, the camera holds where she stood (cameraTarget, on a stand-in quest)', () => {
    const base: Camera.CameraTarget = { x: 900, y: -10, vx: 300, facing: 1, frozen: false, flying: false, ceremonyY: null }
    const out: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 0, frozen: false, flying: true, ceremonyY: 5 }
    const q = { phase: 'lead', walkOffFrom: 400 } as unknown as ReadingQuest.ReadingQuest
    expect(ReadingQuest.cameraTarget(q, base, out)).toEqual(base)
    q.phase = 'walkOff'
    const t = ReadingQuest.cameraTarget(q, base, out)
    expect(t).toBe(out)
    expect(t).toEqual({ x: 400, y: -10, vx: 0, facing: 1, frozen: true, flying: false, ceremonyY: null })
  })
})

// MARK: - The quest state machine (spec 8)

describe('QuestTests', () => {
  test.todo(`the story opens with everyone in place (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    expect(phase(h)).toBe('greet')
    expect(h.game.player.x).toBe(0)
    expect(h.game.elf.x).toBe(650)
    expect(h.game.elf.facing).toBe(-1)
    expect(h.game.charms.map((c) => c.x)).toEqual([270, 760])
    expect(h.game.charms.map((c) => c.y)).toEqual([-740, -750])
    expect(h.game.camera.centre({ x: 0, y: 0 }).y).toBe(-335)
    expect(h.hud.starGoal).toBe(4)
    expect(h.hud.sentenceId).toBe('a-big-pink-ball')
    expect(h.hud.sentenceLocked).toBe(false)
  })

  test.todo(`the wings fly off 1.6 s after she moves (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    run(h, 3)
    expect(h.game.charms[0]!.flying).toBe(false)
    hold(h, Action.right, true)
    until(h, 1, () => Math.abs(h.game.player.x) > 20)
    hold(h, Action.right, false)
    run(h, 1.5)
    expect(h.game.charms[0]!.flying).toBe(false)
    run(h, 0.15)
    expect(h.game.charms[0]!.flying).toBe(true)
    expect(h.game.charms[1]!.flying).toBe(false)
    run(h, 0.4)
    expect(h.game.charms[1]!.flying).toBe(true)
    expect(h.game.star.expression).toBe(StarFace.StarFace.curious)
    run(h, 4.5)
    expect(h.game.charms.every((c) => c.hidden)).toBe(true)
  })

  test.todo(`greet, hello, toss, read (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    hold(h, Action.right, true)
    until(h, 5, () => h.game.elf.x - h.game.player.x < 420)
    step(h)
    expect(h.game.elf.greeting).toBe(true)
    until(h, 5, () => phase(h) !== 'greet')
    hold(h, Action.right, false)
    expect(phase(h)).toBe('hello')
    expect(h.game.elf.x - h.game.player.x).toBeLessThan(230)
    expect(ReadingQuest.talking(quest(h))).toBe(true)
    run(h, 23.05)
    expect(phase(h)).toBe('hello')
    run(h, 0.2)
    expect(phase(h)).toBe('reply')
    expect(ReadingQuest.talking(quest(h))).toBe(true)
    expect(h.game.player.still).toBe(true)
    expect(SentenceSign.visible(ReadingQuest.sign(quest(h)))).toBe(false)
    run(h, 2.9)
    expect(phase(h)).toBe('reply')
    run(h, 0.2)
    expect(phase(h)).toBe('toss')
    expect(quest(h).sentenceLocked).toBe(true)
    expect(h.hud.sentenceLocked).toBe(true)
    expect(h.game.player.still).toBe(true)
    expect(h.sound.count('toss')).toBe(1)
    expect(SentenceSign.visible(ReadingQuest.sign(quest(h)))).toBe(true)
    expect(until(h, 3, () => phase(h) === 'read')).toBe(true)
    expect(SentenceSign.settled(ReadingQuest.sign(quest(h)))).toBe(true)
    expect(ReadingQuest.reader(quest(h)).step).toBe('sounds')
    expect(ReadingQuest.reader(quest(h)).word).toBe(0)
  })

  test.todo(`a given phrase is read in its word order (${NEEDS_GAME})`, () => {
    const h = storyHarness('dots-on-a-red-box')
    expect(quest(h).phrase.phrase.id).toBe('a-red-box-with-dots')
    expect(PhraseChoice.text(quest(h).phrase)).toBe('Dots On A Red Box')
    expect(h.hud.sentenceId).toBe('dots-on-a-red-box')
    expect(h.hud.starGoal).toBe(5)
    reachLead(h)
    const target = quest(h).field.target!
    expect(target.sight).toEqual(PhraseChoice.sight(quest(h).phrase))
    expect(ThingLook.targetText(ClueThing.look(target)!)).toBe('red box, dots')
  })

  test.todo(`without a phrase the meadow picks from the pool (${NEEDS_GAME})`, () => {
    const pool = PhraseSettings.create(false, 3)
    for (const p of Phrases.all) if (p.id !== 'a-glass-of-milk') PhraseSettings.setUsed(pool, false, p.id)
    const hud = HudModel.create(undefined, pool)
    const game = Game.create(Meadow.meadow(), Assets.headless(), hud, null, recordingSound(), recordingVoice())
    Game.step(game, GameLoop.dt, 1000, InputState.create(Controls.ACTION_COUNT), null)
    expect(game.readingQuest!.phrase.phrase.id).toBe('a-glass-of-milk')
    expect(['a-glass-of-milk', 'milk-in-a-glass']).toContain(hud.sentenceId)
    expect(hud.starGoal).toBe(game.readingQuest!.phrase.words.length)
  })

  test.todo(`a hello cut short by wandering off waits for her and does not repeat (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    walkToElf(h)
    expect(phase(h)).toBe('hello')
    hold(h, Action.left, true)
    until(h, 10, () => h.game.elf.x - h.game.player.x > 700)
    hold(h, Action.left, false)
    until(h, 30, () => phase(h) !== 'hello')
    expect(phase(h)).toBe('greet')
    const said = h.voice.lines.length
    hold(h, Action.right, true)
    until(h, 10, () => phase(h) !== 'greet')
    hold(h, Action.right, false)
    expect(phase(h)).toBe('reply')
    expect(h.voice.lines.slice(said).map((l) => l.name)).toEqual(['crystal-intro-accept'])
  })

  test.todo(`skipping the hello stops the voice and Crystal replies next (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    walkToElf(h)
    run(h, 2)
    ReadingQuest.skipTalk(quest(h))
    expect(h.voice.skips).toBe(1)
    step(h)
    expect(phase(h)).toBe('reply')
    expect(h.voice.lines.map((l) => l.name)).toEqual(['elf-hello-crystal', 'crystal-intro-accept'])
    ReadingQuest.skipTalk(quest(h))
    expect(h.voice.skips).toBe(2)
    step(h)
    expect(phase(h)).toBe('toss')
    ReadingQuest.skipTalk(quest(h))
    expect(h.voice.skips).toBe(2)
  })

  // MARK: Voice cues (spec 12.4)

  test.todo(`the voice cue schedule (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    walkToElf(h)
    const helloStart = h.now - quest(h).phaseTime
    until(h, 30, () => phase(h) !== 'hello')
    const hello = h.voice.lines.slice(0, 3)
    expect(hello.map((l) => l.name)).toEqual(['elf-hello-crystal', 'elf-wings-stuck', 'elf-words-clue'])
    near(hello[0]!.at - helloStart, 0, 0.02)
    near(hello[1]!.at - helloStart, 11.35, 0.02)
    near(hello[2]!.at - helloStart, 19.7, 0.02)
    expect(h.voice.lines.at(-1)!.name).toBe('crystal-intro-accept')
    near(h.voice.lines.at(-1)!.at - helloStart, 23.15, 0.02)
    expect(until(h, 8, () => phase(h) === 'read')).toBe(true)
    readEverything(h)
    expect(phase(h)).toBe('party')
    expect(h.voice.lines.at(-1)!.name).toBe('crystal-intro-accept')
    run(h, 1.05)
    expect(h.voice.lines.at(-1)!.name).toBe('elf-all-words')
    until(h, 5, () => phase(h) === 'lead')
    expect(h.voice.lines.at(-1)!.name).toBe('elf-lets-go')
    expect(h.voice.lines.length).toBe(6)
  })

  test.todo(`the elf's mouth follows the line (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    walkToElf(h)
    run(h, 1)
    expect(h.game.elf.talking).toBe(true)
    run(h, 10.1)
    expect(h.game.elf.talking).toBe(false)
    run(h, 0.5)
    expect(h.game.elf.talking).toBe(true)
    until(h, 30, () => phase(h) === 'reply')
    step(h)
    expect(h.game.elf.talking).toBe(false)
  })

  // MARK: Reading and the grown-up's ok (spec 7.6)

  test.todo(`an ok counts only when she has tapped the letter (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachReading(h)
    ReadingQuest.grownUpOk(quest(h))
    step(h)
    expect(phase(h)).toBe('read')
    expect(ReadingQuest.reader(quest(h)).letter).toBe(0)
    tap(h, 0)
    expect(ReadingQuest.reader(quest(h)).lit).toBe(0)
    expect(h.game.player.state).toBe('point')
    ReadingQuest.grownUpOk(quest(h))
    step(h)
    expect(phase(h)).toBe('wordCheer')
  })

  test.todo(`chimes rise per letter and the swipe must come before the word's ok (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachReading(h)
    readCurrentWord(h)
    until(h, 3, () => phase(h) === 'read')
    expect(ReadingQuest.reader(quest(h)).word).toBe(1)
    h.sound.clear()
    const first = SentenceSign.firstLetter(ReadingQuest.sign(quest(h)), 1)
    for (let k = 0; k < 3; k++) {
      tap(h, first + k)
      ReadingQuest.grownUpOk(quest(h))
      step(h)
    }
    const chimes = h.sound.plays.filter((p) => p.name === 'collect')
    expect(chimes.length).toBe(3)
    chimes.forEach((c, k) => near(c.rate, 1 + 0.09 * k, 1e-5))
    expect(chimes.every((c) => c.volume === 0.7)).toBe(true)
    expect(ReadingQuest.reader(quest(h)).step).toBe('word')
    ReadingQuest.grownUpOk(quest(h))
    step(h)
    expect(phase(h)).toBe('read')
    swipe(h, 1)
    expect(ReadingQuest.reader(quest(h)).swipes).toBe(1)
    expect(h.sound.plays.findLast((p) => p.name === 'toss')!.rate).toBe(1.3)
    ReadingQuest.grownUpOk(quest(h))
    step(h)
    expect(phase(h)).toBe('wordCheer')
  })

  test.todo(`a typed ok counts only after the word began, and only once (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachReading(h)
    tap(h, 0)
    InputState.typeLetter(h.input, 'o'.charCodeAt(0), h.now - 30)
    InputState.typeLetter(h.input, 'k'.charCodeAt(0), h.now - 29.9)
    step(h)
    expect(phase(h)).toBe('read')
    InputState.typeLetter(h.input, 'o'.charCodeAt(0), h.now)
    hold(h, Action.cast, true)
    InputState.typeLetter(h.input, 'k'.charCodeAt(0), h.now + 0.1)
    step(h)
    hold(h, Action.cast, false)
    expect(phase(h)).toBe('wordCheer')
    expect(InputState.take(h.input, Action.cast, h.now, 1000)).toBe(false)
  })

  test.todo(`an ok outside reading is discarded (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    walkToElf(h)
    skipToToss(h)
    expect(phase(h)).toBe('toss')
    ReadingQuest.grownUpOk(quest(h))
    until(h, 3, () => phase(h) === 'read')
    tap(h, 0)
    expect(phase(h)).toBe('read')
  })

  // MARK: Skipping the reading (grown-ups panel)

  const assertAllRead = (h: StoryHarness): void => {
    const q = quest(h)
    expect(phase(h)).toBe('party')
    expect(h.game.party.running).toBe(true)
    expect(ReadingQuest.stars(q)).toBe(ReadingQuest.starGoal(q))
    expect(h.hud.stars).toBe(h.hud.starGoal)
    expect(q.sentenceLocked).toBe(true)
    expect(SentenceSign.visible(ReadingQuest.sign(q))).toBe(true)
    expect(ReadingQuest.canSkipReading(q)).toBe(false)
  }

  test.todo(`skipping the reading before meeting the elf (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    step(h)
    Game.syncHud(h.game)
    expect(h.hud.canSkipReading).toBe(true)
    ReadingQuest.skipReading(quest(h))
    step(h)
    expect(phase(h)).toBe('toss')
    expect(h.hud.sentenceLocked).toBe(true)
    expect(until(h, 3, () => phase(h) !== 'toss')).toBe(true)
    assertAllRead(h)
    expect(h.voice.lines.some((l) => l.name === 'elf-hello-crystal')).toBe(false)
    Game.syncHud(h.game)
    expect(h.hud.canSkipReading).toBe(false)
    expect(until(h, 20, () => phase(h) === 'lead')).toBe(true)
  })

  test.todo(`skipping the reading during the hello stops the talking (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    walkToElf(h)
    run(h, 2)
    ReadingQuest.skipReading(quest(h))
    step(h)
    expect(h.voice.skips).toBe(1)
    expect(phase(h)).toBe('toss')
    expect(ReadingQuest.talking(quest(h))).toBe(false)
    until(h, 3, () => phase(h) !== 'toss')
    assertAllRead(h)
  })

  test.todo(`skipping the reading part way through (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachReading(h)
    readCurrentWord(h)
    expect(phase(h)).toBe('wordCheer')
    ReadingQuest.skipReading(quest(h))
    step(h)
    assertAllRead(h)
    expect(StarOrbs.swirling(ReadingQuest.starOrbs(quest(h)))).toBe(ReadingQuest.starGoal(quest(h)))
    expect(ReadingQuest.reader(quest(h)).step).toBe('off')
    ReadingQuest.skipReading(quest(h))
    step(h)
    expect(phase(h)).toBe('party')
    expect(quest(h).phaseTime).toBeLessThan(0.05)
  })

  // MARK: Word cheer, the party, setting off (spec 8.3)

  test.todo(`the next word starts almost at once while the star waits (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachReading(h)
    readCurrentWord(h)
    expect(phase(h)).toBe('wordCheer')
    expect(h.sound.count('star')).toBe(1)
    expect(StarOrbs.waiting(ReadingQuest.starOrbs(quest(h)))).toBe(true)
    step(h)
    expect(h.game.star.expression).toBe(StarFace.StarFace.cheer)
    run(h, 0.2)
    expect(phase(h)).toBe('read')
    expect(ReadingQuest.reader(quest(h)).word).toBe(1)
    expect(h.hud.stars).toBe(0)
    run(h, 0.85)
    expect(h.hud.stars).toBe(0)
    run(h, 0.1)
    expect(StarOrbs.waiting(ReadingQuest.starOrbs(quest(h)))).toBe(false)
    expect(ReadingQuest.stars(quest(h))).toBe(1)
    expect(h.hud.stars).toBe(1)
    expect(phase(h)).toBe('read')
  })

  test.todo(`the party starts at once and the elf sets off while he talks (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachReading(h)
    readEverything(h)
    expect(phase(h)).toBe('party')
    expect(h.game.party.running).toBe(true)
    expect(ReadingQuest.reader(quest(h)).step).toBe('off')
    expect(h.hud.stars).toBe(4)
    step(h)
    expect(h.game.star.expression).toBe(StarFace.StarFace.spin)
    expect(h.game.elf.talking).toBe(false)
    expect(ObstacleCourse.isLaidOut(h.game.course)).toBe(false)
    const x0 = Math.max(h.game.player.x, h.game.elf.x)
    let hops = 0
    let wasUp = false
    let steps = 0
    while (phase(h) === 'party' && steps < Math.trunc(4 / GameLoop.dt)) {
      expect(h.game.player.still).toBe(true)
      step(h)
      steps += 1
      const up = h.game.elf.y < -1
      if (up && !wasUp) hops += 1
      wasUp = up
    }
    near(steps * GameLoop.dt, Party.Tuning.duration, 0.05)
    expect(hops).toBe(2)
    expect(phase(h)).toBe('lead')
    expect(h.game.elf.talking).toBe(true)
    step(h)
    expect(h.game.player.still).toBe(false)
    near(h.game.course.origin ?? 0, x0, 10)
    expect(h.game.course.gaps.length).toBe(8)
    expect(h.game.course.islands.length).toBe(3)
    expect(quest(h).field.started).toBe(true)
    near(quest(h).field.things[0]?.x ?? 0, h.game.course.fieldX, 0.01)
    near(h.game.course.fieldX, (h.game.course.origin ?? 0) + 8150 + 800, 0.01)
    expect(SentenceSign.visible(ReadingQuest.sign(quest(h)))).toBe(true)
  })

  test.todo(`the elf leads, waits, fetches and beckons (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachLead(h)
    const states: Npc.LeadState[] = []
    for (let i = 0; i < Math.trunc(12 / GameLoop.dt); i++) {
      step(h)
      if (states.at(-1) !== h.game.elf.leadState) states.push(h.game.elf.leadState)
    }
    expect(states.slice(0, 4)).toEqual(['run', 'wait', 'fetch', 'beckon'])
    expect(phase(h)).toBe('lead')
  })

  // MARK: Catching (spec 9.3) and the wings

  test.todo(`catching a wrong thing knocks her over and the right one gives the wings (${NEEDS_GAME}, the ceremony)`, () => {
    const h = storyHarness()
    quest(h).usesDoor = true
    reachLead(h)
    const field = quest(h).field
    const target = field.target!
    const decoy = field.things[0]!
    expect(decoy.isTarget).toBe(false)
    Player.reset(h.game.player, decoy.x - 140, 0, 1)
    step(h)
    press(h, Action.capture)
    run(h, 0.3)
    expect(decoy.state).toBe('nope')
    expect(h.game.player.state).toBe('hurt')
    expect(h.game.player.vx).toBeLessThan(0)
    expect(h.sound.count('hurt')).toBe(1)
    expect(phase(h)).toBe('lead')
    run(h, 2)
    Player.reset(h.game.player, target.x - 140, 0, 1)
    step(h)
    press(h, Action.capture)
    run(h, 0.2)
    expect(phase(h)).toBe('opening')
    expect(target.state).toBe('open')
    expect(field.things.filter((t) => t !== target).every((t) => t.state === 'gone')).toBe(true)
    run(h, 1.3)
    expect(phase(h)).toBe('opening')
    run(h, 0.2)
    expect(phase(h)).toBe('wings')
    expect(h.game.featuredCharm).not.toBeNull()
    expect(h.hud.wingName).toBe('')
    expect(until(h, 12, () => h.game.wings.worn)).toBe(true)
    expect(h.hud.wingName).toBe('Purple Wings')
    expect(h.hud.wingsWorn).toBe(true)
    expect(h.sound.count('wings')).toBe(1)
    expect(until(h, 12, () => phase(h) === 'wingsTalk')).toBe(true)
    expect(h.game.player.grounded).toBe(true)
    step(h)
    expect(h.voice.lines.at(-1)!.name).toBe('elf-found-wings')
    let outcome: Story.LevelOutcome | null = null
    h.game.onOutcome = (o) => {
      outcome = o
    }
    expect(until(h, 5, () => phase(h) === 'wingsReply')).toBe(true)
    expect(h.voice.lines.at(-1)!.name).toBe('crystal-wings-accept')
    expect(ReadingQuest.talking(quest(h))).toBe(true)
    expect(h.game.elf.talking).toBe(false)
    expect(outcome).toBeNull()
    run(h, 6.5)
    expect(phase(h)).toBe('wingsReply')
    until(h, 1, () => phase(h) === 'free')
    expect(phase(h)).toBe('free')
    expect(LevelExit.isShown(h.game.exit)).toBe(true)
    expect(outcome).toBeNull()
    press(h, Action.jump)
    run(h, 0.2)
    hold(h, Action.jump, true)
    run(h, 0.1)
    expect(h.game.player.flying).toBe(true)
    expect(Game.flightGauge(h.game)).toBeGreaterThan(0)
    expect(Game.flightGauge(h.game)).toBeLessThanOrEqual(1)
    hold(h, Action.jump, false)
    step(h)
    expect(h.game.player.flying).toBe(false)
    until(h, 5, () => h.game.player.grounded)
    press(h, Action.wings)
    expect(h.game.wings.worn).toBe(false)
    expect(h.hud.wingsWorn).toBe(false)
    expect(Game.flightGauge(h.game)).toBe(-1)
    press(h, Action.wings)
    expect(h.game.wings.worn).toBe(true)
  })

  test.todo(`after the wings they walk off together and the scene blurs out (${NEEDS_GAME}, the ceremony)`, () => {
    const h = storyHarness()
    expect(quest(h).usesDoor).toBe(false)
    reachLead(h)
    const target = quest(h).field.target!
    until(h, 30, () => phase(h) === 'seek' || phase(h) === 'lead')
    Player.reset(h.game.player, target.x - 140, 0, 1)
    step(h)
    press(h, Action.capture)
    until(h, 30, () => phase(h) === 'wingsTalk')
    ReadingQuest.skipTalk(quest(h))
    until(h, 2, () => phase(h) === 'wingsReply')
    let outcome: Story.LevelOutcome | null = null
    h.game.onOutcome = (o) => {
      outcome = o
    }
    ReadingQuest.skipTalk(quest(h))
    expect(until(h, 1, () => phase(h) === 'walkOff')).toBe(true)
    step(h)
    expect(LevelExit.isShown(h.game.exit)).toBe(false)
    expect(h.game.player.still).toBe(true)
    const view = Game.view(h.game, { x: 0, y: 0, width: 0, height: 0 })
    const x0 = h.game.player.x
    const view0 = view.x
    run(h, 3.6)
    Game.view(h.game, view)
    expect(h.game.player.x - x0).toBeGreaterThan(600)
    expect(h.game.elf.x).toBeGreaterThan(x0)
    expect(h.game.elf.x).toBeLessThan(h.game.player.x)
    near(view.x, view0, 40)
    expect(h.game.player.x).toBeGreaterThan(view.x + view.width / 2)
    expect(outcome).toBeNull()
    expect(until(h, 4, () => outcome === 'completed')).toBe(true)
    Game.view(h.game, view)
    expect(h.game.elf.x).toBeGreaterThan(view.x + view.width / 2)
    expect(quest(h).ending).toBe(1)
  })

  test.todo(`a bop wobbles the thing in front (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachLead(h)
    const thing = quest(h).field.things[0]!
    Player.reset(h.game.player, thing.x - 140, 0, 1)
    step(h)
    press(h, Action.attack)
    run(h, 0.1)
    expect(h.sound.plays.findLast((p) => p.name === 'stomp')!.rate).toBe(1.3)
    expect(thing.squash.velocity).not.toBe(0)
    expect(thing.state).toBe('rest')
  })

  test.todo(`falling into a gap is caught by magic (${NEEDS_GAME})`, () => {
    const h = storyHarness()
    reachLead(h)
    const gap = h.game.course.gaps[0]!
    Player.reset(h.game.player, gap.left - 30, 0, 1)
    hold(h, Action.right, true)
    until(h, 2, () => h.game.player.levitating)
    hold(h, Action.right, false)
    expect(h.game.player.levitating).toBe(true)
    expect(h.sound.plays.findLast((p) => p.name === 'toss')!.rate).toBe(0.85)
    until(h, 4, () => h.game.player.grounded)
    expect(h.game.player.x).toBeLessThan(gap.left)
  })

  test.todo(`the autopilot plays the whole story (${NEEDS_GAME}, the ceremony)`, () => {
    const h = storyHarness()
    const pilot = StoryAutopilot.create(false)
    const out = Pointer.createPointerAim()
    let seconds = 0
    while (seconds < 400 && !StoryAutopilot.finished(pilot)) {
      const aimed = StoryAutopilot.drive(pilot, h.game, h.input, GameLoop.dt, h.now + GameLoop.dt, out)
      if (ReadingQuest.talking(quest(h)) && quest(h).phaseTime > 1) ReadingQuest.skipTalk(quest(h))
      step(h, 1, aimed ? out : null)
      seconds += GameLoop.dt
    }
    expect(StoryAutopilot.finished(pilot)).toBe(true)
    expect(phase(h)).toBe('walkOff')
    expect(h.game.wings.worn).toBe(true)
    expect(h.game.outcome).toBe('completed')
    for (const beat of ['start', 'wingsFlyOff', 'crystalReply', 'sentenceTossed', 'letterLit', 'wordSwiped', 'starEarned',
      'party', 'elfLeading', 'gapJump', 'islandRide', 'decoys', 'wrongCatch', 'rightCatch', 'ceremonyLift', 'wingsWorn',
      'crystalWingsReply', 'walkingOff', 'blurring', 'done']) {
      expect(StoryAutopilot.beatsSeen(pilot).has(beat)).toBe(true)
    }
  })
})

// MARK: - ReadingModeTests.swift, Level 1

describe('ReadingModeTests (the meadow)', () => {
  test.todo(`each level's story tells the HUD its own way (${NEEDS_GAME})`, () => {
    const meadow = storyHarness()
    expect(meadow.hud.levelReadingMode).toBe('wholeSentence')
    // NOTE: the clouds half (`CloudsHarness`) belongs to the clouds' tests.
  })

  test.todo(`the meadow can fill the gaps (${NEEDS_GAME}, the gaps way)`, () => {
    const h = storyHarness()
    PhonicsSettings.setMode(h.hud.phonics, 'fillGaps')
    walkToElf(h)
    skipToToss(h)
    expect(until(h, 2, () => quest(h).turn.phase === 'fly')).toBe(true)
    expect(phase(h)).toBe('read')
    expect(SentenceSign.visible(ReadingQuest.sign(quest(h)))).toBe(false)
    const filler = AutoFiller.create()
    const out = Pointer.createPointerAim()
    let now = 0
    const ok = (): void => ReadingQuest.grownUpOk(quest(h))
    const beat = (_: string): void => {}
    expect(until(h, 90, () => phase(h) === 'party', () => {
      now += GameLoop.dt
      return AutoFiller.fill(filler, quest(h).turn, GameLoop.dt, now, ok, beat, out) ? out : null
    })).toBe(true)
    expect(quest(h).turn.gaps.filled).toBe(MarkedSentence.piecesFrom(quest(h).phrase.pieces, false).length)
    expect(h.hud.stars).toBe(h.hud.starGoal)
    expect(StarOrbs.swirling(ReadingQuest.starOrbs(quest(h)))).toBe(ReadingQuest.starGoal(quest(h)))
    expect(SentenceSign.visible(quest(h).turn.gaps.sign)).toBe(true)
    expect(until(h, 20, () => phase(h) === 'lead')).toBe(true)
  })

  test.todo(`switching part way through starts the sentence over the other way (${NEEDS_GAME}, the gaps way)`, () => {
    const h = storyHarness()
    reachReading(h)
    readCurrentWord(h)
    run(h, 1.2)
    expect(ReadingQuest.stars(quest(h))).toBe(1)
    expect(ReadingQuest.reader(quest(h)).word).toBe(1)
    HudModel.pickReadingMode(h.hud, 'fillGaps')
    step(h)
    expect(quest(h).turn.phase).toBe('fly')
    expect(phase(h)).toBe('read')
    expect(ReadingQuest.reader(quest(h)).step).toBe('off')
    const sign = ReadingQuest.sign(quest(h))
    expect(SentenceSign.visible(sign) && sign.presence > 0.99).toBe(false)
    expect(ReadingQuest.stars(quest(h))).toBe(1)
    expect(until(h, 8, () => PhonicsChallenge.tapCandidate(quest(h).turn.flying, { x: 0, y: 0 }))).toBe(true)
    HudModel.pickReadingMode(h.hud, 'wholeSentence')
    step(h)
    expect(quest(h).turn.phase).toBe('toss')
    expect(until(h, 3, () => phase(h) === 'read' && ReadingQuest.reader(quest(h)).step === 'sounds')).toBe(true)
    expect(ReadingQuest.reader(quest(h)).word).toBe(0)
    readEverything(h)
    expect(phase(h)).toBe('party')
    expect(ReadingQuest.stars(quest(h))).toBe(ReadingQuest.starGoal(quest(h)))
    expect(StarOrbs.swirling(ReadingQuest.starOrbs(quest(h)))).toBe(ReadingQuest.starGoal(quest(h)))
  })

  test.todo(`skipping the gaps way counts every word as read (${NEEDS_GAME}, the gaps way)`, () => {
    const h = storyHarness()
    PhonicsSettings.setMode(h.hud.phonics, 'fillGaps')
    walkToElf(h)
    skipToToss(h)
    until(h, 2, () => quest(h).turn.phase === 'fly')
    ReadingQuest.skipReading(quest(h))
    step(h)
    expect(phase(h)).toBe('party')
    expect(ReadingQuest.stars(quest(h))).toBe(ReadingQuest.starGoal(quest(h)))
    expect(GapSentence.gapsLeft(quest(h).turn.gaps)).toBe(0)
    expect(until(h, 20, () => phase(h) === 'lead')).toBe(true)
  })
})
