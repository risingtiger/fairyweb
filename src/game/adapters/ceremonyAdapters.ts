// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift
// SKELETON: signatures only
//
// The wing ceremony codes against tiny protocols (`fx/spectacleProtocols.ts`) so it doesn't
// depend on the actors and prizes packages. These glue the real objects to them. Each wrapper
// class of the Swift file is its own module here (adapters/ceremonyFairy.ts,
// ceremonyWardrobe.ts, ceremonyWingCharm.ts, ceremonyKeepsake.ts, twinkleReactor.ts); this module
// keeps the one conformance by extension, the star orbs'.
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import { notPorted } from '../notPorted'

/** The earned star orbs follow the ceremony's escort point (`StarOrbs.escort` round (x, y)). */
export function escort(orbs: StarOrbs.StarOrbs, x: number, y: number, radius: number, spin: number): void {
  void [orbs, x, y, radius, spin]
  return notPorted('StarOrbs.escort(x:y:)')
}

/** The star orbs as the ceremony's `CeremonyOrbs` (Swift `extension StarOrbs: CeremonyOrbs`). Load time. */
export function ceremonyOrbs(orbs: StarOrbs.StarOrbs): SpectacleProtocols.CeremonyOrbs {
  void orbs
  return notPorted('StarOrbs.ceremonyOrbs')
}
