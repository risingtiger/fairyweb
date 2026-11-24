// Port of FairyWingsTests/WorldTests.swift (testSprayCountsScaleAndCapacity,
// testParticlesIntegrateAndDie) and the particle half of AllocationTests.swift, plus four recipes
// sprayed, emitted, updated and drawn by the Swift ParticlePool (golden.json): every quad it
// submits at six moments, and the pool's random state at the end.
import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { closed } from '../../../src/engine/core/closedRange'
import * as Rng from '../../../src/engine/core/rng'
import * as ParticlePool from '../../../src/engine/fx/particlePool'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Blend, Shape } from '../../../src/engine/render/shape'
import { near } from '../core/near'
import golden from './golden.json'

/** Records every `Quads.shape` call as the Swift harness does: the colour's alpha already × the alpha argument. */
function recordShapes(): { calls: number[][]; restore: () => void } {
  const calls: number[][] = []
  const spy = spyOn(Quads, 'shape').mockImplementation(
    (r, shape, x, y, w, h, color, alpha = 1, blend = Blend.alpha, param = 0, rotation = 0) => {
      r.quadCount += 1
      calls.push([shape, x, y, w, h, color.r, color.g, color.b, color.a * alpha, blend, param, rotation])
    },
  )
  return { calls, restore: () => spy.mockRestore() }
}

/**
 * Positions, velocities, sizes, colours and angles stay doubles (PORTING §5) while Swift's are
 * Floats integrated over 250 steps: measured worst differences (× max(1, |value|)) are x 1.7e-5,
 * y 2.6e-5, rotation 1.4e-6, sizes 2.4e-7, fade 1.1e-7, colours 3e-8. 1e-4 leaves a 4× margin.
 */
const TOLERANCE = 1e-4

function expectSameQuad(a: number[], e: number[], what: string): void {
  expect([a[0], a[9]]).toEqual([e[0], e[9]]) // shape, blend
  for (let k = 1; k < 12; k++) {
    if (k !== 9) near(a[k], e[k], TOLERANCE, `${what} field ${k}`)
  }
}

let restore: (() => void) | null = null
afterEach(() => {
  restore?.()
  restore = null
})

describe('WorldTests', () => {
  test('spray counts, scale and capacity', () => {
    const pool = ParticlePool.create(50)
    const s = ParticlePool.makeSpray()
    s.count = 20
    ParticlePool.spray(pool, 0, 0, s)
    expect(pool.count).toBe(20)
    ParticlePool.spray(pool, 0, 0, s, 0.5)
    expect(pool.count).toBe(30)
    ParticlePool.spray(pool, 0, 0, s, 5)
    expect(pool.count).toBe(50) // extra particles are dropped
  })

  test('particles integrate and die', () => {
    const pool = ParticlePool.create(10)
    const p = ParticlePool.makeParticle(0, 0)
    p.vx = 100
    p.gravity = 100
    p.drag = 0
    p.life = 0.5
    ParticlePool.emit(pool, p)
    const q = ParticlePool.makeParticle(0, 0)
    q.life = 2
    ParticlePool.emit(pool, q)
    for (let i = 0; i < 30; i++) ParticlePool.update(pool, 1 / 120)
    expect(pool.count).toBe(2)
    for (let i = 0; i < 40; i++) ParticlePool.update(pool, 1 / 120)
    expect(pool.count).toBe(1) // the short-lived one is swap-removed
    expect(pool.life[0]).toBe(2)
  })
})

describe('ParticlePool against the Swift engine', () => {
  const magic = [Color.rgb(255, 120, 220), Color.rgb(160, 110, 255), Color.rgb(120, 220, 255)]
  const shine = [Color.rgb(255, 250, 230), Color.rgba(255, 255, 255, 0.8)]
  const dust = [Color.rgba(210, 190, 160, 0.7), Color.rgba(180, 160, 140, 0.6)]
  const override = [Color.rgb(0, 255, 0)]

  test('sprays, a ring, a glow, emitted particles and lives on step boundaries, drawn over 250 steps', () => {
    const rec = recordShapes()
    restore = rec.restore
    const pool = ParticlePool.create(300)
    const r = Quads.create()
    const sparkles = ParticlePool.makeSpray({
      count: 20, shape: Shape.sparkle, spread: 0.2, even: true, speed: closed(175, 500), life: closed(0.4, 0.8),
      size: closed(46, 78), end: closed(14, 14), drag: 3.5, gravity: 120, spin: 6, colors: magic, shine, shineChance: 0.33,
    })
    const puff = ParticlePool.makeSpray({
      count: 7, shape: Shape.disc, direction: -0.5, spread: 0.4, mirror: true, speed: closed(70, 180),
      jitter: { x: 40, y: 5 }, life: closed(0.35, 0.6), size: closed(24, 40), end: closed(60, 95), drag: 4, colors: dust,
    })
    const swing = ParticlePool.makeSpray({
      count: 12, shape: Shape.glow, param: 1, direction: -0.15, spread: 0.75, speed: closed(500, 1100),
      jitter: { x: 0, y: 30 }, life: closed(0.2, 0.34), size: closed(24, 24), end: closed(8, 8), drag: 5, stretch: 0.035,
      colors: magic, shine, shineChance: 0.33, blend: Blend.additive,
    })
    const hearts = ParticlePool.makeSpray({
      count: 7, shape: Shape.heart, direction: -Math.PI / 2, spread: 0.6, speed: closed(300, 560), rise: -50,
      jitter: { x: 50, y: 30 }, life: closed(1.1, 1.6), size: closed(30, 44), end: closed(54, 70), drag: 1.8, gravity: -40,
      spin: 0.6, tilt: 0.35, fadeIn: 0.1, fadeOut: 0.35, colors: [],
    })
    const counts: number[] = []
    ParticlePool.spray(pool, 10, -20, sparkles)
    counts.push(pool.count)
    ParticlePool.spray(pool, 0, 0, puff, 2.5, -1)
    counts.push(pool.count)
    ParticlePool.spray(pool, 5, 5, swing, 0.5, 1, override)
    counts.push(pool.count)
    ParticlePool.spray(pool, -30, 40, hearts, 1.2, -1)
    counts.push(pool.count)
    // count × scale on a rounding edge, as on iOS: 15 × 2.1 is 31.5 in doubles but 31.499998 in
    // Float (31 particles); 25 × 0.58 is 14.499999999999998 in doubles but 14.5 in Float (15).
    const fifteen = ParticlePool.makeSpray({ count: 15 })
    ParticlePool.spray(pool, 0, 0, fifteen, 2.1)
    counts.push(pool.count)
    const twentyFive = ParticlePool.makeSpray({ count: 25 })
    ParticlePool.spray(pool, 0, 0, twentyFive, 0.58)
    counts.push(pool.count)
    ParticlePool.spray(pool, 0, 0, fifteen, 0)
    counts.push(pool.count)
    ParticlePool.ring(pool, 1, 2, 10, 80, 0.6, Color.rgb(255, 200, 0), 0.12)
    ParticlePool.glow(pool, 3, 4, 50, 10, 0.3, Color.rgba(255, 255, 255, 0.5))
    const p = ParticlePool.makeParticle(7, 8)
    p.vx = 30
    p.vy = -60
    p.life = 2
    p.gravity = 50
    p.drag = 0.5
    p.spin = 2
    p.stretch = 0.02
    p.shape = Shape.star
    p.param = 0.4
    p.color = Color.rgba(10, 20, 30, 0.9)
    p.blend = Blend.additive
    p.fadeIn = 0
    p.fadeOut = 0
    ParticlePool.emit(pool, p)
    counts.push(pool.count)
    // Lives on step boundaries, where 32-bit and 64-bit ages die on different steps.
    const boundary = ParticlePool.makeSpray({
      count: 12, shape: Shape.disc, speed: closed(20, 40), life: closed(0.25, 0.25), size: closed(10, 10), end: closed(10, 10),
    })
    ParticlePool.spray(pool, 50, 50, boundary)
    counts.push(pool.count)
    ;[0.1, 0.2, 0.25, 0.3, 0.5, 1, 1.5, 2].forEach((life, k) => {
      const q = ParticlePool.makeParticle(k * 10, -40)
      q.life = life
      q.vx = 5
      q.shape = Shape.box
      ParticlePool.emit(pool, q)
    })
    counts.push(pool.count)
    expect(counts).toEqual(golden.particles.counts)

    // Every particle dies on Swift's step (the count after each of 250 steps), so the swap-remove
    // order and with it every quad's place in the draw order is Swift's from first to last.
    // The numbers themselves differ only by Float vs double rounding: see TOLERANCE.
    const snapshots = golden.particles.snapshots
    const stepCounts: number[] = []
    let next = 0
    const check = (step: number): void => {
      const g = snapshots[next++]
      expect(g.step).toBe(step)
      expect(pool.count).toBe(g.count)
      rec.calls.length = 0
      ParticlePool.draw(pool, r)
      expect(rec.calls.length).toBe(g.calls.length)
      rec.calls.forEach((call, i) => expectSameQuad(call, g.calls[i], `step ${step} quad ${i}`))
    }
    check(0)
    for (let s = 1; s <= 250; s++) {
      ParticlePool.update(pool, 1 / 120)
      stepCounts.push(pool.count)
      if (s === 1 || s === 5 || s % 10 === 0) check(s)
    }
    expect(stepCounts).toEqual(golden.particles.stepCounts)
    expect(next).toBe(snapshots.length)
    expect(pool.rng.state).toBe(golden.particles.rngState)
  })

  test("each life is the Float Swift's rng.range draws (the limit the 32-bit age is compared with)", () => {
    const pool = ParticlePool.create(64, 99)
    ParticlePool.spray(pool, 0, 0, ParticlePool.makeSpray({ count: 40, life: closed(0.35, 0.6) }))
    expect(Array.from(pool.life.subarray(0, 40))).toEqual(golden.particles.lives.map(Math.fround))
  })

  test('draw sends every alpha particle before any additive one', () => {
    const rec = recordShapes()
    restore = rec.restore
    const pool = ParticlePool.create(20)
    const s = ParticlePool.makeSpray({ count: 10, shine: [Color.WHITE], shineChance: 0.5 })
    ParticlePool.spray(pool, 0, 0, s)
    ParticlePool.draw(pool, Quads.create())
    const blends = rec.calls.map((c) => c[9])
    expect(blends).toContain(Blend.alpha)
    expect(blends).toContain(Blend.additive)
    expect(blends).toEqual([...blends].sort())
  })
})

describe('recipes and particles', () => {
  test('makeSpray has the Swift defaults and copies what it is given', () => {
    const s = ParticlePool.makeSpray()
    expect(s).toEqual({
      count: 10, shape: Shape.sparkle, param: 0, direction: 0, spread: Math.PI, even: false, mirror: false,
      speed: closed(100, 200), rise: 0, jitter: { x: 0, y: 0 }, life: closed(0.5, 1), size: closed(30, 40),
      end: closed(10, 10), drag: 0, gravity: 0, spin: 0, tilt: 0, stretch: 0, fadeIn: 0.04, fadeOut: 0.4,
      colors: [Color.WHITE], shine: [], shineChance: 0, blend: Blend.alpha,
    })
    const palette = [Color.BLACK]
    const jitter = { x: 3, y: 4 }
    const t = ParticlePool.makeSpray({ colors: palette, jitter })
    palette.push(Color.WHITE)
    jitter.x = 99
    expect(t.colors).toEqual([Color.BLACK])
    expect(t.jitter).toEqual({ x: 3, y: 4 })
    expect(ParticlePool.makeSpray().colors).not.toBe(ParticlePool.makeSpray().colors)
  })

  test('makeParticle and resetParticle give Particle(x:y:)', () => {
    const p = ParticlePool.makeParticle(3, 4)
    expect(p).toEqual({
      x: 3, y: 4, vx: 0, vy: 0, life: 1, size0: 20, size1: 5, fadeIn: 0.04, fadeOut: 0.4, gravity: 0, drag: 0,
      rotation: 0, spin: 0, stretch: 0, shape: Shape.sparkle, param: 0, color: Color.WHITE, blend: Blend.alpha,
    })
    p.vx = 9
    p.shape = Shape.star
    expect(ParticlePool.resetParticle(p, 1, 2)).toEqual(ParticlePool.makeParticle(1, 2))
  })

  test('emit copies the colour and clamps life and fadeOut; clear empties', () => {
    const pool = ParticlePool.create(2)
    const scratch = Color.rgba(255, 0, 0, 0.5)
    const p = ParticlePool.makeParticle(0, 0)
    p.color = scratch
    p.life = 0
    p.fadeOut = 0
    ParticlePool.emit(pool, p)
    Color.set(scratch, 0, 0, 1, 1)
    expect([pool.red[0], pool.green[0], pool.blue[0], pool.alpha[0]]).toEqual([1, 0, 0, 0.5])
    expect(pool.life[0]).toBe(Math.fround(0.0001))
    expect(pool.fadeOut[0]).toBe(0.001)
    ParticlePool.emit(pool, p)
    ParticlePool.emit(pool, p)
    expect(pool.count).toBe(2)
    ParticlePool.clear(pool)
    expect(pool.count).toBe(0)
  })

  test('ring and glow defaults', () => {
    const pool = ParticlePool.create(4)
    ParticlePool.ring(pool, 0, 0, 1, 2, 3, Color.WHITE)
    ParticlePool.glow(pool, 0, 0, 1, 2, 3, Color.WHITE)
    expect([pool.shape[0], pool.param[0], pool.blend[0], pool.fadeIn[0], pool.fadeOut[0]]).toEqual([Shape.ring, 0.1, Blend.alpha, 0.04, 0.4])
    expect([pool.shape[1], pool.param[1], pool.blend[1]]).toEqual([Shape.glow, 0.5, Blend.additive])
  })

  test('an empty palette and no shine give white; facing −1 mirrors the angle', () => {
    const pool = ParticlePool.create(4)
    const s = ParticlePool.makeSpray({ count: 1, spread: 0, direction: 0.3, speed: closed(100, 100), colors: [] })
    ParticlePool.spray(pool, 0, 0, s, 1, -1)
    expect([pool.red[0], pool.green[0], pool.blue[0], pool.alpha[0]]).toEqual([1, 1, 1, 1])
    near(pool.vx[0], Math.cos(Math.PI - 0.3) * 100, 1e-12)
    near(pool.vy[0], Math.sin(Math.PI - 0.3) * 100, 1e-12)
  })
})

describe('AllocationTests (what can be checked here)', () => {
  // Swift counts heap blocks around a frame. JavaScript cannot see allocations from inside a test,
  // so this checks the storage is never replaced or grown; tests/engine/core/bench.ts measures the heap.
  test('spray, update and draw keep the pool arrays and stay within capacity', () => {
    const pool = ParticlePool.create(2000)
    const s = ParticlePool.makeSpray({ count: 40, colors: [Color.WHITE, Color.rgb(255, 0, 0)], shine: [Color.WHITE], shineChance: 0.3 })
    const arrays = [pool.x, pool.y, pool.vx, pool.vy, pool.age, pool.life, pool.shape, pool.red, pool.blend]
    const r = Quads.create()
    for (let frame = 0; frame < 600; frame++) {
      ParticlePool.spray(pool, 0, 0, s)
      ParticlePool.update(pool, 1 / 120)
      Quads.beginFrame(r)
      ParticlePool.draw(pool, r)
      expect(pool.count).toBeLessThanOrEqual(pool.capacity)
      expect(r.quadCount).toBe(pool.count)
    }
    expect([pool.x, pool.y, pool.vx, pool.vy, pool.age, pool.life, pool.shape, pool.red, pool.blend]).toEqual(arrays)
    arrays.forEach((a, i) => expect(a).toBe([pool.x, pool.y, pool.vx, pool.vy, pool.age, pool.life, pool.shape, pool.red, pool.blend][i]))
    for (const a of arrays) expect(a.length).toBe(2000)
    expect(Rng.next(pool.rng)).toBeGreaterThanOrEqual(0)
  })
})
