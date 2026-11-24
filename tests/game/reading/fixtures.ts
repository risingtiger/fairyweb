// Test fixtures for the reading package: toy sights built as records (SkySight.toy and
// ThingLook.create are other packages' bodies, not ported yet).
import type * as SkySight from '../../../src/game/pool/skySight'
import type * as ThingColor from '../../../src/game/reading/thingColor'
import type * as ThingLook from '../../../src/game/reading/thingLook'
import type * as ThingShape from '../../../src/game/reading/thingShape'

/** `ThingLook(shape:color:…)`: every flag false and `move` still unless `changes` says otherwise. */
export function toyLook(shape: ThingShape.ThingShape, color: ThingColor.ThingColor,
  changes: ThingLook.ThingLookFields = {}): ThingLook.ThingLook {
  return {
    shape, color, big: false, move: 'still', high: false, sparkles: false, dots: false, hat: false, grin: false,
    tooth: false, chick: false, dish: false, bench: false, ...changes,
  }
}

/** `SkySight.toy(look)`. */
export function toySight(shape: ThingShape.ThingShape, color: ThingColor.ThingColor,
  changes: ThingLook.ThingLookFields = {}): SkySight.SkySight {
  return { kind: { kind: 'toy', look: toyLook(shape, color, changes) }, tint: null, partner: true, move: 'still' }
}
