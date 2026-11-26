// Port of FairyWingsTests/ClimbTests.swift (the game half; the terrain queries alone are in
// tests/engine/physics/terrain.test.ts): flight with a relative climb limit, riding perches that
// move both ways, perches arriving and branches growing, traps and crumbly candidates, the
// fall-back, and the camera. The tests that run the course wait for PerchDebris (`test.todo`).
import { describe, expect, test } from 'bun:test'
import { closed } from '../../../src/engine/core/closedRange'
import * as ClosedRange from '../../../src/engine/core/closedRange'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { f32 } from '../../../src/engine/core/math'
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as Camera from '../../../src/engine/render/camera'
import * as Player from '../../../src/game/actors/player'
import * as ClimbCamera from '../../../src/game/climb/climbCamera'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as ClimbPlayfield from '../../../src/game/climb/climbPlayfield'
import * as Fallback from '../../../src/game/climb/fallback'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as Controls from '../../../src/game/config/controls'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import * as Run from './climbRun'

const dt = GameLoop.dt
const PATH: Perch.PerchRole = { kind: 'path', section: 0 }
const courseTest = Run.courseReady ? test : test.todo

/** A still ledge. */
const ledge = (left: number, right: number, y: number): Terrain.Platform => ({ left, right, y, moved: 0, movedY: 0 })

/** Jumps, takes off at the top of the jump and holds climb (and right) for `steps` steps; the highest her feet got. */
function flyUp(p: Player.Player, terrain: Terrain.Terrain, steps: number, right = false): number {
  const input = InputState.create(Controls.ACTION_COUNT)
  let now = 1000
  let k = 0
  let top = 0
  const step = (jump: boolean): void => {
    now += f32(dt)
    InputState.set(input, Controls.Action.jump, jump, InputState.InputSource.script, 1, now)
    InputState.set(input, Controls.Action.right, right, InputState.InputSource.script, 1, now)
    Player.step(p, dt, now, input, terrain)
    InputState.clearEdges(input)
    top = Math.min(top, p.y)
    k += 1
  }
  while (k < 300 && (p.grounded || p.vy < 0)) step(true) // the full jump
  step(false) // let go…
  while (k < steps) step(true) // …press again and hold: fly up
  return top
}

describe('flight', () => {
  test('the relative climb limit caps each hop above where she stood', () => {
    const terrain = Terrain.create(0, [], [ledge(-300, 300, -5000)])
    const p = Player.create()
    Player.reset(p, 0, -5000, 1)
    p.ceilingY = -20_000
    Player.setFlight(p, FlightAbility.tallTree)
    Player.step(p, dt, 0, null, terrain)
    expect(p.grounded).toBe(true)
    expect(p.lastSurfaceY).toBe(-5000)
    const top = flyUp(p, terrain, 280)
    expect(top).toBeGreaterThanOrEqual(-5000 - 600 - 0.5) // never more than 600 above the perch she took off from
    expect(top).toBeLessThan(-5000 - 560) // but she climbs close to it
    expect(p.flying || p.flightLeft === 0).toBe(true)
    expect(FlightAbility.tallTree.duration).toBe(2.4)
    expect(FlightAbility.tallTree.climb).toBe(600)
  })

  test('Level 1 flight ignores where she stood and keeps the meadow ceiling', () => {
    expect(WingStyle.purple.flight.climb).toBeNull()
    expect(WingStyle.rainbow.flight.climb).toBeNull()
    expect(Player.create().ceilingY).toBe(Player.Tuning.worldCeiling)
    expect(Player.Tuning.worldCeiling).toBe(-2160)
    const terrain = Terrain.create(0, [], [ledge(-300, 300, -300)])
    const p = Player.create()
    Player.reset(p, 0, -300, 1)
    Player.setFlight(p, WingStyle.purple.flight)
    Player.step(p, dt, 0, null, terrain)
    expect(p.grounded).toBe(true)
    const top = flyUp(p, terrain, 400)
    expect(top).toBeGreaterThan(-720 - 1)
    expect(top).toBeLessThan(-680)
    const q = Player.create()
    Player.reset(q, 0, -300, 1)
    Player.setFlight(q, WingStyle.rainbow.flight)
    Player.step(q, dt, 0, null, terrain)
    const high = flyUp(q, terrain, 900)
    expect(high).toBeGreaterThanOrEqual(-2160)
    expect(high).toBeLessThan(-1900) // unlimited wings climb on, far past 600 above the ledge
  })
})

describe('riding perches', () => {
  test('riding a bobbing, swaying perch for twenty seconds never drops her', () => {
    for (const look of [PerchLook.create('leaf', 'red'), PerchLook.create('puff'), PerchLook.create('flower', 'blue')]) {
      const perch = Perch.create(look, 300, -900, 'stable', PATH, 0, 0, null, 77)
      const terrain = Terrain.create(0, [], [perch])
      const p = Player.create()
      Player.reset(p, Perch.surfaceX(perch) + 30, perch.surfaceY - 60, 1)
      p.ceilingY = -20_000
      Player.setFlight(p, FlightAbility.tallTree)
      let now = 0
      let landedOnce = false
      let offset = 0
      let rodeX = 0
      let rodeY = 0
      const startX = perch.x
      const startY = perch.surfaceY
      const name = PerchLook.name(look)
      for (let i = 0; i < 20 * 120; i++) {
        now += f32(dt)
        Perch.update(perch, dt)
        Player.step(p, dt, now, null, terrain)
        if (p.grounded && !landedOnce) {
          landedOnce = true
          Perch.landed(perch, 900)
          offset = p.x - perch.x
        }
        if (landedOnce) {
          if (!p.grounded) throw new Error(`${name}: dropped at step ${i}`)
          expect(p.supportPlatform).toBe(0)
          expect(Math.abs(p.y - perch.surfaceY)).toBeLessThan(0.01) // on its surface
          expect(Math.abs(p.x - perch.x - offset)).toBeLessThan(0.05) // carried sideways with it
          rodeX = Math.max(rodeX, Math.abs(perch.x - startX))
          rodeY = Math.max(rodeY, Math.abs(perch.surfaceY - startY))
        }
      }
      expect(landedOnce).toBe(true)
      expect(rodeX).toBeGreaterThan(perch.metrics.sway * 0.8) // swayed
      expect(rodeY).toBeGreaterThan(perch.metrics.bob * 0.8) // bobbed
    }
  })

  test('landing on a platform moving up catches her', () => {
    // Rising at 240 units/s, faster than she drops at first.
    const lift = { left: -200, right: 200, y: -400, moved: 0, movedY: 0 }
    const terrain = Terrain.create(100_000, [], [lift])
    const p = Player.create()
    Player.reset(p, 0, -404, 1)
    p.ceilingY = -20_000
    let now = 0
    for (let i = 0; i < 120; i++) {
      now += f32(dt)
      lift.movedY = -240 * dt
      lift.y += lift.movedY
      Player.step(p, dt, now, null, terrain)
    }
    expect(p.grounded).toBe(true) // caught by the rising platform
    expect(p.supportPlatform).toBe(0)
    expect(Math.abs(p.y - lift.y)).toBeLessThan(0.01) // and riding it up
    expect(p.y).toBeLessThan(-600)
  })

  test('a platform taken away under her drops her cleanly', () => {
    const a = ledge(-200, 200, -300)
    const b = ledge(-200, 200, -600)
    const terrain = Terrain.create(0, [], [a, b])
    const p = Player.create()
    Player.reset(p, 0, -610, 1)
    for (let i = 0; i < 30; i++) Player.step(p, dt, 0, null, terrain)
    expect(p.supportPlatform).toBe(1)
    expect(Terrain.remove(terrain, a)).toBe(true) // an earlier platform goes: indices shift
    Player.step(p, dt, 0, null, terrain)
    expect(p.supportPlatform).toBe(0) // still standing on b, now at index 0
    expect(Terrain.remove(terrain, b)).toBe(true)
    expect(Terrain.contains(terrain, b)).toBe(false)
    Player.step(p, dt, 0, null, terrain)
    expect(p.grounded).toBe(false) // the one she stood on went: she drops
    expect(p.supportPlatform).toBeNull()
    for (let i = 0; i < 120; i++) Player.step(p, dt, 0, null, terrain)
    expect(p.grounded).toBe(true)
    expect(p.y).toBe(0)
  })

  test('ignoring platforms falls through to the ground', () => {
    const terrain = Terrain.create(0, [], [ledge(-200, 200, -300)])
    const p = Player.create()
    Player.reset(p, 0, -310, 1)
    for (let i = 0; i < 10; i++) Player.step(p, dt, 0, null, terrain)
    expect(p.supportPlatform).toBe(0)
    p.ignoresPlatforms = true
    for (let i = 0; i < 120; i++) Player.step(p, dt, 0, null, terrain)
    expect(p.grounded).toBe(true)
    expect(p.y).toBe(0) // through the ledge, onto the ground
  })
})

describe('perches', () => {
  test('floating perches arrive from above and branches grow in from the edge', () => {
    const leaf = Perch.create(PerchLook.create('leaf'), 0, -1000, 'stable', PATH, 0, 0, null, 3)
    Perch.arrive(leaf, 700)
    expect(Perch.arrived(leaf)).toBe(false)
    expect(leaf.surfaceY).toBeLessThan(-1600) // starts well above its spot
    let n = 0
    while (!Perch.arrived(leaf) && n < 600) {
      Perch.update(leaf, dt)
      n += 1
    }
    expect(Math.abs(n * dt - 2)).toBeLessThan(0.05) // drifts into place over ~2 s
    expect(Math.abs(leaf.surfaceY + 1000)).toBeLessThanOrEqual(leaf.metrics.bob + 0.5)

    const branch = Perch.create(PerchLook.create('branch'), 0, -1000, 'stable', PATH, 1, 800, null, 4)
    Perch.arrive(branch)
    expect(Perch.walkWidth(branch)).toBeLessThan(1) // nothing to stand on yet
    n = 0
    while (!Perch.arrived(branch) && n < 600) {
      Perch.update(branch, dt)
      expect(branch.moved).toBe(0)
      expect(branch.movedY).toBe(0)
      n += 1
    }
    expect(Math.abs(n * dt - 1.5)).toBeLessThan(0.05) // grows in over ~1.5 s
    expect(branch.right).toBe(ClimbPlayfield.right - 120)
    expect(branch.left).toBe(ClimbPlayfield.right - 800 + 60)
  })

  courseTest(`branches never move and are anchored beyond the playfield (${Run.courseNeeds})`, () => {
    const course = ClimbCourse.create(ClimbLayout.generate(), Terrain.create(), Run.recordingPainter().painter)
    const branches = course.perches.filter((p) => p.look.kind === 'branch')
    expect(branches.length).toBeGreaterThanOrEqual(5)
    const start = branches.map((b) => [b.left, b.right, b.surfaceY])
    for (let i = 0; i < 10 * 120; i++) {
      ClimbCourse.update(course, dt)
      for (const b of branches) expect([b.moved, b.movedY]).toEqual([0, 0])
    }
    branches.forEach((b, i) => {
      expect([b.left, b.right, b.surfaceY]).toEqual(start[i])
      expect(Math.abs(Perch.rootX(b))).toBeGreaterThanOrEqual(ClimbPlayfield.halfWidth + 200) // its art starts off-screen
      expect(Perch.rootX(b) > 0).toBe(b.side > 0)
      expect(Math.abs(Perch.tipX(b))).toBeLessThanOrEqual(ClimbPlayfield.halfWidth - 500 + 0.5) // it reaches at least 500 in
      expect(Math.abs(Perch.tipX(b))).toBeGreaterThanOrEqual(ClimbPlayfield.halfWidth - 950 - 0.5) // and at most 950
    })
  })

  courseTest(`a trap breaks, she falls back two hops, and it regrows sturdy (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5, 3), { x: 0, y: 0 })
    const fb = run.course.fallback
    const p = [0, 1, 2, 3, 4].map((i) => ClimbCourse.perch(run.course, i))
    for (let i = 0; i < 3; i++) expect(Run.hop(run, p[i])).toBe(true)
    expect(fb.history.length).toBe(4) // the ground and three sturdy perches
    // Onto the trap: it shakes, breaks, she tumbles and floats back down onto p[1].
    expect(Run.hop(run, p[3])).toBe(true)
    expect(Perch.shaking(p[3])).toBe(true)
    for (let t = 0; !Fallback.running(fb) && t < 240; t++) Run.step(run)
    expect(run.broke).toEqual([p[3]])
    expect(Terrain.contains(run.terrain, p[3])).toBe(false) // a broken perch leaves the terrain at once
    expect([fb.breaks, fb.misses]).toEqual([1, 0])
    expect(fb.target).toBe(p[1]) // two hops back from the trap
    expect(run.player.ignoresControls).toBe(true)
    let fallSteps = 0
    while (Fallback.running(fb) && fallSteps < 600) {
      Run.step(run)
      fallSteps += 1
    }
    expect(Math.abs(fallSteps * dt - 2.2)).toBeLessThan(0.7) // about 2.5 s from the break to the release
    expect(run.caught).toBe(1)
    expect(run.settled.length).toBe(1)
    Run.idle(run, 60)
    expect(run.course.standingOn).toBe(p[1]) // set down on the perch two hops back
    expect(run.player.ignoresControls).toBe(false)
    expect(run.player.ignoresPlatforms).toBe(false)
    // The trap grew back sturdy where it was.
    expect(run.regrew.length).toBe(1)
    expect(p[3].stability).toBe('stable')
    expect(Perch.gone(p[3])).toBe(false)
    expect(Terrain.contains(run.terrain, p[3])).toBe(true)
    // Climbing back up, it holds her.
    expect(Run.hop(run, p[2])).toBe(true)
    expect(Run.hop(run, p[3])).toBe(true)
    Run.idle(run, 240)
    expect(run.course.standingOn).toBe(p[3])
    expect(run.broke.length).toBe(1)
    expect(fb.history[fb.history.length - 1]).toBe(p[3])
  })

  courseTest(`a missed hop floats her back two hops (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const fb = run.course.fallback
    const p = [0, 1, 2, 3, 4].map((i) => ClimbCourse.perch(run.course, i))
    for (let i = 0; i < 4; i++) expect(Run.hop(run, p[i])).toBe(true)
    // Walk off the edge of p[3] away from everything: a miss.
    for (let t = 0; !Fallback.running(fb) && t < 480; t++) Run.step(run, Run.far)
    expect(fb.misses).toBe(1)
    expect(fb.target).toBe(p[1]) // two hops of progress lost: p[3] → p[1]
    while (Fallback.running(fb)) Run.step(run)
    Run.idle(run, 60)
    expect(run.course.standingOn).toBe(p[1])
    expect(run.groundLandings).toBe(0) // the puff caught her before the ground
  })

  courseTest(`falling from the first hops is just a landing (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    expect(Run.hop(run, ClimbCourse.perch(run.course, 0))).toBe(true)
    for (let t = 0; t < 480; t++) Run.step(run, Run.far)
    expect(run.course.fallback.misses).toBe(0) // two hops back is the ground: no fall-back
    expect(Fallback.running(run.course.fallback)).toBe(false)
    expect(run.groundLandings).toBe(1)
    expect(run.player.grounded).toBe(true)
    expect(run.player.y).toBe(0)
  })

  courseTest(`a crumbly candidate breaks and is gone for good (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const path = [0, 1, 2, 3, 4, 5].map((i) => ClimbCourse.perch(run.course, i))
    for (const perch of path) expect(Run.hop(run, perch)).toBe(true)
    const data = Run.candidates[0]
    const c = ClimbCourse.bringCandidates(run.course, 1, data.looks, data.target)
    expect(c.length).toBe(3)
    expect(c.map((p) => p.stability)).toEqual(['crumbly', 'crumbly', 'stable'])
    expect(c.map((p) => p.look)).toEqual(data.looks)
    for (let t = 0; !c.every(Perch.arrived) && t < 480; t++) Run.step(run)
    expect(c.every(Perch.arrived)).toBe(true)
    // The wrong one (slot 1): it shakes, crumbles, and she falls back two hops.
    expect(Run.hop(run, c[1])).toBe(true)
    for (let t = 0; !Fallback.running(run.course.fallback) && t < 480; t++) Run.step(run)
    expect(Perch.gone(c[1])).toBe(true)
    expect(run.course.fallback.target).toBe(path[4]) // two hops back from the crumbly candidate
    while (Fallback.running(run.course.fallback)) Run.step(run)
    Run.idle(run, 240)
    expect(c[1].state).toBe('gone') // gone for good
    expect(Terrain.contains(run.terrain, c[1])).toBe(false)
    expect(run.regrew).toEqual([]) // crumbly candidates never regrow
    // Back up, onto the right one; the decoys go away harmlessly.
    expect(Run.hop(run, path[5])).toBe(true)
    expect(Run.hop(run, c[2])).toBe(true)
    ClimbCourse.dismissDecoys(run.course, 1)
    expect(Perch.gone(c[0])).toBe(true)
    expect(Terrain.contains(run.terrain, c[0])).toBe(false)
    Run.idle(run, 240)
    expect(c[0].state).toBe('gone')
    expect(run.course.standingOn).toBe(c[2])
    expect(Perch.gone(c[2])).toBe(false)
    expect(run.broke.length).toBe(1)
  })

  test('glow is a plain zero-to-one value for the painter', () => {
    const perch = Perch.create(PerchLook.create('flower', 'red'), 0, -500)
    expect(perch.glow).toBe(0)
    perch.glow = 0.7
    expect(perch.glow).toBe(0.7)
    expect(perch.clue.glow()).toBe(0.7)
    perch.clue.setGlow(0.3)
    expect(perch.glow).toBe(0.3)
    expect(perch.clue).toBe(perch.clue) // one record per perch: the reading finds candidates by identity
    Perch.dismiss(perch)
    expect(Perch.gone(perch)).toBe(true)
    expect(perch.clue.gone()).toBe(true)
    expect(Perch.standable(perch)).toBe(false)
  })
})

describe('camera', () => {
  const target = (x: number, y: number, facing = x > 0 ? 1 : -1): Camera.CameraTarget =>
    ({ x, y, vx: 0, facing, frozen: false, flying: false, ceremonyY: null })
  const view: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  const centre: Vec2 = { x: 0, y: 0 }

  test('it clamps to the playfield and never shows below the ground', () => {
    const cam = ClimbCamera.create()
    cam.aspect = 4 / 3
    const settle = (x: number, y: number, steps = 600): void => {
      const t = target(x, y)
      for (let i = 0; i < steps; i++) ClimbCamera.update(cam, dt, t)
    }
    settle(-1400, 0)
    let v = ClimbCamera.frame(cam, 1, 4 / 3, view)
    expect(Math.abs(Camera.left(v) - ClimbPlayfield.left)).toBeLessThan(0.01) // never shows past the left edge
    expect(v.y).toBeLessThanOrEqual(-335 + 0.01) // never below the ground's rest framing
    settle(1400, -3000)
    v = ClimbCamera.frame(cam, 1, 4 / 3, view)
    expect(Math.abs(Camera.right(v) - ClimbPlayfield.right)).toBeLessThan(0.01) // never shows past the right edge
    expect(Math.abs(v.y - (-3000 - (0.72 - 0.5) * 1080))).toBeLessThan(1) // climbing: feet ~72 % down
    cam.reading = true
    settle(0, -3000)
    v = ClimbCamera.frame(cam, 1, 4 / 3, view)
    expect(Math.abs(v.y - (-3000 - (0.82 - 0.5) * 1080))).toBeLessThan(1) // reading: feet ~82 % down
    cam.reading = false
    cam.lookUp = 180
    settle(0, -3000)
    expect(Math.abs(ClimbCamera.centre(cam, centre).y - (-3000 - (0.72 - 0.5) * 1080 - 180))).toBeLessThan(1) // looking up
    cam.lookUp = 0
    cam.topLimit = -5000
    settle(0, -9000)
    expect(Math.abs(ClimbCamera.centre(cam, centre).y + 5000)).toBeLessThan(0.01) // never past the top of the tree
    // Every step of a fall from high up to the ground keeps her on screen and never dips below.
    cam.topLimit = ClimbCamera.Tuning.topLimit
    settle(0, -2000)
    let y = -2000
    let vy = 0
    while (y < 0) {
      vy = Math.min(1900, vy + 4950 * dt)
      y = Math.min(0, y + vy * dt)
      ClimbCamera.update(cam, dt, target(0, y, 1))
      const f = ClimbCamera.frame(cam, 1, 4 / 3, view)
      expect(f.y).toBeLessThanOrEqual(-335 + 0.01)
      expect(y).toBeLessThanOrEqual(Camera.bottom(f) - ClimbCamera.Tuning.feetMargin + 0.5) // her feet stay on screen
      expect(y - 380).toBeGreaterThanOrEqual(Camera.top(f) - 0.5) // and her head
    }
    // Wider than the playfield: centred.
    expect(ClimbCamera.frame(cam, 1, 3, view).x).toBe(0)
  })

  test('it eases out to show a wide stretch and keeps her in view', () => {
    const cam = ClimbCamera.create()
    cam.aspect = 4 / 3
    const settle = (x: number, y: number, steps = 600): void => {
      const t = target(x, y, 1)
      for (let i = 0; i < steps; i++) ClimbCamera.update(cam, dt, t)
    }
    const show = (lo: number, hi: number): void => {
      ClosedRange.set(cam.show, lo, hi)
      cam.hasShow = true
    }
    settle(300, -3000)
    expect(Math.abs(ClimbCamera.frame(cam, 1, 4 / 3, view).height - 1080)).toBeLessThan(0.01)
    // A fork 1700 wide: it eases out to fit it, centred on it, her feet still ~72 % down.
    const fork = closed(-900, 800)
    show(fork.lowerBound, fork.upperBound)
    settle(300, -3000)
    let v = ClimbCamera.frame(cam, 1, 4 / 3, view)
    expect(Math.abs(v.width - (1700 + 2 * ClimbCamera.Tuning.showMargin))).toBeLessThan(0.5)
    expect(Math.abs(v.width / v.height - 4 / 3)).toBeLessThan(0.001)
    expect(Camera.left(v)).toBeLessThanOrEqual(fork.lowerBound)
    expect(Camera.right(v)).toBeGreaterThanOrEqual(fork.upperBound)
    expect(Math.abs(v.x + 50)).toBeLessThan(1) // centred on it
    expect(Math.abs(v.y - (-3000 - (0.72 - 0.5) * v.height))).toBeLessThan(1)
    // Too wide: it stops at the zoom limit.
    show(-1150, 1150)
    settle(0, -3000)
    expect(Math.abs(ClimbCamera.frame(cam, 1, 4 / 3, view).height - 1080 * ClimbCamera.Tuning.maxZoom)).toBeLessThan(0.5)
    // However far the stretch is from her, she stays in view.
    show(700, 900)
    settle(-1000, -3000)
    v = ClimbCamera.frame(cam, 1, 4 / 3, view)
    expect(-1000).toBeGreaterThanOrEqual(Camera.left(v) + ClimbCamera.Tuning.sideMargin - 0.5)
    // Nothing to show: back to the normal view, following her.
    cam.hasShow = false
    settle(0, -3000)
    v = ClimbCamera.frame(cam, 1, 4 / 3, view)
    expect(Math.abs(v.height - 1080)).toBeLessThan(0.5)
    expect(Math.abs(v.y - (-3000 - (0.72 - 0.5) * 1080))).toBeLessThan(1)
  })

  test('as a LevelCamera it drives the same camera', () => {
    const cam = ClimbCamera.create(500, -1000)
    const level = ClimbCamera.levelCamera(cam)
    expect(level.centre(centre)).toEqual({ x: 500, y: -1000 })
    level.update(dt, target(0, -3000))
    expect(cam.y.value).toBeLessThan(-1000)
    level.reset(-9999, 100)
    expect(ClimbCamera.centre(cam, centre)).toEqual({ x: ClimbCamera.clampX(-9999, 1440), y: ClimbCamera.Tuning.restY })
    expect(level.frame(1, 4 / 3, view).height).toBe(1080)
  })
})
