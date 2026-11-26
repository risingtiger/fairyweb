// The fx package's small pieces the Swift tests don't reach: the reaction shorthand, the painted
// objects atlas (ObjectArt: it decodes through the clouds package's SkyAtlas, still a skeleton, so
// those are todo), the door's state.
import { expect, test } from 'bun:test'
import * as Quads from '../../../src/engine/render/quads'
import { Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'
import type * as Assets from '../../../src/game/assets'
import * as ObjectArt from '../../../src/game/fx/objectArt'
import * as OrbDoor from '../../../src/game/fx/orbDoor'
import * as SpectacleProtocols from '../../../src/game/fx/spectacleProtocols'
import objectsJson from '../../../assets-src/sprites/objects/objects.json'

test('a reaction with no follow-up', () => {
  const calls: unknown[][] = []
  SpectacleProtocols.react({ react: (...args) => { calls.push(args) } }, 'cheer', 3)
  expect(calls).toEqual([['cheer', 3, null, 0]])
})

test('a new door is shut, unhinted, without art; it shimmers on', () => {
  const door = OrbDoor.create()
  expect([door.open, door.hint, door.glare, door.time, door.art]).toEqual([0, 0, 0, 0, null])
  OrbDoor.update(door, 0.5)
  expect(door.time).toBe(0.5)
  expect(OrbDoor.middle.y).toBeCloseTo(-0.47 * 520, 6)
})

test('without art the door draws its doorway, portal, aura and hint, and nothing in place of the painting', () => {
  const r = Quads.create(null)
  const door = OrbDoor.create()
  Quads.beginFrame(r)
  OrbDoor.draw(door, r, 0, 0)
  expect(r.quadCount).toBe(2) // the glassy doorway: a box and a disc
  door.open = 1
  door.hint = 1
  Quads.beginFrame(r)
  OrbDoor.draw(door, r, 0, 0)
  expect(r.quadCount).toBe(2 + 2 + OrbDoor.Tuning.vortexOrbs + 4 + 3) // doorway, portal glows, vortex, hint
  Quads.beginFrame(r)
  OrbDoor.drawAura(door, r, 0, 0)
  expect(r.quadCount).toBe(1 + OrbDoor.Tuning.rays)
})

const atlas = (): Assets.Atlas => ({ texture: Texture.create(null, 'objects', 1024, 1024), json: objectsJson })

test.todo('the objects atlas decodes: the door frame, both leaves with their hinges, six skins (needs clouds/skyAtlas)', () => {
  const art = ObjectArt.create(atlas())
  expect(art).not.toBeNull()
  expect(art!.leafLeft.hasMark && art!.leafRight.hasMark).toBe(true)
  expect(art!.skins.map((s) => s.shape)).toEqual([Shape.arrow, Shape.hand, Shape.twinkles, Shape.wand, Shape.butterfly,
    Shape.heart])
  expect(ObjectArt.create(null)).toBeNull()
})

test.todo('the skins fill their shapes along the longer side, and come off again (needs clouds/skyAtlas)', () => {
  const r = Quads.create(null)
  const art = ObjectArt.create(atlas())!
  ObjectArt.installSkins(art, r)
  for (const { shape, frame } of art.skins) {
    const skin = r.skins[shape]!
    expect(Math.max(skin.w * Math.max(frame.span.x, frame.span.y) / frame.w, skin.h * Math.max(frame.span.x, frame.span.y) / frame.h))
      .toBeCloseTo(1, 6)
    expect([skin.u0, skin.v0, skin.u1, skin.v1]).toEqual([frame.u0, frame.v0, frame.u1, frame.v1])
  }
  ObjectArt.installSkins(null, r)
  for (const { shape } of art.skins) expect(r.skins[shape]).toBeNull()
})
