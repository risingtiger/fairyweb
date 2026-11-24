// Port of FairyWings/Game/Quest/VoiceCues.swift
import { f32 } from '../../engine/core/math'
import * as Npc from '../actors/npc'
import * as AudioMix from '../config/audioMix'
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
  // Private.
  /** Each cue has played this session. */
  readonly played: boolean[]
  /** Each cue has fired in this visit to its phase. */
  readonly firedThisVisit: boolean[]
  phase: ReadingQuest.Phase | null
  lastPhaseTime: number
  /**
   * When the cued lines are expected to end (the mouth keeps moving until then even if the audio
   * isn't running), sim clock seconds.
   */
  speakingUntil: number
  now: number
}

/**
 * Defaults: said []; lastLine null.
 */
export function create(voice: VoicePlayer | null): VoiceCues {
  const count = schedule().length
  return {
    voice, said: [], lastLine: null, played: new Array<boolean>(count).fill(false),
    firedThisVisit: new Array<boolean>(count).fill(false), phase: null, lastPhaseTime: 0, speakingUntil: -Infinity, now: 0,
  }
}

/**
 * True while the elf is saying a line (the voice plays, or a cued line hasn't run its length,
 * and the line cued last is his, not Crystal's).
 */
export function speaking(cues: VoiceCues): boolean {
  const talking = cues.voice !== null && cues.voice.isTalking()
  return cues.lastLine !== null && cues.lastLine.speaker === 'elf' && (talking || cues.now < cues.speakingUntil)
}

/**
 * One step: fires the cues due in `phase` (`phaseTime` seconds in; `now` the sim clock, seconds)
 * and moves the elf's mouth.
 */
export function update(cues: VoiceCues, phase: ReadingQuest.Phase, phaseTime: number, now: number, elf: Npc.Npc | null): void {
  cues.now = now
  // A new visit to a phase (also re-entering the same phase after a dip) re-arms its cues.
  if (phase !== cues.phase || phaseTime < cues.lastPhaseTime) {
    cues.phase = phase
    cues.firedThisVisit.fill(false)
  }
  cues.lastPhaseTime = phaseTime
  const cueList = schedule()
  for (let i = 0; i < cueList.length; i++) {
    if (cues.firedThisVisit[i]) continue
    const cue = cueList[i]!
    if (cue.phase !== phase || phaseTime < f32(cue.at)) continue
    cues.firedThisVisit[i] = true
    if (cue.oncePerSession && cues.played[i]) continue
    cues.played[i] = true
    say(cues, cue.line, now)
  }
  if (elf !== null) Npc.talk(elf, speaking(cues))
}

/** Queues a line (event time: the `said` log may grow). */
function say(cues: VoiceCues, line: AudioMix.Line, now: number): void {
  if (cues.voice !== null) cues.voice.say(line.file, now)
  // Lines queue one after another, so a line cued while another runs ends after it.
  // The Swift adds `Double(line.seconds)`: the Float length, widened.
  cues.speakingUntil = Math.max(cues.speakingUntil, now) + f32(line.seconds)
  cues.lastLine = line
  cues.said.push(line.file)
}

/**
 * The grown-up skipped the talking: the voice stops now and the rest of this phase's cues
 * are dropped.
 */
export function skip(cues: VoiceCues): void {
  if (cues.voice !== null) cues.voice.skip()
  cues.speakingUntil = -Infinity
  const p = cues.phase
  if (p === null) return
  const cueList = schedule()
  for (let i = 0; i < cueList.length; i++) {
    if (cueList[i]!.phase !== p) continue
    cues.firedThisVisit[i] = true
    if (cueList[i]!.oncePerSession) cues.played[i] = true
  }
}
