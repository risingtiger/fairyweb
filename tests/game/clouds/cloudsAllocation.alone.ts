// The clouds' and the castle's frames allocate nothing (docs/PORTING.md §4): `Game.step` +
// `Game.render` (with the shipped art, headless quads) under `CloudsAutopilot`, measured in each
// part of the levels: standing and hopping from cloud to cloud, the pieces flying, the sentence
// filled in, the three clouds dropping in, the ending, and at the castle the talk in the air, the
// balcony and the dragon. Each measurement is the least growth of JSC's heap capacity over a few
// short windows after a full collection: a beat, a talk line or the autopilot's five-second status
// line (event time, they may allocate) lands in one window, a frame that allocated would grow every
// one. In a process of its own (tests/alone.test.ts runs it).
import { expect, spyOn, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Pointer from '../../../src/engine/input/pointer'
import * as Quads from '../../../src/engine/render/quads'
import * as Assets from '../../../src/game/assets'
import * as CloudsStory from '../../../src/game/clouds/cloudsStory'
import * as Controls from '../../../src/game/config/controls'
import * as PhonicsSettings from '../../../src/game/config/phonicsSettings'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import * as Clouds from '../../../src/game/world/clouds'
import type * as Level from '../../../src/game/world/level'
import * as HudModel from '../../../src/hud/hudModel'
import * as CloudsAutopilot from '../../../src/app/cloudsAutopilot'
import { levelArt } from './art'

type Run = { game: Game.Game; story: CloudsStory.CloudsStory; frame: () => void }

async function playing(level: Level.Level): Promise<Run> {
  const hud = HudModel.create(PhonicsSettings.create(), PhraseSettings.create(false, 1))
  const art: Assets.Assets = await levelArt(level)
  const game = Game.create(level, art, hud, null, null, null)
  const story = CloudsStory.fromStory(game.story)
  if (story === null) throw new Error('not the clouds')
  const pilot = CloudsAutopilot.create(false)
  const input = InputState.create(Controls.ACTION_COUNT)
  const aim = Pointer.createPointerAim()
  const r = Quads.create(null)
  let now = 1000
  const frame = (): void => {
    now += GameLoop.dt
    const aimed = CloudsAutopilot.drive(pilot, game, input, GameLoop.dt, now, aim)
    Game.step(game, GameLoop.dt, now, input, aimed ? aim : null)
    InputState.clearEdges(input)
    Quads.beginFrame(r)
    Game.render(game, r, 0.5)
    Quads.endFrame(r)
  }
  return { game, story, frame }
}

/** Plays on until `phase`, a second into it. */
function reach(run: Run, phase: CloudsStory.Phase): void {
  for (let i = 0; i < 400 * 120 && run.story.phase !== phase; i++) run.frame()
  expect(run.story.phase).toBe(phase)
  for (let i = 0; i < 120; i++) run.frame()
}

/** The least heap growth over `windows` windows of `frames` frames. */
function least(run: Run, windows = 4, frames = 240): number {
  let best = Infinity
  for (let w = 0; w < windows; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < frames; i++) run.frame()
    best = Math.min(best, heapStats().heapCapacity - before)
  }
  return best
}

test('the clouds\' frames allocate nothing, from the hopping to the flight away', async () => {
  const spy = spyOn(console, 'log').mockImplementation(() => {})
  const run = await playing(Clouds.clouds())
  const growth: Record<string, number> = {}
  reach(run, 'play')
  growth.hopping = least(run, 3, 600)
  reach(run, 'read')
  growth.flying = least(run, 3, 400)
  reach(run, 'fill')
  growth.filling = least(run, 4, 200)
  reach(run, 'choose')
  growth.choosing = least(run, 3, 300)
  reach(run, 'celebrate')
  growth.party = least(run, 2, 250)
  reach(run, 'away')
  growth.away = least(run, 2, 250)
  spy.mockRestore()
  expect(growth).toEqual({ hopping: 0, flying: 0, filling: 0, choosing: 0, party: 0, away: 0 })
}, 120_000)

test('the castle\'s frames allocate nothing, from the meeting to the charge', async () => {
  const spy = spyOn(console, 'log').mockImplementation(() => {})
  const run = await playing(Clouds.castle())
  const growth: Record<string, number> = {}
  reach(run, 'castle')
  growth.arriving = least(run, 2, 200)
  reach(run, 'talk')
  growth.talking = least(run, 3, 600)
  reach(run, 'land')
  growth.landing = least(run, 3, 300)
  reach(run, 'dragon')
  growth.dragon = least(run, 3, 300)
  spy.mockRestore()
  expect(growth).toEqual({ arriving: 0, talking: 0, landing: 0, dragon: 0 })
}, 60_000)
