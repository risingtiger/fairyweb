// Port of FairyWings/Game/Adapters/AudioAdapters.swift
// SKELETON: signatures only
// `SoundBankPlayer`, declared in AudioAdapters.swift, is its own module: adapters/soundBankPlayer.ts.
import type * as VoiceQueue from '../../engine/audio/voiceQueue'
import { notPorted } from '../notPorted'
import type * as VoiceCues from '../quest/voiceCues'

/**
 * The engine's voice queue speaks the elf's cued lines (Swift `extension VoiceQueue: VoicePlayer`):
 * `say` → `VoiceQueue.say`, `skip` → `VoiceQueue.skip`, `isTalking` → the queue's field. Load time.
 */
export function voicePlayer(voice: VoiceQueue.VoiceQueue): VoiceCues.VoicePlayer {
  void voice
  return notPorted('VoiceQueue.voicePlayer')
}
