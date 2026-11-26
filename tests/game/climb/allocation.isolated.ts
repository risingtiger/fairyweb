// Port of the frame half of FairyWingsTests/ClimbAllocationTests.swift: nothing in the climb
// allocates on the frame path (docs/PORTING.md §4), measured as tests/game/fx/allocation.isolated.ts
// does. After a full collection JSC's `heapCapacity` grows with every block taken for new objects.
// Each window runs at least 20 000 displayed frames (two 120 Hz steps and the drawing each); after a
// warm-up window, every window must stay within one 16 KB block (a clean run is flat; the block
// covers the allocator's own bookkeeping, and the course's few event-time allocations: a perch
// leaving the terrain shifts `Terrain.platforms` with `Terrain.remove`).
//
// Two plays:
// - `perches`: seven perches of every kind running through every state (arriving, idle, shaking,
//   breaking, gone, regrowing, leaving), Crystal hopping a ladder of them under the pilot, missing
//   on purpose so the fall-back tumbles, floats and settles her, the camera following and showing a
//   perch's span, and the drawing helpers (`drawBox`, `showSpan`, `drawX`, the puff's quads). No
//   course: it runs now.
// - `course`: the Swift test's play — a ladder with a trap and a fork's candidates, the pilot
//   climbing, the trap breaking, the fall-back, the camera showing the candidates' span, the course
//   and the puff drawn — looping on for a whole window. It needs PerchDebris (test.todo until then).
//
// Before each window, small live objects fill the free cells the collection left (otherwise a
// little garbage hides in them). The controls prove it can fail: an object every 16th frame, a
// one-element array every 4th frame, each grow every window by more than a block. Other test files'
// garbage changes what a window sees, so this file is not named *.test.ts: allocation.test.ts runs
// it in a process of its own.
//
//   bun test ./tests/game/climb/allocation.isolated.ts
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import { closed } from '../../../src/engine/core/closedRange'
import * as ClosedRange from '../../../src/engine/core/closedRange'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as InputState from '../../../src/engine/input/inputState'
import * as Terrain from '../../../src/engine/physics/terrain'
import type * as Camera from '../../../src/engine/render/camera'
import * as Quads from '../../../src/engine/render/quads'
import * as Player from '../../../src/game/actors/player'
import * as ClimbCamera from '../../../src/game/climb/climbCamera'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as ClimbPilot from '../../../src/game/climb/climbPilot'
import * as Fallback from '../../../src/game/climb/fallback'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as PilotTarget from '../../../src/game/climb/pilotTarget'
import * as Controls from '../../../src/game/config/controls'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as Run from './climbRun'

const FRAMES_PER_WINDOW = 20_000
const BLOCK = 16_384
let sink: unknown = null

const r = Quads.create(null)
Quads.setDrawableSize(r, 2732, 2048)

/** A play, and what happened in it (so a quiet play can't pass by doing nothing). */
type Play = { name: string; frame: (i: number) => void; happened: () => Record<string, number> }

/** Seven perches through every state, her on a ladder of perches with the pilot and the fall-back, the camera. */
function perchesPlay(): Play {
  const ladder = [0, 1, 2, 3, 4].map((i) => Perch.create(PerchLook.create(i === 2 ? 'puff' : 'leaf'), i % 2 === 0 ? 0 : 420,
    -300 * (i + 1), 'stable', { kind: 'path', section: 1 }, 0, 0, null, 10 + i))
  const shown = [
    Perch.create(PerchLook.create('leaf', 'red'), 300, -2900, 'trap', { kind: 'path', section: 0 }, 0, 0, null, 77),
    Perch.create(PerchLook.create('puff'), 0, -3500, 'crumbly', { kind: 'path', section: 0 }, 0, 0, null, 5),
    Perch.create(PerchLook.create('flower', 'blue'), -200, -3800, 'stable', { kind: 'path', section: 0 }, 0, 0, null, 9),
    Perch.create(PerchLook.create('branch'), 0, -4000, 'trap', { kind: 'path', section: 0 }, 1, 800, null, 4),
    Perch.create(PerchLook.create('branch'), 0, -4400, 'stable', { kind: 'path', section: 0 }, -1, 700, null, 12),
    Perch.create(PerchLook.create('leaf', 'green', true), 0, -5000, 'stable', { kind: 'exit' }, 0, 0, 1.6, 902),
    Perch.create(PerchLook.create('flower', 'yellow', true), 600, -5400, 'stable', { kind: 'wings' }, 0, 0, null, 903),
  ]
  const terrain = Terrain.create(0, [], ladder)
  const player = Player.create()
  Player.reset(player, 0, 0, 1)
  player.ceilingY = -20_000
  Player.setFlight(player, FlightAbility.tallTree)
  const input = InputState.create(Controls.ACTION_COUNT)
  const pilot = ClimbPilot.create()
  const hold = ClimbPilot.createPilotHold()
  const aim = PilotTarget.create(0, 0, 0)
  const fallback = Fallback.create()
  const camera = ClimbCamera.create()
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
  const view: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  const box = { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  const span = closed(0, 0)
  let goal = 0
  let wasOn: Perch.Perch | null = null
  let wasGrounded = true
  let now = 1000
  let steps = 0
  let sum = 0
  let breaks = 0

  const on = (): Perch.Perch | null => {
    const i = player.supportPlatform
    if (!player.grounded || i === null || i >= terrain.platforms.length) return null
    for (const p of ladder) if (p === terrain.platforms[i]) return p
    return null
  }
  /** What the course's `watch` does with a landing, in short: the fall-back hears it. */
  const watch = (): void => {
    const p = on()
    if (player.grounded && (!wasGrounded || p !== wasOn)) Fallback.landed(fallback, p)
    wasOn = p
    wasGrounded = player.grounded
    Fallback.update(fallback, player, GameLoop.dt)
  }
  /** Scripted events, one shown perch per 900 steps: it arrives, its picture fades, it is landed on
   *  (crumbly), shakes, breaks, regrows, and is dismissed (event time, but they allocate nothing either). */
  const script = (k: number): void => {
    const p = shown[Math.floor(k / 900) % shown.length]
    const t = k % 900
    if (t === 0) Perch.arrive(p, 500)
    if (t === 300) {
      if (p.stability === 'stable') p.stability = 'crumbly'
      Perch.landed(p, 900)
    }
    if (t === 600) Perch.regrow(p)
    if (t === 700) Perch.dismiss(p)
    if (t === 100) Perch.retirePicture(p)
  }
  const step = (): void => {
    steps += 1
    now += GameLoop.dt
    for (const p of ladder) Perch.update(p, GameLoop.dt)
    for (const p of shown) {
      Perch.update(p, GameLoop.dt)
      if (Perch.takeBreak(p)) breaks += 1
    }
    script(steps)
    const p = on()
    if (p !== null) {
      const k = ladder.indexOf(p)
      if (k + 1 !== goal) ClimbPilot.reset(pilot)
      goal = k + 1
    } else if (player.grounded && player.supportPlatform === null) {
      goal = 0
    }
    if (Fallback.running(fallback)) {
      ClimbPilot.resetPilotHold(hold)
    } else if (goal >= ladder.length) {
      ClimbPilot.hold(pilot, player, Run.far, terrain, hold) // off the top: a miss
    } else {
      ClimbPilot.hold(pilot, player, PilotTarget.setPerch(aim, ladder[goal]), terrain, hold)
    }
    ClimbPilot.apply(pilot, hold, input, now)
    Player.step(player, GameLoop.dt, now, input, terrain)
    if (player.y > 300) Player.reset(player, 0, 0, 1)
    watch()
    InputState.clearEdges(input)
    target.x = player.x
    target.y = player.y
    target.vx = player.vx
    target.facing = player.facing
    camera.hasShow = steps % 2000 < 600
    if (camera.hasShow) ClosedRange.copy(Perch.showSpan(shown[3], span), camera.show)
    ClimbCamera.update(camera, GameLoop.dt, target)
  }
  return {
    name: 'perches, pilot, fall-back, camera',
    frame: () => {
      step()
      step()
      ClimbCamera.frame(camera, 0.5, 4 / 3, view)
      Quads.setViewCamera(r, view)
      for (const p of shown) {
        Perch.drawBox(p, box)
        sum += Perch.drawX(p, 0.5) + Perch.drawY(p, 0.5) + Perch.shakeOffset(p) + Perch.dipAmount(p)
        sum += Perch.showSpanLook(p.look, p.homeX, p.side, p.reach, null, span).lowerBound
      }
      Player.updatePose(player, 0.5, 0)
      Fallback.draw(fallback, r, player)
      if (sum === -1) sink = sum
    },
    happened: () => ({ steps, settled: fallback.settledCount, misses: fallback.misses, breaks }),
  }
}

/** The Swift test's play (a ladder with a trap, a fork's candidates), looping: climb, miss, float back, climb. */
function coursePlay(): Play {
  const run = Run.create(Run.ladder(5, 3), { x: 0, y: 0 })
  run.course.painter = { draw: () => {}, drawDebris: () => {} }
  const course = run.course
  const data = Run.candidates[0]
  const c = ClimbCourse.bringCandidates(course, 1, data.looks, data.target)
  const order = [0, 1, 2, 3, 4, 5].map((i) => ClimbCourse.perch(course, i))
  order.push(c[data.target])
  const camera = ClimbCamera.create()
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
  const view: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  let goal = 0
  const step = (): void => {
    const on = course.standingOn
    if (run.player.grounded && on !== null) {
      const k = order.indexOf(on)
      if (k >= 0 && k + 1 !== goal) ClimbPilot.reset(run.pilot)
      if (k >= 0) goal = k + 1
    } else if (run.player.grounded && run.player.supportPlatform === null) {
      goal = 0
    }
    if (Fallback.running(course.fallback)) {
      Run.step(run)
    } else if (goal >= order.length) {
      Run.step(run, Run.far) // off the top: a miss, and the puff floats her back
    } else {
      Run.stepToward(run, order[goal])
    }
    camera.hasShow = ClimbCourse.candidateSpan(course, 1, camera.show)
    target.x = run.player.x
    target.y = run.player.y
    target.vx = run.player.vx
    target.facing = run.player.facing
    ClimbCamera.update(camera, GameLoop.dt, target)
  }
  return {
    name: 'the course',
    frame: () => {
      step()
      step()
      ClimbCamera.frame(camera, 0.5, 4 / 3, view)
      Quads.setViewCamera(r, view)
      Run.draw(run, r, view)
    },
    happened: () => ({ steps: run.steps, settled: course.fallback.settledCount, misses: course.fallback.misses,
      breaks: run.broke.length, regrew: run.regrew.length, landings: run.landings.length }),
  }
}

/** Small live objects that take up the free cells a collection leaves in the small size classes. */
let ballast: unknown[] = []
function fillFreeCells(): void {
  ballast = []
  for (let i = 0; i < 60_000; i++) ballast.push({ a: i }, [i], { a: i, b: i, c: i, d: i })
}

/** Heap growth of three windows after a warm-up one, each ≥ 20 000 frames of the play. */
function windows(play: Play, junkEvery = 0, array = false): number[] {
  const growth: number[] = []
  let i = 0
  for (let w = 0; w < 4; w++) {
    Bun.gc(true)
    fillFreeCells()
    const before = heapStats().heapCapacity
    for (let f = 0; f < FRAMES_PER_WINDOW; f++, i++) {
      Quads.beginFrame(r)
      play.frame(i)
      if (junkEvery > 0 && i % junkEvery === 0) sink = array ? [i] : { frame: i }
      Quads.endFrame(r)
    }
    growth.push(heapStats().heapCapacity - before)
  }
  ballast = []
  return growth.slice(1)
}

test('perches, the pilot, the fall-back and the camera allocate nothing per frame', () => {
  const play = perchesPlay()
  const growth = windows(play)
  console.log(`[climb allocation] perches played: ${JSON.stringify(play.happened())}`)
  expect(play.happened().settled).toBeGreaterThan(20)
  expect(play.happened().breaks).toBeGreaterThan(20)
  console.log(`[climb allocation] perches: ${FRAMES_PER_WINDOW} frames per window, heap growth ${growth.join(', ')} bytes`)
  expect(Math.max(...growth)).toBeLessThanOrEqual(BLOCK)
}, 300_000)

const courseTest = Run.courseReady ? test : test.todo
courseTest(`a frame of the climb's course allocates nothing (${Run.courseNeeds})`, () => {
  const play = coursePlay()
  const growth = windows(play)
  const happened = play.happened()
  console.log(`[climb allocation] course played: ${JSON.stringify(happened)}`)
  expect([happened.settled > 20, happened.breaks >= 1, happened.regrew]).toEqual([true, true, 1])
  console.log(`[climb allocation] course: ${FRAMES_PER_WINDOW} frames per window, heap growth ${growth.join(', ')} bytes`)
  expect(Math.max(...growth)).toBeLessThanOrEqual(BLOCK)
}, 300_000)

test('the measurement catches an object every 16th frame and a one-element array every 4th', () => {
  for (const [every, array] of [[16, false], [4, true]] as const) {
    const growth = windows(perchesPlay(), every, array)
    console.log(`[climb allocation] control, ${array ? 'an array' : 'an object'} every ${every} frames: heap growth ${growth.join(', ')} bytes`)
    expect(Math.min(...growth)).toBeGreaterThan(BLOCK)
  }
  expect(sink).not.toBeNull()
}, 300_000)
