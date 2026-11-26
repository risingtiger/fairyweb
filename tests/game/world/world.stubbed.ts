// The world's per-step and per-frame code against the real Swift, call for call (golden.json, made by
// swift-golden/generate.ts from ObstacleCourse.swift, LevelExit.swift, LeftWall.swift and
// SideWalls.swift): the course's layout, islands, rescue and drawing; the exit's states, hint, door,
// flash, float between worlds and drawing, ahead of her and where the story says; both kinds of wall.
//
// The packages these files lean on (the player, the effects, the door, the space between worlds, the
// renderer, the painted islands) are replaced here by stand-ins that record what they are asked —
// the same ones swift-golden/Stubs.swift gives the Swift — so this file runs in its own process
// (`bun test ./tests/game/world/world.stubbed.ts`, spawned by world.golden.test.ts): module mocks are
// process-wide.
import { expect, mock, test } from 'bun:test'
import type * as ColorType from '../../../src/engine/render/color'
import golden from './golden.json'

type Call = (string | number | boolean | null | Call)[]
const log: Call[] = []
const take = (): Call[] => log.splice(0, log.length)
const d = (x: number): number => x
const o = (x: number | null): number | null => x
const color = (c: ColorType.Color): number[] => [c.r, c.g, c.b, c.a]

/** The stand-in player: a plain record, and the moves the world asks of her, recorded. */
type StubPlayer = {
  x: number; y: number; facing: number; grounded: boolean; still: boolean; levitating: boolean
  supportPlatform: number | null; walkTarget: number | null; floatX: number | null; floatY: number
}
function stubPlayer(): StubPlayer {
  return { x: 0, y: 0, facing: 1, grounded: true, still: false, levitating: false, supportPlatform: null, walkTarget: null,
    floatX: null, floatY: 0 }
}

// The real modules first (their constants stay), then the stand-ins over their functions.
const real: Record<string, object> = {
  'actors/player': await import('../../../src/game/actors/player'),
  'fx/effects': await import('../../../src/game/fx/effects'),
  'fx/orbDoor': await import('../../../src/game/fx/orbDoor'),
  'fx/betweenWorlds': await import('../../../src/game/fx/betweenWorlds'),
  'reading/meadowArt': await import('../../../src/game/reading/meadowArt'),
  'clouds/cloudsArt': await import('../../../src/game/clouds/cloudsArt'),
  quads: await import('../../../src/engine/render/quads'),
}

mock.module('../../../src/game/actors/player', () => ({
  ...real['actors/player'],
  levitate: (p: StubPlayer, toY: number, x: number | null) => {
    p.levitating = true
    p.floatX = x
    p.floatY = toY
    log.push(['levitate', d(toY), o(x)])
  },
  release: (p: StubPlayer) => {
    p.levitating = false
    log.push(['release'])
  },
  walk: (p: StubPlayer, x: number | null) => {
    p.walkTarget = x
    log.push(['walk', o(x)])
  },
  clampLeft: (p: StubPlayer, wallX: number) => {
    if (p.x < wallX) p.x = wallX
    log.push(['clampLeft', d(wallX)])
  },
  clampRight: (p: StubPlayer, wallX: number) => {
    if (p.x > wallX) p.x = wallX
    log.push(['clampRight', d(wallX)])
  },
}))
mock.module('../../../src/game/fx/effects', () => ({
  ...real['fx/effects'],
  create: () => ({}),
  earnBurst: (_fx: unknown, x: number, y: number, c: ColorType.Color) => log.push(['earnBurst', x, y, c.r, c.g, c.b]),
  poof: (_fx: unknown, x: number, y: number) => log.push(['poof', x, y]),
  trail: (_fx: unknown, x: number, y: number) => log.push(['trail', x, y]),
}))
mock.module('../../../src/game/fx/orbDoor', () => ({
  ...real['fx/orbDoor'],
  Tuning: { width: 330, height: 520 },
  middle: { x: 0, y: -0.47 * 520 },
  create: () => ({ open: 0, hint: 0, glare: 0, time: 0, art: null }),
  update: () => {},
  drawAura: (_door: unknown, _r: unknown, x: number, y: number, alpha = 1) => log.push(['doorAura', x, y, alpha]),
  draw: (_door: unknown, _r: unknown, x: number, y: number, alpha = 1) => log.push(['door', x, y, alpha]),
}))
mock.module('../../../src/game/fx/betweenWorlds', () => ({
  ...real['fx/betweenWorlds'],
  create: () => ({ time: 0 }),
  reset: () => log.push(['space.reset']),
  update: () => {},
  draw: (_bw: unknown, _r: unknown, view: { x: number; y: number }, alpha = 1) => log.push(['space.draw', view.x, view.y, alpha]),
}))
mock.module('../../../src/game/reading/meadowArt', () => ({
  ...real['reading/meadowArt'],
  atlas: 'meadow-things', folder: 'sprites/meadow-things',
  island: (_art: unknown, seed: number) => ({ id: 100 + seed }),
}))
mock.module('../../../src/game/clouds/cloudsArt', () => ({
  ...real['clouds/cloudsArt'],
  atlasPart: (_r: unknown, _t: unknown, f: { id: number }, x: number, y: number, width: number, _h: number | null = null,
    _rotation = 0, c: ColorType.Color = WHITE) => log.push(['atlasPart', f.id, x, y, width, ...color(c)]),
}))
const WHITE = { r: 1, g: 1, b: 1, a: 1 }
mock.module('../../../src/engine/render/quads', () => ({
  ...real['quads'],
  shape: (_r: unknown, shape: number, x: number, y: number, w: number, h: number, c: ColorType.Color, alpha = 1, blend = 0,
    param = 0, rotation = 0) => log.push(['shape', shape, x, y, w, h, c.r, c.g, c.b, c.a * alpha, blend, param, rotation]),
  beginGlowLayer: () => log.push(['beginGlow']),
  endGlowLayer: () => log.push(['endGlow']),
}))

const GameLoop = await import('../../../src/engine/core/gameLoop')
const Terrain = await import('../../../src/engine/physics/terrain')
const Level = await import('../../../src/game/world/level')
const ObstacleCourse = await import('../../../src/game/world/obstacleCourse')
const LevelExit = await import('../../../src/game/world/levelExit')
const LeftWall = await import('../../../src/game/world/leftWall')
const SideWalls = await import('../../../src/game/world/sideWalls')
const Meadow = await import('../../../src/game/world/meadow')
const { closed } = await import('../../../src/engine/core/closedRange')
type Player = import('../../../src/game/actors/player').Player
type Quads = import('../../../src/engine/render/quads').Quads
type MeadowArt = import('../../../src/game/reading/meadowArt').MeadowArt

// The port's own step, 1/120 exactly: its timers count in 32 bits (docs/PORTING.md §5), so timed
// changes land on the step they land on in the Swift.
const dt = GameLoop.dt
const r = {} as Quads
const asPlayer = (p: StubPlayer): Player => p as unknown as Player
const art = { texture: {} } as unknown as MeadowArt
const view = (x: number, y: number, width: number, height = 1080) => ({ x, y, width, height })

function toward(v: number, target: number, by: number): number {
  if (Math.abs(target - v) <= by) return target
  return v + (target > v ? by : -by)
}

/**
 * Compares a TypeScript value with the Swift's: everything but numbers exactly (states, flags, call
 * names, counts — so every timed change lands on the same step), numbers to within `tolerance`. The
 * world's clocks that only feed sin/cos and positions are doubles here and Swift `Float`s there
 * (docs/PORTING.md §5): after a dozen seconds of steps a sparkle swinging 60 units at 7 rad/s sits a
 * few hundredths of a unit apart. Reports the first difference's path and the largest numeric difference seen.
 */
function diff(actual: unknown, expected: unknown, path: string, worst: { dev: number; at: string }, tolerance: number): string | null {
  if (typeof expected === 'number' && typeof actual === 'number') {
    const dev = Math.abs(actual - expected) / (1 + 1e-3 * Math.abs(expected))
    if (dev > worst.dev) {
      worst.dev = dev
      worst.at = path
    }
    return dev <= tolerance ? null : `${path}: ${actual} vs Swift ${expected}`
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return `${path}: not an array`
    if (actual.length !== expected.length) {
      return `${path}: ${actual.length} items vs Swift ${expected.length}: ${JSON.stringify(actual).slice(0, 300)} vs ${JSON.stringify(expected).slice(0, 300)}`
    }
    for (let i = 0; i < expected.length; i++) {
      const dd = diff(actual[i], expected[i], `${path}[${i}]`, worst, tolerance)
      if (dd !== null) return dd
    }
    return null
  }
  if (expected !== null && typeof expected === 'object') {
    if (actual === null || typeof actual !== 'object') return `${path}: not an object`
    const keys = Object.keys(expected)
    if (Object.keys(actual).sort().join() !== [...keys].sort().join()) return `${path}: keys ${Object.keys(actual)} vs ${keys}`
    for (const k of keys) {
      const dd = diff((actual as Record<string, unknown>)[k], (expected as Record<string, unknown>)[k], `${path}.${k}`, worst, tolerance)
      if (dd !== null) return dd
    }
    return null
  }
  return actual === expected ? null : `${path}: ${JSON.stringify(actual)} vs Swift ${JSON.stringify(expected)}`
}

/** Numbers within 0.05 units (relative above 1 000): the drawn clocks' drift; everything else exact. */
function same(what: string, actual: unknown, expected: unknown, tolerance = 0.05): void {
  const worst = { dev: 0, at: '' }
  expect(diff(actual, expected, what, worst, tolerance)).toBeNull()
  console.log(`  ${what}: largest difference ${worst.dev.toExponential(2)} at ${worst.at || '-'}`)
}

test('the course: layout, islands, rescue and drawing match the Swift', () => {
  const def = Meadow.meadow().course
  const terrain = Terrain.create()
  const course = ObstacleCourse.create(def, terrain)
  course.events = {
    courseCaught: (x, y) => log.push(['caught', x, y]),
    courseRescueTrail: (x, y) => log.push(['rescueTrail', x, y]),
  }
  const end = ObstacleCourse.start(course, 650)
  same('courseLayout', {
    end, fieldX: course.fieldX, gaps: course.gaps.map((g) => [g.left, g.right]),
    islands: course.islands.map((i) => [i.from, i.to, i.run, i.period, i.time, i.x]),
  }, golden.courseLayout)

  const views = [view(1300, -335, 1440), view(3500, -335, 1440), view(8000, -335, 1920)]
  const drawAll = (alpha: number): Call[] => {
    for (const v of views) {
      ObstacleCourse.drawBeneath(course, r, v)
      ObstacleCourse.drawBehind(course, r, v, alpha)
      ObstacleCourse.drawFront(course, r, v)
    }
    return take()
  }
  const frames: Call[][] = [drawAll(0.5)]
  const p = stubPlayer()
  p.x = 1800
  const steps: unknown[] = []
  for (let i = 0; i < 1500; i++) {
    ObstacleCourse.update(course, dt)
    if (p.levitating) {
      p.grounded = false
      p.x = toward(p.x, p.floatX ?? p.x, 5)
      p.y = toward(p.y, p.floatY, 4)
    } else if (Terrain.gapAt(terrain, p.x) !== null && p.y >= 0) {
      p.grounded = false
      p.y += 6
    } else if (p.y < 0) {
      p.y = Math.min(0, p.y + 6)
      p.grounded = p.y === 0
    } else {
      p.x += 2
      p.grounded = true
      p.y = 0
    }
    ObstacleCourse.rescue(course, asPlayer(p), dt)
    steps.push([i, p.x, p.y, course.rescuing, course.lastGroundX, take(), course.islands.map((s) => s.x),
      course.islands.map((s) => s.moved)])
    if (i % 300 === 150) frames.push(drawAll(0.25))
  }
  same('courseSteps', steps, golden.courseSteps)
  same('courseFrames', frames, golden.courseFrames)
  ObstacleCourse.clear(course)
  same('courseCleared', [ObstacleCourse.isLaidOut(course), terrain.gaps.length, terrain.platforms.length], golden.courseCleared)
})

test('the exit ahead of her: states, the door, the flash, between worlds and drawing match the Swift', () => {
  const def = Level.createExitDef({ ahead: 3200, surfaceY: -470, swing: 360, period: 7 })
  const sound = { play: (name: string, volume: number, rate: number) => log.push(['sound', name, volume, rate]) }
  const exit = LevelExit.create(def, {} as never, sound)
  const terrain = Terrain.create()
  const p = stubPlayer()
  p.x = 1000
  LevelExit.update(exit, dt)
  LevelExit.direct(exit, asPlayer(p), dt)
  LevelExit.appear(exit, 1000, terrain)
  let through = 0
  exit.onThrough = () => {
    through += 1
    log.push(['through'])
  }
  const steps: unknown[] = []
  const frames: Call[][] = []
  const v = view(4200, -600, 1440)
  for (let i = 0; i < 1500; i++) {
    LevelExit.update(exit, dt)
    const i0 = exit.island
    if (exit.state < LevelExit.State.opening) {
      p.x = i0.x - 120 + (i < 60 ? 800 - 12 * i : 0)
      p.y = i0.surfaceY
      p.grounded = true
    } else if (p.walkTarget !== null) {
      p.x = toward(p.x, p.walkTarget, 3)
    }
    let opened = false
    if (i === 90) opened = LevelExit.tryOpen(exit, asPlayer(p))
    if (i === 30) log.push(['tryEarly', LevelExit.tryOpen(exit, asPlayer(p))])
    LevelExit.direct(exit, asPlayer(p), dt)
    steps.push([i, exit.state, exit.stateTime, exit.flash, exit.door.hint, exit.door.open, exit.door.glare, exit.island.x,
      exit.island.moved, exit.island.sway, p.still, p.facing, p.x, p.y, LevelExit.standsOn(exit, asPlayer(p)), opened, take()])
    if (i % 50 === 25) {
      LevelExit.drawBehind(exit, r, v, 0.5)
      LevelExit.drawFlash(exit, r, v)
      if (LevelExit.inBetween(exit)) LevelExit.drawBetween(exit, r, v, 0.5)
      frames.push(take())
    }
  }
  same('exitSteps', steps, golden.exitSteps)
  same('exitFrames', frames, golden.exitFrames)
  const m = LevelExit.doorMiddle(exit, { x: 0, y: 0 })
  same('exitEnd', [through, terrain.platforms.length, LevelExit.isShown(exit), LevelExit.isOpen(exit), LevelExit.holdsHer(exit),
    LevelExit.inBetween(exit), LevelExit.doorX(exit), [m.x, m.y]], golden.exitEnd)
})

test('the exit where the story says: drifting in, joining the terrain, its own platform drawn', () => {
  const def = Level.createExitDef({ swing: 180, period: 3.1, placement: 'story', arriveDrop: 300, arriveTime: 1, reach: 272 })
  const exit = LevelExit.create(def, {} as never, null)
  exit.platformDrawer = {
    drawExitPlatform: (_r, x, surfaceY, reach, alpha) => log.push(['platform', x, surfaceY, reach, alpha]),
  }
  exit.islandArt = art
  const terrain = Terrain.create()
  LevelExit.appearAt(exit, 400, -600, terrain)
  const steps: unknown[] = []
  const v = view(300, -700, 1440)
  for (let i = 0; i < 180; i++) {
    LevelExit.update(exit, dt)
    LevelExit.drawBehind(exit, r, v, 0.75)
    steps.push([i, exit.state, LevelExit.arrivalLift(exit), terrain.platforms.length, exit.island.x, exit.island.left,
      exit.island.right, take()])
  }
  same('storyExit', steps, golden.storyExit)

  const painted = LevelExit.create(Level.createExitDef({ ahead: 0, surfaceY: -470, swing: 360, period: 7 }), {} as never, null)
  painted.islandArt = art
  LevelExit.appear(painted, 0, Terrain.create())
  for (let i = 0; i < 37; i++) {
    LevelExit.update(painted, dt)
  }
  LevelExit.drawBehind(painted, r, view(0, -500, 1440), 1)
  same('paintedExit', take(), golden.paintedExit)
})

test('the course\'s other branches: painted islands and puffs, a rescue from the right that times out, a fall outside any gap a cutscene takes over, standing on an island', () => {
  const def = { gaps: [Level.createCourseGap(1250, 1390, false), Level.createCourseGap(1950, 2110, false),
    Level.createCourseGap(2670, 3370, true)], seed: 0x6a95, fieldAhead: 800 }
  const terrain = Terrain.create()
  const course = ObstacleCourse.create(def, terrain)
  course.events = {
    courseCaught: (x, y) => log.push(['caught', x, y]),
    courseRescueTrail: (x, y) => log.push(['rescueTrail', x, y]),
  }
  course.art = art
  course.cloudArt = { texture: {} as never, frames: [{ id: 1 }, { id: 2 }, { id: 3 }] as never }
  ObstacleCourse.start(course, 650)
  for (const v of [view(2000, -335, 1440), view(3700, -335, 1440)]) {
    ObstacleCourse.drawBeneath(course, r, v)
    ObstacleCourse.drawBehind(course, r, v, 0.5)
    ObstacleCourse.drawFront(course, r, v)
  }
  same('paintedCourse', take(), golden.paintedCourse)
  const p = stubPlayer()
  const steps: unknown[] = []
  for (let i = 0; i < 700; i++) {
    ObstacleCourse.update(course, dt)
    if (i === 0) Object.assign(p, { x: 2100, y: 0, grounded: true })
    if (i === 1) Object.assign(p, { x: 2000, y: 150, grounded: false })
    if (i === 400) Object.assign(p, { x: 2300, y: 200, grounded: false })
    if (i === 420) p.levitating = false
    if (i === 450) Object.assign(p, { x: 3600, y: 0, grounded: true, supportPlatform: 0 })
    if (i === 460) Object.assign(p, { supportPlatform: null, x: 4100 })
    ObstacleCourse.rescue(course, asPlayer(p), dt)
    steps.push([i, course.rescuing, course.lastGroundX, p.x, p.y, p.levitating, take()])
  }
  same('courseBranches', steps, golden.courseBranches)
})

test('the exit\'s other branches: the walk-in timeout, carried in from off the island, appearing with no drop or twice', () => {
  const def = Level.createExitDef({ ahead: 1000, surfaceY: -470, swing: 360, period: 7 })
  const sound = { play: (name: string, volume: number, rate: number) => log.push(['sound', name, volume, rate]) }
  const terrain = Terrain.create()
  const exit = LevelExit.create(def, {} as never, sound)
  LevelExit.appear(exit, 0, terrain)
  LevelExit.appear(exit, 5000, terrain)
  const steps: unknown[] = [[exit.island.middle, terrain.platforms.length]]
  const p = stubPlayer()
  for (let i = 0; i < 1400; i++) {
    LevelExit.update(exit, dt)
    const i0 = exit.island
    if (i < 20) {
      Object.assign(p, { x: i0.x - 60, y: i0.surfaceY, grounded: true })
    } else if (p.levitating && p.floatX !== null) {
      p.grounded = false
      p.x = toward(p.x, p.floatX, 3)
      p.y = toward(p.y, p.floatY, 3)
    }
    if (i === 20) log.push(['open', LevelExit.tryOpen(exit, asPlayer(p))])
    LevelExit.direct(exit, asPlayer(p), dt)
    steps.push([i, exit.state, exit.stateTime, p.x, p.y, p.levitating, take()])
  }
  same('exitWalkInTimeout', steps, golden.exitWalkInTimeout)

  const flying = LevelExit.create(def, {} as never, null)
  LevelExit.appear(flying, 0, Terrain.create())
  const q = stubPlayer()
  const carried: unknown[] = []
  for (let i = 0; i < 900; i++) {
    LevelExit.update(flying, dt)
    const i0 = flying.island
    if (i < 10) {
      Object.assign(q, { x: i0.x + 150, y: i0.surfaceY - 100, grounded: false })
    } else if (q.levitating && q.floatX !== null) {
      q.x = toward(q.x, q.floatX, 4)
      q.y = toward(q.y, q.floatY, 4)
    }
    if (i === 10) log.push(['open', LevelExit.tryOpen(flying, asPlayer(q))])
    LevelExit.direct(flying, asPlayer(q), dt)
    carried.push([i, flying.state, flying.stateTime, q.x, q.y, LevelExit.standsOn(flying, asPlayer(q)), take()])
  }
  same('exitCarriedIn', carried, golden.exitCarriedIn)

  const still = LevelExit.create(Level.createExitDef({ swing: 0, period: 1, placement: 'story' }), {} as never, null)
  const t2 = Terrain.create()
  LevelExit.appearAt(still, 10, -300, t2)
  LevelExit.appearAt(still, 900, -900, t2)
  LevelExit.update(still, dt)
  same('exitNoDrop', [still.state, t2.platforms.length, still.island.middle, still.island.surfaceY, LevelExit.arrivalLift(still)],
    golden.exitNoDrop)
})

test('the walls: the left wall that follows her and the playfield walls match the Swift', () => {
  const wall = LeftWall.create()
  const p = stubPlayer()
  const steps: unknown[] = []
  for (let i = 0; i < 400; i++) {
    p.x = i < 200 ? 3 * i : 600 - 7 * (i - 200)
    LeftWall.update(wall, asPlayer(p), 1440, dt)
    LeftWall.draw(wall, r, view(p.x + 300, -335, 1440), p.x)
    steps.push([i, p.x, wall.furthest, wall.wallX, LeftWall.nearness(wall, p.x), take()])
  }
  same('leftWall', steps, golden.leftWall)
  LeftWall.reset(wall, 50)
  same('leftWallReset', [wall.furthest, wall.wallX], golden.leftWallReset)

  const walls = SideWalls.create(closed(-1440, 1440))
  const side: unknown[] = []
  for (let i = 0; i < 300; i++) {
    p.x = -1500 + 11 * i
    SideWalls.update(walls, asPlayer(p), dt)
    SideWalls.draw(walls, r, view(p.x, -400, 1440), p.x)
    side.push([i, p.x, SideWalls.nearness(walls, p.x, -1), SideWalls.nearness(walls, p.x, 1), take()])
  }
  same('sideWalls', side, golden.sideWalls)
  same('sideWallsEdges', [walls.leftX, walls.rightX, SideWalls.create(closed(-100, 900), 20).leftX], golden.sideWallsEdges)
})
