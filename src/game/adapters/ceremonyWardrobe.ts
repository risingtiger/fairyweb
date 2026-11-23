// Port of CeremonyWardrobe in FairyWings/Game/Adapters/CeremonyAdapters.swift
// SKELETON: signatures only
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import { notPorted } from '../notPorted'
import type * as Wings from '../prizes/wings'

/** The flash fades at this rate per second. */
export const flashFade = 2

/**
 * Her wardrobe as the ceremony drives it: celebrating, plus the white-hot flash at contact,
 * which fades by itself (`update`) and is handed to `Wings.draw(…, flash)`.
 */
export type CeremonyWardrobe = {
  readonly wings: Wings.Wings
  /** The ceremony sets it to 1 at contact. Writable. */
  flash: number
}

/**
 * Defaults: flash 0.
 */
export function create(wings: Wings.Wings): CeremonyWardrobe {
  void wings
  return notPorted('CeremonyWardrobe.init')
}

export function celebrate(wardrobe: CeremonyWardrobe, on: boolean): void {
  void [wardrobe, on]
  return notPorted('CeremonyWardrobe.celebrate')
}

/** One step: the flash fades. */
export function update(wardrobe: CeremonyWardrobe, dt: number): void {
  void [wardrobe, dt]
  return notPorted('CeremonyWardrobe.update')
}

/** The wardrobe as the ceremony's `CeremonyWings` (the conformance; its `flash` reads and writes this record's). Load time. */
export function ceremonyWings(wardrobe: CeremonyWardrobe): SpectacleProtocols.CeremonyWings {
  void wardrobe
  return notPorted('CeremonyWardrobe.ceremonyWings')
}
