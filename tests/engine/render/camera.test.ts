// The camera maths of FairyWings/Engine/Render/Camera.swift (spec 2.4), checked step by step.
import { describe, expect, test } from 'bun:test'
import * as Damped from '../../../src/engine/core/damped'
import * as Camera from '../../../src/engine/render/camera'
import * as FixedCamera from '../../../src/engine/render/fixedCamera'

const DT = 1 / 120

function target(x: number, y: number, more: Partial<Camera.CameraTarget> = {}): Camera.CameraTarget {
  return { x, y, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null, ...more }
}

function view(): Camera.CameraView {
  return { x: 0, y: 0, width: 0, height: 0 }
}

describe('Camera', () => {
  test('starts at rest and resets with no lead', () => {
    const c = Camera.create()
    expect(c.x.value).toBe(0)
    expect(c.y.value).toBe(Camera.Tuning.restY)
    c.lead.value = 50
    Camera.reset(c, 300, -400)
    expect([c.x.value, c.y.value, c.lead.value, c.prevX, c.prevY]).toEqual([300, -400, 0, 300, -400])
  })

  test('one step follows the damped maths exactly', () => {
    const c = Camera.create()
    const t = target(100, 0, { vx: 200 })
    Camera.update(c, DT, t)
    const lead = Damped.create(0)
    const x = Damped.create(0)
    const y = Damped.create(Camera.Tuning.restY)
    Damped.follow(lead, 150 + 200 * 0.22, 0.7, DT)
    Damped.follow(x, 100 + lead.value, 0.16, DT)
    Damped.follow(y, Camera.Tuning.restY, 0.22, DT)
    expect(c.lead.value).toBeCloseTo(lead.value, 12)
    expect(c.x.value).toBeCloseTo(x.value, 12)
    expect(c.y.value).toBeCloseTo(y.value, 12)
  })

  test('the lead is capped at ±320 and held while frozen', () => {
    const c = Camera.create()
    for (let i = 0; i < 2400; i++) Camera.update(c, DT, target(0, 0, { vx: 5000 }))
    expect(c.lead.value).toBeCloseTo(320, 3)
    const held = c.lead.value
    for (let i = 0; i < 120; i++) Camera.update(c, DT, target(0, 0, { vx: -5000, facing: -1, frozen: true }))
    expect(c.lead.value).toBe(held)
  })

  test('small hops are followed by a third, real height fully, a gap only 150 deep', () => {
    const settle = (t: Camera.CameraTarget): number => {
      const c = Camera.create(0)
      for (let i = 0; i < 2400; i++) Camera.update(c, DT, t)
      return c.y.value
    }
    expect(settle(target(0, -100))).toBeCloseTo(-335 - 100 * 0.32, 3)
    expect(settle(target(0, -1200, { flying: true }))).toBeCloseTo(-1200 + 60, 3)
    // Feet deep in a gap count as 150 below ground; the hard limit then holds the centre at 150 − 420.
    expect(settle(target(0, 900))).toBeCloseTo(150 - 420, 3)
    expect(settle(target(0, -100, { ceremonyY: -450 }))).toBeCloseTo(-450, 3)
    expect(settle(target(0, -100, { ceremonyY: -600 }))).toBeCloseTo(-100 - 420, 3) // the hard limit wins
    expect(settle(target(0, -5000))).toBeCloseTo(-5000 + 130, 3) // the hard limit beats the top limit
    const capped = Camera.create(0, Camera.Tuning.restY, -2000)
    for (let i = 0; i < 2400; i++) Camera.update(capped, DT, target(0, -2100))
    expect(capped.y.value).toBeCloseTo(-2000, 3)
  })

  test('clampY holds the centre within [feet − 420, feet + 130] and kills outward velocity', () => {
    const c = Camera.create(0, -1000)
    c.y.velocity = -50
    Camera.clampY(c, 0)
    expect(c.y.value).toBe(-420)
    expect(c.y.velocity).toBe(0)
    c.y.value = 500
    c.y.velocity = -10
    Camera.clampY(c, 0)
    expect(c.y.value).toBe(130)
    expect(c.y.velocity).toBe(-10) // inward velocity is kept
  })

  test('frame interpolates between the last two steps; 1080 tall, aspect wide', () => {
    const c = Camera.create()
    Camera.update(c, DT, target(500, 0, { vx: 300 }))
    const out = Camera.frame(c, 0.25, 4 / 3, view())
    expect(out.x).toBeCloseTo(c.prevX + (c.x.value - c.prevX) * 0.25, 12)
    expect(out.y).toBeCloseTo(c.prevY + (c.y.value - c.prevY) * 0.25, 12)
    expect([out.width, out.height]).toEqual([1440, 1080])
    expect([Camera.left(out), Camera.right(out)].map((v) => v - out.x)).toEqual([-720, 720])
    expect([Camera.top(out), Camera.bottom(out)].map((v) => v - out.y)).toEqual([-540, 540])
  })

  test('both cameras as LevelCamera', () => {
    const level = Camera.levelCamera(Camera.create())
    level.reset(10, 20)
    expect(level.centre({ x: 0, y: 0 })).toEqual({ x: 10, y: 20 })
    const fixed = FixedCamera.levelCamera(FixedCamera.create(5, 6))
    fixed.update(DT, target(999, 999))
    expect(fixed.frame(0.5, 2, view())).toEqual({ x: 5, y: 6, width: 2160, height: 1080 })
  })
})
