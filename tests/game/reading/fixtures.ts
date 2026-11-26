// Test fixtures for the reading package: toy sights built as records (SkySight.toy and
// ThingLook.create are other packages' bodies, not ported yet).
import * as Texture from '../../../src/engine/render/texture'
import * as SkyFrame from '../../../src/game/clouds/skyFrame'
import type * as SkySight from '../../../src/game/pool/skySight'
import type * as MeadowArt from '../../../src/game/reading/meadowArt'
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

/** A picture of something else the pool describes (`SkySight.one(Figure(.cow))`): no toy look. */
export function pictureSight(): SkySight.SkySight {
  return { kind: { kind: 'one', figure: { thing: 'cow', tint: null, size: 'normal' } }, tint: null, partner: true, move: 'still' }
}

/** A frame of the hand-made atlas: cell `n` of an 8 × 8 grid, its mark above its anchor. */
export function handFrame(n: number): SkyFrame.SkyFrame {
  const u = (n % 8) / 8
  const v = Math.trunc(n / 8) / 8
  return SkyFrame.create(u, v, u + 0.125, v + 0.125, 256, 256, 128, 128, 200, 180, { x: 128, y: 60 })
}

/** A meadow-things art record made by hand (every frame 256 × 256, span 200 × 180, anchored in the
 *  middle; the bench anchored at its feet): for drawing tests that need no real atlas. */
export function handArt(): MeadowArt.MeadowArt {
  const bench = handFrame(10)
  bench.anchor.y = 250
  return {
    texture: Texture.create(null, 'meadow-things', 2048, 2048), face: handFrame(1), tooth: handFrame(2),
    mouthTooth: handFrame(3), dot: handFrame(4), hat: handFrame(5), chick: { sitting: handFrame(6), cheeping: handFrame(7) },
    dishBack: handFrame(8), dishFront: handFrame(9), bench, islands: [handFrame(11)],
    bodies: Array.from({ length: 35 }, (_, i) => handFrame(12 + i)),
  }
}
