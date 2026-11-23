// Port of CeremonyKeepsake in FairyWings/Game/Adapters/CeremonyAdapters.swift
// SKELETON: signatures only
import type * as Player from '../actors/player'
import type * as PipWings from '../climb/pipWings'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'

/**
 * Pip's wings as the ceremony gives them (Level 2's finale, DESIGN §7). The same show as the
 * meadow's, but "collected" means something else: they aren't worn — Crystal keeps her purple
 * wings — they shrink into a glowing keepsake that floats beside Twinkle, for Pip (the climb
 * story calls `PipWings.becomeKeepsake` from the ceremony's `collected`).
 */
export type CeremonyKeepsake = {
  readonly wings: PipWings.PipWings
  readonly player: Player.Player
}

export function create(wings: PipWings.PipWings, player: Player.Player): CeremonyKeepsake {
  void [wings, player]
  return notPorted('CeremonyKeepsake.init')
}

export function x(keepsake: CeremonyKeepsake): number {
  void keepsake
  return notPorted('CeremonyKeepsake.x')
}

/** The wings' y (they don't bob). */
export function currentY(keepsake: CeremonyKeepsake): number {
  void keepsake
  return notPorted('CeremonyKeepsake.currentY')
}

export function excitement(keepsake: CeremonyKeepsake): number {
  void keepsake
  return notPorted('CeremonyKeepsake.excitement')
}

export function setExcitement(keepsake: CeremonyKeepsake, value: number): void {
  void [keepsake, value]
  return notPorted('CeremonyKeepsake.setExcitement')
}

/** They glide to her chest. */
export function summon(keepsake: CeremonyKeepsake, player: SpectacleProtocols.CeremonyPlayer): void {
  void [keepsake, player]
  return notPorted('CeremonyKeepsake.summon')
}

export function touchingPlayer(keepsake: CeremonyKeepsake): boolean {
  void keepsake
  return notPorted('CeremonyKeepsake.touchingPlayer')
}

/** The keepsake as the ceremony's `CeremonyCharm` (the conformance). Load time. */
export function ceremonyCharm(keepsake: CeremonyKeepsake): SpectacleProtocols.CeremonyCharm {
  void keepsake
  return notPorted('CeremonyKeepsake.ceremonyCharm')
}
