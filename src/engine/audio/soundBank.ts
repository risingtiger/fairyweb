// Port of FairyWings/Engine/Audio/SoundBank.swift

import * as Bundle from '../core/bundle'
import * as Rng from '../core/rng'
import * as AudioMixer from './audioMixer'

/** How one sound effect behaves (spec 12.2). */
export type SoundSpec = {
  /** Take files (e.g. "land-1.wav"), one picked at random per play, never the same twice running. */
  takes: string[]
  /** Base volume 0...1. */
  volume: number
  /** Rate jitter: rate × (1 + U(±1) × pitchJitter). */
  pitchJitter: number
  /** Volume jitter: gain × (1 − U × volumeJitter). */
  volumeJitter: number
  /** Plays beyond this many of the same sound at once are dropped. */
  maxVoices: number
}

/** The Swift `SoundSpec(takes:volume:pitchJitter:volumeJitter:maxVoices:)` with its defaults. */
export function soundSpec(takes: string[], volume = 1, pitchJitter = 0, volumeJitter = 0, maxVoices = 2): SoundSpec {
  return { takes, volume, pitchJitter, volumeJitter, maxVoices }
}

type Sound = {
  buffers: AudioMixer.Buffer[]
  spec: SoundSpec
  lastTake: number
}

/** One of the 16 voices: the one-shot source playing on it, which sound, and when. */
type Voice = {
  source: AudioMixer.BufferSource | null
  sound: number
  startedAt: number
  endsAt: number
}

/**
 * Every sound effect decoded once into memory and played as one-shot buffer sources with a
 * playback rate for pitch (spec 12.2 plays some sounds at 0.85×–1.4×), at most 16 at once. Fire
 * and forget: `SoundBank.play(bank, 'jump')`. Plays while audio isn't running are dropped, not
 * queued.
 *
 * Sound names are the game's `SoundName`: strings, the manifest keys (the Swift enum's raw
 * values: 'jump', 'landStep', 'throw').
 */
export type SoundBank<Name extends string> = {
  mixer: AudioMixer.AudioMixer
  sounds: Sound[]
  index: Map<Name, number>
  voices: Voice[]
  rng: Rng.Rng
  subdirectory: string
}

/** Tunables. */
export const Tuning = {
  /** Sounds playing at once (the Swift's player-node pool); a 17th takes the oldest one's place. */
  voices: 16,
  /** Lowest playback rate after jitter. */
  minRate: 0.25,
} as const

/**
 * Makes the bank for `sounds` (silent until `load` has decoded the takes). The Swift init also
 * decodes; on the web that is asynchronous, so it is `load`.
 */
export function create<Name extends string>(
  mixer: AudioMixer.AudioMixer,
  sounds: Map<Name, SoundSpec>,
  subdirectory = 'sounds',
  seed = 99,
): SoundBank<Name> {
  const bank: SoundBank<Name> = { mixer, sounds: [], index: new Map(), voices: [], rng: Rng.create(seed), subdirectory }
  for (const [name, spec] of sounds) {
    bank.index.set(name, bank.sounds.length)
    bank.sounds.push({ buffers: [], spec, lastTake: -1 })
  }
  for (let i = 0; i < Tuning.voices; i++) bank.voices.push({ source: null, sound: -1, startedAt: -1, endsAt: 0 })
  return bank
}

/**
 * Downloads and decodes every take of every sound, all at the same time. Call it once (a second
 * call downloads everything again and replaces the takes). Missing files are skipped with a log
 * line (a sound with no takes just stays silent). Never rejects.
 */
export async function load<Name extends string>(bank: SoundBank<Name>): Promise<void> {
  await Promise.all(bank.sounds.map((sound) => loadSound(bank, sound)))
}

async function loadSound<Name extends string>(bank: SoundBank<Name>, sound: Sound): Promise<void> {
  const buffers = await Promise.all(sound.spec.takes.map((take) => loadTake(bank, take)))
  // In take order, so a seed picks the same takes as on iOS. Assigned, so a second load
  // replaces the takes instead of doubling them.
  sound.buffers = buffers.filter((buffer) => buffer !== null)
}

async function loadTake<Name extends string>(bank: SoundBank<Name>, take: string): Promise<AudioMixer.Buffer | null> {
  const stem = `${bank.subdirectory}/${withoutExtension(take)}`
  const buffer = Bundle.hasAudio(stem) ? await AudioMixer.decode(bank.mixer, Bundle.audioUrl(stem)) : null
  if (buffer === null) console.log(`SoundBank: couldn't load ${bank.subdirectory}/${take}`)
  return buffer
}

function withoutExtension(file: string): string {
  const dot = file.lastIndexOf('.')
  return dot < 0 ? file : file.slice(0, dot)
}

/**
 * Reads a manifest like `sounds/sounds.json` (sound name → list of take files). Empty when it is
 * missing or unreadable.
 */
export async function manifest(file = 'sounds', subdirectory = 'sounds'): Promise<Map<string, string[]>> {
  try {
    const list = await Bundle.fetchJson<Record<string, string[]>>(`${subdirectory}/${file}.json`)
    return new Map(Object.entries(list))
  } catch {
    return new Map()
  }
}

/**
 * Plays a sound: a random take (not the last one), gain = base × `volume` × (1 − U × volumeJitter),
 * rate = `rate` × (1 + U(±1) × pitchJitter). Dropped if `maxVoices` of it are already playing.
 */
export function play<Name extends string>(bank: SoundBank<Name>, name: Name, volume = 1, rate = 1): void {
  const context = bank.mixer.context
  const bus = bank.mixer.sfx
  const si = bank.index.get(name)
  if (!bank.mixer.isRunning || context === null || bus === null || si === undefined) return
  const sound = bank.sounds[si]
  if (sound.buffers.length === 0) return
  // The audio clock: it stands still while the context is suspended, as the sounds do.
  const now = context.currentTime
  if (playingCount(bank, si, now) >= sound.spec.maxVoices) return

  const take = pickTake(bank, sound)
  const buffer = sound.buffers[take]
  const spec = sound.spec
  const gain = spec.volume * volume * (1 - Rng.next(bank.rng) * spec.volumeJitter)
  const r = Math.max(Tuning.minRate, rate * (1 + Rng.spread(bank.rng, 1) * spec.pitchJitter))

  const pick = pickVoice(bank, now)
  const voice = bank.voices[pick]
  // The Swift schedules with `.interrupts`: a voice taken from a sound still playing cuts it off.
  if (voice.source !== null && voice.endsAt > now) voice.source.stop()
  voice.source = startSource(context, bus, buffer, gain, r)
  voice.sound = si
  voice.startedAt = now
  voice.endsAt = now + buffer.duration / r
}

/** How many voices are playing sound `si`. */
function playingCount<Name extends string>(bank: SoundBank<Name>, si: number, now: number): number {
  let playing = 0
  for (const v of bank.voices) {
    if (v.sound === si && v.endsAt > now) playing += 1
  }
  return playing
}

/** A random take, never the same as last time. */
function pickTake<Name extends string>(bank: SoundBank<Name>, sound: Sound): number {
  const n = sound.buffers.length
  let take = Rng.int(bank.rng, n)
  if (n > 1 && take === sound.lastTake) take = (take + 1 + Rng.int(bank.rng, n - 1)) % n
  sound.lastTake = take
  return take
}

/** The least recently started idle voice, or the oldest one if all are busy. */
function pickVoice<Name extends string>(bank: SoundBank<Name>, now: number): number {
  let pick = 0
  let bestIdle = -1
  let oldest = Infinity
  let oldestIdle = Infinity
  for (let i = 0; i < bank.voices.length; i++) {
    const v = bank.voices[i]
    if (v.endsAt <= now && v.startedAt < oldestIdle) {
      oldestIdle = v.startedAt
      bestIdle = i
    }
    if (v.startedAt < oldest) {
      oldest = v.startedAt
      pick = i
    }
  }
  return bestIdle >= 0 ? bestIdle : pick
}

/**
 * A one-shot source → gain → sfx bus, started now, both nodes disconnected once it ends (event
 * time: allocates two nodes and a listener).
 */
function startSource(
  context: AudioMixer.Context,
  bus: AudioMixer.Gain,
  buffer: AudioMixer.Buffer,
  gain: number,
  rate: number,
): AudioMixer.BufferSource {
  const source = context.createBufferSource()
  const level = context.createGain()
  source.buffer = buffer
  source.playbackRate.value = rate
  level.gain.value = gain
  source.connect(level)
  level.connect(bus)
  source.addEventListener('ended', () => {
    source.disconnect()
    level.disconnect()
  })
  source.start()
  return source
}
