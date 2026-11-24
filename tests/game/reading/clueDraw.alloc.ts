// Run by allocation.test.ts in a process of its own (the name keeps `bun test` from finding it):
// the clue things' drawing allocates nothing per frame. `Effects.drawShadow` and
// `CloudsArt.atlasPart` (other packages' bodies, not ported yet) are replaced here by stand-ins that
// draw one quad each, as theirs do, so only the reading package's own code is measured. The module
// mocks would leak into other test files sharing a process, hence the separate run.
import { expect, mock, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'
import * as CloudsArt from '../../../src/game/clouds/cloudsArt'
import type * as SkyFrame from '../../../src/game/clouds/skyFrame'
import * as Effects from '../../../src/game/fx/effects'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import type * as MeadowArt from '../../../src/game/reading/meadowArt'
import { toySight } from './fixtures'

mock.module('../../../src/game/fx/effects', () => ({
  ...Effects,
  drawShadow: (r: Quads.Quads, x: number, y: number, w: number, h: number | null, a: number): void =>
    Quads.shape(r, Shape.disc, x, y, w, h ?? 20, Color.BLACK, a),
}))
mock.module('../../../src/game/clouds/cloudsArt', () => ({
  ...CloudsArt,
  atlasPart: (r: Quads.Quads, tex: Texture.Texture, f: SkyFrame.SkyFrame, x: number, y: number, w: number,
    h: number | null = null, rotation = 0, color: Color.Color = Color.WHITE, alpha = 1, flash = 0): void =>
    Quads.image(r, tex, x, y, w, h ?? w, f.u0, f.v0, f.u1, f.v1, color, alpha, 0, rotation, flash),
}))

function frame(name: number): SkyFrame.SkyFrame {
  const u = (name % 8) / 8
  const v = Math.trunc(name / 8) / 8
  return {
    u0: u, v0: v, u1: u + 0.125, v1: v + 0.125, w: 256, h: 256, anchor: { x: 128, y: 128 }, span: { x: 200, y: 180 },
    mark: { x: 128, y: 60 }, hasMark: true, surfaceLeft: 0, surfaceRight: 0, surfaceY: 0,
  }
}

test('clue things draw without allocating', () => {
  const texture = Texture.create(null, 'meadow-things', 2048, 2048)
  const art: MeadowArt.MeadowArt = {
    texture, face: frame(1), tooth: frame(2), mouthTooth: frame(3), dot: frame(4), hat: frame(5),
    chick: { sitting: frame(6), cheeping: frame(7) }, dishBack: frame(8), dishFront: frame(9),
    bench: { ...frame(10), anchor: { x: 128, y: 250 } }, islands: [frame(11)],
    bodies: Array.from({ length: 35 }, (_, i) => frame(12 + i)),
  }
  const field = ClueField.create(null, art, null)
  const looks = [
    toySight('ball', 'red', { dots: true, hat: true }), toySight('star', 'yellow', { move: 'hop', grin: true, tooth: true }),
    toySight('fish', 'pink', { move: 'zoom', sparkles: true }), toySight('box', 'green', { move: 'spin', chick: true }),
    toySight('moon', 'purple', { high: true, tooth: true }), toySight('star', 'pink', { bench: true }),
    toySight('ball', 'blue', { big: true, grin: true }), toySight('box', 'orange', { dots: true }),
    toySight('fish', 'red', { dish: true }),
  ]
  for (const [k, s] of looks.entries()) field.things.push(ClueThing.create(s, 600 + 500 * k, k * 0.7, k === 4))
  field.decoys = looks.slice() // as `start` would shuffle them in
  field.started = true
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  let quads = 0
  const step = (i: number): void => {
    const phase = i % 600
    if (phase === 0) for (const [k, t] of field.things.entries()) ClueThing.reset(t, looks[k], 600 + 500 * k, k === 4)
    if (phase === 100) ClueField.catchWrong(field, field.things[1], 0)
    if (phase === 200) ClueField.catchRight(field, field.things[4])
    ClueField.update(field, GameLoop.dt, -10_000)
    Quads.beginFrame(r)
    Quads.setView(r, 2400, -335, 2400, 1080)
    ClueField.draw(field, r, 0.5)
    quads = Math.max(quads, r.quadCount)
    Quads.endFrame(r)
  }
  for (let i = 0; i < 300; i++) step(i)
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 2000; i++) step(i)
    windows.push(heapStats().heapCapacity - before)
  }
  expect(quads).toBeGreaterThan(60)
  expect(Math.min(...windows)).toBe(0)
}, 60_000)
