// Port of FairyWingsTests/CoreTests.swift (MARK: Math, minus the Rng cases: rng.test.ts), plus
// golden values from the Swift engine (tests/engine/core/golden.json, made by swift-golden/).
import { describe, expect, test } from 'bun:test'
import * as Damped from '../../../src/engine/core/damped'
import { approach, clamp, f32, f32Add, f32Sub, fract, hslToRGB, lerp, sat, smooth, smoothstep, TAU } from '../../../src/engine/core/math'
import * as Span from '../../../src/engine/core/span'
import * as Spring from '../../../src/engine/core/spring'
import golden from './golden.json'
import { near, nearAll } from './near'

describe('CoreTests', () => {
  test('helpers', () => {
    expect(clamp(5, 0, 1)).toBe(1)
    expect(lerp(2, 4, 0.25)).toBe(2.5)
    near(smoothstep(0, 1, 0.5), 0.5, 1e-6)
    near(smooth(0.5), 0.5, 1e-6)
    expect(approach(0, 10, 3)).toBe(3)
    expect(approach(9, 10, 3)).toBe(10)
    expect(approach(0, -10, 3)).toBe(-3)
    near(fract(-0.25), 0.75, 1e-6)
    const c = hslToRGB(0, 1, 0.5, { r: 0, g: 0, b: 0 })
    near(c.r, 1, 1e-6)
    near(c.g, 0, 1e-6)
  })

  test('damped never overshoots', () => {
    const d = Damped.create(0)
    let maxV = 0
    for (let i = 0; i < 240; i++) {
      Damped.follow(d, 100, 0.16, 1 / 120)
      maxV = Math.max(maxV, d.value)
    }
    expect(maxV).toBeLessThanOrEqual(100.0001)
    near(d.value, 100, 0.5 / 100)
  })

  test('spring settles on target', () => {
    const s = Spring.create(160, 9)
    Spring.kick(s, 9)
    for (let i = 0; i < 1200; i++) Spring.update(s, 1 / 120)
    near(s.value, 0, 0.001)
    s.target = 2
    for (let i = 0; i < 1200; i++) Spring.update(s, 1 / 120)
    near(s.value, 2, 0.001 / 2)
  })
})

describe('math against the Swift engine', () => {
  test('hslToRGB over hue, saturation and lightness', () => {
    const out = { r: 0, g: 0, b: 0 }
    for (const [h, s, l, r, g, b] of golden.math.hsl) {
      hslToRGB(h, s, l, out)
      nearAll([out.r, out.g, out.b], [r, g, b], 1e-6, `hsl(${h}, ${s}, ${l})`)
    }
  })

  test('fract, smoothstep, approach', () => {
    nearAll([fract(-0.25), fract(3.75), fract(-3)], golden.math.fract, 1e-7)
    nearAll([smoothstep(2, 4, 2.5), smoothstep(2, 4, 1), smoothstep(2, 4, 5)], golden.math.smoothstep, 1e-7)
    nearAll([approach(0, 10, 3), approach(9, 10, 3), approach(0, -10, 3), approach(-9, -10, 3)], golden.math.approach, 0)
    expect(sat(-1)).toBe(0)
    expect(sat(2)).toBe(1)
    near(TAU, 2 * Math.PI, 0)
  })

  test('Damped.follow step by step', () => {
    const d = Damped.create(3)
    golden.math.damped.forEach(([value, velocity], i) => {
      expect(Damped.follow(d, i < 30 ? 100 : -20, 0.16, 1 / 120)).toBe(d.value)
      near(d.value, value, 1e-4, `value ${i}`)
      near(d.velocity, velocity, 1e-4, `velocity ${i}`)
    })
    Damped.reset(d, 7)
    expect(d.value).toBe(7)
    expect(d.velocity).toBe(0)
  })

  test('Spring.update step by step', () => {
    const s = Spring.create(160, 9, 1, 0)
    Spring.kick(s, 9)
    golden.math.spring.forEach(([value, velocity], i) => {
      Spring.update(s, 1 / 120)
      near(s.value, value, 1e-5, `value ${i}`)
      near(s.velocity, velocity, 1e-5, `velocity ${i}`)
    })
  })
})

describe('Span', () => {
  test('width, middle and strict containment', () => {
    const s = Span.create(100, 300)
    expect(Span.width(s)).toBe(200)
    expect(Span.middle(s)).toBe(200)
    expect(Span.containsStrictly(s, 200)).toBe(true)
    expect(Span.containsStrictly(s, 100)).toBe(false)
    expect(Span.containsStrictly(s, 300)).toBe(false)
  })
})

describe('timers count in 32 bits (PORTING §5)', () => {
  /** Steps of 1/120 s until a timer counted up from 0 reaches `limit`, in 32 bits or in doubles. */
  function stepsUp(limit: number, in32: boolean): number {
    let t = 0
    let n = 0
    while (!(t >= (in32 ? f32(limit) : limit))) {
      t = in32 ? f32Add(t, 1 / 120) : t + 1 / 120
      n++
    }
    return n
  }

  /** Steps until a countdown from `start` is no longer above 0. */
  function stepsDown(start: number, in32: boolean): number {
    let t = in32 ? f32(start) : start
    let n = 0
    while (t > 0) {
      t = in32 ? f32Sub(t, 1 / 120) : t - 1 / 120
      n++
    }
    return n
  }

  test('3 s of flight is 360 steps in Float, 361 in doubles', () => {
    expect(stepsUp(3, true)).toBe(360)
    expect(stepsUp(3, false)).toBe(361)
    expect(stepsDown(3, true)).toBe(360)
    expect(stepsDown(3, false)).toBe(361)
  })

  test('a 0.2 s cheer is 24 steps in Float, 25 in doubles', () => {
    expect(stepsUp(0.2, true)).toBe(24)
    expect(stepsUp(0.2, false)).toBe(25)
    expect(stepsDown(0.2, true)).toBe(24)
    expect(stepsDown(0.2, false)).toBe(25)
  })

  test('f32Add and f32Sub round dt and the result as Swift Float arithmetic does', () => {
    const dt = Math.fround(1 / 120)
    expect(f32Add(0, 1 / 120)).toBe(dt)
    expect(f32Add(1, 1 / 120)).toBe(Math.fround(1 + dt))
    expect(f32Sub(1, 1 / 120)).toBe(Math.fround(1 - dt))
    let t = 0
    for (let i = 0; i < 120; i++) t = f32Add(t, 1 / 120)
    expect(t).toBe(Math.fround(t)) // stays a 32-bit value
    expect(t).not.toBe(1) // Float accumulation drifts from exact time: 0.99999940 after 120 steps
    expect(t).toBe(0.9999994039535522)
    expect(f32(0.2)).toBe(Math.fround(0.2))
    expect(f32).toBe(Math.fround)
  })
})
