// The frame driver (FairyWings/Engine/Core/FrameDriver.swift has no XCTest of its own: on iOS it is
// exercised by running the app). These pin the per-frame order, the step count and clocks handed to
// the scene, the stats arithmetic, the start/stop wiring and the hidden-tab reset, with a fake host.
import { describe, expect, spyOn, test } from 'bun:test'
import * as FrameDriver from '../../../src/engine/core/frameDriver'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as PresentClock from '../../../src/engine/core/presentClock'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'

type FakeHost = FrameDriver.Host & {
  clock: number
  pending: Map<number, () => void>
  listeners: (() => void)[]
  hidden: boolean
  runPending: () => void
}

function fakeHost(): FakeHost {
  let nextHandle = 1
  const host: FakeHost = {
    clock: 0,
    pending: new Map(),
    listeners: [],
    hidden: false,
    now: () => host.clock,
    requestFrame: (callback) => {
      const h = nextHandle++
      host.pending.set(h, callback)
      return h
    },
    cancelFrame: (handle) => {
      host.pending.delete(handle)
    },
    visibility: {
      get visibilityState(): DocumentVisibilityState {
        return host.hidden ? 'hidden' : 'visible'
      },
      addEventListener: (_type, listener) => {
        host.listeners.push(listener)
      },
      removeEventListener: (_type, listener) => {
        host.listeners = host.listeners.filter((l) => l !== listener)
      },
    },
    runPending: () => {
      const callbacks = [...host.pending.values()]
      host.pending.clear()
      for (const c of callbacks) c()
    },
  }
  return host
}

/** A scene that logs what the driver asks of it. */
function loggingScene(log: string[], extra: Partial<FrameDriver.GameSceneParts> = {}): FrameDriver.GameScene {
  return FrameDriver.withDefaults({
    frameBegan: (loop, frameDt) => log.push(`began ${loop.stepsRequested} ${frameDt}`),
    step: (dt, now) => log.push(`step ${dt} ${now}`),
    render: (r, alpha) => {
      log.push(`render ${r.quadCount} ${alpha}`)
      Quads.shape(r, Shape.glow, 0, 0, 10, 10, Color.WHITE)
    },
    frameEnded: () => log.push('ended'),
    ...extra,
  })
}

describe('FrameDriver.frame', () => {
  test('frameBegan → steps → beginFrame → render → endFrame → frameEnded, with the loop clocks', () => {
    const host = fakeHost()
    const r = Quads.create()
    const d = FrameDriver.create(r, host)
    const log: string[] = []
    d.scene = loggingScene(log)
    r.quadCount = 99
    FrameDriver.frame(d, 100)
    // First frame: one step, frameDt = dt, alpha 0 (no time left over); render sees a fresh quad count. A step sees
    // `now` before `endStep` advances it, so the first one runs at 100 − dt (Swift's order).
    expect(log).toEqual([`began 1 ${GameLoop.dt}`, `step ${GameLoop.dt} ${100 - GameLoop.dt}`, 'render 0 0', 'ended'])
    expect(d.stats.quads).toBe(1)
    expect(d.stats.steps).toBe(1)
    log.length = 0
    FrameDriver.frame(d, 100 + 1 / 60)
    expect(log.length).toBe(5)
    expect(log[0]).toBe(`began 2 ${100 + 1 / 60 - 100}`)
    expect(log[1]).toBe(`step ${GameLoop.dt} 100`)
    expect(log[2]).toBe(`step ${GameLoop.dt} ${100 + GameLoop.dt}`)
    expect(log[3]).toStartWith('render 0 ')
    expect(d.stats.steps).toBe(2)
  })

  test('frameDt is capped at 0.25 s and the loop at six steps', () => {
    const d = FrameDriver.create(Quads.create(), fakeHost())
    const log: string[] = []
    d.scene = loggingScene(log)
    FrameDriver.frame(d, 5)
    log.length = 0
    FrameDriver.frame(d, 9)
    expect(log[0]).toBe('began 6 0.25')
    expect(log.filter((l) => l.startsWith('step')).length).toBe(6)
  })

  test('no scene: nothing runs, not even the loop', () => {
    const r = Quads.create()
    const d = FrameDriver.create(r, fakeHost())
    r.quadCount = 7
    FrameDriver.frame(d, 3)
    expect(d.loop.stepCount).toBe(0)
    expect(d.loop.lastFrame).toBe(-1)
    expect(r.quadCount).toBe(7)
  })

  test('withDefaults fills the optional hooks', () => {
    const steps: number[] = []
    const scene = FrameDriver.withDefaults({ step: (_dt, now) => steps.push(now), render: () => {} })
    const d = FrameDriver.create(Quads.create(), fakeHost())
    d.scene = scene
    FrameDriver.frame(d, 1)
    expect(steps).toEqual([1 - GameLoop.dt])
    expect(() => scene.frameBegan(d.loop, 0)).not.toThrow()
    expect(() => scene.frameEnded()).not.toThrow()
  })
})

describe('FrameStats', () => {
  test('sim and cpu time, last frame and averaged over half a second', () => {
    const log = spyOn(console, 'log').mockImplementation(() => {})
    const host = fakeHost()
    const r = Quads.create()
    const d = FrameDriver.create(r, host)
    // Real quads, so `Quads.endFrame` counts them: one glow layer (one glow draw, its composite one
    // main draw) and two pictures with textures of their own (two main draws) make four draws.
    const a = Texture.create(null, 'a', 4, 4)
    const b = Texture.create(null, 'b', 4, 4)
    d.scene = FrameDriver.withDefaults({
      step: () => {
        host.clock += 0.002
      },
      render: () => {
        host.clock += 0.003
        Quads.beginGlowLayer(r)
        Quads.shape(r, Shape.glow, 0, 0, 400, 300, Color.WHITE)
        Quads.endGlowLayer(r)
        Quads.image(r, a, 0, 0, 100, 100)
        // Two more pictures than the renderer takes in a frame: it drops (and counts) the last two.
        const fill = Quads.Tuning.maxQuads - r.quadCount
        for (let k = 0; k < fill + 2; k++) Quads.image(r, b, 0, 0, 100, 100)
      },
    })
    d.stats.drawableWidth = 2048
    d.stats.drawableHeight = 1536
    d.stats.renderScale = 0.85
    const t0 = 10
    for (let k = 0; k <= 29; k++) FrameDriver.frame(d, t0 + k / 60)
    // Two steps (4 ms) and a render (3 ms) per 60 Hz frame.
    expect(d.stats.frameSimMilliseconds).toBeCloseTo(4, 9)
    expect(d.stats.frameCpuMilliseconds).toBeCloseTo(7, 9)
    expect(d.stats.fps).toBe(0) // the window is not full yet
    FrameDriver.frame(d, t0 + 30 / 60)
    // Swift counts every frame since the window opened, the opening one included: 31 frames.
    expect(d.stats.fps).toBeCloseTo(31 / (t0 + 30 / 60 - t0), 9)
    // The first frame ran one step (2 ms + 3 ms), the other thirty two steps (4 ms + 3 ms).
    expect(d.stats.simMilliseconds).toBeCloseTo((2 + 30 * 4) / 31, 9)
    expect(d.stats.cpuMilliseconds).toBeCloseTo((5 + 30 * 7) / 31, 9)
    expect(d.stats.draws).toBe(4)
    expect(d.stats.glowDraws).toBe(1)
    expect(d.stats.glowLayers).toBe(1)
    expect(r.glowCompositeArea).toBeGreaterThan(0)
    expect(d.stats.glowArea).toBe(r.glowCompositeArea)
    expect(d.stats.droppedQuads).toBe(2)
    expect(d.accFrames).toBe(0)
    // The renderer's fields are never touched by the driver.
    expect(d.stats.drawableWidth).toBe(2048)
    expect(d.stats.drawableHeight).toBe(1536)
    expect(d.stats.renderScale).toBe(0.85)
    log.mockRestore()
  })

  test('logsDisplayRate prints one [fps] line a second', () => {
    const log = spyOn(console, 'log').mockImplementation(() => {})
    try {
      const d = FrameDriver.create(Quads.create(), fakeHost())
      d.scene = FrameDriver.withDefaults({ step: () => {}, render: () => {} })
      d.logsDisplayRate = true
      for (let k = 0; k <= 60; k++) FrameDriver.frame(d, 10 + k / 60)
      expect(log).toHaveBeenCalledTimes(1)
      const line = String(log.mock.calls[0]?.[0])
      expect(line).toStartWith('[fps] drawn (web: no present times) 60.0 fps over 60 frames (gaps 16.67–16.67 ms, 0 not shown)')
    } finally {
      log.mockRestore()
    }
  })
})

describe('start, stop and the hidden tab', () => {
  test('start runs a frame per animation frame at the host clock; stop ends it', () => {
    const host = fakeHost()
    const d = FrameDriver.create(Quads.create(), host)
    const times: number[] = []
    d.scene = FrameDriver.withDefaults({ step: (_dt, now) => times.push(now), render: () => {} })
    FrameDriver.start(d)
    FrameDriver.start(d)
    expect(host.pending.size).toBe(1)
    expect(host.listeners.length).toBe(1)
    host.clock = 50
    host.runPending()
    expect(times).toEqual([50 - GameLoop.dt])
    expect(host.pending.size).toBe(1)
    FrameDriver.stop(d)
    expect(host.pending.size).toBe(0)
    expect(host.listeners.length).toBe(0)
    expect(d.running).toBe(false)
  })

  test('a scene that stops the driver mid-frame is not scheduled again', () => {
    for (const hook of ['step', 'render', 'frameEnded'] as const) {
      const host = fakeHost()
      const d = FrameDriver.create(Quads.create(), host)
      d.scene = FrameDriver.withDefaults({ step: () => {}, render: () => {}, [hook]: () => FrameDriver.stop(d) })
      FrameDriver.start(d)
      host.clock = 1
      host.runPending()
      expect([hook, host.pending.size, host.listeners.length, d.running]).toEqual([hook, 0, 0, false])
    }
  })

  test('stop then start mid-frame (in step or in render) leaves exactly one frame chain', () => {
    for (const hook of ['step', 'render'] as const) {
      const host = fakeHost()
      const d = FrameDriver.create(Quads.create(), host)
      let frames = 0
      let restarted = false
      const restart = (): void => {
        if (restarted) return
        restarted = true
        FrameDriver.stop(d)
        FrameDriver.start(d)
      }
      d.scene = FrameDriver.withDefaults({
        step: hook === 'step' ? restart : () => {},
        render: () => {
          frames++
          if (hook === 'render') restart()
        },
      })
      FrameDriver.start(d)
      for (let vsync = 1; vsync <= 5; vsync++) {
        host.clock = vsync / 60
        host.runPending()
        expect([hook, vsync, host.pending.size]).toEqual([hook, vsync, 1])
      }
      expect([hook, frames, host.listeners.length]).toEqual([hook, 5, 1])
    }
  })

  test('a frame that throws does not end the loop', () => {
    const host = fakeHost()
    const d = FrameDriver.create(Quads.create(), host)
    let thrown = false
    const steps: number[] = []
    d.scene = FrameDriver.withDefaults({
      step: (_dt, now) => {
        if (!thrown) {
          thrown = true
          throw new Error('boom')
        }
        steps.push(now)
      },
      render: () => {},
    })
    FrameDriver.start(d)
    host.clock = 1
    expect(() => host.runPending()).toThrow('boom')
    expect(d.running).toBe(true)
    expect(host.pending.size).toBe(1)
    host.clock = 1 + 1 / 60
    host.runPending()
    expect(steps.length).toBeGreaterThan(0)
    expect(host.pending.size).toBe(1)
  })

  test('hidden: the next frame starts over with one step instead of catching up', () => {
    const host = fakeHost()
    const d = FrameDriver.create(Quads.create(), host)
    const log: string[] = []
    d.scene = loggingScene(log)
    FrameDriver.start(d)
    host.clock = 20
    host.runPending()
    host.clock = 20 + 1 / 60
    host.runPending()
    host.hidden = true
    for (const l of host.listeners) l()
    host.hidden = false
    for (const l of host.listeners) l() // visible again: no effect
    log.length = 0
    host.clock = 80
    host.runPending()
    expect(log[0]).toBe(`began 1 ${GameLoop.dt}`)
    expect(log[1]).toBe(`step ${GameLoop.dt} ${80 - GameLoop.dt}`)
  })

})

describe('PresentClock', () => {
  test('frames, first and last, gap spread, never-shown frames; take starts over', () => {
    const c = PresentClock.create()
    PresentClock.add(c, 1)
    PresentClock.add(c, 1.016)
    PresentClock.add(c, 0)
    PresentClock.add(c, 1.05)
    const w = PresentClock.take(c, PresentClock.makeWindow())
    expect(w.frames).toBe(3)
    expect(w.first).toBe(1)
    expect(w.last).toBe(1.05)
    expect(w.minGap).toBeCloseTo(0.016, 12)
    expect(w.maxGap).toBeCloseTo(0.034, 12)
    expect(w.dropped).toBe(1)
    expect(c.window).toEqual(PresentClock.makeWindow())
  })
})
