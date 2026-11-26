// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift (CeremonyWardrobe)
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as Wings from '../prizes/wings'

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
  return { wings, flash: 0 }
}

export function celebrate(wardrobe: CeremonyWardrobe, on: boolean): void {
  Wings.celebrate(wardrobe.wings, on)
}

/** One step: the flash fades. */
export function update(wardrobe: CeremonyWardrobe, dt: number): void {
  wardrobe.flash = Math.max(0, wardrobe.flash - flashFade * dt)
}

/** The wardrobe as the ceremony's `CeremonyWings` (the conformance; its `flash` reads and writes this record's). Load time. */
export function ceremonyWings(wardrobe: CeremonyWardrobe): SpectacleProtocols.CeremonyWings {
  return {
    celebrate: (on) => celebrate(wardrobe, on),
    flash: () => wardrobe.flash,
    setFlash: (value) => {
      wardrobe.flash = value
    },
  }
}
