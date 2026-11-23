// src/engine/core/renderScale.ts (no Swift counterpart): steps down under sustained GPU load, keeps
// a step only if it helped, latches on a frame-rate cap, pauses for loads, resets per level.
import { describe, expect, test } from 'bun:test'
import * as RenderScale from '../../../src/engine/core/renderScale'

/** Feeds `seconds` of frames whose duration `frameMs(scale)` may depend on the current scale. */
function run(rs: RenderScale.RenderScale, seconds: number, frameMs: (scale: number) => number): number {
  for (let t = 0; t < seconds; ) {
    const ms = frameMs(rs.scale)
    RenderScale.update(rs, ms / 1000)
    t += ms / 1000
  }
  return rs.scale
}

const fixed = (ms: number) => (): number => ms
/** Fill-rate bound: frame time ∝ pixels (scale²). */
const gpuBound = (fullMs: number) => (scale: number): number => fullMs * scale * scale

describe('RenderScale', () => {
  test('60 fps keeps full scale', () => {
    expect(run(RenderScale.create(), 10, fixed(1000 / 60))).toBe(1)
  })

  test('the budget is 18 ms: 17.5 ms never probes, 18.5 ms does', () => {
    const under = RenderScale.create()
    run(under, 10, fixed(17.5))
    expect([under.scale, under.latched, under.probeSeconds]).toEqual([1, false, -1])
    const over = RenderScale.create()
    run(over, 10, fixed(18.5))
    expect(over.latched).toBe(true) // it tried 0.85, it did not help, it went back
    expect(over.scale).toBe(1)
  })

  test('a 30 Hz cap (Low Power Mode): one probe, undone, then latched at the starting scale', () => {
    const rs = RenderScale.create()
    expect(run(rs, 2.5, fixed(33.3))).toBe(0.85) // the probe
    expect(run(rs, 1.5, fixed(33.3))).toBe(1) // no improvement: undone
    expect(rs.latched).toBe(true)
    expect(run(rs, 30, fixed(33.3))).toBe(1)
  })

  test('genuinely GPU-bound: steps down while each step helps, then holds', () => {
    const rs = RenderScale.create()
    // 30 ms at full scale: 0.85 gives 21.7 ms (−28 %, still over), 0.75 gives 16.9 ms (in budget).
    expect(run(rs, 20, gpuBound(30))).toBe(0.75)
    expect(rs.latched).toBe(false)
    expect(run(rs, 20, gpuBound(30))).toBe(0.75)
  })

  test('paused: load hitches change nothing; the watch restarts on resuming', () => {
    const rs = RenderScale.create()
    RenderScale.setPaused(rs, true)
    expect(run(rs, 20, fixed(200))).toBe(1)
    expect(rs.overSeconds).toBe(0)
    RenderScale.setPaused(rs, false)
    expect(rs.averageMs).toBeCloseTo(1000 / 60)
    expect(run(rs, 1, fixed(1000 / 60))).toBe(1)
  })

  test('reset: back to full scale and governing again', () => {
    const rs = RenderScale.create()
    run(rs, 20, gpuBound(30))
    expect(rs.scale).toBe(0.75)
    RenderScale.reset(rs)
    expect([rs.scale, rs.step, rs.latched]).toEqual([1, 0, false])
    const capped = RenderScale.create()
    run(capped, 10, fixed(33.3))
    expect(capped.latched).toBe(true)
    RenderScale.reset(capped)
    expect(capped.latched).toBe(false)
  })

  test('short hitches and hidden-tab gaps do not count', () => {
    const rs = RenderScale.create()
    for (let i = 0; i < 20; i++) {
      RenderScale.update(rs, 5) // a hidden tab
      run(rs, 0.3, fixed(50)) // a short burst
      run(rs, 1, fixed(1000 / 60))
    }
    expect([rs.scale, rs.latched]).toEqual([1, false])
  })

  test('a pinned scale stays, through reset too', () => {
    const rs = RenderScale.create(0.75)
    expect(run(rs, 10, fixed(50))).toBe(0.75)
    RenderScale.reset(rs)
    expect(rs.scale).toBe(0.75)
  })
})
