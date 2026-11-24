// Nothing in the fx package allocates on the frame path (docs/PORTING.md §4): every spectacle's
// update and draw functions over its whole timeline (timelines.ts), measured as
// tests/engine/render/allocation.test.ts does. After a full collection JSC's `heapCapacity` grows
// with every block taken for new objects. Each window replays the timeline from its start until it
// has run at least 9 600 frames; the quietest of three windows must not have grown at all.
//
// Sensitivity (the last test): run alone (`bun test tests/game/fx/allocation.test.ts`), one small
// object every fourth frame already grows every window by 16 KB and one per frame by ~250 KB;
// fewer can hide in the free cells a collection leaves. In the whole suite the heap is bigger and
// hides more, so the control there allocates one object per frame.
import { afterAll, expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as Quads from '../../../src/engine/render/quads'
import { all, party, type Timeline } from './timelines'

const FRAMES_PER_WINDOW = 9600
let sink: { frame: number } | null = null

function play(r: Quads.Quads, t: Timeline, junkEvery = 0): void {
  t.start()
  for (let i = 0; i < t.frames; i++) {
    Quads.beginFrame(r)
    t.frame(r, i)
    if (junkEvery > 0 && i % junkEvery === 0) sink = { frame: i }
    Quads.endFrame(r)
  }
}

/** One renderer for every timeline (each holds a 1 MB frame buffer). */
const r = Quads.create(null)
Quads.setDrawableSize(r, 2732, 2048)

/** Heap growth of three windows, each replaying the timeline for ≥ 9 600 frames. */
function windows(t: Timeline, junkEvery = 0): number[] {
  play(r, t, junkEvery) // warm up: JIT, the comets' spare records, first-time lookups
  const plays = Math.ceil(FRAMES_PER_WINDOW / t.frames)
  const growth: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let p = 0; p < plays; p++) play(r, t, junkEvery)
    growth.push(heapStats().heapCapacity - before)
  }
  return growth
}

// Leave the heap collected for the files after this one (their own allocation checks measure it).
afterAll(() => {
  sink = null
  Bun.gc(true)
})

for (const timeline of all()) {
  test(`${timeline.name}: a whole timeline allocates nothing`, () => {
    const growth = windows(timeline)
    console.log(`[fx allocation] ${timeline.name}: ${timeline.frames} frames × ${Math.ceil(FRAMES_PER_WINDOW / timeline.frames)}`
      + ` per window, heap growth ${growth.join(', ')} bytes`)
    expect(Math.min(...growth)).toBe(0)
  }, 120_000)
}

test('the measurement catches one small object per frame', () => {
  const growth = windows(party(), 1)
  console.log(`[fx allocation] control, an object per frame: heap growth ${growth.join(', ')} bytes`)
  expect(Math.min(...growth)).toBeGreaterThan(0)
  expect(sink).not.toBeNull()
}, 120_000)
