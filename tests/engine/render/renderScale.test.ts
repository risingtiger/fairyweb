// src/engine/core/renderScale.ts (no Swift counterpart): steps down under sustained load, never up.
import { describe, expect, test } from 'bun:test'
import * as RenderScale from '../../../src/engine/core/renderScale'

function run(rs: RenderScale.RenderScale, seconds: number, frameMs: number): number {
  let scale = rs.scale
  for (let t = 0; t < seconds; t += frameMs / 1000) scale = RenderScale.update(rs, frameMs / 1000)
  return scale
}

describe('RenderScale', () => {
  test('60 fps keeps full scale', () => {
    expect(run(RenderScale.create(), 10, 1000 / 60)).toBe(1)
  })

  test('sustained 30 fps steps down one step per hold, to 0.6 and no further', () => {
    const rs = RenderScale.create()
    expect(run(rs, 1.5, 33.3)).toBe(1)
    expect(run(rs, 1.5, 33.3)).toBe(0.85)
    expect(run(rs, 2.5, 33.3)).toBe(0.75)
    expect(run(rs, 2.5, 33.3)).toBe(0.6)
    expect(run(rs, 10, 33.3)).toBe(0.6)
  })

  test('never steps back up; short hitches and hidden-tab gaps do not count', () => {
    const rs = RenderScale.create()
    run(rs, 3, 33.3)
    expect(rs.scale).toBe(0.85)
    expect(run(rs, 20, 1000 / 60)).toBe(0.85)
    const fresh = RenderScale.create()
    for (let i = 0; i < 20; i++) {
      RenderScale.update(fresh, 5) // a hidden tab
      run(fresh, 0.3, 50) // a short burst
      run(fresh, 1, 1000 / 60)
    }
    expect(fresh.scale).toBe(1)
  })

  test('a pinned scale stays', () => {
    const rs = RenderScale.create(0.75)
    expect(run(rs, 10, 50)).toBe(0.75)
  })
})
