// Port of FairyWingsTests/GameAllocationTests.swift's dragon cases: Level 4's frames allocate nothing
// (docs/PORTING.md §4). `Game.step` + `Game.render` with the shipped art (headless quads, silent),
// measured in each part of the level: the dragon breathing in and blowing fire while she flies, her
// flying on through the gems as the scene pans, the final dragon with her finger drawing (the
// glitter, the beam, the orb), the storm of runes, and the finale's celebration round the light.
//
// Each part is held where it is so a window sees only it: the fight's breath starts again once it is
// out, the storm's and the celebration's clocks are wound back, the friends' attacks during the spell
// are put off (each makes its flight's `Glide`: event time). Each measurement is the least growth of
// JSC's heap capacity over five windows of 3 000 frames after a full collection: warming up, or an
// event (a friend caught by the fire and the fall it makes) can add a heap block to one window, a
// frame that allocated would grow every one. A leaky control (one small object a frame) must be
// caught. In a process of its own (tests/alone.test.ts runs it).
import { expect, spyOn, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as BossScene from '../../../src/game/battle/bossScene'
import * as DragonStory from '../../../src/game/battle/dragonStory'
import * as FightDragon from '../../../src/game/battle/fightDragon'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Dragons from '../../../src/game/world/dragons'
import type * as Level from '../../../src/game/world/level'
import * as HudModel from '../../../src/hud/hudModel'
import { levelArt } from '../clouds/art'

type Run = { game: Game.Game; story: DragonStory.DragonStory; input: InputState.InputState; frame: (each?: () => void) => void }

const aim = Pointer.createPointerAim()
const sink: { v: unknown } = { v: null }
let maxQuads = 0

async function playing(level: Level.Level): Promise<Run> {
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  const game = Game.create(level, await levelArt(level), hud, null, null, null)
  const story = DragonStory.fromStory(game.story)
  if (story === null) throw new Error('not the dragon fights')
  const input = InputState.create(Controls.ACTION_COUNT)
  const r = Quads.create(null)
  let now = 1000
  let drawing = false
  const run: Run = {
    game, story, input,
    frame: (each) => {
      now += GameLoop.dt
      if (each !== undefined) each()
      drawing = aim.pressed
      if (drawing) aim.pressedAt = now
      Game.step(game, GameLoop.dt, now, input, drawing ? aim : null)
      InputState.clearEdges(input)
      Quads.beginFrame(r)
      Game.render(game, r, 0.5)
      Quads.endFrame(r)
      maxQuads = Math.max(maxQuads, r.quadCount)
    },
  }
  return run
}

function until(run: Run, seconds: number, condition: () => boolean): void {
  for (let i = 0; i < seconds * 120 && !condition(); i++) run.frame()
}

/** The least heap growth over five windows of `frames` frames, `each` run before every step. */
function least(run: Run, each: () => void, frames = 3000): number {
  let best = Infinity
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < frames; i++) run.frame(each)
    best = Math.min(best, heapStats().heapCapacity - before)
  }
  return best
}

const chest: Vec2 = { x: 0, y: 0 }

test("Level 4's frames allocate nothing: the fight, the gems, the spell, the storm, the celebration", async () => {
  const spy = spyOn(console, 'log').mockImplementation(() => {})
  const growth: Record<string, number> = {}

  // The fight: it breathes in and blows fire at her while she flies up out of its way.
  const fights = await playing(Dragons.dragons())
  const s = fights.story
  until(fights, 10, () => s.phase === 'windup')
  InputState.set(fights.input, Controls.Action.forward, true, InputState.InputSource.script, 1, 1000)
  const breathAgain = (): void => {
    if (s.phase === 'windup' || s.phase === 'breath') return
    s.phase = 'windup'
    s.phaseTime = 0
    DragonStory.herChest(s, chest)
    FightDragon.windUp(s.dragon, chest.x, chest.y)
  }
  growth.fight = least(fights, breathAgain)
  expect(s.phase === 'windup' || s.phase === 'breath').toBe(true)
  InputState.set(fights.input, Controls.Action.forward, false, InputState.InputSource.script, 1, 1000)

  // The gems: flying on through them as the scene pans (none caught, so it stays here).
  DragonStory.skipToTheKnockOut(s)
  until(fights, 8, () => s.phase === 'victory')
  until(fights, 4, () => DragonStory.talking(s))
  DragonStory.skipTalk(s)
  until(fights, 12, () => s.phase === 'shower')
  DragonStory.skipTalk(s)
  until(fights, 12, () => s.phase === 'gems')
  InputState.set(fights.input, Controls.Action.right, true, InputState.InputSource.script, 1, 1000)
  growth.gems = least(fights, () => {})
  expect(s.phase).toBe('gems')

  // The final dragon: her finger drawing round and round (the friends' attacks put off).
  const bossRun = await playing(Dragons.dragonBoss())
  const b = DragonStory.boss(bossRun.story)
  bossRun.frame()
  BossScene.skipToTheSpells(b)
  until(bossRun, 1.2, () => false)
  let a = 0
  const draw = (): void => {
    ;(b as { friendWait: number }).friendWait = 100
    a += 0.04
    aim.x = 240 * Math.cos(a)
    aim.y = 240 * Math.sin(1.7 * a)
    aim.pressX = aim.x
    aim.pressY = aim.y
    aim.pressed = true
  }
  growth.drawing = least(bossRun, draw)
  expect(b.beat).toBe('spell')
  aim.pressed = false

  // The storm of runes (its clock wound back so it never bursts).
  while (b.beat === 'spell') {
    DragonStory.grownUpOk(bossRun.story)
    until(bossRun, 1.1, () => false)
  }
  until(bossRun, 6, () => b.beat === 'storm')
  growth.storm = least(bossRun, () => {
    if (b.beatTime > 3) b.beatTime = 0.5
  })
  expect(b.beat).toBe('storm')

  // The celebration round the light (its clock wound back so it never fades).
  BossScene.skipToTheFinale(b)
  const f = b.finale
  until(bossRun, 30, () => f.stage === 'onThree')
  DragonStory.grownUpOk(bossRun.story)
  until(bossRun, 40, () => f.stage === 'celebrate')
  growth.celebration = least(bossRun, () => {
    if (f.stageTime > 8) f.stageTime = 1.5
  })
  expect(f.stage).toBe('celebrate')

  // The control: the same frames plus one small object each must be caught.
  const leaky = least(bossRun, () => {
    if (f.stageTime > 8) f.stageTime = 1.5
    sink.v = { a }
  })
  spy.mockRestore()
  expect(maxQuads).toBeGreaterThan(300)
  expect(growth).toEqual({ fight: 0, gems: 0, drawing: 0, storm: 0, celebration: 0 })
  expect(leaky).toBeGreaterThan(0)
}, 300_000)
