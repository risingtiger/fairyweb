// The painted door's three atlas parts (leaf, leaf, frame) against the Swift's, argument by
// argument. `CloudsArt.atlasPart` belongs to the clouds package (and may not be ported yet), so it
// is replaced by a recorder here; that module mock would leak into every later test file of a
// `bun test` run, so this file is not named *.test.ts: golden.test.ts runs it in its own process.
//
//   bun test ./tests/game/fx/doorPainted.isolated.ts
import { expect, mock, test } from 'bun:test'
import type * as Color from '../../../src/engine/render/color'
import type * as SkyFrame from '../../../src/game/clouds/skyFrame'
import golden from './golden.json'

const parts: number[][] = []
mock.module('../../../src/game/clouds/cloudsArt', () => ({
  atlasPart: (_r: unknown, _texture: unknown, f: SkyFrame.SkyFrame, x: number, y: number, width: number,
    height: number | null = null, rotation = 0, color: Color.Color = { r: 1, g: 1, b: 1, a: 1 }, alpha = 1, flash = 0) => {
    parts.push([4, f.w, x, y, width, height ?? -1, rotation, color.r, color.g, color.b, color.a * alpha, flash])
  },
}))

/** The frames of Stubs.swift's `ObjectArt`. */
function frame(u0: number, u1: number, w: number, h: number, ax: number, ay: number, sx: number, sy: number,
  mark: { x: number; y: number } | null): SkyFrame.SkyFrame {
  return { u0, v0: 0, u1, v1: 0.4, w, h, anchor: { x: ax, y: ay }, span: { x: sx, y: sy }, mark: mark ?? { x: 0, y: 0 },
    hasMark: mark !== null, surfaceLeft: 0, surfaceRight: 0, surfaceY: 0 }
}

test('the painted leaves and frame are placed, squeezed, faded and flashed as in the Swift', async () => {
  const Quads = await import('../../../src/engine/render/quads')
  const Texture = await import('../../../src/engine/render/texture')
  const OrbDoor = await import('../../../src/game/fx/orbDoor')
  const r = Quads.create(null)
  const door = OrbDoor.create()
  door.art = {
    texture: Texture.create(null, 'objects', 2048, 2048),
    doorFrame: frame(0, 0.3, 620, 900, 310, 880, 560, 860, null),
    leafLeft: frame(0.3, 0.45, 300, 780, 20, 770, 250, 700, { x: -240, y: -20 }),
    leafRight: frame(0.45, 0.6, 310, 790, 290, 770, 256, 704, { x: 244, y: -22 }),
    skins: [],
  }
  const dt = 1 / 120
  golden.orbDoor.frames.forEach((f, k) => {
    for (let i = 0; i < 37 * (k + 1); i++) OrbDoor.update(door, dt)
    door.open = f.open
    door.hint = f.hint
    door.glare = f.glare
    parts.length = 0
    Quads.beginFrame(r)
    OrbDoor.draw(door, r, 600, -900, 0.5)
    const want = f.door.filter((c) => c[0] === 4)
    expect(parts.length).toBe(want.length)
    for (let i = 0; i < want.length; i++) {
      for (let j = 0; j < want[i].length; j++) expect(parts[i][j]).toBeCloseTo(want[i][j], 3)
    }
  })
})
