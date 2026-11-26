// Nothing in the fx package allocates on the frame path (docs/PORTING.md §4): every spectacle's
// update and draw functions over its whole timeline (timelines.ts), measured as
// tests/engine/render/allocation.test.ts does. After a full collection JSC's `heapCapacity` grows
// with every block taken for new objects. Each window replays the timeline from its start until it
// has run at least 20 000 frames; after a warm-up window, every window must stay within one 16 KB
// block (a clean run is flat; the block covers the allocator's own occasional bookkeeping).
//
// Before each window, small live objects fill the free cells the collection left (otherwise a
// little garbage hides in them). The controls prove it can fail: an object every 16th frame of the
// ceremony, a one-element array every 4th frame, an object per frame each grow every window by more
// than a block. Other test files' garbage changes what a window sees, so this file
// is not named *.test.ts: allocation.test.ts runs it in a process of its own.
//
//   bun test ./tests/game/fx/allocation.isolated.ts
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as Quads from '../../../src/engine/render/quads'
import { all, ceremony, herMoves, party, type Timeline } from './timelines'

const FRAMES_PER_WINDOW = 20_000
const BLOCK = 16_384
let sink: unknown = null

/** One renderer for every timeline (each holds a 1 MB frame buffer). */
const r = Quads.create(null)
Quads.setDrawableSize(r, 2732, 2048)

function play(t: Timeline, junkEvery = 0, array = false): void {
  t.start()
  for (let i = 0; i < t.frames; i++) {
    Quads.beginFrame(r)
    t.frame(r, i)
    if (junkEvery > 0 && i % junkEvery === 0) sink = array ? [i] : { frame: i }
    Quads.endFrame(r)
  }
}

/** Small live objects that take up the free cells a collection leaves in the small size classes,
 *  so that garbage made during a window needs new blocks and shows. Replaced every window. */
let ballast: unknown[] = []
function fillFreeCells(): void {
  ballast = []
  for (let i = 0; i < 60_000; i++) ballast.push({ a: i }, [i], { a: i, b: i, c: i, d: i })
}

/** Heap growth of three windows after a warm-up one, each replaying the timeline for ≥ 20 000 frames. */
function windows(t: Timeline, junkEvery = 0, array = false): number[] {
  const plays = Math.ceil(FRAMES_PER_WINDOW / t.frames)
  const growth: number[] = []
  for (let w = 0; w < 4; w++) {
    Bun.gc(true)
    fillFreeCells()
    const before = heapStats().heapCapacity
    for (let p = 0; p < plays; p++) play(t, junkEvery, array)
    growth.push(heapStats().heapCapacity - before)
  }
  ballast = []
  return growth.slice(1)
}

for (const timeline of all()) {
  test(`${timeline.name}: a whole timeline allocates nothing`, () => {
    const growth = windows(timeline)
    console.log(`[fx allocation] ${timeline.name}: ${timeline.frames} frames × ${Math.ceil(FRAMES_PER_WINDOW / timeline.frames)}`
      + ` per window, heap growth ${growth.join(', ')} bytes`)
    expect(Math.max(...growth)).toBeLessThanOrEqual(BLOCK)
  }, 300_000)
}

test('the measurement catches an object every 16th frame, a one-element array every 4th, an object per frame', () => {
  for (const [t, every, array] of [[ceremony(), 16, false], [herMoves(), 4, true], [party(), 1, false]] as const) {
    const growth = windows(t, every, array)
    console.log(`[fx allocation] control, ${t.name}, ${array ? 'an array' : 'an object'} every ${every} frame(s): `
      + `heap growth ${growth.join(', ')} bytes`)
    expect(Math.min(...growth)).toBeGreaterThan(BLOCK)
  }
  expect(sink).not.toBeNull()
}, 300_000)
