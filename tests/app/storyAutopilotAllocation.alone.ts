// StoryAutopilot: a step of driving allocates nothing (moved out of autopilots.test.ts, where other
// test files' garbage moved the heap's size under it). In a process of its own (tests/alone.test.ts).
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../src/engine/core/gameLoop'
import * as Span from '../../src/engine/core/span'
import * as InputState from '../../src/engine/input/inputState'
import * as Pointer from '../../src/engine/input/pointer'
import * as Terrain from '../../src/engine/physics/terrain'
import * as Controls from '../../src/game/config/controls'
import type * as Game from '../../src/game/game'
import * as Story from '../../src/game/quest/story'
import * as StoryAutopilot from '../../src/app/storyAutopilot'

const dt = GameLoop.dt

test('StoryAutopilot: a step of driving allocates nothing (beats already seen)', () => {
  const quest = { phase: 'seek', phaseTime: 0, ending: 0, turn: { stars: 0, mode: 'wholeSentence' },
    field: { started: false, target: null, things: [] } }
  const player = { x: 600, y: 0, grounded: true, supportPlatform: null, flying: false, levitating: false, state: 'idle' }
  const course = { gaps: [Span.create(100000, 100200)], islands: [], terrain: Terrain.create() }
  const story = Story.withDefaults({ start: () => {}, update: () => {}, phaseNames: () => ['greet'], phaseIndex: () => 0 })
  const game = {
    readingQuest: quest, player, elf: { x: 650, leadState: 'run' }, course, charms: [{ flying: false }], time: 0, story,
    ceremony: { phase: 'idle', phaseTime: 0 },
  } as unknown as Game.Game
  const log = console.log
  console.log = () => {}
  const pilot = StoryAutopilot.create(false)
  const input = InputState.create(Controls.ACTION_COUNT)
  const out = Pointer.createPointerAim()
  for (let i = 0; i < 200; i++) StoryAutopilot.drive(pilot, game, input, dt, i * dt, out)
  Bun.gc(true)
  const before = heapStats().heapCapacity
  for (let i = 0; i < 20000; i++) {
    player.x = 600 + (i % 2) * 99000 // runs, then jumps: keys change every step
    StoryAutopilot.drive(pilot, game, input, dt, i * dt, out)
    StoryAutopilot.holding(pilot, dt)
  }
  const grew = heapStats().heapCapacity - before
  console.log = log
  expect(grew).toBe(0)
})
