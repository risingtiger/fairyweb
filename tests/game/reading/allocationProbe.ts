// The frame-allocation probe the turn's tests share (docs/PORTING.md §4), measured as
// tests/engine/render/allocation.test.ts does: after a full collection JSC's `heapCapacity` grows
// with every block the allocator takes for new objects and only shrinks at the next collection, so
// it counts what a window of frames allocated.
//
// A collection leaves free cells in the blocks it keeps, and in a test process that has loaded a few
// hundred modules there are enough of them to swallow a small object a frame for tens of thousands
// of frames without taking a new block (the bare method read 0 for such a leak in 10 000-frame
// windows here). So before each window the probe fills them: ballast, chains of small objects,
// arrays and closures kept alive until the window is measured, then an eden collection to clear the
// young garbage the ballast's own bookkeeping left. Windows are long, the median of three counts
// (a collection in the middle of one can zero it), and every test runs a control: the same frames
// plus one small object each must read above 0 (it reads about 320 KB a window).
import { edenGC, heapStats } from 'bun:jsc'

/** Small things of the sizes a stray per-frame allocation would be, each holding the one before
 *  (a chain, so keeping them takes no growing array). */
const KINDS: readonly ((k: number, next: unknown) => unknown)[] = [
  (k, next) => ({ k, next }),
  (k, next) => ({ k, next, a: k, b: k }),
  (k, next) => ({ k, next, a: k, b: k, c: k, d: k, e: k, f: k }),
  (k, next) => [k, next],
  (k, next) => [k, next, k, k, k, k],
  (_k, next) => () => next,
]

/** How many of each kind fill the free cells (more than any test process here leaves). */
const BALLAST = 60_000

/** Takes up the free cells a collection left, so a new small object needs a new block. Returns the
 *  chains, to keep them alive. */
function ballast(): unknown[] {
  const chains: unknown[] = []
  for (const make of KINDS) {
    let chain: unknown = null
    for (let k = 0; k < BALLAST; k++) chain = make(k, chain)
    chains.push(chain)
  }
  return chains
}

/** How each window of `size` frames grew the heap, after `warm` frames of warm-up. */
export function measure(frame: (i: number) => void, size: number, count = 3, warm = 600): number[] {
  let i = 0
  for (let k = 0; k < warm; k++) frame(i++)
  const windows: number[] = []
  for (let w = 0; w < count; w++) {
    Bun.gc(true)
    const kept = ballast()
    edenGC()
    // `heapStats` makes its result after reading the heap: let two of them take the blocks theirs
    // need, so the one that starts the window fits in what those left.
    heapStats()
    heapStats()
    const before = heapStats().heapCapacity
    for (let k = 0; k < size; k++) frame(i++)
    windows.push(heapStats().heapCapacity - before)
    if (kept.length !== KINDS.length) throw new Error('the ballast went missing')
  }
  return windows
}

/** The middle of three or more windows. */
export function median(windows: readonly number[]): number {
  const sorted = windows.slice().sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** Where the control keeps its object (so it isn't optimised away). */
export const sink: { last: object | null } = { last: null }

/** `frame` plus one small object a frame: the control that proves a window can see so little. */
export function leaking(frame: (i: number) => void): (i: number) => void {
  return (i) => {
    sink.last = { i }
    frame(i)
  }
}
