// The autopilots' decisions on scripted game states (StoryAutopilot.swift, FinaleAutopilot.swift,
// AutoReader.swift, AutoFiller.swift; LevelSeamTests' and CloudsTests' autopilot cases). The games
// are stand-ins carrying just what each script reads; what needs an unported body is a todo.
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../src/engine/core/gameLoop'
import * as Span from '../../src/engine/core/span'
import * as InputState from '../../src/engine/input/inputState'
import * as Pointer from '../../src/engine/input/pointer'
import * as Terrain from '../../src/engine/physics/terrain'
import * as Controls from '../../src/game/config/controls'
import type * as Game from '../../src/game/game'
import * as FinaleStory from '../../src/game/quest/finaleStory'
import type * as ReadingQuest from '../../src/game/quest/readingQuest'
import * as Story from '../../src/game/quest/story'
import type * as ReadingTurn from '../../src/game/reading/readingTurn'
import type * as Level from '../../src/game/world/level'
import * as Meadow from '../../src/game/world/meadow'
import * as Tree from '../../src/game/world/tree'
import * as Clouds from '../../src/game/world/clouds'
import * as Dragons from '../../src/game/world/dragons'
import * as AutoFiller from '../../src/app/autoFiller'
import * as Autopilots from '../../src/app/autopilots'
import * as FinaleAutopilot from '../../src/app/finaleAutopilot'
import * as StoryAutopilot from '../../src/app/storyAutopilot'

const Action = Controls.Action
const dt = GameLoop.dt

let log: string[] = []
let spy: ReturnType<typeof spyOn> | null = null
beforeEach(() => {
  log = []
  spy = spyOn(console, 'log').mockImplementation((...args: unknown[]) => void log.push(args.join(' ')))
})
afterEach(() => spy?.mockRestore())

// MARK: - Stand-in games

type Fake = {
  game: Game.Game
  quest: { phase: ReadingQuest.Phase; phaseTime: number; ending: number; turn: { stars: number; mode: string }; field: FakeField }
  player: { x: number; y: number; grounded: boolean; supportPlatform: number | null; flying: boolean; levitating: boolean; state: string }
  elf: { x: number; leadState: string }
  course: { gaps: Span.Span[]; islands: unknown[]; terrain: Terrain.Terrain }
}
type FakeField = { started: boolean; target: unknown; things: { x: number; isTarget: boolean; isActive: boolean }[] }

/** A meadow game with just what `StoryAutopilot.drive` reads. */
function meadowGame(): Fake {
  const quest = {
    phase: 'greet' as ReadingQuest.Phase, phaseTime: 0, ending: 0, turn: { stars: 0, mode: 'wholeSentence' },
    field: { started: false, target: null, things: [] } as FakeField,
  }
  const player = { x: 0, y: 0, grounded: true, supportPlatform: null as number | null, flying: false, levitating: false, state: 'idle' }
  const elf = { x: 650, leadState: 'run' }
  const course = { gaps: [] as Span.Span[], islands: [] as unknown[], terrain: Terrain.create() }
  const story = Story.withDefaults({ start: () => {}, update: () => {}, phaseNames: () => ['greet'], phaseIndex: () => 0 })
  const game = {
    readingQuest: quest, player, elf, course, charms: [{ flying: false }], time: 0, story,
    ceremony: { phase: 'idle', phaseTime: 0 },
  } as unknown as Game.Game
  return { game, quest, player, elf, course }
}

function drive(pilot: StoryAutopilot.StoryAutopilot, f: Fake, input: InputState.InputState, steps = 1, now = 0): boolean {
  const out = Pointer.createPointerAim()
  let aimed = false
  for (let i = 0; i < steps; i++) aimed = StoryAutopilot.drive(pilot, f.game, input, dt, now + i * dt, out)
  return aimed
}

const down = (input: InputState.InputState, a: number): boolean => InputState.isDown(input, a)

describe('Autopilots', () => {
  test('the meadow\'s story has StoryAutopilot, the finale FinaleAutopilot (testEachStoryHasItsOwnAutopilotOrNone)', () => {
    expect(Autopilots.make(Meadow.meadow(), false)).not.toBeNull()
    expect(log).toEqual(['[autopilot] on'])
    // (`TreeFoot.treeFoot()` needs the tree's layout, not ported yet: a level with the finale's story.)
    expect(Autopilots.make({ ...Meadow.meadow(), id: 'treeFoot', story: 'finale' } as Level.Level, true)).not.toBeNull()
    expect(log[1]).toBe('[autopilot] on (the finale) (pausing at beats)')
  })

  test('a story without one is played by hand, and says so', () => {
    const level = { ...Meadow.meadow(), id: 'seam-test', story: 'seam' } as Level.Level
    expect(Autopilots.make(level, false)).toBeNull()
    expect(log).toEqual(['[autopilot] the seam-test level (story "seam") has no autopilot yet: play it by hand'])
  })

  test('the clouds and the castle have CloudsAutopilot', () => {
    expect(Autopilots.make(Clouds.clouds(), false)).not.toBeNull()
    expect(Autopilots.make(Clouds.castle(), true)).not.toBeNull()
    expect(log).toEqual(['[autopilot] on (the clouds)', '[autopilot] on (the clouds) (pausing at beats)'])
  })

  test.todo('the tree and the dragons have theirs (needs ClimbAutopilot, DragonsAutopilot)', () => {
    expect(Autopilots.make(Tree.tree(), false)).not.toBeNull()
    expect(Autopilots.make(Dragons.dragons(), false)).not.toBeNull()
    expect(Autopilots.make(Dragons.dragonBoss(), false)).not.toBeNull()
  })
})

describe('StoryAutopilot', () => {
  test('it waits a moment, then walks right to the elf, logging "start"', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    drive(pilot, f, input, Math.round(1.0 / dt))
    expect(down(input, Action.right)).toBe(false)
    expect(StoryAutopilot.beatsSeen(pilot).has('start')).toBe(true)
    expect(log.some((l) => l.startsWith('[beat] start t=0.00 phase=greet x=0'))).toBe(true)
    drive(pilot, f, input, Math.round(0.3 / dt))
    expect(down(input, Action.right)).toBe(true)
    f.player.x = 470                                // within 190 of him: stop
    drive(pilot, f, input)
    expect(down(input, Action.right)).toBe(false)
  })

  test('each beat is logged once, and with beatPause the game holds still 1.4 s there', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(true)
    const input = InputState.create(Controls.ACTION_COUNT)
    expect(log[0]).toBe('[autopilot] on (pausing at beats)')
    f.quest.phase = 'hello'
    f.quest.phaseTime = 0.7
    drive(pilot, f, input)
    drive(pilot, f, input)
    expect(log.filter((l) => l.startsWith('[beat] elfHello')).length).toBe(1)
    let held = 0
    while (StoryAutopilot.holding(pilot, dt)) held += 1
    expect(held).toBe(169)                      // 1.4 s counted down in Float
    expect(StoryAutopilot.holding(pilot, dt)).toBe(false)
  })

  test('the wings flying off is a beat 0.7 s after the first charm takes off', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    ;(f.game.charms[0] as { flying: boolean }).flying = true
    drive(pilot, f, input, Math.round(0.6 / dt))
    expect(StoryAutopilot.beatsSeen(pilot).has('wingsFlyOff')).toBe(false)
    drive(pilot, f, input, Math.round(0.2 / dt))
    expect(StoryAutopilot.beatsSeen(pilot).has('wingsFlyOff')).toBe(true)
  })

  test('over a plain gap she runs, then jumps running 110 before its edge, holding it a quarter second', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    f.quest.phase = 'seek'
    f.course.gaps = [Span.create(1000, 1200)]
    f.course.terrain = Terrain.create(0, f.course.gaps)
    f.player.x = 600
    drive(pilot, f, input)
    expect([down(input, Action.right), down(input, Action.run), down(input, Action.jump)]).toEqual([true, true, false])
    f.player.x = 895
    drive(pilot, f, input)
    expect([down(input, Action.right), down(input, Action.run), down(input, Action.jump)]).toEqual([true, true, true])
    f.player.grounded = false
    f.player.x = 1050                              // over the gap: a beat (it's under 400 wide)
    drive(pilot, f, input, Math.round(0.4 / dt))
    expect(StoryAutopilot.beatsSeen(pilot).has('gapJump')).toBe(true)
    expect(down(input, Action.jump)).toBe(true)
  })

  test('leading, she stays behind the elf until he waits for her', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    f.quest.phase = 'lead'
    f.quest.phaseTime = 2
    f.course.gaps = [Span.create(3000, 3200)]
    f.player.x = 800
    f.elf.x = 1000                                 // she's within 260 of him, well before the gap
    drive(pilot, f, input)
    expect(down(input, Action.right)).toBe(false)
    expect(StoryAutopilot.beatsSeen(pilot).has('elfLeading')).toBe(true)
    f.elf.leadState = 'wait'
    drive(pilot, f, input)
    expect(down(input, Action.right)).toBe(true)
  })

  test('in the field she walks up to the first decoy and catches it, then lets the knock pass', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    f.quest.phase = 'seek'
    const decoy = { x: 2000, isTarget: false, isActive: true }
    const target = { x: 3000, isTarget: true, isActive: true }
    f.quest.field = { started: true, target, things: [decoy, target] }
    f.player.x = 1000
    drive(pilot, f, input)
    expect([down(input, Action.right), down(input, Action.run)]).toEqual([true, true])
    expect(StoryAutopilot.beatsSeen(pilot).has('decoys')).toBe(false)
    f.player.x = 1500
    drive(pilot, f, input)
    expect([down(input, Action.right), down(input, Action.run)]).toEqual([true, false])
    expect(StoryAutopilot.beatsSeen(pilot).has('decoys')).toBe(true)
    f.player.x = 2000 - 140
    drive(pilot, f, input)
    expect(down(input, Action.capture)).toBe(true)
    drive(pilot, f, input, Math.round(0.3 / dt))
    expect(down(input, Action.capture)).toBe(false)
    expect(StoryAutopilot.beatsSeen(pilot).has('wrongCatch')).toBe(true)
    drive(pilot, f, input, Math.round(1.5 / dt))
    expect(down(input, Action.right)).toBe(false)  // the knock and the dizzy stars pass
    drive(pilot, f, input, Math.round(0.5 / dt))
    expect(down(input, Action.right)).toBe(true)   // on to the right one
  })

  test('she stops 140 before a decoy to catch it: 161 short she still walks, 159 short she catches', () => {
    for (const [short, catches] of [[161, false], [159, true]] as const) {
      const f = meadowGame()
      const pilot = StoryAutopilot.create(false)
      const input = InputState.create(Controls.ACTION_COUNT)
      f.quest.phase = 'seek'
      const decoy = { x: 2000, isTarget: false, isActive: true }
      f.quest.field = { started: true, target: { x: 3000, isTarget: true, isActive: true }, things: [decoy] }
      f.player.x = decoy.x - short
      drive(pilot, f, input)
      expect([down(input, Action.capture), down(input, Action.right)]).toEqual([catches, !catches])
    }
  })

  test('the walk off: walkingOff, blurring, then done (and it has finished)', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    f.quest.phase = 'walkOff'
    f.quest.phaseTime = 1.1
    f.quest.ending = 0.6
    drive(pilot, f, input)
    expect(StoryAutopilot.finished(pilot)).toBe(false)
    f.quest.ending = 1
    drive(pilot, f, input)
    expect([...StoryAutopilot.beatsSeen(pilot)]).toEqual(['walkingOff', 'blurring', 'done'])
    expect(StoryAutopilot.finished(pilot)).toBe(true)
    expect(StoryAutopilot.levelAutopilot(pilot).finished()).toBe(true)
  })

  test('given another story it holds nothing', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    drive(pilot, f, input, Math.round(1.5 / dt))
    expect(down(input, Action.right)).toBe(true)
    ;(f.game as { readingQuest: unknown }).readingQuest = null
    expect(drive(pilot, f, input)).toBe(false)
    expect(down(input, Action.right)).toBe(false)
  })

  test('a step of driving allocates nothing (beats already seen)', () => {
    const f = meadowGame()
    const pilot = StoryAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    f.quest.phase = 'seek'
    f.course.gaps = [Span.create(100000, 100200)]
    f.player.x = 600
    const out = Pointer.createPointerAim()
    for (let i = 0; i < 200; i++) StoryAutopilot.drive(pilot, f.game, input, dt, i * dt, out)
    // The least growth over three windows (reading the heap's size can itself add a block once).
    let least = Infinity
    for (let w = 0; w < 3; w++) {
      Bun.gc(true)
      const before = heapStats().heapCapacity
      for (let i = 0; i < 20000; i++) {
        f.player.x = 600 + (i % 2) * 99000           // runs, then jumps: keys change every step
        StoryAutopilot.drive(pilot, f.game, input, dt, i * dt, out)
        StoryAutopilot.holding(pilot, dt)
      }
      least = Math.min(least, heapStats().heapCapacity - before)
    }
    expect(least).toBe(0)
  })
  // AutoReader's timings run in tests/app/host.mocked.ts ("AutoReader"), on a stand-in sign.
})

describe('AutoFiller', () => {
  test('the whole sentence read the gaps way: the grown-up\'s ok 0.5 s later, logged "sentenceRead"', () => {
    const filler = AutoFiller.create()
    const turn = { phase: 'readAll' } as unknown as ReadingTurn.ReadingTurn
    let oks = 0
    const beats: string[] = []
    const out = Pointer.createPointerAim()
    for (let i = 0; i < Math.round(0.45 / dt); i++) AutoFiller.fill(filler, turn, dt, i * dt, () => void (oks += 1), (b) => void beats.push(b), out)
    expect(oks).toBe(0)
    for (let i = 0; i < Math.round(0.1 / dt); i++) AutoFiller.fill(filler, turn, dt, i * dt, () => void (oks += 1), (b) => void beats.push(b), out)
    expect(oks).toBe(1)
    expect(beats).toEqual(['sentenceRead'])
    ;(turn as { phase: string }).phase = 'idle'
    expect(AutoFiller.fill(filler, turn, dt, 0, () => {}, () => {}, out)).toBe(false)
    expect(filler.readFor).toBe(0)
  })

  // Catching flying letters and dragging them into the gaps: tests/app/host.mocked.ts ("AutoFiller").
})

describe('FinaleAutopilot', () => {
  /** A finale game with just what `FinaleAutopilot.drive` reads. */
  function finaleGame(): { game: Game.Game; finale: FinaleStory.FinaleStory; player: { x: number; y: number; levitating: boolean; grounded: boolean } } {
    const finale = { phase: 'arrive', phaseTime: 0, ending: 0, answer: -1, storyRecord: null } as unknown as FinaleStory.FinaleStory
    const story = FinaleStory.story(finale)
    const player = { x: -80, y: -1000, levitating: true, grounded: false }
    const game = { story, player, time: 0 } as unknown as Game.Game
    return { game, finale, player }
  }

  test('the finale\'s beats, in order, to "done"', () => {
    const { game, finale, player } = finaleGame()
    const pilot = FinaleAutopilot.create(false)
    const input = InputState.create(Controls.ACTION_COUNT)
    const out = Pointer.createPointerAim()
    const at = (phase: FinaleStory.Phase, t: number): boolean => {
      finale.phase = phase
      finale.phaseTime = t
      return FinaleAutopilot.drive(pilot, game, input, dt, 0, out)
    }
    at('arrive', 1.0)
    expect(FinaleAutopilot.beatsSeen(pilot).size).toBe(0)
    at('arrive', 1.5)
    player.levitating = false
    player.grounded = true
    at('arrive', 3.3)
    at('gift', 0.7)
    at('party', 0.6)
    at('thanks', 1.6)
    at('yes', 1.1)
    at('flyOff', 0.9)
    finale.ending = 0.6
    at('flyOff', 1.5)
    expect(FinaleAutopilot.finished(pilot)).toBe(false)
    expect(at('end', 0)).toBe(false)
    expect([...FinaleAutopilot.beatsSeen(pilot)])
      .toEqual(['floatingDown', 'landed', 'wingsGlide', 'wingsOn', 'pipThanks', 'yes', 'flyingOff', 'fading', 'done'])
    expect(FinaleAutopilot.finished(pilot)).toBe(true)
    expect(log.some((l) => l.startsWith('[beat] landed t=0.00 phase=arrive x=-80 y=-1000'))).toBe(true)
  })

  test('nothing for any other story', () => {
    const pilot = FinaleAutopilot.create(false)
    const game = { story: Story.withDefaults({ start: () => {}, update: () => {} }) } as unknown as Game.Game
    expect(FinaleAutopilot.drive(pilot, game, InputState.create(Controls.ACTION_COUNT), dt, 0, Pointer.createPointerAim())).toBe(false)
    expect(FinaleAutopilot.beatsSeen(pilot).size).toBe(0)
  })

  test('with beatPause the game holds 1.4 s at a beat', () => {
    const { game, finale } = finaleGame()
    const pilot = FinaleAutopilot.create(true)
    finale.phase = 'gift'
    finale.phaseTime = 1
    FinaleAutopilot.drive(pilot, game, InputState.create(Controls.ACTION_COUNT), dt, 0, Pointer.createPointerAim())
    let held = 0
    while (FinaleAutopilot.holding(pilot, dt)) held += 1
    expect(held).toBe(169)                      // 1.4 s counted down in Float
  })

  // The taps on "No" then "Yes": tests/app/host.mocked.ts ("FinaleAutopilot's taps").
})
