// Stand-ins and harnesses for the stories' tests (FairyWingsTests/QuestTests.swift's
// `RecordingSound`, `RecordingVoice`, `StoryHarness`; FinaleTests.swift's `FinaleHarness`): a
// headless game (no art, no audio) on a fake clock, with helpers to play the story.
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { lerp } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import type * as Pointer from '../../../src/engine/input/pointer'
import * as Assets from '../../../src/game/assets'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Controls from '../../../src/game/config/controls'
import type * as SpectacleProtocols from '../../../src/game/fx/spectacleProtocols'
import * as Game from '../../../src/game/game'
import * as PhraseChoice from '../../../src/game/pool/phraseChoice'
import * as PhrasePool from '../../../src/game/pool/phrasePool'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as FinaleStory from '../../../src/game/quest/finaleStory'
import * as ReadingQuest from '../../../src/game/quest/readingQuest'
import type * as VoiceCues from '../../../src/game/quest/voiceCues'
import * as MarkedSentence from '../../../src/game/reading/markedSentence'
import * as SentenceSign from '../../../src/game/reading/sentenceSign'
import * as Meadow from '../../../src/game/world/meadow'
import * as TreeFoot from '../../../src/game/world/treeFoot'
import * as HudModel from '../../../src/hud/hudModel'

export type Play = { name: string; volume: number; rate: number }

/** Records every sound played. */
export type RecordingSound = SpectacleProtocols.SoundPlayer & {
  plays: Play[]
  count: (name: string) => number
  clear: () => void
}

export function recordingSound(): RecordingSound {
  const plays: Play[] = []
  return {
    plays,
    play: (name, volume, rate) => void plays.push({ name, volume, rate }),
    count: (name) => plays.filter((p) => p.name === name).length,
    clear: () => void plays.splice(0),
  }
}

/** Records every line said (with the game time) and every skip; never "talks" itself, so the
 *  elf's mouth follows the schedule. */
export type RecordingVoice = VoiceCues.VoicePlayer & { lines: { name: string; at: number }[]; skips: number }

export function recordingVoice(): RecordingVoice {
  const v: RecordingVoice = {
    lines: [],
    skips: 0,
    say: (name, now) => void v.lines.push({ name, at: now }),
    skip: () => {
      v.skips += 1
    },
    isTalking: () => false,
  }
  return v
}

export function aimAt(x: number, y: number, pressX: number, pressY: number, pressedAt: number): Pointer.PointerAim {
  return { x, y, pressX, pressY, pressed: true, pressedAt }
}

/** The headless meadow (Swift `StoryHarness`). */
export type StoryHarness = {
  hud: HudModel.HudModel
  sound: RecordingSound
  voice: RecordingVoice
  input: InputState.InputState
  game: Game.Game
  now: number
  start: number
  pressClock: number
}

/** The challenge for `id` as the harness reads it (fixed seed, a few gaps, or `marked`'s). */
export function choice(id: string, marked: string | null = null): PhraseChoice.PhraseChoice {
  const c = PhrasePool.choiceForId(id, PhraseSettings.create(false, 1))
  if (c === null) throw new Error(`no phrase ${id}`)
  if (marked === null) return c
  const m = MarkedSentence.create(marked)
  return PhraseChoice.create(c.phrase, c.variant, c.words, m.pieces)
}

/** The meadow reads `phrase` (default the pool's first, "A Big Pink Ball"). */
export function storyHarness(phrase = 'a-big-pink-ball', marked: string | null = null): StoryHarness {
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  const sound = recordingSound()
  const voice = recordingVoice()
  const game = Game.create(Meadow.meadow(), Assets.headless(), hud, choice(phrase, marked), sound, voice)
  return { hud, sound, voice, input: InputState.create(Controls.ACTION_COUNT), game, now: 1000, start: 1000, pressClock: 500 }
}

export function quest(h: StoryHarness): ReadingQuest.ReadingQuest {
  return h.game.readingQuest!
}

export function phase(h: StoryHarness): ReadingQuest.Phase {
  return quest(h).phase
}

export function step(h: StoryHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Game.step(h.game, GameLoop.dt, h.now, h.input, aim)
  }
}

export function run(h: StoryHarness, seconds: number, aim: Pointer.PointerAim | null = null): void {
  step(h, Math.round(seconds / GameLoop.dt), aim)
}

/** Steps until `condition` holds (true) or `seconds` pass (false). */
export function until(h: StoryHarness, seconds: number, condition: () => boolean, aim: (() => Pointer.PointerAim | null) | null = null): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    step(h, 1, aim === null ? null : aim())
    left -= 1
  }
  return condition()
}

export function hold(h: StoryHarness, action: Controls.Action, on: boolean): void {
  InputState.set(h.input, action, on, InputState.InputSource.script, 1, h.now)
}

export function press(h: StoryHarness, action: Controls.Action): void {
  hold(h, action, true)
  step(h)
  hold(h, action, false)
}

/** Walks her right until she's within talking range of the elf. */
export function walkToElf(h: StoryHarness): void {
  hold(h, Controls.Action.right, true)
  until(h, 10, () => h.game.elf.x - h.game.player.x < 200)
  hold(h, Controls.Action.right, false)
  until(h, 1, () => phase(h) !== 'greet')
}

/** A press on letter `n` held for one step (a tap). */
export function tapAim(h: StoryHarness, n: number): Pointer.PointerAim {
  h.pressClock += 1
  const sign = ReadingQuest.sign(quest(h))
  const p = SentenceSign.slot(sign, n, { x: 0, y: 0 })
  const y = p.y + 0.15 * sign.letterHeight
  return aimAt(p.x, y, p.x, y, h.pressClock)
}

/** Taps letter `n` (a few steps down, then up). */
export function tap(h: StoryHarness, n: number): void {
  const a = tapAim(h, n)
  step(h, 6, a)
  step(h, 2)
}

/** Swipes word `w` from its first letter to its last. */
export function swipe(h: StoryHarness, w: number): void {
  const sign = ReadingQuest.sign(quest(h))
  const first = SentenceSign.firstLetter(sign, w)
  const last = first + SentenceSign.letterCountOfWord(sign, w) - 1
  h.pressClock += 1
  const down = 0.15 * sign.letterHeight
  const s = SentenceSign.slot(sign, first, { x: 0, y: 0 })
  const e = SentenceSign.slot(sign, last, { x: 0, y: 0 })
  for (let k = 0; k <= 20; k++) {
    const x = lerp(s.x, e.x, k / 20)
    const y = lerp(s.y, e.y, k / 20) + down
    step(h, 1, aimAt(x, y, s.x, s.y + down, h.pressClock))
  }
  step(h, 2)
}

/** Skips the hello and Crystal's reply, on to the toss. */
export function skipToToss(h: StoryHarness): void {
  ReadingQuest.skipTalk(quest(h))
  until(h, 1, () => phase(h) === 'reply')
  ReadingQuest.skipTalk(quest(h))
  until(h, 1, () => phase(h) === 'toss')
}

/** Gets through the greeting, hello and reply (skipping them) to the reading of word 0. */
export function reachReading(h: StoryHarness): void {
  walkToElf(h)
  skipToToss(h)
  until(h, 5, () => phase(h) === 'read')
}

/** Reads the current word: every sound (tap + ok), then the swipe + ok. */
export function readCurrentWord(h: StoryHarness): void {
  const q = quest(h)
  const sign = ReadingQuest.sign(q)
  const w = ReadingQuest.reader(q).word
  const first = SentenceSign.firstLetter(sign, w)
  for (let k = 0; k < SentenceSign.letterCountOfWord(sign, w); k++) {
    tap(h, first + k)
    ReadingQuest.grownUpOk(q)
    step(h)
  }
  if (q.phase !== 'read') return
  swipe(h, w)
  ReadingQuest.grownUpOk(q)
  step(h)
}

/** Reads every word, until the party starts. */
export function readEverything(h: StoryHarness): void {
  while (phase(h) === 'read' || phase(h) === 'wordCheer') {
    if (phase(h) === 'read') readCurrentWord(h)
    else step(h)
  }
}

/** From the start to the lead (reading everything, through the party). */
export function reachLead(h: StoryHarness): void {
  reachReading(h)
  readEverything(h)
  until(h, 20, () => phase(h) === 'lead')
}

/** The headless finale (Swift `FinaleHarness`). */
export type FinaleHarness = {
  hud: HudModel.HudModel
  sound: RecordingSound
  voice: RecordingVoice
  input: InputState.InputState
  game: Game.Game
  now: number
  pressClock: number
}

export function finaleHarness(): FinaleHarness {
  const hud = HudModel.create()
  const sound = recordingSound()
  const voice = recordingVoice()
  const game = Game.create(TreeFoot.treeFoot(), Assets.headless(), hud, null, sound, voice)
  return { hud, sound, voice, input: InputState.create(Controls.ACTION_COUNT), game, now: 1000, pressClock: 0 }
}

export function finale(h: FinaleHarness): FinaleStory.FinaleStory {
  return FinaleStory.fromStory(h.game.story)!
}

export function finaleStep(h: FinaleHarness, n = 1, aim: Pointer.PointerAim | null = null): void {
  for (let i = 0; i < n; i++) {
    h.now += GameLoop.dt
    Game.step(h.game, GameLoop.dt, h.now, h.input, aim)
    InputState.clearEdges(h.input)
  }
}

export function finaleRun(h: FinaleHarness, seconds: number): void {
  finaleStep(h, Math.round(seconds / GameLoop.dt))
}

export function finaleUntil(h: FinaleHarness, seconds: number, condition: () => boolean): boolean {
  let left = Math.trunc(seconds / GameLoop.dt)
  while (left > 0) {
    if (condition()) return true
    finaleStep(h)
    left -= 1
  }
  return condition()
}

/** A tap on answer `w` ("Yes" 0, "No" 1). */
export function tapAnswer(h: FinaleHarness, w: number): void {
  h.pressClock += 1
  const p = SentenceSign.wordMiddle(finale(h).answers, w, { x: 0, y: 0 })
  finaleStep(h, 1, aimAt(p.x, p.y, p.x, p.y, h.pressClock))
  finaleStep(h)
}

/** Plays to the answers: she lands, the wings go on, Pip's line is skipped, and "Yes" and "No" settle. */
export function reachAnswers(h: FinaleHarness): void {
  finaleUntil(h, 10, () => finale(h).phase === 'thanks')
  FinaleStory.skipTalk(finale(h))
  finaleUntil(h, 10, () => finale(h).phase === 'choose' && SentenceSign.settled(finale(h).answers))
}
