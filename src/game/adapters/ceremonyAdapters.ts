// Port of FairyWings/Game/Adapters/CeremonyAdapters.swift
//
// The wing ceremony codes against tiny protocols (`fx/spectacleProtocols.ts`) so it doesn't
// depend on the actors and prizes packages. These glue the real objects to them. Each wrapper
// class of the Swift file is its own module here (adapters/ceremonyFairy.ts,
// ceremonyWardrobe.ts, ceremonyWingCharm.ts, ceremonyKeepsake.ts, twinkleReactor.ts); this module
// keeps the one conformance by extension, the star orbs'.
//
// Three of them are thin wrappers rather than conformances, because the real types already use
// the protocols' names for something else: `Player.backSocket` is sheet pixels where the ceremony's
// is world units; `WingCharm.excitement` is optional where the ceremony's is a number; `Wings`
// keeps no flash of its own (it takes one when drawn). And `Sidekick.react` takes `StarFace`s.
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as StarOrbs from '../fx/starOrbs'

/** The earned star orbs follow the ceremony's escort point (`StarOrbs.escort` round (x, y)). */
export function escort(orbs: StarOrbs.StarOrbs, x: number, y: number, radius: number, spin: number): void {
  StarOrbs.escort(orbs, x, y, radius, spin)
}

/** The star orbs as the ceremony's `CeremonyOrbs` (Swift `extension StarOrbs: CeremonyOrbs`). Load time. */
export function ceremonyOrbs(orbs: StarOrbs.StarOrbs): SpectacleProtocols.CeremonyOrbs {
  return {
    escort: (x, y, radius, spin) => escort(orbs, x, y, radius, spin),
    clearEscort: () => StarOrbs.clearEscort(orbs),
    fling: (x, y, speed) => StarOrbs.fling(orbs, x, y, speed),
  }
}
