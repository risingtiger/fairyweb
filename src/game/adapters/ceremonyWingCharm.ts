// Port of CeremonyWingCharm in FairyWings/Game/Adapters/CeremonyAdapters.swift
// SKELETON: signatures only
import type * as Player from '../actors/player'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'
import type * as WingCharm from '../prizes/wingCharm'

/**
 * The wing charm being given in the ceremony. It's collected (hidden) by touching her while
 * summoned; the ceremony sees that as `touchingPlayer`.
 */
export type CeremonyWingCharm = {
  readonly charm: WingCharm.WingCharm
  readonly player: Player.Player
}

export function create(charm: WingCharm.WingCharm, player: Player.Player): CeremonyWingCharm {
  void [charm, player]
  return notPorted('CeremonyWingCharm.init')
}

export function x(given: CeremonyWingCharm): number {
  void given
  return notPorted('CeremonyWingCharm.x')
}

export function currentY(given: CeremonyWingCharm): number {
  void given
  return notPorted('CeremonyWingCharm.currentY')
}

/** The charm's `excitement`, 0 while it is null. */
export function excitement(given: CeremonyWingCharm): number {
  void given
  return notPorted('CeremonyWingCharm.excitement')
}

/** Sets the charm's `excitement` (the Swift setter). */
export function setExcitement(given: CeremonyWingCharm, value: number): void {
  void [given, value]
  return notPorted('CeremonyWingCharm.setExcitement')
}

/** Summons the charm to the real player (the ceremony's view of her is not needed). */
export function summon(given: CeremonyWingCharm, player: SpectacleProtocols.CeremonyPlayer): void {
  void [given, player]
  return notPorted('CeremonyWingCharm.summon')
}

/**
 * The charm collects itself the step it touches her (`WingCharm.update`), so a collected
 * charm counts as touching.
 */
export function touchingPlayer(given: CeremonyWingCharm): boolean {
  void given
  return notPorted('CeremonyWingCharm.touchingPlayer')
}

/** The charm as the ceremony's `CeremonyCharm` (the conformance). Event time (the ceremony's start). */
export function ceremonyCharm(given: CeremonyWingCharm): SpectacleProtocols.CeremonyCharm {
  void given
  return notPorted('CeremonyWingCharm.ceremonyCharm')
}
