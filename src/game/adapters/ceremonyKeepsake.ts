// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift (CeremonyKeepsake)
import type * as Player from '../actors/player'
import * as PipWings from '../climb/pipWings'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'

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
  return { wings, player }
}

export function x(keepsake: CeremonyKeepsake): number {
  return keepsake.wings.x
}

/** The wings' y (they don't bob). */
export function currentY(keepsake: CeremonyKeepsake): number {
  return keepsake.wings.y
}

export function excitement(keepsake: CeremonyKeepsake): number {
  return keepsake.wings.excitement
}

export function setExcitement(keepsake: CeremonyKeepsake, value: number): void {
  keepsake.wings.excitement = value
}

/** They glide to her chest. */
export function summon(keepsake: CeremonyKeepsake, _player: SpectacleProtocols.CeremonyPlayer): void {
  PipWings.summon(keepsake.wings)
}

export function touchingPlayer(keepsake: CeremonyKeepsake): boolean {
  return PipWings.touching(keepsake.wings, keepsake.player)
}

/** The keepsake as the ceremony's `CeremonyCharm` (the conformance). Load time. */
export function ceremonyCharm(keepsake: CeremonyKeepsake): SpectacleProtocols.CeremonyCharm {
  return {
    x: () => x(keepsake),
    currentY: () => currentY(keepsake),
    excitement: () => excitement(keepsake),
    setExcitement: (value) => setExcitement(keepsake, value),
    summon: (player) => summon(keepsake, player),
    touchingPlayer: () => touchingPlayer(keepsake),
  }
}
