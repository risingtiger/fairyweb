// Port of the world cases of FairyWingsTests/WorldAndPrizesTests.swift (testCourseLayoutMatchesTheSpecTable,
// testIslandGlidesWithRestsAndEasing) and LevelExitTests.swift's testTheIslandSwaysHalfAScreenAndSettlesInTheMiddle,
// plus the course's gap test, clear, the rescue's events defaults and the islands' platform edges.
import { describe, expect, test } from 'bun:test'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Span from '../../../src/engine/core/span'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as CourseDef from '../../../src/game/world/courseDef'
import * as FloatingIsland from '../../../src/game/world/floatingIsland'
import * as Meadow from '../../../src/game/world/meadow'
import * as ObstacleCourse from '../../../src/game/world/obstacleCourse'
import * as SkyIsland from '../../../src/game/world/skyIsland'

describe('WorldAndPrizesTests (course)', () => {
  test('the course layout matches the spec table', () => {
    const terrain = Terrain.create()
    const course = ObstacleCourse.create(Meadow.meadow().course, terrain)
    expect(ObstacleCourse.isLaidOut(course)).toBe(false)
    const x0 = 650
    const end = ObstacleCourse.start(course, x0)
    const table: [number, number, boolean][] = [[1250, 1390, false], [1950, 2110, false], [2670, 3370, true],
      [3930, 4080, false], [4640, 4810, false], [5370, 6110, true], [6670, 6830, false], [7390, 8150, true]]
    expect(course.gaps.length).toBe(8)
    table.forEach((row, i) => {
      expect(course.gaps[i]!.left).toBe(x0 + row[0])
      expect(course.gaps[i]!.right).toBe(x0 + row[1])
      if (i > 0) expect(course.gaps[i]!.left - course.gaps[i - 1]!.right).toBe(560)
    })
    expect(end).toBe(x0 + 8150)
    expect(course.fieldX).toBe(x0 + 8950)
    expect(terrain.gaps).toEqual(course.gaps)
    expect(terrain.platforms.length).toBe(3)
    expect(course.islands.map((i) => i.seed)).toEqual([2, 5, 7])
    const island = course.islands[0]!
    expect(island.from).toBe(x0 + 2670 + 115)
    expect(island.to).toBe(x0 + 3370 - 115)
    expect(island.y).toBe(-160)
    expect(island.right - island.left).toBe(370)
    for (const i of course.islands) expect(i.time >= 0 && i.time <= 6).toBe(true)
  })

  test('islands glide with rests and easing', () => {
    const from = 0
    const to = 460
    const run = 2 // 460 / 230
    const at = (t: number): number => FloatingIsland.position(from, to, run, t)
    expect(at(0)).toBe(from)
    expect(at(1.1)).toBe(from)
    expect(at(1.2 + 1)).toBeCloseTo(230, 2)
    expect(at(1.2 + 0.2)).toBeLessThan(0.05 * to)
    expect(at(3.2 + 0.6)).toBe(to)
    expect(at(4.4 + 1)).toBeCloseTo(230, 2)
    expect(Math.abs(at(6.4) - from)).toBeLessThan(0.01)
    const island = FloatingIsland.create(Span.create(1000, 1700), 2, 0)
    expect(island.period).toBeCloseTo(2 * (1.2 + 470 / 230), 4)
    let maxStep = 0
    for (let i = 0; i < 800; i++) {
      FloatingIsland.update(island, GameLoop.dt)
      maxStep = Math.max(maxStep, Math.abs(island.moved))
    }
    expect(maxStep * 120).toBeLessThan(2 * 230)
  })
})

describe('LevelExitTests (the island)', () => {
  test('the island sways half a screen and settles in the middle', () => {
    const def = Meadow.meadow().exit
    const island = SkyIsland.create(5000, def.swing, def.period, def.surfaceY)
    let lo = Number.MAX_VALUE
    let hi = -Number.MAX_VALUE
    // Swift: `Int(def.period / GameLoop.dt)` steps, with GameLoop.dt a Float.
    const steps = Math.trunc(Math.fround(def.period / Math.fround(GameLoop.dt)))
    for (let i = 0; i < steps; i++) {
      SkyIsland.update(island, GameLoop.dt)
      lo = Math.min(lo, island.x)
      hi = Math.max(hi, island.x)
    }
    expect(Math.abs(hi - lo - 0.5 * 1440)).toBeLessThan(2)
    expect(Math.abs((hi + lo) / 2 - 5000)).toBeLessThan(2)
    SkyIsland.settle(island)
    for (let i = 0; i < Math.trunc(3 / GameLoop.dt); i++) SkyIsland.update(island, GameLoop.dt)
    expect(Math.abs(island.x - 5000)).toBeLessThan(0.5)
    expect(Math.abs(island.moved)).toBeLessThan(0.001)
  })

  test('its platform edges and surface follow it (the Swift computed properties)', () => {
    const island = SkyIsland.create(100, 360, 7, -470, 272)
    expect([island.left, island.right, island.y, island.movedY]).toEqual([100 - 272, 100 + 272, -470, 0])
    for (let i = 0; i < 50; i++) SkyIsland.update(island, GameLoop.dt)
    expect(island.left).toBe(island.x - 272)
    expect(island.right).toBe(island.x + 272)
    expect(island.moved).toBe(island.x - island.prevX)
    expect(SkyIsland.drawX(island, 0.5)).toBeCloseTo((island.x + island.prevX) / 2, 9)
  })
})

describe('ObstacleCourse', () => {
  test('a gap between two points, clear, and the course length', () => {
    const terrain = Terrain.create()
    const course = ObstacleCourse.create(Meadow.meadow().course, terrain)
    ObstacleCourse.start(course, 0)
    expect(ObstacleCourse.gapBetween(course, 0, 1200)).toBe(false)
    expect(ObstacleCourse.gapBetween(course, 1200, 1400)).toBe(true)
    expect(ObstacleCourse.gapBetween(course, 1400, 1200)).toBe(true)
    expect(ObstacleCourse.gapBetween(course, 1300, 1300)).toBe(true)
    expect(ObstacleCourse.gapBetween(course, 1390, 1950)).toBe(false)
    expect(CourseDef.length(Meadow.meadow().course)).toBe(8150)
    expect(CourseDef.length(CourseDef.none)).toBe(0)
    // The terrain has its own lists (Swift's array copies): the exit's island joins it, not the course.
    terrain.platforms.push(SkyIsland.create(0, 0, 1, -400))
    expect(course.islands.length).toBe(3)
    ObstacleCourse.clear(course)
    expect(ObstacleCourse.isLaidOut(course)).toBe(false)
    expect([course.gaps.length, course.islands.length, terrain.gaps.length, terrain.platforms.length]).toEqual([0, 0, 0, 0])
  })

  test('laying out twice gives the same course (its own seed each time)', () => {
    const course = ObstacleCourse.create(Meadow.meadow().course, Terrain.create())
    ObstacleCourse.start(course, 650)
    const first = { far: course.farClouds.map((p) => ({ ...p })), near: course.nearClouds.map((p) => ({ ...p })),
      phases: course.islands.map((i) => i.time) }
    ObstacleCourse.start(course, 650)
    expect(course.farClouds).toEqual(first.far)
    expect(course.nearClouds).toEqual(first.near)
    expect(course.islands.map((i) => i.time)).toEqual(first.phases)
    expect(course.nearClouds.filter((p) => p.gap === 2).length).toBe(5)
  })

  test('the events default to doing nothing', () => {
    const events = ObstacleCourse.courseEventsWithDefaults({})
    expect(() => events.courseCaught(1, 2)).not.toThrow()
    expect(() => events.courseRescueTrail(1, 2)).not.toThrow()
  })

  test('the islands rest and glide (isRestingAtStart / isRestingAtEnd / phaseTime)', () => {
    const island = FloatingIsland.create(Span.create(1000, 1700), 2, 0)
    expect(FloatingIsland.isRestingAtStart(island)).toBe(true)
    while (island.time < 1.3) FloatingIsland.update(island, GameLoop.dt)
    expect(FloatingIsland.isRestingAtStart(island)).toBe(false)
    expect(FloatingIsland.isRestingAtEnd(island)).toBe(false)
    while (island.time < 1.2 + island.run + 0.1) FloatingIsland.update(island, GameLoop.dt)
    expect(FloatingIsland.isRestingAtEnd(island)).toBe(true)
    expect(island.x).toBe(island.to)
    while (island.time < island.period + 0.5) FloatingIsland.update(island, GameLoop.dt)
    expect(FloatingIsland.phaseTime(island)).toBeCloseTo(island.time - island.period, 9)
    expect(FloatingIsland.isRestingAtStart(island)).toBe(true)
  })
})
