// Port of SoundBankPlayer in FairyWings/Game/Adapters/AudioAdapters.swift
// SKELETON: signatures only
import type * as SoundBank from '../../engine/audio/soundBank'
import type * as AudioMix from '../config/audioMix'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'

/**
 * The engine's sound bank played by spec 12.2 name, for the spectacle's `SoundPlayer` (and the
 * quest, which uses the same names).
 */
export type SoundBankPlayer = {
  readonly bank: SoundBank.SoundBank<AudioMix.SoundName>
}

export function create(bank: SoundBank.SoundBank<AudioMix.SoundName>): SoundBankPlayer {
  void bank
  return notPorted('SoundBankPlayer.init')
}

/** Plays `name` if it is a `SoundName` (anything else is ignored), at `volume` and `rate`. */
export function play(player: SoundBankPlayer, name: string, volume: number, rate: number): void {
  void [player, name, volume, rate]
  return notPorted('SoundBankPlayer.play')
}

/** The player as the spectacle's `SoundPlayer` (the conformance). Load time. */
export function soundPlayer(player: SoundBankPlayer): SpectacleProtocols.SoundPlayer {
  void player
  return notPorted('SoundBankPlayer.soundPlayer')
}
