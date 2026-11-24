// Port of FairyWings/Game/Assets.swift (GameAudio)
import * as AudioMixer from '../engine/audio/audioMixer'
import * as MusicPlayer from '../engine/audio/musicPlayer'
import * as SoundBank from '../engine/audio/soundBank'
import * as VoiceQueue from '../engine/audio/voiceQueue'
import * as SoundBankPlayer from './adapters/soundBankPlayer'
import * as BattleTalk from './battle/battleTalk'
import * as CastleTalk from './clouds/castleTalk'
import * as AudioMix from './config/audioMix'

/**
 * The game's sound: the engine's mixer with its three buses, the sound effects, the music
 * playlist and the elf's voice (spec 12), set up with `AudioMix`.
 *
 * Made once at boot, before the first tap (the music player must exist before
 * `AudioMixer.start`, docs/engine/audio.md). `loadVoice` first (the lines are what the child
 * follows; it also reads the music's playlist, which the Swift init read), then `loadSounds`;
 * `start` **synchronously inside the first tap's handler**; `update` every displayed frame.
 * Fields the Swift marks `private(set)` are read only outside this module.
 */
export type GameAudio = {
  readonly mixer: AudioMixer.AudioMixer
  readonly music: MusicPlayer.MusicPlayer
  readonly voice: VoiceQueue.VoiceQueue
  /** The sound effects (null until `loadSounds`). */
  sounds: SoundBank.SoundBank<AudioMix.SoundName> | null
  /** The same, played by name for the spectacle and the quest. */
  sfx: SoundBankPlayer.SoundBankPlayer | null
  /** The sound bank's decoding, once `loadSounds` has started it (a later call waits on it). Private. */
  soundsLoaded: Promise<void> | null
}

/**
 * The mixer, the music player (`AudioMix.Music`'s manifest, folder and seed) and the voice queue. Boot.
 *
 * Defaults: sounds, sfx null.
 */
export function create(): GameAudio {
  const mixer = AudioMixer.create()
  const music = MusicPlayer.create(mixer, AudioMix.Music.manifest, AudioMix.Music.folder, AudioMix.Music.seed)
  const voice = VoiceQueue.create(mixer, music, AudioMix.Voice.folder)
  return { mixer, music, voice, sounds: null, sfx: null, soundsLoaded: null }
}

/**
 * Decodes every voice line (spec 12.4: `AudioMix.Voice.all`), the castle's (`CastleTalk.all`)
 * and the dragon fights' (`BattleTalk.all`). Resolves when all are decoded (a missing line is
 * logged and skipped, never a rejection). Also reads the music's playlist (`music/tracks.json`:
 * the Swift `MusicPlayer` init read it; on the web it is asynchronous): await this before `start`.
 * Boot.
 */
export async function loadVoice(audio: GameAudio): Promise<void> {
  const lines = [...AudioMix.Voice.all, ...CastleTalk.all, ...BattleTalk.all].map((line) => line.file)
  await Promise.all([VoiceQueue.preload(audio.voice, lines), MusicPlayer.load(audio.music)])
}

/**
 * Decodes every sound effect from `sounds/sounds.json` (spec 12.2), once: loading the next
 * level keeps the bank already made (a second call resolves at once). Logs
 * "GameAudio: sounds/sounds.json is missing or unreadable; using default take names" when the
 * manifest is empty.
 */
export function loadSounds(audio: GameAudio): Promise<void> {
  if (audio.soundsLoaded === null) audio.soundsLoaded = makeSounds(audio)
  return audio.soundsLoaded
}

/** Reads the manifest, makes the bank and its player (silent until decoded), then decodes every take. */
async function makeSounds(audio: GameAudio): Promise<void> {
  const manifest = await SoundBank.manifest(AudioMix.soundsManifest, AudioMix.soundsFolder)
  if (manifest.size === 0) console.log('GameAudio: sounds/sounds.json is missing or unreadable; using default take names')
  const bank = SoundBank.create(audio.mixer, AudioMix.soundSpecs(manifest), AudioMix.soundsFolder)
  audio.sounds = bank
  audio.sfx = SoundBankPlayer.create(bank)
  await SoundBank.load(bank)
}

/**
 * Starts the audio and the music (the switches are remembered by the mixer). Call synchronously
 * inside a user gesture. (Swift also warmed up the sound bank and the voice queue on every
 * `onStart`: the web needs no warm-up, docs/engine/audio.md.)
 */
export function start(audio: GameAudio): void {
  AudioMixer.start(audio.mixer)
  MusicPlayer.start(audio.music)
}

/** Every displayed frame: music fades and crossfades, the voice queue (`now`: the sim clock, seconds). */
export function update(audio: GameAudio, dt: number, now: number): void {
  MusicPlayer.update(audio.music, dt)
  VoiceQueue.update(audio.voice, dt, now)
}
