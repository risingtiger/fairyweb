// PlayScene (PlayScene.swift; LevelSeamTests.swift's `testTheSceneSwapsToTheNextLevelOnceSheHasFloatedAWhile`).
// The game is a stand-in where the scene only hands it on; what needs `Game`'s own bodies is a todo.
import { describe, expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as FrameDriver from '../../src/engine/core/frameDriver'
import * as GameLoop from '../../src/engine/core/gameLoop'
import * as RenderScale from '../../src/engine/core/renderScale'
import * as Quads from '../../src/engine/render/quads'
import * as Assets from '../../src/game/assets'
import * as Game from '../../src/game/game'
import * as Story from '../../src/game/quest/story'
import * as Meadow from '../../src/game/world/meadow'
import * as HudModel from '../../src/hud/hudModel'
import * as LaunchOptions from '../../src/app/launchOptions'
import * as PlayScene from '../../src/app/playScene'

/** A game with a story whose skipTalk counts, a meadow level and nothing else (the scene only hands it on). */
function standIn(): { game: Game.Game; skips: { n: number } } {
  const skips = { n: 0 }
  const story = Story.withDefaults({ start: () => {}, update: () => {}, skipTalk: () => void (skips.n += 1) })
  const game = { level: Meadow.meadow(), story } as unknown as Game.Game
  return { game, skips }
}

const fakeHud = (): HudModel.HudModel => ({ touch: false, muted: false, musicOff: false, showDebug: false }) as unknown as HudModel.HudModel

describe('PlayScene', () => {
  test('made for a game: the pad kept with a controller only with touchPad; the touch HUD while no controller', () => {
    const hud = fakeHud()
    const plain = PlayScene.create(standIn().game, hud, null, LaunchOptions.create(''))
    expect(plain.input.touch.hidesWhenGamepadConnected).toBe(true)
    expect(hud.touch).toBe(true)
    expect(plain.driver).toBeNull()
    const kept = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create('?touchPad'))
    expect(kept.input.touch.hidesWhenGamepadConnected).toBe(false)
  })

  test('nothing waiting: not ready to move on; a level asked for now: ready at once', () => {
    const scene = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create(''))
    expect(PlayScene.readyToMoveOn(scene)).toBe(false)
    PlayScene.queueNextLevel(scene, true, () => standIn().game)
    expect(PlayScene.readyToMoveOn(scene)).toBe(true)
  })

  test('Enter or the HUD\'s button: the story skips its talking', () => {
    const { game, skips } = standIn()
    const scene = PlayScene.create(game, fakeHud(), null, LaunchOptions.create(''))
    PlayScene.skipTalk(scene)
    expect(skips.n).toBe(1)
  })

  test('the GameScene record is made once', () => {
    const scene = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create(''))
    expect(PlayScene.gameScene(scene)).toBe(PlayScene.gameScene(scene))
  })

  test('each frame the render scale is fed and copied into the renderer before it draws; pinned stays put', () => {
    const scene = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create(''))
    const r = Quads.create(null)
    scene.driver = FrameDriver.create(r, { now: () => 0, requestFrame: () => 0, cancelFrame: () => {}, visibility: null })
    scene.renderScale = RenderScale.create(null)
    const loop = GameLoop.create()
    // 20 fps: over budget for 2 s, so the governor tries 0.85 (and undoes it a second later: the
    // frame time didn't improve, so it wasn't fill rate).
    for (let i = 0; i < 45; i++) PlayScene.frameBegan(scene, loop, 0.05)
    expect(r.renderScale).toBe(0.85)
    for (let i = 0; i < 30; i++) PlayScene.frameBegan(scene, loop, 0.05)
    expect(r.renderScale).toBe(1)
    expect(scene.renderScale.latched).toBe(true)
    scene.renderScale = RenderScale.create(0.75)
    PlayScene.frameBegan(scene, loop, 0.05)
    expect(r.renderScale).toBe(0.75)
  })

  test('a frame\'s beginning allocates nothing', () => {
    const scene = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create(''))
    const r = Quads.create(null)
    scene.driver = FrameDriver.create(r, { now: () => 0, requestFrame: () => 0, cancelFrame: () => {}, visibility: null })
    scene.renderScale = RenderScale.create(null)
    const loop = GameLoop.create()
    for (let i = 0; i < 100; i++) PlayScene.frameBegan(scene, loop, 1 / 60)
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20000; i++) PlayScene.frameBegan(scene, loop, 1 / 60)
    expect(heapStats().heapCapacity - before).toBe(0)
  })

  test.todo('the scene swaps to the next level once she has floated a while (needs Game, LevelExit, HudModel)', () => {
    // LevelSeamTests' version opens a seam-test level's door and floats her between worlds; on the web
    // the meadow's own exit is used the same way.
    const hud = HudModel.create()
    const game = Game.create(Meadow.meadow(), Assets.headless(), hud)
    const scene = PlayScene.create(game, hud, null, LaunchOptions.create(''))
    const loop = GameLoop.create()
    const exit = game.exit
    let now = 1000
    const stepGame = (seconds: number): void => {
      for (let i = 0; i < Math.round(seconds / GameLoop.dt); i++) {
        now += GameLoop.dt
        Game.step(game, GameLoop.dt, now, null, null)
      }
    }
    Game.storyShowExitAt(game, -260, -400)
    game.player.x = -300
    game.player.y = -400
    stepGame(0.3)
    exit.state = 6 // LevelExit.State.between
    exit.stateTime = 0
    let made = 0
    const next = Game.create(Meadow.meadow(), Assets.headless(), null)
    PlayScene.queueNextLevel(scene, false, () => {
      made += 1
      return next
    })
    stepGame(PlayScene.Tuning.floatBeforeNext - 0.5)
    expect(PlayScene.readyToMoveOn(scene)).toBe(false)
    PlayScene.frameBegan(scene, loop, GameLoop.dt)
    expect(scene.game).toBe(game)
    expect(made).toBe(0)
    stepGame(0.6)
    expect(PlayScene.readyToMoveOn(scene)).toBe(true)
    hud.wingName = 'Purple Wings'
    PlayScene.frameBegan(scene, loop, GameLoop.dt)
    expect(scene.game).toBe(next)
    expect(made).toBe(1)
    expect(hud.wingName).toBe('')
    PlayScene.frameBegan(scene, loop, GameLoop.dt)
    expect(made).toBe(1)
  })

  // A step (the beat pause, the autopilot's aim, ?skipTalk) and the frame's end (the stats, the pad,
  // the Wings button) run in tests/app/host.mocked.ts on stand-ins for Game and the HUD model.

  test('a capped hitch (0.25 s, the driver\'s cap) is not a render-scale sample', () => {
    const scene = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create(''))
    const r = Quads.create(null)
    scene.driver = FrameDriver.create(r, { now: () => 0, requestFrame: () => 0, cancelFrame: () => {}, visibility: null })
    scene.renderScale = RenderScale.create(null)
    const loop = GameLoop.create()
    for (let i = 0; i < 40; i++) PlayScene.frameBegan(scene, loop, 0.25)      // 10 s of load stalls
    expect([r.renderScale, scene.renderScale.averageMs]).toEqual([1, 1000 / 60])
    for (let i = 0; i < 12; i++) PlayScene.frameBegan(scene, loop, 0.2)       // just under: they count
    expect(r.renderScale).toBe(0.85)
  })

  test('after a level takes over the governor waits 1 s before it samples again', () => {
    const scene = PlayScene.create(standIn().game, fakeHud(), null, LaunchOptions.create(''))
    const r = Quads.create(null)
    scene.driver = FrameDriver.create(r, { now: () => 0, requestFrame: () => 0, cancelFrame: () => {}, visibility: null })
    scene.renderScale = RenderScale.create(null)
    RenderScale.setPaused(scene.renderScale, true)
    scene.scaleHold = PlayScene.Tuning.scaleSettle
    const loop = GameLoop.create()
    for (let i = 0; i < 19; i++) PlayScene.frameBegan(scene, loop, 0.05)      // 0.95 s
    expect(scene.renderScale.paused).toBe(true)
    PlayScene.frameBegan(scene, loop, 0.05)
    expect(scene.renderScale.paused).toBe(false)
    for (let i = 0; i < 45; i++) PlayScene.frameBegan(scene, loop, 0.05)
    expect(r.renderScale).toBe(0.85)
  })
})
