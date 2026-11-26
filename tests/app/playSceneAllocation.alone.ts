// PlayScene's frame beginning allocates nothing. In a process of its own (tests/alone.test.ts runs it):
// the measurement reads the heap's size, which other test files' garbage moves.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as FrameDriver from '../../src/engine/core/frameDriver'
import * as GameLoop from '../../src/engine/core/gameLoop'
import * as RenderScale from '../../src/engine/core/renderScale'
import * as Quads from '../../src/engine/render/quads'
import * as Game from '../../src/game/game'
import * as Story from '../../src/game/quest/story'
import * as Meadow from '../../src/game/world/meadow'
import * as HudModel from '../../src/hud/hudModel'
import * as LaunchOptions from '../../src/app/launchOptions'
import * as PlayScene from '../../src/app/playScene'

function standIn(): Game.Game {
  const story = Story.withDefaults({ start: () => {}, update: () => {} })
  return { level: Meadow.meadow(), story } as unknown as Game.Game
}

const fakeHud = (): HudModel.HudModel => ({ touch: false, muted: false, musicOff: false, showDebug: false }) as unknown as HudModel.HudModel

test('PlayScene: a frame\'s beginning allocates nothing', () => {
  const scene = PlayScene.create(standIn(), fakeHud(), null, LaunchOptions.create(''))
  const r = Quads.create(null)
  scene.driver = FrameDriver.create(r, { now: () => 0, requestFrame: () => 0, cancelFrame: () => {}, visibility: null })
  scene.renderScale = RenderScale.create(null)
  const loop = GameLoop.create()
  for (let i = 0; i < 100; i++) PlayScene.frameBegan(scene, loop, 1 / 60)
  // The least growth over five windows: warming up (the JIT, the stats record) can add a block (where
  // the stats record lands depends on what else is loaded); a frame that allocated would grow every window.
  let least = Infinity
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20000; i++) PlayScene.frameBegan(scene, loop, 1 / 60)
    least = Math.min(least, heapStats().heapCapacity - before)
  }
  expect(least).toBe(0)
})
