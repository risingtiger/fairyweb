// Port of GameAudio in FairyWings/Game/Assets.swift
// SKELETON: signatures only
import type * as AudioMixer from '../engine/audio/audioMixer'
import type * as MusicPlayer from '../engine/audio/musicPlayer'
import type * as SoundBank from '../engine/audio/soundBank'
import type * as VoiceQueue from '../engine/audio/voiceQueue'
import type * as SoundBankPlayer from './adapters/soundBankPlayer'
import type * as AudioMix from './config/audioMix'
import { notPorted } from './notPorted'

/**
 * The game's sound: the engine's mixer with its three buses, the sound effects, the music
 * playlist and the elf's voice (spec 12), set up with `AudioMix`.
 *
 * Made once at boot, before the first tap (the music player must exist before
 * `AudioMixer.start`, docs/engine/audio.md). `loadVoice` first (the lines are what the child
 * follows), then `loadSounds`; `start` **synchronously inside the first tap's handler**;
 * `update` every displayed frame. Fields the Swift marks `private(set)` are read only outside
 * this module.
 */
export type GameAudio = {
  readonly mixer: AudioMixer.AudioMixer
  readonly music: MusicPlayer.MusicPlayer
  readonly voice: VoiceQueue.VoiceQueue
  /** The sound effects (null until `loadSounds`). */
  sounds: SoundBank.SoundBank<AudioMix.SoundName> | null
  /** The same, played by name for the spectacle and the quest. */
  sfx: SoundBankPlayer.SoundBankPlayer | null
}

/**
 * The mixer, the music player (`AudioMix.Music`'s manifest, folder and seed) and the voice queue. Boot.
 *
 * Defaults: sounds, sfx null.
 */
export function create(): GameAudio {
  return notPorted('GameAudio.init')
}

/**
 * Decodes every voice line (spec 12.4: `AudioMix.Voice.all`), the castle's (`CastleTalk.all`)
 * and the dragon fights' (`BattleTalk.all`). Resolves when all are decoded (a missing line is
 * logged and skipped, never a rejection). Boot.
 */
export function loadVoice(audio: GameAudio): Promise<void> {
  void audio
  return notPorted('GameAudio.loadVoice')
}

/**
 * Decodes every sound effect from `sounds/sounds.json` (spec 12.2), once: loading the next
 * level keeps the bank already made (a second call resolves at once). Logs
 * "GameAudio: sounds/sounds.json is missing or unreadable; using default take names" when the
 * manifest is empty.
 */
export function loadSounds(audio: GameAudio): Promise<void> {
  void audio
  return notPorted('GameAudio.loadSounds')
}

/**
 * Starts the audio and the music (the switches are remembered by the mixer). Call synchronously
 * inside a user gesture. (Swift also warmed up the sound bank and the voice queue on every
 * `onStart`: the web needs no warm-up, docs/engine/audio.md.)
 */
export function start(audio: GameAudio): void {
  void audio
  return notPorted('GameAudio.start')
}

/** Every displayed frame: music fades and crossfades, the voice queue (`now`: the sim clock, seconds). */
export function update(audio: GameAudio, dt: number, now: number): void {
  void [audio, dt, now]
  return notPorted('GameAudio.update')
}
