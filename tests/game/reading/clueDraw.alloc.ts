// Run by allocation.test.ts in a process of its own (the name keeps `bun test` from finding it):
// the clue things' drawing allocates nothing per frame, with the real `CloudsArt.atlasPart` and a
// meadow-things atlas built by hand. `Effects.drawShadow` (fx/effects, not ported on this branch)
// is replaced by a stand-in that draws one quad, as the real one does; the module mock would leak
// into other test files sharing a process, hence the separate run. Windows and the canary as in
// allocationShared.ts.
import { expect, mock, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Shape } from '../../../src/engine/render/shape'
import * as Effects from '../../../src/game/fx/effects'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import { measure } from './allocationShared'
import { handArt, toySight } from './fixtures'

mock.module('../../../src/game/fx/effects', () => ({
  ...Effects,
  drawShadow: (r: Quads.Quads, x: number, y: number, w: number, h: number | null, a: number): void =>
    Quads.shape(r, Shape.disc, x, y, w, h ?? 20, Color.BLACK, a),
}))

let kept: unknown = null

function drawFrame(stats: { quads: number }): (i: number) => void {
  const field = ClueField.create(null, handArt(), null)
  const looks = [
    toySight('ball', 'red', { dots: true, hat: true }), toySight('star', 'yellow', { move: 'hop', grin: true, tooth: true }),
    toySight('fish', 'pink', { move: 'zoom', sparkles: true }), toySight('box', 'green', { move: 'spin', chick: true }),
    toySight('moon', 'purple', { high: true, tooth: true }), toySight('star', 'pink', { bench: true }),
    toySight('ball', 'blue', { big: true, grin: true }), toySight('box', 'orange', { dots: true }),
    toySight('fish', 'red', { dish: true }),
  ]
  for (const [k, s] of looks.entries()) field.things.push(ClueThing.create(s, 600 + 500 * k, k * 0.7, k === 4))
  field.decoys = looks.slice()
  field.started = true
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  return (i) => {
    const phase = i % 600
    if (phase === 0) for (const [k, t] of field.things.entries()) ClueThing.reset(t, looks[k], 600 + 500 * k, k === 4)
    if (phase === 100) ClueField.catchWrong(field, field.things[1], 0)
    if (phase === 200) ClueField.catchRight(field, field.things[4])
    ClueField.update(field, GameLoop.dt, -10_000)
    Quads.beginFrame(r)
    Quads.setView(r, 2400, -335, 2400, 1080)
    ClueField.draw(field, r, 0.5)
    stats.quads = Math.max(stats.quads, r.quadCount)
    Quads.endFrame(r)
  }
}

test('clue things draw without allocating', () => {
  const stats = { quads: 0 }
  const windows = measure(drawFrame(stats))
  expect(stats.quads).toBeGreaterThan(60)
  expect(Math.min(...windows)).toBe(0)
}, 120_000)

test('canary: one small object a frame on the clue drawing frame is caught', () => {
  const frame = drawFrame({ quads: 0 })
  const windows = measure((i) => {
    frame(i)
    kept = { i }
  })
  expect(kept).not.toBeNull()
  expect(Math.min(...windows)).toBeGreaterThan(0)
}, 120_000)
