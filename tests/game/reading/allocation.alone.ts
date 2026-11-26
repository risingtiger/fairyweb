// Nothing the reading package runs every frame allocates (docs/PORTING.md §4), measured as
// tests/engine/render/allocation.test.ts does (allocationShared.ts: three windows of 20 000 frames
// after a full collection; the quietest must leave JSC's heap capacity exactly where it was).
//
// Each measurement has a canary: the same frame plus one small object kept per frame must show.
// At 2 000 frames a window can hide ~1 600 such objects in the free cells a collection leaves
// (measured on the sign frame: 5 000 frames read 0 in two windows of three); at 20 000 the canary
// shows in every window (≥ 200 KB). So a frame that allocated even one small object would fail.
//
// The sign runs the longest sentence of the reading pool; the clue field steps nine toys with
// catches and recycling. The clue things' drawing calls `Effects.drawShadow` (fx/effects, not ported
// on this branch): it is measured in its own process with that one stubbed (clueDraw.alloc.ts).
import { expect, test } from 'bun:test'
import * as ClueField from '../../../src/game/reading/clueField'
import * as ClueThing from '../../../src/game/reading/clueThing'
import { fieldFrame, measure, signFrame, type SignStats } from './allocationShared'
import { pictureSight } from './fixtures'

/** Where a canary keeps its object, so the JIT cannot sink it. */
let kept: unknown = null

function withCanary(frame: (i: number) => void): (i: number) => void {
  return (i) => {
    frame(i)
    kept = { i }
  }
}

test('the sign and the read-along allocate nothing per frame (longest sentence)', () => {
  const stats: SignStats = { orbs: 0, quads: 0, found: 0 }
  const windows = measure(signFrame(stats))
  expect(stats.orbs).toBe(1009)
  expect(stats.quads).toBeGreaterThan(1009)
  expect(Math.min(...windows)).toBe(0)
}, 120_000)

test('canary: one small object a frame on the sign frame is caught', () => {
  const windows = measure(withCanary(signFrame({ orbs: 0, quads: 0, found: 0 })))
  expect(kept).not.toBeNull()
  expect(Math.min(...windows)).toBeGreaterThan(0)
}, 120_000)

test('the clue field steps without allocating', () => {
  const field = ClueField.create()
  const windows = measure(fieldFrame(field))
  expect(field.things.length).toBe(9)
  expect(Math.min(...windows)).toBe(0)
}, 120_000)

test('canary: one small object a frame on the clue field frame is caught', () => {
  const windows = measure(withCanary(fieldFrame(ClueField.create())))
  expect(Math.min(...windows)).toBeGreaterThan(0)
}, 120_000)

test.todo('a picture sight (drawPicture, pictureSize) steps and draws without allocating (needs ' +
  'pool/skySightsFigures extent and pool/skySights draw)', () => {
  const field = ClueField.create()
  const frame = fieldFrame(field)
  field.things[0] = ClueThing.create(pictureSight(), 600, 0.3)
  expect(Math.min(...measure(frame))).toBe(0)
})

test('the clue things draw without allocating (own process, Effects.drawShadow stubbed)', async () => {
  const proc = Bun.spawn(['bun', 'test', './tests/game/reading/clueDraw.alloc.ts'], {
    cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
  })
  const code = await proc.exited
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text())
  if (code !== 0) console.log(out)
  expect(code).toBe(0)
  expect(out).toContain('2 pass')
}, 180_000)
