// Port of FairyWingsTests/CoreTests.swift (MARK: Game loop), plus a frame-time script run through
// the Swift GameLoop (golden.json): steps, alpha after every step, now, frame time.
import { describe, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import golden from './golden.json'
import { near } from './near'

describe('CoreTests', () => {
  test('loop runs one step on the first frame then follows real time', () => {
    const loop = GameLoop.create()
    expect(GameLoop.beginFrame(loop, 100)).toBe(1)
    GameLoop.endStep(loop)
    expect(Math.abs(loop.now - 100)).toBeLessThanOrEqual(1e-9)
    // A 60 Hz frame runs two steps.
    const steps = GameLoop.beginFrame(loop, 100 + 1.0 / 60)
    expect(steps).toBe(2)
    for (let i = 0; i < steps; i++) GameLoop.endStep(loop)
    expect(Math.abs(loop.now - (100 + 2.0 / 120))).toBeLessThanOrEqual(1e-9)
    expect(loop.alpha >= 0 && loop.alpha <= 1).toBe(true)
  })

  test('loop caps catch-up steps', () => {
    const loop = GameLoop.create()
    GameLoop.beginFrame(loop, 0)
    GameLoop.endStep(loop)
    expect(GameLoop.beginFrame(loop, 1)).toBe(GameLoop.Tuning.maxStepsPerFrame)
  })

  test('loop alpha is the leftover fraction', () => {
    const loop = GameLoop.create()
    GameLoop.beginFrame(loop, 0)
    GameLoop.endStep(loop)
    const steps = GameLoop.beginFrame(loop, 1.5 / 120)
    expect(steps).toBe(1)
    GameLoop.endStep(loop)
    near(loop.alpha, 0.5, 0.01)
  })
})

describe('GameLoop against the Swift engine', () => {
  test('tunables', () => {
    expect(GameLoop.Tuning.dt).toBe(1 / 120)
    expect(GameLoop.dt).toBe(1 / 120)
    expect(GameLoop.Tuning.maxStepsPerFrame).toBe(6)
    expect(GameLoop.Tuning.maxFrameTime).toBe(0.25)
  })

  test('a frame-time script: stalls, repeats, time going backwards, a reset', () => {
    const loop = GameLoop.create()
    for (const f of golden.gameLoop) {
      if ('reset' in f) {
        GameLoop.reset(loop)
        continue
      }
      const steps = GameLoop.beginFrame(loop, f.time)
      expect(steps).toBe(f.steps)
      expect(loop.stepsRequested).toBe(f.stepsRequested)
      near(loop.alpha, f.alphaBegin, 1e-6, `alpha at ${f.time}`)
      for (let i = 0; i < steps; i++) {
        GameLoop.endStep(loop)
        near(loop.alpha, f.alphas[i], 1e-6, `alpha after step ${i} at ${f.time}`)
      }
      expect(loop.now).toBe(f.now)
      expect(loop.frameTime).toBe(f.frameTime)
      expect(loop.frameStart).toBe(f.frameStart)
      expect(loop.stepCount).toBe(f.stepCount)
      expect(loop.stepsThisFrame).toBe(f.stepsThisFrame)
    }
  })
})
