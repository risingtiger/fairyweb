// Port of FairyWings/Game/Quest/VoiceCues.swift
// SKELETON: signatures only
import type * as Npc from '../actors/npc'
import * as AudioMix from '../config/audioMix'
import { notPorted } from '../notPorted'
import * as ReadingQuest from './readingQuest'

/**
 * Something that speaks the elf's lines: the engine's `VoiceQueue` (see `adapters/audioAdapters`),
 * or a stand-in in tests. A record of functions.
 */
export type VoicePlayer = {
  /** Queue a line (file name without extension) to play after any already waiting; `now` is the sim clock, seconds. */
  say: (name: string, now: number) => void
  /** Stop the line playing now (a tiny fade) and drop everything queued. */
  skip: () => void
  /** True while a line plays. */
  isTalking: () => boolean
}

/** One cue: in `phase`, `at` seconds after it began, say `line`. */
export type Cue = {
  phase: ReadingQuest.Phase
  at: number
  line: AudioMix.Line
  /**
   * Hello and reply lines play at most once per session (a hello cut short and resumed
   * doesn't repeat).
   */
  oncePerSession: boolean
}

/**
 * Spec 12.4, in order. Made on first use (Swift's lazy `static let`): the party's line is cued
 * `ReadingQuest.Tuning.allWordsAt` into the party, and `readingQuest` imports this module, so reading
 * its `Tuning` at load would find it half-loaded. (Ported: data.)
 */
export function schedule(): readonly Cue[] {
  if (made === null) {
    made = [
      { phase: 'hello', at: 0, line: AudioMix.Voice.helloCrystal, oncePerSession: true },
      { phase: 'hello', at: 11.35, line: AudioMix.Voice.wingsStuck, oncePerSession: true },
      { phase: 'hello', at: 19.7, line: AudioMix.Voice.wordsClue, oncePerSession: true },
      { phase: 'reply', at: 0, line: AudioMix.Voice.crystalAccept, oncePerSession: true },
      { phase: 'party', at: ReadingQuest.Tuning.allWordsAt, line: AudioMix.Voice.allWords, oncePerSession: false },
      { phase: 'lead', at: 0, line: AudioMix.Voice.letsGo, oncePerSession: true },
      { phase: 'wingsTalk', at: 0, line: AudioMix.Voice.foundWings, oncePerSession: false },
      { phase: 'wingsReply', at: 0, line: AudioMix.Voice.crystalWings, oncePerSession: true },
    ]
  }
  return made
}

let made: readonly Cue[] | null = null

/**
 * Which voice line plays when (spec 12.4): the hello's three lines at 0, 11.35 and 19.7 s
 * into the hello and Crystal's two replies as they begin (each at most once per session),
 * "You found all the words!" a second into the party, "Let's go get the wings!" as he sets off to
 * lead her (queued after it) and one line on entering wingsTalk (every time). Lines go through
 * the engine's `VoiceQueue`; the elf's mouth (his `talk` chatter bounce) follows his own lines.
 *
 * Every step: `update(cues, phase, phaseTime, now, elf)`. `skip(cues)` cuts the voice off.
 */
export type VoiceCues = {
  /** Who speaks (null: silent, the mouth still follows the schedule). */
  readonly voice: VoicePlayer | null
  /** The lines cued so far, in order (for tests and the debug log). Read only outside this module. */
  said: string[]
  /** The line cued last. Read only outside this module. */
  lastLine: AudioMix.Line | null
  // + private state
}

/**
 * Defaults: said []; lastLine null.
 */
export function create(voice: VoicePlayer | null): VoiceCues {
  void voice
  return notPorted('VoiceCues.init')
}

/**
 * True while the elf is saying a line (the voice plays, or a cued line hasn't run its length,
 * and the line cued last is his, not Crystal's).
 */
export function speaking(cues: VoiceCues): boolean {
  void cues
  return notPorted('VoiceCues.speaking')
}

/**
 * One step: fires the cues due in `phase` (`phaseTime` seconds in; `now` the sim clock, seconds)
 * and moves the elf's mouth.
 */
export function update(cues: VoiceCues, phase: ReadingQuest.Phase, phaseTime: number, now: number, elf: Npc.Npc | null): void {
  void [cues, phase, phaseTime, now, elf]
  return notPorted('VoiceCues.update')
}

/**
 * The grown-up skipped the talking: the voice stops now and the rest of this phase's cues
 * are dropped.
 */
export function skip(cues: VoiceCues): void {
  void cues
  return notPorted('VoiceCues.skip')
}
