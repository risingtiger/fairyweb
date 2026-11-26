// StoryAutopilot's step allocates nothing. In a process of its own (tests/alone.test.ts runs it): the
// measurement reads the heap's size, which other test files' garbage moves.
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
  // A meadow game with just what `StoryAutopilot.drive` reads: seeking, a far gap, running then jumping.
  const quest = { phase: 'seek', phaseTime: 0, ending: 0, turn: { stars: 0, mode: 'wholeSentence' }, field: { started: false, target: null, things: [] } }
  const player = { x: 600, y: 0, grounded: true, supportPlatform: null, flying: false, levitating: false, state: 'idle' }
  const course = { gaps: [Span.create(100000, 100200)], islands: [], terrain: Terrain.create() }
  const story = Story.withDefaults({ start: () => {}, update: () => {}, phaseNames: () => ['greet'], phaseIndex: () => 0 })
  const game = {
    readingQuest: quest, player, elf: { x: 650, leadState: 'run' }, course, charms: [{ flying: false }], time: 0, story,
    ceremony: { phase: 'idle', phaseTime: 0 },
  } as unknown as Game.Game
  const pilot = StoryAutopilot.create(false)
  const input = InputState.create(Controls.ACTION_COUNT)
  const out = Pointer.createPointerAim()
  const quiet = console.log
  console.log = () => {}
  for (let i = 0; i < 200; i++) StoryAutopilot.drive(pilot, game, input, dt, i * dt, out)
  // The least growth over five windows (warming up can add a block; a real leak grows every window).
  let least = Infinity
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20000; i++) {
      player.x = 600 + (i % 2) * 99000 // runs, then jumps: keys change every step
      StoryAutopilot.drive(pilot, game, input, dt, i * dt, out)
      StoryAutopilot.holding(pilot, dt)
    }
    least = Math.min(least, heapStats().heapCapacity - before)
  }
  console.log = quiet
  expect(least).toBe(0)
})
