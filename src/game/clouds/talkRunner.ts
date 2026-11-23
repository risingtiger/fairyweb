// Port of FairyWings/Game/Clouds/CastleTalk.swift (TalkRunner)
// SKELETON: signatures only
import { notPorted } from '../notPorted'
import type * as VoiceCues from '../quest/voiceCues'
import type * as CastleTalk from './castleTalk'

/**
 * Plays a list of `CastleTalk` lines one after another: says each (if its file is there), holds
 * for its length and says who's speaking now. `skip` cuts the current line short.
 */
export type TalkRunner = {
  /** The lines said so far (tests and the log). Read only. Starts []. */
  said: string[]
  // + private state (voice, lines, index, time, now)
}

export function create(_voice: VoiceCues.VoicePlayer | null): TalkRunner {
  return notPorted('TalkRunner.create')
}

/** Starts `lines` from the first (logs `[talk] <speaker>: <words>` for each). Event time. */
export function start(_t: TalkRunner, _lines: readonly CastleTalk.Line[], _now: number): void {
  return notPorted('TalkRunner.start')
}

/** True once every line has been said (and nothing was started: true too). */
export function done(_t: TalkRunner): boolean {
  return notPorted('TalkRunner.done')
}

/** Who's talking now (null between lines and when done). */
export function speaker(_t: TalkRunner): CastleTalk.Speaker | null {
  return notPorted('TalkRunner.speaker')
}

/** The line being said (or waited after), null when done. The record is the list's own. */
export function line(_t: TalkRunner): CastleTalk.Line | null {
  return notPorted('TalkRunner.line')
}

export function update(_t: TalkRunner, _dt: number, _now: number): void {
  return notPorted('TalkRunner.update')
}

/** Stops everything at once, with nothing more to say. */
export function skipAll(_t: TalkRunner): void {
  return notPorted('TalkRunner.skipAll')
}

/** The grown-up skipped the talking: this line stops, the next starts after the gap. */
export function skip(_t: TalkRunner): void {
  return notPorted('TalkRunner.skip')
}
