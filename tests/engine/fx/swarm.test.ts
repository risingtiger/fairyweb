// Port of FairyWingsTests/WorldTests.swift (testSwarmSettlesIntoItsFormation) and the swarm half of
// AllocationTests.swift, plus a 360-step run of the Swift Swarm (golden.json) on the letter B with
// a moving anchor, form ramping up, tilt, turbulence and a dissolve, then re-formed and snapped.
import { describe, expect, test } from 'bun:test'
import type { Vec2 } from '../../../src/engine/core/math'
import * as Rng from '../../../src/engine/core/rng'
import * as Swarm from '../../../src/engine/fx/swarm'
import * as StrokeFont from '../../../src/engine/text/strokeFont'
import { near, nearAbs } from '../core/near'
import golden from './golden.json'

describe('WorldTests', () => {
  test('swarm settles into its formation', () => {
    const swarm = Swarm.create(8)
    Swarm.setFormation(swarm, [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }])
    swarm.anchor.x = 100
    swarm.anchor.y = 100
    swarm.scale = 50
    swarm.form = 1
    const rng = Rng.create(1)
    Swarm.scatter(swarm, 100, 100, 30, 50, rng)
    let t = 0
    for (let i = 0; i < 600; i++) {
      t += 1 / 120
      Swarm.update(swarm, 1 / 120, t)
    }
    expect(swarm.count).toBe(3)
    expect(Math.abs(swarm.position[0].x - 50)).toBeLessThanOrEqual(1)
    expect(Math.abs(swarm.position[1].x - 150)).toBeLessThanOrEqual(1)
    expect(Math.abs(swarm.position[2].y - 150)).toBeLessThanOrEqual(1)
    Swarm.dissolve(swarm, 1, 50)
    expect(swarm.form).toBe(0)
    expect(swarm.turbulence).toBe(700)
  })
})

describe('Swarm against the Swift engine', () => {
  test('per-particle seeds', () => {
    const swarm = Swarm.create(64)
    golden.swarm.seeds.forEach((s, i) => near(swarm.seed[i], s, 1e-6, `seed ${i}`))
  })

  test('the letter B over 360 steps, re-formed and snapped', () => {
    const swarm = Swarm.create(64)
    Swarm.setFormation(swarm, StrokeFont.points(StrokeFont.shared, 'B', 0.07).map((p) => p.position))
    swarm.anchor.x = 100
    swarm.anchor.y = 200
    swarm.scale = 80
    swarm.flex = 0.6
    swarm.jitter = 3
    swarm.trail = 0.3
    swarm.form = 0.4
    Swarm.scatter(swarm, 0, 0, 60, 40, Rng.create(7))
    const frames = golden.swarm.frames
    let next = 0
    const at: Vec2 = { x: 0, y: 0 }
    // Swift runs this in 32-bit floats for hundreds of steps through springs and a flow field, so
    // its rounding noise accumulates: measured, positions stay within 0.006 world units of these
    // doubles and velocities within 0.016 units/s (a wrong formula would be off by whole units).
    const record = (step: number): void => {
      const g = frames[next++]
      expect(g.step).toBe(step)
      expect(swarm.count).toBe(g.count)
      near(swarm.form, g.form, 1e-5, `form at ${step}`)
      near(swarm.cloudRadius, g.cloudRadius, 1e-5, `cloud at ${step}`)
      expect(swarm.turbulence).toBe(g.turbulence)
      for (let i = 0; i < swarm.count; i++) {
        Swarm.position(swarm, i, 0.25, at)
        nearAbs(at.x, g.positions[i][0], 0.01, `x of ${i} at ${step}`)
        nearAbs(at.y, g.positions[i][1], 0.01, `y of ${i} at ${step}`)
        nearAbs(swarm.velocity[i].x, g.velocities[i][0], 0.03, `vx of ${i} at ${step}`)
        nearAbs(swarm.velocity[i].y, g.velocities[i][1], 0.03, `vy of ${i} at ${step}`)
      }
    }
    record(0)
    let t = 0
    for (let step = 1; step <= 360; step++) {
      const dt = 1 / 120
      t += dt
      swarm.anchor.x = 100 + 300 * Math.sin(t * 1.3)
      swarm.anchor.y = 200 + 50 * Math.cos(t * 0.7)
      if (step > 120) swarm.form = Math.min(1, swarm.form + 0.5 * dt)
      if (step === 200) swarm.tilt = 0.3
      swarm.turbulence = step >= 250 && step < 300 ? 150 : 0
      if (step >= 300) Swarm.dissolve(swarm, dt, 80)
      Swarm.update(swarm, dt, t)
      if ([1, 2, 60, 120, 200, 250, 299, 360].includes(step)) record(step)
    }
    Swarm.setFormation(swarm, [{ x: 0, y: 0 }, { x: 1, y: 1 }])
    record(1000)
    swarm.anchor.x = -50
    swarm.anchor.y = 25
    Swarm.setFormation(swarm, Array.from({ length: 70 }, (_, k) => ({ x: k * 0.1, y: -k * 0.05 })))
    record(1001)
    Swarm.snap(swarm)
    record(1002)
    Swarm.update(swarm, 1 / 120, t + 1 / 120)
    record(1003)
    expect(next).toBe(frames.length)
  })

  test('setFormation copies the points', () => {
    const swarm = Swarm.create(4)
    const pts = [{ x: 1, y: 2 }]
    Swarm.setFormation(swarm, pts)
    pts[0].x = 9
    expect(swarm.slots[0]).toEqual({ x: 1, y: 2 })
    expect(swarm.slots[0]).not.toBe(pts[0])
  })
})

describe('AllocationTests (what can be checked here)', () => {
  // Swift counts heap blocks; here the storage must keep its identity and size across updates
  // (tests/engine/core/bench.ts measures the heap).
  test('update and position keep every record and array', () => {
    const swarm = Swarm.create(64)
    Swarm.setFormation(swarm, StrokeFont.points(StrokeFont.shared, 'B', 0.07).map((p) => p.position))
    const before = [swarm.position, swarm.previous, swarm.velocity, swarm.slots, swarm.seed, swarm.anchor]
    const records = swarm.position.slice()
    const out: Vec2 = { x: 0, y: 0 }
    for (let frame = 1; frame <= 600; frame++) {
      swarm.anchor.x = frame
      Swarm.update(swarm, 1 / 120, frame / 120)
      for (let i = 0; i < swarm.count; i++) expect(Swarm.position(swarm, i, 0.5, out)).toBe(out)
    }
    expect([swarm.position, swarm.previous, swarm.velocity, swarm.slots, swarm.seed, swarm.anchor]).toEqual(before)
    records.forEach((r, i) => expect(swarm.position[i]).toBe(r))
    expect(swarm.position.length).toBe(64)
  })
})
