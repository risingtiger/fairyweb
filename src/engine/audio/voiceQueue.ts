// Port of FairyWings/Engine/Audio/VoiceQueue.swift

import * as Bundle from '../core/bundle'
import { approach } from '../core/math'
import * as AudioMixer from './audioMixer'
import * as MusicPlayer from './musicPlayer'

/**
 * The elf's voice-over (spec 12.4): one line at a time, in the order asked for, on the voice bus
 * (never muted). A line that waits more than 30 s for its turn is dropped as stale. `skip` fades
 * the current line out over 0.06 s and drops everything queued. While a line plays, `isTalking`
 * is true and the music is ducked (lines that follow straight on don't un-duck).
 *
 * Lines are decoded into memory by `preload` (call at load time: iOS preloads every line once at
 * launch). Call `update` every frame.
 */
export type VoiceQueue = {
  mixer: AudioMixer.AudioMixer
  /** Ducked while talking (optional). */
  music: MusicPlayer.MusicPlayer | null
  /** True while a line plays. */
  isTalking: boolean
  /** The line playing now. */
  currentLine: string | null
  /** The line sounding now (until its source ends) and the level of its own gain node. */
  source: AudioMixer.BufferSource | null
  level: AudioMixer.Smoothed | null
  lines: Map<string, AudioMixer.Buffer>
  /** Lines being downloaded and decoded (a line asked for meanwhile waits for it). */
  loading: Set<string>
  /** The queue: a ring of `Tuning.queueCapacity` names and the times they were asked for. */
  queueNames: string[]
  queueAts: number[]
  queueHead: number
  queueCount: number
  remaining: number
  fading: boolean
  volume: number
  subdirectory: string
}

/** Tunables (spec 12.4). */
export const Tuning = {
  /** A queued line older than this is dropped, seconds. */
  staleAfter: 30,
  /** Cutting a line off fades it over this long, seconds. */
  cutFade: 0.06,
  /** Lines remembered in the queue. */
  queueCapacity: 16,
  /**
   * A cut line's source stops this long after its fade reaches zero, seconds: five of the mixer's
   * smoothing time constants, so the smoothed gain is at 0.7 % when the sound stops.
   */
  stopDelay: AudioMixer.Tuning.smoothing * 5,
} as const

export function create(
  mixer: AudioMixer.AudioMixer,
  music: MusicPlayer.MusicPlayer | null = null,
  subdirectory = 'voice',
): VoiceQueue {
  return {
    mixer,
    music,
    isTalking: false,
    currentLine: null,
    source: null,
    level: null,
    lines: new Map(),
    loading: new Set(),
    queueNames: new Array<string>(Tuning.queueCapacity).fill(''),
    queueAts: new Array<number>(Tuning.queueCapacity).fill(0),
    queueHead: 0,
    queueCount: 0,
    remaining: 0,
    fading: false,
    volume: 1,
    subdirectory,
  }
}

/**
 * Downloads and decodes the named lines (file names without extension, e.g. "elf-hello-crystal"),
 * all at the same time; lines already loaded or loading are skipped. Never rejects.
 */
export async function preload(voice: VoiceQueue, names: string[]): Promise<void> {
  await Promise.all(names.map((name) => loadLine(voice, name)))
}

async function loadLine(voice: VoiceQueue, name: string): Promise<void> {
  if (voice.lines.has(name) || voice.loading.has(name)) return
  voice.loading.add(name)
  const stem = `${voice.subdirectory}/${name}`
  const buffer = Bundle.hasAudio(stem) ? await AudioMixer.decode(voice.mixer, Bundle.audioUrl(stem)) : null
  voice.loading.delete(name)
  if (buffer === null) {
    console.log(`VoiceQueue: couldn't load ${stem}`)
    return
  }
  voice.lines.set(name, buffer)
}

/**
 * Queues a line to play after the ones already waiting. `now` is any steady clock in seconds:
 * the same one `update` gets, or a line can look stale by mistake. A line not preloaded starts
 * loading now and plays once it has.
 */
export function say(voice: VoiceQueue, name: string, now: number): void {
  if (!voice.lines.has(name)) void preload(voice, [name])
  const known = voice.lines.has(name) || voice.loading.has(name)
  if (!known || voice.queueCount >= Tuning.queueCapacity) return
  const slot = (voice.queueHead + voice.queueCount) % Tuning.queueCapacity
  voice.queueNames[slot] = name
  voice.queueAts[slot] = now
  voice.queueCount += 1
}

/** Stops the current line (with a tiny fade) and drops everything queued. */
export function skip(voice: VoiceQueue): void {
  voice.queueCount = 0
  if (voice.isTalking) voice.fading = true
}

/** Starts lines, ends them, fades skips. Call every frame. */
export function update(voice: VoiceQueue, dt: number, now: number): void {
  if (voice.fading) {
    stepFade(voice, dt)
    return
  }
  if (voice.isTalking) {
    if (voice.mixer.isRunning) voice.remaining -= dt
    if (voice.remaining <= 0) endLine(voice)
  }
  if (!voice.isTalking) startNext(voice, now)
}

function stepFade(voice: VoiceQueue, dt: number): void {
  voice.volume = approach(voice.volume, 0, dt / Tuning.cutFade)
  if (voice.level !== null) AudioMixer.rampTo(voice.mixer, voice.level, voice.volume)
  if (voice.volume > 0) return
  stopSource(voice, Tuning.stopDelay)
  voice.fading = false
  voice.remaining = 0
  endLine(voice)
}

function stopSource(voice: VoiceQueue, delay: number): void {
  const context = voice.mixer.context
  if (voice.source === null || context === null) return
  voice.source.stop(context.currentTime + delay)
  voice.source = null
}

function endLine(voice: VoiceQueue): void {
  voice.isTalking = false
  voice.currentLine = null
  // Only un-duck when nothing follows straight on.
  if (voice.queueCount === 0 && voice.music !== null) MusicPlayer.setDucked(voice.music, false)
}

function startNext(voice: VoiceQueue, now: number): void {
  if (!voice.mixer.isRunning) return
  while (voice.queueCount > 0) {
    const name = voice.queueNames[voice.queueHead]
    const buffer = voice.lines.get(name)
    const stale = now - voice.queueAts[voice.queueHead] > Tuning.staleAfter
    // Still downloading: wait for it (it can still go stale).
    if (buffer === undefined && !stale && voice.loading.has(name)) return
    voice.queueHead = (voice.queueHead + 1) % Tuning.queueCapacity
    voice.queueCount -= 1
    if (stale || buffer === undefined) continue
    startLine(voice, name, buffer)
    return
  }
}

/**
 * Plays a line on a fresh source and gain (event time: allocates two nodes and a listener). When
 * the source ends both are disconnected and let go, so a finished line's buffer isn't kept.
 */
function startLine(voice: VoiceQueue, name: string, buffer: AudioMixer.Buffer): void {
  const context = voice.mixer.context
  const bus = voice.mixer.voice
  if (context === null || bus === null) return
  // The Swift schedules with `.interrupts`: a line still sounding is replaced.
  stopSource(voice, 0)
  const source = context.createBufferSource()
  const level = context.createGain()
  source.buffer = buffer
  source.connect(level)
  level.connect(bus)
  source.addEventListener('ended', () => lineEnded(voice, source, level))
  source.start()
  voice.source = source
  voice.level = AudioMixer.smoothed(level.gain, 1)
  voice.volume = 1
  voice.remaining = buffer.duration
  voice.isTalking = true
  voice.currentLine = name
  if (voice.music !== null) MusicPlayer.setDucked(voice.music, true)
}

function lineEnded(voice: VoiceQueue, source: AudioMixer.BufferSource, level: AudioMixer.Gain): void {
  source.disconnect()
  level.disconnect()
  if (voice.source === source) voice.source = null
}
