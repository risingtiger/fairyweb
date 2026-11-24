// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift (CeremonyWingCharm)
import type * as Player from '../actors/player'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as WingCharm from '../prizes/wingCharm'

/**
 * The wing charm being given in the ceremony. It's collected (hidden) by touching her while
 * summoned; the ceremony sees that as `touchingPlayer`.
 */
export type CeremonyWingCharm = {
  readonly charm: WingCharm.WingCharm
  readonly player: Player.Player
}

export function create(charm: WingCharm.WingCharm, player: Player.Player): CeremonyWingCharm {
  return { charm, player }
}

export function x(given: CeremonyWingCharm): number {
  return given.charm.x
}

export function currentY(given: CeremonyWingCharm): number {
  return WingCharm.currentY(given.charm)
}

/** The charm's `excitement`, 0 while it is null. */
export function excitement(given: CeremonyWingCharm): number {
  return given.charm.excitement ?? 0
}

/** Sets the charm's `excitement` (the Swift setter). */
export function setExcitement(given: CeremonyWingCharm, value: number): void {
  given.charm.excitement = value
}

/** Summons the charm to the real player (the ceremony's view of her is not needed). */
export function summon(given: CeremonyWingCharm, _player: SpectacleProtocols.CeremonyPlayer): void {
  WingCharm.summon(given.charm, given.player)
}

/**
 * The charm collects itself the step it touches her (`WingCharm.update`), so a collected
 * charm counts as touching.
 */
export function touchingPlayer(given: CeremonyWingCharm): boolean {
  return given.charm.collected || WingCharm.touching(given.charm, given.player)
}

/** The charm as the ceremony's `CeremonyCharm` (the conformance). Event time (the ceremony's start). */
export function ceremonyCharm(given: CeremonyWingCharm): SpectacleProtocols.CeremonyCharm {
  return {
    x: () => x(given),
    currentY: () => currentY(given),
    excitement: () => excitement(given),
    setExcitement: (value) => setExcitement(given, value),
    summon: (player) => summon(given, player),
    touchingPlayer: () => touchingPlayer(given),
  }
}
