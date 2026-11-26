// Port of FairyWingsTests/ClimbPilotTests.swift: the pilot climbs the whole tall tree, the way a
// child who never holds "run" would. It runs the course, which waits for PerchDebris.
import { expect, test } from 'bun:test'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as ClimbPilot from '../../../src/game/climb/climbPilot'
import * as Fallback from '../../../src/game/climb/fallback'
import * as Perch from '../../../src/game/climb/perch'
import * as Run from './climbRun'

const courseTest = Run.courseReady ? test : test.todo

courseTest(`the pilot climbs the whole tree without a miss (${Run.courseNeeds})`, () => {
  const layout = ClimbLayout.generate()
  const run = Run.create(layout)
  const course = run.course
  // The climb order: the path, with each fork's right candidate slotted in after its stop, then the
  // wings perch and the exit perch as they come in.
  const order: Perch.Perch[] = layout.placements.map((_, i) => ClimbCourse.perch(course, i))
  const brought = new Set<number>()
  const dismissed = new Set<number>()
  let goal = 0
  let done = false
  const waitForArrivals = (perches: Perch.Perch[]): void => {
    for (let t = 0; !perches.every(Perch.arrived) && t < 600; t++) Run.step(run)
  }
  while (run.time < 600 && !done) {
    if (Fallback.running(course.fallback)) {
      Run.step(run)
      continue
    }
    const on = course.standingOn
    const k = on === null ? -1 : order.indexOf(on)
    if (run.player.grounded && on !== null && k >= 0) {
      const role = on.role
      if (role.kind === 'stop' && role.stop <= 4 && !brought.has(role.stop)) {
        const data = Run.candidates[role.stop - 1]
        const c = ClimbCourse.bringCandidates(course, role.stop, data.looks, data.target)
        order.splice(k + 1, 0, c[data.target])
        brought.add(role.stop)
        waitForArrivals(c)
        continue
      }
      if (role.kind === 'candidate' && !dismissed.has(role.stop)) {
        ClimbCourse.dismissDecoys(course, role.stop)
        dismissed.add(role.stop)
      } else if (role.kind === 'stop' && role.stop === 5 && course.wingsPerch === null) {
        const w = ClimbCourse.bringWingsPerch(course)
        order.push(w)
        waitForArrivals([w])
        continue
      } else if (role.kind === 'wings' && course.exitPerch === null) {
        const e = ClimbCourse.bringExitPerch(course)
        order.push(e)
        waitForArrivals([e])
        continue
      } else if (role.kind === 'exit') {
        done = true
        continue
      }
      if (goal !== k + 1) ClimbPilot.reset(run.pilot)
      goal = k + 1
    }
    if (goal >= order.length) break
    Run.stepToward(run, order[goal])
  }
  const at = goal < order.length ? order[goal] : null
  const where = at === null ? '-' : `${at.look.kind} at ${Perch.surfaceX(at)}, ${at.surfaceY}`
  expect(done, `stuck at goal ${goal} of ${order.length} (${where}); she is at ${run.player.x}, ${run.player.y} after ${run.time} s`)
    .toBe(true)
  expect(course.fallback.misses).toBe(0) // never missed a hop
  expect(run.groundLandings).toBe(0) // never dropped to the ground
  expect(run.broke.length).toBe(0) // nothing broke: the path has no traps and no decoy was touched
  expect(run.regrew.length).toBe(0)
  expect(course.fallback.breaks).toBe(0)
  expect(run.time).toBeLessThan(400)
  console.log(`[climb] the pilot climbed the tall tree in ${run.time.toFixed(1)} s of sim time`)
}, 60_000)
