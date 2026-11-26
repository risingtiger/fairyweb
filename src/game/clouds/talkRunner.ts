// Port of FairyWings/Game/Clouds/CastleTalk.swift (TalkRunner)
import { f32, f32Add } from '../../engine/core/math'
import type * as VoiceCues from '../quest/voiceCues'
import * as CastleTalk from './castleTalk'

/**
 * Plays a list of `CastleTalk` lines one after another: says each (if its file is there), holds
 * for its length and says who's speaking now. `skip` cuts the current line short.
 */
export type TalkRunner = {
  /** The lines said so far (tests and the log). Read only. Starts []. */
  said: string[]
  voice: VoiceCues.VoicePlayer | null
  lines: readonly CastleTalk.Line[]
  index: number
  /** Seconds into the current line (a Swift `Float`: the next starts on its crossing). */
  time: number
  now: number
}

export function create(voice: VoiceCues.VoicePlayer | null): TalkRunner {
  return { said: [], voice, lines: [], index: 0, time: 0, now: 0 }
}

/** Starts `lines` from the first (logs `[talk] <speaker>: <words>` for each). Event time. */
export function start(t: TalkRunner, lines: readonly CastleTalk.Line[], now: number): void {
  t.lines = lines
  t.index = -1
  t.time = 0
  t.now = now
  next(t)
}

/** True once every line has been said (and nothing was started: true too). */
export function done(t: TalkRunner): boolean {
  return t.index >= t.lines.length
}

/** Who's talking now (null between lines and when done). */
export function speaker(t: TalkRunner): CastleTalk.Speaker | null {
  if (!(t.index >= 0 && t.index < t.lines.length && t.time < f32(t.lines[t.index].seconds))) return null
  return t.lines[t.index].speaker
}

/** The line being said (or waited after), null when done. The record is the list's own. */
export function line(t: TalkRunner): CastleTalk.Line | null {
  return t.index >= 0 && t.index < t.lines.length ? t.lines[t.index] : null
}

export function update(t: TalkRunner, dt: number, now: number): void {
  t.now = now
  if (done(t)) return
  t.time = f32Add(t.time, dt)
  if (t.time >= f32(f32(t.lines[t.index].seconds) + f32(CastleTalk.gap))) next(t)
}

/** Stops everything at once, with nothing more to say. */
export function skipAll(t: TalkRunner): void {
  t.voice?.skip()
  t.lines = []
  t.index = 0
  t.time = 0
}

/** The grown-up skipped the talking: this line stops, the next starts after the gap. */
export function skip(t: TalkRunner): void {
  if (done(t)) return
  t.voice?.skip()
  t.time = Math.max(t.time, f32(t.lines[t.index].seconds))
}

function next(t: TalkRunner): void {
  t.index += 1
  t.time = 0
  if (!(t.index < t.lines.length)) return
  const l = t.lines[t.index]
  t.voice?.say(l.file, t.now)
  t.said.push(l.file)
  console.log(`[talk] ${l.speaker}: ${l.words}`)
}
