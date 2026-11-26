// The climb tests' shared rigs (ClimbTests.swift's `ClimbRun` and `ClimbFixtures`): a whole tree
// with Crystal, the pilot at her controls and the course watching, stepped one fixed step at a time,
// and small hand-made layouts. swift-golden/main.swift has the same rig, recording a row per step.
import { closed } from '../../../src/engine/core/closedRange'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import { f32, f32Add } from '../../../src/engine/core/math'
import type { Vec2 } from '../../../src/engine/core/math'
import * as InputState from '../../../src/engine/input/inputState'
import * as Terrain from '../../../src/engine/physics/terrain'
import type * as Quads from '../../../src/engine/render/quads'
import * as Player from '../../../src/game/actors/player'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as ClimbEvents from '../../../src/game/climb/climbEvents'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as ClimbPilot from '../../../src/game/climb/climbPilot'
import * as ClimbPlayfield from '../../../src/game/climb/climbPlayfield'
import * as Fallback from '../../../src/game/climb/fallback'
import type * as Perch from '../../../src/game/climb/perch'
import * as PerchDebris from '../../../src/game/climb/perchDebris'
import * as PerchLook from '../../../src/game/climb/perchLook'
import type * as PerchPainter from '../../../src/game/climb/perchPainter'
import * as PilotTarget from '../../../src/game/climb/pilotTarget'
import * as Controls from '../../../src/game/config/controls'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as SideWalls from '../../../src/game/world/sideWalls'

/** True if `probe` runs (false while a body it needs still throws `notPorted`). */
function ported(probe: () => unknown): boolean {
  try {
    probe()
    return true
  } catch {
    return false
  }
}

/**
 * The course steps the debris every step (`PerchDebris`, from PerchPainter.swift, which another
 * package ports); until it is ported, the tests that run the course are `test.todo`.
 */
export const courseReady = ported(() => {
  const d = PerchDebris.create()
  PerchDebris.update(d, GameLoop.dt)
  PerchDebris.liveCount(d)
})
export const courseNeeds = 'needs PerchDebris (PerchPainter.swift)'

/** A painter that remembers what it was asked to draw (the course never knows how a perch looks). */
export type RecordingPainter = { painter: PerchPainter.PerchPainter; drawn: Perch.Perch[]; debrisDrawn: number }

export function recordingPainter(): RecordingPainter {
  const rec: RecordingPainter = {
    painter: { draw: (p) => { rec.drawn.push(p) }, drawDebris: () => { rec.debrisDrawn += 1 } },
    drawn: [],
    debrisDrawn: 0,
  }
  return rec
}

export type ClimbRun = {
  readonly terrain: Terrain.Terrain
  readonly course: ClimbCourse.ClimbCourse
  readonly painter: RecordingPainter
  readonly player: Player.Player
  readonly input: InputState.InputState
  readonly pilot: ClimbPilot.ClimbPilot
  readonly bounds: SideWalls.SideWalls
  readonly hold: ClimbPilot.PilotHold
  readonly aim: PilotTarget.PilotTarget
  now: number
  /** Seconds of sim time (Swift `Float`). */
  time: number
  steps: number
  // What happened.
  readonly landings: (Perch.Perch | null)[]
  readonly broke: Perch.Perch[]
  readonly regrew: Perch.Perch[]
  fellOff: number
  caught: number
  readonly settled: (Perch.Perch | null)[]
  groundLandings: number
  /** Called after every step (the golden test records a row there). */
  onStep: ((run: ClimbRun) => void) | null
}

export function create(layout: ClimbLayout.ClimbLayout, start: Readonly<Vec2> = ClimbPlayfield.start): ClimbRun {
  const terrain = Terrain.create()
  const painter = recordingPainter()
  const course = ClimbCourse.create(layout, terrain, painter.painter)
  const run: ClimbRun = {
    terrain, course, painter, player: Player.create(), input: InputState.create(Controls.ACTION_COUNT),
    pilot: ClimbPilot.create(), bounds: SideWalls.create(closed(ClimbPlayfield.left, ClimbPlayfield.right)),
    hold: ClimbPilot.createPilotHold(), aim: PilotTarget.create(0, 0, 0), now: 1000, time: 0, steps: 0,
    landings: [], broke: [], regrew: [], fellOff: 0, caught: 0, settled: [], groundLandings: 0, onStep: null,
  }
  ClimbCourse.setEvents(course, ClimbEvents.withDefaults({
    climbLanded: (p) => {
      run.landings.push(p)
      if (p === null) run.groundLandings += 1
    },
    climbPerchBroke: (p) => { run.broke.push(p) },
    climbPerchRegrew: (p) => { run.regrew.push(p) },
    climbFellOff: () => { run.fellOff += 1 },
    climbCaught: () => { run.caught += 1 },
    climbSettled: (p) => { run.settled.push(p) },
  }))
  Player.reset(run.player, start.x, start.y, 1)
  run.player.ceilingY = -20_000
  Player.setFlight(run.player, FlightAbility.tallTree)
  return run
}

/** One step: the course, the pilot (toward `target`, or hands off), her, the walls, the watch. */
export function step(run: ClimbRun, target: Readonly<PilotTarget.PilotTarget> | null = null): void {
  const dt = GameLoop.dt
  run.now += f32(dt)
  run.time = f32Add(run.time, dt)
  run.steps += 1
  ClimbCourse.update(run.course, dt)
  if (target !== null) {
    ClimbPilot.hold(run.pilot, run.player, target, run.terrain, run.hold)
  } else {
    ClimbPilot.resetPilotHold(run.hold)
  }
  ClimbPilot.apply(run.pilot, run.hold, run.input, run.now)
  Player.step(run.player, dt, run.now, run.input, run.terrain)
  SideWalls.update(run.bounds, run.player, dt)
  ClimbCourse.watch(run.course, run.player, dt)
  InputState.clearEdges(run.input)
  if (run.onStep !== null) run.onStep(run)
}

/** Steps `n` times with hands off. */
export function idle(run: ClimbRun, n: number): void {
  for (let i = 0; i < n; i++) step(run)
}

/** One step toward `perch` (re-aiming as it drifts), hands off while the fall-back carries her. */
export function stepToward(run: ClimbRun, perch: Perch.Perch): void {
  step(run, Fallback.running(run.course.fallback) ? null : PilotTarget.setPerch(run.aim, perch))
}

/** Hops onto `perch` (re-aiming every step as it drifts). True once she stands on it. */
export function hop(run: ClimbRun, perch: Perch.Perch, seconds = 10): boolean {
  ClimbPilot.reset(run.pilot)
  let t = 0
  while (t < f32(seconds)) {
    if (run.course.standingOn === perch && run.player.grounded) return true
    stepToward(run, perch)
    t = f32Add(t, GameLoop.dt)
  }
  return run.course.standingOn === perch
}

/** Draws the course and the puff into `r` (the frame half of the climb, for the allocation test and the golden quads). */
export function draw(run: ClimbRun, r: Quads.Quads, view: { x: number; y: number; width: number; height: number }): void {
  ClimbCourse.draw(run.course, r, view, 0.5)
  Player.updatePose(run.player, 0.5, 0)
  Fallback.draw(run.course.fallback, r, run.player)
}

// MARK: Fixtures

/**
 * Leaves zig-zagging up by 300 every hop (x 0, 420, 0, 420, …), the one at `trapAt` a trap, and a
 * reading stop (a big leaf) on top with three fork slots 390 above it.
 */
export function ladder(count = 5, trapAt: number | null = null): ClimbLayout.ClimbLayout {
  const placements: ClimbLayout.Placement[] = []
  for (let i = 0; i < count; i++) {
    placements.push(ClimbLayout.createPlacement(PerchLook.create('leaf', 'green'), i % 2 === 0 ? 0 : 420, -300 * (i + 1), 0, 0,
      i === trapAt ? 'trap' : 'stable', { kind: 'path', section: 1 }, 10 + i))
  }
  const stopY = -300 * (count + 1)
  placements.push(ClimbLayout.createPlacement(PerchLook.create('leaf', 'yellow', true), 200, stopY, 0, 0, 'stable',
    { kind: 'stop', stop: 1 }, 99))
  const rowY = stopY - 390
  const slots = [ClimbLayout.createSlot(-490, rowY), ClimbLayout.createSlot(200, rowY), ClimbLayout.createSlot(890, rowY)]
  const stop: ClimbLayout.Stop = { number: 1, perch: placements.length - 1, slots }
  return ClimbLayout.create(1, placements, [stop], ClimbLayout.createSlot(0, rowY - 800), ClimbLayout.createSlot(600, rowY - 1100),
    rowY - 2000, rowY - 2300)
}

/** The reading data (DESIGN §6.1): each fork's candidate looks in slot order and the right slot. */
export const candidates: readonly { looks: PerchLook.PerchLook[]; target: number }[] = [
  { looks: [PerchLook.create('flower', 'yellow'), PerchLook.create('flower', 'blue'), PerchLook.create('flower', 'red')], target: 2 },
  { looks: [PerchLook.create('leaf', 'green', true), PerchLook.create('leaf', 'green'), PerchLook.create('puff', null, true)], target: 0 },
  {
    looks: [PerchLook.create('leaf', 'green'), PerchLook.create('leaf', 'green', false, 'bug'),
      PerchLook.create('flower', 'pink', false, 'bug')],
    target: 1,
  },
  { looks: [PerchLook.create('branch', null, false, 'nest'), PerchLook.create('branch', null, false, 'bird')], target: 0 },
]

/** A strip far below and off to the left: walking toward it is a missed hop. */
export const far: Readonly<PilotTarget.PilotTarget> = PilotTarget.create(-1300, -1250, 1000)
