// Port of FairyWingsTests/WorldTests.swift (MARK: Terrain and reach) and the terrain cases of
// ClimbTests.swift that the engine alone can answer, plus every query over a grid of feet run
// through the Swift Terrain, Reach and AABB (golden.json): ground, gaps, the lip, one-way platforms
// that glide and bob, riding, shadows, removal, reach with defaults and custom limits.
import { describe, expect, test } from 'bun:test'
import type { Vec2 } from '../../../src/engine/core/math'
import * as Span from '../../../src/engine/core/span'
import * as AABB from '../../../src/engine/physics/aabb'
import * as Reach from '../../../src/engine/physics/reach'
import * as Terrain from '../../../src/engine/physics/terrain'
import golden from './golden.json'

/** WorldTests' `Island`: a platform that only glides sideways. */
function island(left: number, right: number, y: number): { left: number; right: number; y: number; moved: number; movedY: number } {
  return { left, right, y, moved: 0, movedY: 0 }
}

/** One golden case: the value, labelled so a failure says which. */
function same(what: string, actual: unknown, expected: unknown): void {
  expect({ what, actual }).toEqual({ what, actual: expected })
}

/** The golden inputs are Swift `Float`s written with 9 digits: round them back to the same floats. */
const f = Math.fround

function support(found: boolean, s: Terrain.Support): number[] | null {
  return found ? [s.y, s.platform ?? -1] : null
}

describe('WorldTests', () => {
  test('ground, gaps and the lip', () => {
    const t = Terrain.create(0, [Span.create(100, 300)])
    const s = Terrain.makeSupport()
    expect(Terrain.gapAt(t, 200)).toBe(0)
    expect(Terrain.gapAt(t, 100)).toBeNull() // edges are solid
    expect(Terrain.landing(t, 50, -5, 3, true, s)).toBe(true)
    expect(Terrain.landing(t, 50, 39, 45, true, s)).toBe(true) // within the 40-unit lip
    expect(Terrain.landing(t, 50, 41, 45, true, s)).toBe(false)
    expect(Terrain.landing(t, 200, -5, 3, true, s)).toBe(false) // over the gap
  })

  test('one-way platforms, and the highest wins', () => {
    const a = island(0, 100, -200)
    const b = island(50, 150, -300)
    const t = Terrain.create(0, [], [a, b])
    const s = Terrain.makeSupport()
    expect(Terrain.landing(t, 75, -400, 10, true, s)).toBe(true)
    expect(s.platform).toBe(1) // the higher island wins
    expect(Terrain.landing(t, 75, -150, -250, true, s)).toBe(false) // moving up passes through
    expect(Terrain.supportAt(t, 20, -200, 0, true, s)).toBe(true)
    expect(s.platform).toBe(0)
    expect(Terrain.supportAt(t, 20, -200, -10, true, s)).toBe(false)
    b.moved = 5
    expect(Terrain.carry(t, 60, -300)).toBe(5)
    expect(Terrain.shadowFloor(t, 75, -250)).toBe(-200)
  })

  test('nearest in front', () => {
    const target = (x: number, halfWidth: number, isActive = true): Terrain.Reachable => ({ x, centreY: 0, halfWidth, isActive })
    const targets = [target(300, 20), target(150, 20), target(-40, 20), target(100, 20, false)]
    expect(Reach.nearestInFront(targets, 0, 0, 1)).toBe(2) // slightly behind still counts and is nearest
    expect(Reach.nearestInFront(targets.slice(0, 2), 0, 0, 1)).toBe(1)
    expect(Reach.nearestInFront(targets.slice(0, 2), 0, 0, -1)).toBeNull()
    expect(Reach.nearestInFront(targets, 0, 500, 1)).toBeNull() // too far below
  })
})

describe('ClimbTests (the terrain half)', () => {
  test('a perch rising into her feet still catches her', () => {
    // Rising 2 units a step: last step its surface was at −398, her feet go from −401 to −399.
    const lift = { left: -200, right: 200, y: -400, moved: 0, movedY: -2 }
    const t = Terrain.create(100_000, [], [lift])
    const s = Terrain.makeSupport()
    expect(Terrain.landing(t, 0, -401, -399, true, s)).toBe(true)
    expect(s).toEqual({ y: -400, platform: 0 })
    const ride: Vec2 = { x: 9, y: 9 }
    expect(Terrain.ride(t, 0, -398, true, ride)).toEqual({ x: 0, y: -2 })
  })

  test('a platform taken away: indices shift, then it is gone', () => {
    const a = island(-200, 200, -300)
    const b = island(-200, 200, -600)
    const t = Terrain.create(0, [], [a, b])
    const s = Terrain.makeSupport()
    expect(Terrain.supportAt(t, 0, -600, 0, true, s) && s.platform).toBe(1)
    expect(Terrain.remove(t, a)).toBe(true)
    expect(Terrain.supportAt(t, 0, -600, 0, true, s) && s.platform).toBe(0)
    expect(Terrain.remove(t, b)).toBe(true)
    expect(Terrain.contains(t, b)).toBe(false)
    expect(Terrain.supportAt(t, 0, -600, 0, true, s)).toBe(false)
  })

  test('ignoring platforms falls through to the ground', () => {
    const t = Terrain.create(0, [], [island(-200, 200, -300)])
    const s = Terrain.makeSupport()
    expect(Terrain.landing(t, 0, -305, 5, false, s)).toBe(true)
    expect(s).toEqual({ y: 0, platform: null })
  })

  test('create copies the gaps and the platform list (Swift arrays are values)', () => {
    const gaps = [Span.create(1, 2)]
    const platforms = [island(0, 1, -1)]
    const t = Terrain.create(0, gaps, platforms)
    gaps[0].left = -50
    platforms.pop()
    expect(t.gaps[0]).toEqual({ left: 1, right: 2 })
    expect(t.platforms.length).toBe(1)
  })
})

describe('Terrain, Reach and AABB against the Swift engine', () => {
  function goldenTerrain(): { t: Terrain.Terrain; b: Terrain.Platform; c: Terrain.Platform } {
    const a = { left: 0, right: 200, y: -300, moved: 4, movedY: -6 }
    const b = { left: 150, right: 400, y: -200, moved: -3, movedY: 0 }
    const c = { left: 380, right: 600, y: -300, moved: 0, movedY: 2 }
    const e = { left: -100, right: 50, y: -50, moved: 0, movedY: 0 }
    return { t: Terrain.create(0, [Span.create(100, 300), Span.create(800, 950)], [a, b, c, e]), b, c }
  }

  test('landing over a grid of x, previous and new feet', () => {
    const { t } = goldenTerrain()
    const s = Terrain.makeSupport()
    for (const [x, py, ny, withPlatforms, groundOnly] of golden.terrain.landings as [number, number, number, number[] | null, number[] | null][]) {
      const what = `landing(${x}, ${py}, ${ny})`
      same(what, support(Terrain.landing(t, f(x), f(py), f(ny), true, s), s), withPlatforms)
      same(what, support(Terrain.landing(t, f(x), f(py), f(ny), false, s), s), groundOnly)
    }
  })

  test('supportAt, ride, carry, shadowFloor, gapAt, isSolid', () => {
    const { t } = goldenTerrain()
    const s = Terrain.makeSupport()
    for (const [x, y, vy, withPlatforms, groundOnly] of golden.terrain.supports as [number, number, number, number[] | null, number[] | null][]) {
      const what = `supportAt(${x}, ${y}, ${vy})`
      same(what, support(Terrain.supportAt(t, f(x), f(y), f(vy), true, s), s), withPlatforms)
      same(what, support(Terrain.supportAt(t, f(x), f(y), f(vy), false, s), s), groundOnly)
    }
    const out: Vec2 = { x: 0, y: 0 }
    for (const [x, y, ride, rideGround, carry] of golden.terrain.rides as [number, number, number[], number[], number][]) {
      const what = `ride(${x}, ${y})`
      Terrain.ride(t, f(x), f(y), true, out)
      same(what, [out.x, out.y], ride)
      Terrain.ride(t, f(x), f(y), false, out)
      same(what, [out.x, out.y], rideGround)
      same(what, Terrain.carry(t, f(x), f(y)), carry)
    }
    for (const [x, y, floor] of golden.terrain.shadows as [number, number, number | null][]) {
      expect([x, y, Terrain.shadowFloor(t, f(x), f(y))]).toEqual([x, y, floor])
    }
    for (const [x, gap, solid] of golden.terrain.gaps as [number, number | null, number][]) {
      expect([x, Terrain.gapAt(t, f(x)), Terrain.isSolid(t, f(x)) ? 1 : 0]).toEqual([x, gap, solid])
    }
  })

  test('ride at the edges of platforms that moved', () => {
    const { t } = goldenTerrain()
    const out: Vec2 = { x: 0, y: 0 }
    for (const [x, y, ride] of golden.terrain.rideEdges as [number, number, number[]][]) {
      Terrain.ride(t, f(x), f(y), true, out)
      same(`ride(${x}, ${y})`, [out.x, out.y], ride)
    }
  })

  test('ties: the ground beats a platform at its height, the first of two platforms at one height wins', () => {
    const ties = Terrain.create(0, [Span.create(250, 260)], [island(0, 200, 0), island(100, 300, -150), island(150, 350, -150)])
    const s = Terrain.makeSupport()
    for (const [x, py, ny, landing, standing] of golden.terrain.tieLandings as [number, number, number, number[] | null, number[] | null][]) {
      same(`landing(${x}, ${py}, ${ny})`, support(Terrain.landing(ties, f(x), f(py), f(ny), true, s), s), landing)
      same(`supportAt(${x}, ${ny})`, support(Terrain.supportAt(ties, f(x), f(ny), 0, true, s), s), standing)
    }
  })

  test('remove and contains by identity', () => {
    const { t, b, c } = goldenTerrain()
    const s = Terrain.makeSupport()
    expect([Terrain.remove(t, b), Terrain.remove(t, b), Terrain.contains(t, b), Terrain.contains(t, c)]).toEqual(golden.terrain.removed)
    expect(support(Terrain.landing(t, 450, -400, 0, true, s), s)).toEqual(golden.terrain.afterRemove as number[])
    expect(Terrain.contains(t, { ...c })).toBe(false) // an equal record is not the same platform
  })

  test('nearestInFront with the defaults and with custom limits', () => {
    const target = (x: number, centreY: number, halfWidth: number, isActive: boolean): Terrain.Reachable => ({ x, centreY, halfWidth, isActive })
    const targets = [target(300, 0, 20, true), target(150, -150, 40, true), target(-40, 0, 20, true), target(100, 0, 20, false),
      target(-200, 30, 60, true), target(150, 0, 40, true), target(260, 230, 80, true)]
    for (const [x, y, facing, byDefault, custom] of golden.terrain.reach as [number, number, number, number | null, number | null][]) {
      const what = `(${x}, ${y}) facing ${facing}`
      same(what, Reach.nearestInFront(targets, x, y, facing), byDefault)
      same(what, Reach.nearestInFront(targets, x, y, facing, 100, 10, 120, 0.4), custom)
    }
    expect(Reach.Tuning).toEqual({ reach: 220, behind: 50, height: 200, heightPerWidth: 0 })
  })

  test('AABB', () => {
    const box = AABB.createCenterX(10, -20, 5, 8)
    const centre = AABB.center(box, { x: 0, y: 0 })
    const grown = AABB.expanded(box, 2, AABB.create(0, 0, 0, 0))
    expect([box.minX, box.minY, box.maxX, box.maxY, AABB.width(box), AABB.height(box), centre.x, centre.y,
      grown.minX, grown.minY, grown.maxX, grown.maxY,
      AABB.intersects(box, AABB.create(15, -12, 30, 0)) ? 1 : 0, AABB.intersects(box, AABB.create(f(15.1), -12, 30, 0)) ? 1 : 0,
      AABB.contains(box, 15, -28) ? 1 : 0, AABB.contains(box, 15, f(-28.1)) ? 1 : 0]).toEqual(golden.terrain.aabb)
    expect(AABB.expanded(box, 1, box)).toEqual({ minX: 4, minY: -29, maxX: 16, maxY: -11 })
  })

  test('the tunables', () => {
    expect(Terrain.Tuning).toEqual({ lip: 40, standEpsilon: 0.5 })
  })
})

describe('no allocation (what can be checked here)', () => {
  // The queries answer through the caller's records and scalars: the same objects come back.
  test('landing, supportAt and ride write into the records they are given', () => {
    const { t } = { t: Terrain.create(0, [Span.create(100, 300)], [island(0, 200, -300)]) }
    const s = Terrain.makeSupport()
    const v: Vec2 = { x: 0, y: 0 }
    for (let i = 0; i < 1000; i++) {
      Terrain.landing(t, i % 400, -310, -290, true, s)
      Terrain.supportAt(t, i % 400, -300, 0, true, s)
      expect(Terrain.ride(t, i % 400, -300, true, v)).toBe(v)
    }
    expect(s).toEqual({ y: -300, platform: 0 })
  })
})
