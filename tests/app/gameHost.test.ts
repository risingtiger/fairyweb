// GameHost's web-only safety: the guarded scene (a frame that throws stops the game with its
// message), `fail`, and which textures go when levels move (tests/app/host.mocked.ts plays the
// whole load and the moves on stand-ins).
import { describe, expect, test } from 'bun:test'
import * as FrameDriver from '../../src/engine/core/frameDriver'
import * as GameLoop from '../../src/engine/core/gameLoop'
import * as Quads from '../../src/engine/render/quads'
import type * as Assets from '../../src/game/assets'
import type * as HudModel from '../../src/hud/hudModel'
import * as GameHost from '../../src/app/gameHost'
import * as LaunchOptions from '../../src/app/launchOptions'

const noop = (): void => {}
const fakeHost: FrameDriver.Host = { now: () => 0, requestFrame: () => 1, cancelFrame: noop, visibility: null }

function host(): GameHost.GameHost {
  return {
    hud: { status: { kind: 'ready' } } as unknown as HudModel.HudModel, options: LaunchOptions.create(''), ready: true,
    context: null, driver: null, scene: null, audio: null, onLoadProgress: null, onFailure: null, onFrameEnded: null,
    failed: false, assets: null, playing: null, queued: null, disposeAssets: noop, started: true, loadGeneration: 0,
  }
}

describe('the guarded scene', () => {
  for (const which of ['frameBegan', 'step', 'render', 'frameEnded'] as const) {
    test(`a throw in ${which} stops the driver, says why on the HUD and tells the boot once`, () => {
      const h = host()
      const driver = FrameDriver.create(Quads.create(null), fakeHost)
      h.driver = driver
      const told: [string, boolean][] = []
      h.onFailure = (m, lost) => void told.push([m, lost])
      const scene: FrameDriver.GameScene = { frameBegan: noop, step: noop, render: noop, frameEnded: noop }
      scene[which] = () => {
        throw new Error(`boom in ${which}`)
      }
      driver.scene = GameHost.guardedScene(h, scene)
      FrameDriver.start(driver)
      FrameDriver.frame(driver, 1)
      FrameDriver.frame(driver, 1.1)
      expect(driver.running).toBe(false)
      expect(h.failed).toBe(true)
      expect(h.hud.status).toEqual({ kind: 'error', message: `boom in ${which}` })
      expect(told).toEqual([[`boom in ${which}`, false]])
    })
  }

  test('after frameEnded the boot\'s hook runs (the HUD patches there), and nothing throws', () => {
    const h = host()
    const order: string[] = []
    h.onFrameEnded = () => void order.push('hook')
    const g = GameHost.guardedScene(h, { frameBegan: noop, step: noop, render: noop, frameEnded: () => void order.push('scene') })
    g.frameEnded()
    g.frameBegan(GameLoop.create(), 1 / 60)
    expect(order).toEqual(['scene', 'hook'])
    expect(h.failed).toBe(false)
  })

  test('fail happens once: a second failure changes nothing', () => {
    const h = host()
    let n = 0
    h.onFailure = () => void (n += 1)
    GameHost.fail(h, 'first', true)
    GameHost.fail(h, 'second')
    expect(n).toBe(1)
    expect(h.hud.status).toEqual({ kind: 'error', message: 'first' })
  })
})

describe('which textures go when levels move', () => {
  const a = { name: 'a' } as unknown as Assets.Assets
  const b = { name: 'b' } as unknown as Assets.Assets
  const c = { name: 'c' } as unknown as Assets.Assets
  const recorder = (h: GameHost.GameHost): [unknown, unknown][] => {
    const freed: [unknown, unknown][] = []
    h.disposeAssets = (x, n) => void freed.push([x, n])
    return freed
  }

  test('move on: the playing level\'s go at the swap, but what the next holds', () => {
    const h = host()
    const freed = recorder(h)
    h.playing = a
    GameHost.assetsQueued(h, b)
    expect(freed).toEqual([])
    GameHost.assetsSwappedIn(h, b)
    expect(freed).toEqual([[a, b]])
    expect([h.playing, h.queued]).toEqual([b, null])
  })

  test('a jump while one is queued: the superseded one goes first, the playing one at the swap', () => {
    const h = host()
    const freed = recorder(h)
    h.playing = a
    GameHost.assetsQueued(h, b)
    GameHost.assetsQueued(h, c)
    expect(freed).toEqual([[b, c]])
    GameHost.assetsSwappedIn(h, c)
    expect(freed).toEqual([[b, c], [a, c]])
  })

  test('two jumps queued in a row, then the swap: each superseded one goes once', () => {
    const h = host()
    const freed = recorder(h)
    const d = { name: 'd' } as unknown as Assets.Assets
    h.playing = a
    GameHost.assetsQueued(h, b)
    GameHost.assetsQueued(h, c)
    GameHost.assetsQueued(h, d)
    GameHost.assetsSwappedIn(h, d)
    expect(freed).toEqual([[b, c], [c, d], [a, d]])
  })
})
