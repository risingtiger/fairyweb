// Nothing allocates on the frame path (docs/PORTING.md §4): `Game.step` + `Game.render` + `Game.syncHud`
// over a level with a course (the islands, the gap views, the rescue, the left wall, the exit's island
// and door, her flight warning), between worlds, and over a level with its own backdrop, playfield
// walls and exit platform; and on their own `ObstacleCourse`'s, `LevelExit`'s and the walls' per-step
// and per-frame functions — measured the way tests/engine/render/allocation.test.ts measures the
// renderer (JSC's heapCapacity across windows of 2 000 frames after a full collection must stay put).
//
// The packages the game composes are still being ported, so their functions are replaced here by
// stand-ins that allocate nothing (the real modules' constants stay): what is measured is this
// package's code and the engine's (the real Quads, headless, the real camera, parallax and terrain).
// Module mocks are process-wide, so this file runs in its own process (allocation.test.ts spawns
// `bun test ./tests/game/core/allocation.stubbed.ts`).
import { expect, mock, test } from 'bun:test'
import { heapStats } from 'bun:jsc'

type Rec = Record<string, unknown>
const real = async (path: string): Promise<Rec> => (await import(path)) as Rec
const noop = (): void => {}

// The cast, the spectacle and the stories' helpers, as stand-ins.
const PlayerReal = await real('../../../src/game/actors/player')
mock.module('../../../src/game/actors/player', () => ({
  ...PlayerReal,
  create: () => stubPlayer(),
  createSheet: () => stubPlayer(),
  reset: (p: StubPlayer, x: number, y: number, facing: number) => {
    p.x = x
    p.y = y
    p.facing = facing
  },
  setFlight: noop,
  step: (p: StubPlayer, dt: number) => {
    p.prevX = p.x
    p.x += 300 * dt
    p.flying = true
    p.flightLeft -= dt
    if (p.flightLeft < 0) p.flightLeft = 3
    p.idleTime = 0
  },
  updatePose: (p: StubPlayer) => {
    p.pose.x = p.x
    p.pose.feetY = p.y
  },
  drawShadow: noop, drawBody: noop,
  flightFraction: (p: StubPlayer) => p.flightLeft / 3,
  clampLeft: (p: StubPlayer, w: number) => {
    if (p.x < w) p.x = w
  },
  clampRight: (p: StubPlayer, w: number) => {
    if (p.x > w) p.x = w
  },
  levitate: (p: StubPlayer) => {
    p.levitating = true
  },
  release: (p: StubPlayer) => {
    p.levitating = false
  },
  walk: noop, backPoint: (_p: StubPlayer, out: unknown) => out,
}))
type StubPlayer = {
  x: number; y: number; prevX: number; vx: number; facing: number; still: boolean; flying: boolean; levitating: boolean
  idleTime: number; hidden: boolean; flightLeft: number; grounded: boolean; supportPlatform: number | null; ceilingY: number
  events: unknown; pose: { x: number; feetY: number }
}
function stubPlayer(): StubPlayer {
  return { x: 0, y: 0, prevX: 0, vx: 300, facing: 1, still: false, flying: false, levitating: false, idleTime: 0, hidden: false,
    flightLeft: 3, grounded: true, supportPlatform: null, ceilingY: -2160, events: null, pose: { x: 0, feetY: 0 } }
}
const NpcReal = await real('../../../src/game/actors/npc')
mock.module('../../../src/game/actors/npc', () => ({
  ...NpcReal, create: (x: number) => ({ x, y: 0, herIdle: 0 }), createSheets: (x: number) => ({ x, y: 0, herIdle: 0 }),
  update: noop, drawShadow: noop, draw: noop,
}))
const SidekickReal = await real('../../../src/game/actors/sidekick')
mock.module('../../../src/game/actors/sidekick', () => ({
  ...SidekickReal, create: () => ({ x: 0, y: 0, onTrail: null }), reset: noop, update: noop, updatePose: noop, draw: noop,
  react: noop,
}))
const WingStyle = await import('../../../src/game/prizes/wingStyle')
const FlightAbility = await import('../../../src/game/prizes/flightAbility')
const limited = FlightAbility.create(-720, 3)
mock.module('../../../src/game/prizes/wingStyle', () => ({
  ...WingStyle, named: (id: string) => WingStyle.all.find((s) => s.id === id) ?? null,
}))
const WingsReal = await real('../../../src/game/prizes/wings')
type StubWings = { owned: unknown[]; worn: boolean; onFlap: unknown }
mock.module('../../../src/game/prizes/wings', () => ({
  ...WingsReal,
  create: (): StubWings => ({ owned: [], worn: false, onFlap: null }),
  earn: (w: StubWings) => {
    w.owned = [WingStyle.purple]
    w.worn = true
    return true
  },
  art: () => null, flight: () => limited, update: noop, bodyLift: () => 0, draw: noop, celebrate: noop,
  cycle: (w: StubWings) => {
    w.worn = !w.worn
    return true
  },
  style: () => WingStyle.purple,
}))
const WingCharmReal = await real('../../../src/game/prizes/wingCharm')
mock.module('../../../src/game/prizes/wingCharm', () => ({
  ...WingCharmReal,
  create: (style: unknown, x: number, y: number) => ({ style, x, y, flying: true, hidden: false, collected: false,
    excitement: null, onCollected: null }),
  update: noop, draw: noop, currentY: (c: { y: number }) => c.y,
}))
const ParticlePool = await import('../../../src/engine/fx/particlePool')
const EffectsReal = await real('../../../src/game/fx/effects')
mock.module('../../../src/game/fx/effects', () => ({
  ...EffectsReal, create: () => ({ particles: ParticlePool.create(16), time: 0, showsMotes: true }),
  headAt: noop, update: noop, updateMotes: noop, draw: noop, trail: noop, poof: noop, earnBurst: noop,
}))
const PartyReal = await real('../../../src/game/fx/party')
mock.module('../../../src/game/fx/party', () => ({ ...PartyReal, create: () => ({}), update: noop, drawBehind: noop, drawFront: noop }))
const CeremonyReal = await real('../../../src/game/fx/ceremony')
mock.module('../../../src/game/fx/ceremony', () => ({
  ...CeremonyReal, create: () => ({}), busy: () => false, cameraY: () => null, update: noop, drawBehind: noop, drawFront: noop,
}))
const ObjectArtReal = await real('../../../src/game/fx/objectArt')
mock.module('../../../src/game/fx/objectArt', () => ({ ...ObjectArtReal, create: () => null, installSkins: noop }))
const MeadowArtReal = await real('../../../src/game/reading/meadowArt')
mock.module('../../../src/game/reading/meadowArt', () => ({ ...MeadowArtReal, create: () => null }))
const SkyAtlasReal = await real('../../../src/game/clouds/skyAtlas')
mock.module('../../../src/game/clouds/skyAtlas', () => ({ ...SkyAtlasReal, create: () => null }))
const SkySightArtReal = await real('../../../src/game/pool/skySightArt')
mock.module('../../../src/game/pool/skySightArt', () => ({ ...SkySightArtReal, load: () => null }))
const ReadingQuestReal = await real('../../../src/game/quest/readingQuest')
mock.module('../../../src/game/quest/readingQuest', () => ({ ...ReadingQuestReal, fromStory: () => null }))
const StoryReal = await real('../../../src/game/quest/story')
type View = { x: number; y: number; width: number; height: number }
mock.module('../../../src/game/quest/story', () => ({
  ...StoryReal,
  setQuestViewCamera: (out: View, v: View) => {
    out.x = v.x
    out.y = v.y
    out.width = v.width
    out.height = v.height
    return out
  },
}))
const StarOrbsReal = await real('../../../src/game/fx/starOrbs')
mock.module('../../../src/game/fx/starOrbs', () => ({ ...StarOrbsReal, draw: noop }))
const OrbDoorReal = await real('../../../src/game/fx/orbDoor')
mock.module('../../../src/game/fx/orbDoor', () => ({
  ...OrbDoorReal, create: () => ({ open: 0, hint: 0, glare: 0, time: 0, art: null }), update: noop, drawAura: noop, draw: noop,
}))
const BetweenWorldsReal = await real('../../../src/game/fx/betweenWorlds')
mock.module('../../../src/game/fx/betweenWorlds', () => ({
  ...BetweenWorldsReal, create: () => ({ time: 0 }), reset: noop, update: noop, draw: noop,
}))
const HudModelReal = await real('../../../src/hud/hudModel')
type StubHud = { flight: number; stars: number; starGoal: number }
mock.module('../../../src/hud/hudModel', () => ({
  ...HudModelReal,
  setFlight: (hud: StubHud, v: number) => {
    hud.flight = v
  },
  setStars: (hud: StubHud, v: number) => {
    hud.stars = v
  },
  setStarGoal: (hud: StubHud, v: number) => {
    hud.starGoal = v
  },
}))

const Quads = await import('../../../src/engine/render/quads')
const Texture = await import('../../../src/engine/render/texture')
const Color = await import('../../../src/engine/render/color')
const Terrain = await import('../../../src/engine/physics/terrain')
const ParallaxBackground = await import('../../../src/engine/render/parallaxBackground')
const ParallaxLayer = await import('../../../src/engine/render/parallaxLayer')
const InputState = await import('../../../src/engine/input/inputState')
const { closed } = await import('../../../src/engine/core/closedRange')
const Assets = await import('../../../src/game/assets')
const Controls = await import('../../../src/game/config/controls')
const Game = await import('../../../src/game/game')
const Level = await import('../../../src/game/world/level')
const LevelExit = await import('../../../src/game/world/levelExit')
const LeftWall = await import('../../../src/game/world/leftWall')
const SideWalls = await import('../../../src/game/world/sideWalls')
const ObstacleCourse = await import('../../../src/game/world/obstacleCourse')
const Meadow = await import('../../../src/game/world/meadow')
type StoryT = import('../../../src/game/quest/story').Story
type GameT = import('../../../src/game/game').Game
type HudT = import('../../../src/hud/hudModel').HudModel
type PlayerT = import('../../../src/game/actors/player').Player
type CameraTarget = import('../../../src/engine/render/camera').CameraTarget

/** Measures `frame` as the renderer's allocation test does: the quietest of three windows of 2 000 frames, bytes. */
function quietestWindow(frame: (i: number) => void): number {
  for (let i = 0; i < 300; i++) frame(i) // warm up: JIT, lazily grown arrays, one-time warnings
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 2000; i++) frame(i)
    windows.push(heapStats().heapCapacity - before)
  }
  console.log(`  windows (bytes): ${windows.join(', ')}`)
  return Math.min(...windows)
}

/** A story with every hook, allocating nothing: `start` and the backdrop are the scenario's. */
function fakeStory(start: (game: GameT) => void, backdrop: boolean): StoryT {
  const copyTarget = (base: CameraTarget, out: CameraTarget): CameraTarget => {
    out.x = base.x + 100
    out.y = base.y
    out.vx = base.vx
    out.facing = base.facing
    out.frozen = base.frozen
    out.flying = base.flying
    out.ceremonyY = base.ceremonyY
    return out
  }
  return {
    start, update: noop, makeCamera: () => null, starSwirl: () => null, beforePlayer: noop, afterPlayer: noop,
    cameraTarget: copyTarget, drawBackdrop: () => backdrop, drawWorld: noop, drawWorldAlpha: noop, drawFront: noop,
    drawScreen: noop, phaseNames: () => ['play'], phaseIndex: () => 0, phaseTime: () => 0, talking: () => false,
    skipTalk: noop, grownUpOk: noop, grownUpNo: noop, canSkipReading: () => true, skipReading: noop, confirmReading: noop,
    readingMode: () => 'wholeSentence', wantsPad: () => false, musicSet: () => null, musicHushed: () => false,
    ending: () => 0, whiteout: () => 0, attacked: noop, captured: noop,
  }
}

function stubHud(): HudT {
  return { talking: false, canSkipReading: true, flight: -1, ending: 0, whiteout: 0, stars: 0, starGoal: 0, sentenceId: '',
    sentenceLocked: false, wingName: '', wingsWorn: false, levelReadingMode: 'wholeSentence' } as unknown as HudT
}

function meadowAssets(): import('../../../src/game/assets').Assets {
  const strip = (name: string): import('../../../src/engine/render/texture').Texture => Texture.create(null, name, 2172, 724, true)
  const bg = ParallaxBackground.create([
    ParallaxLayer.create(strip('sky'), 1080 / 724, -875, 0.04, 0.05),
    ParallaxLayer.create(strip('hills'), 1.15, -705, 0.22, 0.2, 0.82, Color.rgb(170, 205, 245), 0.26),
    ParallaxLayer.create(strip('ground'), 1.474, -366 * 1.474, 1, 1, 1, Color.WHITE, 0, 0, true),
  ])
  return Assets.create(bg, null, null, null, null, [], null)
}

function runFrames(game: GameT, input: import('../../../src/engine/input/inputState').InputState, r: import('../../../src/engine/render/quads').Quads) {
  let now = 1000
  return (i: number): void => {
    InputState.set(input, Controls.Action.right, i % 20 < 10, InputState.InputSource.script, 1, now)
    for (let s = 0; s < 2; s++) {
      now += 1 / 120
      Game.step(game, 1 / 120, now, input, null)
    }
    InputState.clearEdges(input)
    Quads.beginFrame(r)
    Game.render(game, r, 0.5)
    Quads.endFrame(r)
    Game.syncHud(game)
  }
}

test('a frame of a level with a course, her flight warning and the exit allocates nothing', () => {
  const level = Level.create({ ...Meadow.meadow(), charms: [{ style: 'purple', x: 270, y: -740 }], startWings: ['purple'] })
  const game = Game.create(level, meadowAssets(), stubHud(), null, null, null, () => fakeStory((g) => {
    ObstacleCourse.start(g.course, 650)
    Game.storyShowExit(g)
  }, false))
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  const input = InputState.create(Controls.ACTION_COUNT)
  const frame = runFrames(game, input, r)
  frame(0)
  expect(game.course.islands.length).toBe(3)
  expect(LevelExit.isShown(game.exit)).toBe(true)
  expect(quietestWindow(frame)).toBe(0)
  expect(r.quadCount).toBeGreaterThan(10)
  // The measured frames went through the warning (she flies on limited wings, running low and refilling).
  let warned = 0
  for (let i = 0; i < 400; i++) {
    frame(i)
    if (Game.flightWarning(game) > 0) warned += 1
  }
  expect(warned).toBeGreaterThan(50)
}, 60_000)

test('a frame between worlds allocates nothing', () => {
  const game = Game.create(Meadow.meadow(), meadowAssets(), stubHud(), null, null, null, () => fakeStory((g) => {
    Game.storyShowExit(g)
  }, false))
  game.exit.state = LevelExit.State.between
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  expect(quietestWindow(runFrames(game, InputState.create(Controls.ACTION_COUNT), r))).toBe(0)
}, 60_000)

test('a frame of a level with its own backdrop, playfield walls and exit platform allocates nothing', () => {
  const level = Level.create({
    id: 'seam-test', world: 'test', skyColor: Color.rgb(10, 20, 30), restY: -335, layers: [], playerStart: { x: -260, y: 0 },
    playerFacing: 1, story: 'fake', makeStory: () => { throw new Error('unused') },
    exit: Level.createExitDef({ swing: 0, period: 7, placement: 'story', arriveDrop: 300, arriveTime: 1, reach: 272 }),
    startWings: ['purple'], flight: FlightAbility.create(-20000, 2.2), worldCeiling: -20000, playfield: closed(-1440, 1440),
    hasElf: false,
  })
  const game = Game.create(level, Assets.headless(), stubHud(), null, null, null, () => fakeStory((g) => {
    g.exit.platformDrawer = { drawExitPlatform: noop }
    Game.storyShowExitAt(g, 400, -600)
  }, true))
  expect(game.sideWalls).not.toBeNull()
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  expect(quietestWindow(runFrames(game, InputState.create(Controls.ACTION_COUNT), r))).toBe(0)
}, 60_000)

test('ObstacleCourse: update, the rescue and drawing allocate nothing', () => {
  const terrain = Terrain.create()
  const course = ObstacleCourse.create(Meadow.meadow().course, terrain)
  ObstacleCourse.start(course, 650)
  const p = stubPlayer()
  const player = p as unknown as PlayerT
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  const views = [{ x: 1300, y: -335, width: 1440, height: 1080 }, { x: 3500, y: -335, width: 1440, height: 1080 }]
  const frame = (i: number): void => {
    for (let s = 0; s < 2; s++) {
      ObstacleCourse.update(course, 1 / 120)
      // In and out of the first gap: caught, carried, let go.
      p.x = 1880 + (i % 200)
      p.y = i % 200 < 100 ? 150 : 0
      p.grounded = p.y === 0
      if (i % 200 === 150) p.levitating = false
      ObstacleCourse.rescue(course, player, 1 / 120)
    }
    Quads.beginFrame(r)
    for (const v of views) {
      ObstacleCourse.drawBeneath(course, r, v)
      ObstacleCourse.drawBehind(course, r, v, 0.5)
      ObstacleCourse.drawFront(course, r, v)
    }
    Quads.endFrame(r)
    ObstacleCourse.gapBetween(course, 0, 5000)
  }
  expect(quietestWindow(frame)).toBe(0)
}, 60_000)

test('LevelExit: update, direct through every state, and drawing allocate nothing', () => {
  const def = Level.createExitDef({ ahead: 3200, surfaceY: -470, swing: 360, period: 7 })
  const exit = LevelExit.create(def, {} as never, { play: noop })
  const terrain = Terrain.create()
  const p = stubPlayer()
  const player = p as unknown as PlayerT
  LevelExit.appear(exit, 1000, terrain)
  exit.onThrough = noop
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  const v = { x: 4200, y: -600, width: 1440, height: 1080 }
  const out = { x: 0, y: 0 }
  const frame = (i: number): void => {
    for (let s = 0; s < 2; s++) {
      LevelExit.update(exit, 1 / 120)
      p.x = exit.island.x - 40
      p.y = exit.island.surfaceY
      LevelExit.direct(exit, player, 1 / 120)
    }
    // Every state in turn, over and over (a state each 400 frames).
    if (i % 400 === 0) exit.state = ((exit.state % 6) + 1) as typeof exit.state
    Quads.beginFrame(r)
    LevelExit.drawBehind(exit, r, v, 0.5)
    LevelExit.drawFlash(exit, r, v)
    LevelExit.drawBetween(exit, r, v, 0.5)
    Quads.endFrame(r)
    LevelExit.doorMiddle(exit, out)
    LevelExit.standsOn(exit, player)
    LevelExit.arrivalLift(exit)
  }
  expect(quietestWindow(frame)).toBe(0)
}, 60_000)

test('the walls: update and drawing allocate nothing', () => {
  const wall = LeftWall.create()
  const walls = SideWalls.create(closed(-1440, 1440))
  const p = stubPlayer()
  const player = p as unknown as PlayerT
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2048, 1536)
  const v = { x: 0, y: -335, width: 1440, height: 1080 }
  const frame = (i: number): void => {
    p.x = -1500 + (i % 3000)
    LeftWall.update(wall, player, 1440)
    SideWalls.update(walls, player)
    v.x = p.x
    Quads.beginFrame(r)
    LeftWall.draw(wall, r, v, p.x)
    SideWalls.draw(walls, r, v, p.x)
    Quads.endFrame(r)
    if (i % 1000 === 0) LeftWall.reset(wall, p.x)
  }
  expect(quietestWindow(frame)).toBe(0)
}, 60_000)
