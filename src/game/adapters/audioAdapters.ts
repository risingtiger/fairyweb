// Port of FairyWings/Game/Adapters/AudioAdapters.swift
// `SoundBankPlayer`, declared in AudioAdapters.swift, is its own module: adapters/soundBankPlayer.ts.
import * as VoiceQueue from '../../engine/audio/voiceQueue'
import type * as VoiceCues from '../quest/voiceCues'

/**
 * The engine's voice queue speaks the elf's cued lines (Swift `extension VoiceQueue: VoicePlayer`):
 * `say` → `VoiceQueue.say`, `skip` → `VoiceQueue.skip`, `isTalking` → the queue's field. Load time.
 */
export function voicePlayer(voice: VoiceQueue.VoiceQueue): VoiceCues.VoicePlayer {
  return {
    say: (name, now) => VoiceQueue.say(voice, name, now),
    skip: () => VoiceQueue.skip(voice),
    isTalking: () => voice.isTalking,
  }
}
