// Port of FairyWings/Game/Adapters/AudioAdapters.swift (SoundBankPlayer)
import * as SoundBank from '../../engine/audio/soundBank'
import * as AudioMix from '../config/audioMix'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'

/**
 * The engine's sound bank played by spec 12.2 name, for the spectacle's `SoundPlayer` (and the
 * quest, which uses the same names).
 */
export type SoundBankPlayer = {
  readonly bank: SoundBank.SoundBank<AudioMix.SoundName>
}

export function create(bank: SoundBank.SoundBank<AudioMix.SoundName>): SoundBankPlayer {
  return { bank }
}

/** Plays `name` if it is a `SoundName` (anything else is ignored), at `volume` and `rate`. */
export function play(player: SoundBankPlayer, name: string, volume: number, rate: number): void {
  if (!isSoundName(name)) return
  SoundBank.play(player.bank, name, volume, rate)
}

/** Swift `SoundName(rawValue:)` succeeding. Allocates nothing (a linear scan of 29 names). */
function isSoundName(name: string): name is AudioMix.SoundName {
  const names = AudioMix.allSoundNames
  for (let i = 0; i < names.length; i++) if (names[i] === name) return true
  return false
}

/** The player as the spectacle's `SoundPlayer` (the conformance). Load time. */
export function soundPlayer(player: SoundBankPlayer): SpectacleProtocols.SoundPlayer {
  return { play: (name, volume, rate) => play(player, name, volume, rate) }
}
