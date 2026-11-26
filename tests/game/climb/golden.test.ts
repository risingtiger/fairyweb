// The TypeScript climb against the real Swift one (swift-golden/main.swift runs the Swift through
// the same calls in the same order; regenerate golden.json with
// `bun tests/game/climb/swift-golden/generate.ts`, which needs Xcode's `swiftc`):
//
// - the layouts (the level's tree, the default forks, seven other seeds) and the layout's and the
//   perch's pure helpers: EXACT. The generator works in 32 bits as Swift's `Float`s do, so every
//   value must be the very same `Float` (`Math.fround(golden) === value`);
// - the reach model's simulated hops and an envelope: verdicts exact, flight times and hop clocks
//   exact `Float`s (they count steps), the envelope's binary search within `ENVELOPE` (below);
// - seven scripted perches, step by step: states, state clocks and the picture's fade exact,
//   positions within the tolerance;
// - the course scenarios (trap, miss, falling to the ground, a crumbly candidate, the finale's
//   perches), step by step: her landings and the fall-back's phases and history, the pilot's holds,
//   the events, the perches in view, exact; positions, the candidates' span and the puff's quads
//   within the tolerance;
// - a scripted camera follow within the tolerance;
// - the pilot climbing the level's whole tree: the order and the steps of every goal and every perch
//   brought in, the misses, exact; the step each is reached within `CLIMB_STEPS`.
//
// Tolerance: Swift moves things in `Float`s, the port in doubles. A continuous value matches within
// 5e-4 × |expected| or 0.01 absolute (a hundredth of a pixel): perches drift by `sin` of a clock
// that is a `Float` on iOS (its spacing at 10 s is 1e-6 s), and her flight sums v·dt each step.
import { describe, expect, test } from 'bun:test'
import * as ClosedRange from '../../../src/engine/core/closedRange'
import { closed } from '../../../src/engine/core/closedRange'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Camera from '../../../src/engine/render/camera'
import * as Quads from '../../../src/engine/render/quads'
import { QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'
import * as Player from '../../../src/game/actors/player'
import * as ClimbCamera from '../../../src/game/climb/climbCamera'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as ClimbPilot from '../../../src/game/climb/climbPilot'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as Fallback from '../../../src/game/climb/fallback'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchColor from '../../../src/game/climb/perchColor'
import * as PerchDebris from '../../../src/game/climb/perchDebris'
import * as PerchKind from '../../../src/game/climb/perchKind'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as PerchExtra from '../../../src/game/climb/perchExtra'
import * as PilotTarget from '../../../src/game/climb/pilotTarget'
import * as ReachModel from '../../../src/game/climb/reachModel'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as ClimbStop from '../../../src/game/climbReading/climbStop'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as Run from './climbRun'
import golden from './golden.json'

const TOLERANCE = 5e-4
const FLOOR = 0.01
/** The envelope's rises: a binary search of 10 halvings over 660 lands on multiples of 0.64; a
 *  landing decided the other way at the very edge moves one probe. */
const ENVELOPE = 1.3

type Row = number[]
type Gold = typeof golden

/** Exact as a 32-bit float. */
function same32(actual: number, expected: number, at: string): void {
  if (actual === expected) return // whole numbers (seeds are UInt32s)
  if (Math.fround(expected) !== actual) throw new Error(`${at}: ${actual} is not the Float ${expected}`)
}

function near(actual: number, expected: number, at: string, tolerance = TOLERANCE, floor = FLOOR): void {
  if (Math.abs(actual - expected) > Math.max(floor, tolerance * Math.abs(expected))) {
    throw new Error(`${at}: ${actual}, expected ${expected}`)
  }
}

function exactRow(actual: readonly number[], expected: readonly number[], at: string): void {
  if (actual.length !== expected.length) throw new Error(`${at}: ${actual.length} values, expected ${expected.length}`)
  actual.forEach((v, i) => same32(v, expected[i], `${at}[${i}]`))
}

const b = (x: boolean): number => (x ? 1 : 0)
const look = (l: PerchLook.PerchLook): number[] => [PerchKind.allPerchKinds.indexOf(l.kind),
  PerchColor.allPerchColors.indexOf(l.color), b(l.big), PerchExtra.allPerchExtras.indexOf(l.extra)]
const STABILITY: Perch.PerchStability[] = ['stable', 'crumbly', 'trap']
function role(r: Perch.PerchRole): number[] {
  switch (r.kind) {
    case 'path': return [0, r.section, 0]
    case 'stop': return [1, r.stop, 0]
    case 'candidate': return [2, r.stop, r.slot]
    case 'wings': return [3, 0, 0]
    case 'exit': return [4, 0, 0]
  }
}
const box = (a: { minX: number; minY: number; maxX: number; maxY: number }): number[] => [a.minX, a.minY, a.maxX, a.maxY]
const end = (e: ClimbLayout.End): number[] => [e.left, e.right, e.y, e.sway, e.bob, e.dip]
const slot = (s: ClimbLayout.Slot): number[] => [s.x, s.y, s.side, s.reach]

// MARK: Layouts

function layoutValues(l: ClimbLayout.ClimbLayout): Gold['layouts'][number] {
  return {
    seed: l.seed,
    placements: l.placements.map((p) => [...look(p.look), p.x, p.y, p.side, p.reach, STABILITY.indexOf(p.stability), ...role(p.role), p.seed]),
    boxes: l.placements.map((p) => [...box(ClimbLayout.box(p)), ...box(ClimbLayout.box(p, 30))]),
    stops: l.stops.map((st) => [st.number, st.perch, ...st.slots.flatMap(slot)]),
    slotBoxes: l.stops.map((st) => st.slots.flatMap((s) => ClimbLayout.boxes(s).flatMap(box))),
    wings: slot(l.wingsSlot), exit: slot(l.exitSlot), crownY: l.crownY, viewTopY: l.viewTopY,
    cameraTopLimit: ClimbLayout.cameraTopLimit(l),
    hops: ClimbLayout.hops(l).map((h) => {
      const n = ClimbLayout.need(h.from, h.to)
      return [...end(h.from), ...end(h.to), n.dx, n.dy, b(ClimbLayout.fits(n))]
    }),
  }
}

describe('the layout, value for value against the Swift generator', () => {
  const made = [ClimbLayout.generate(ClimbLayout.Tuning.seed, ClimbSentences.forkLooks()), ClimbLayout.generate()]
  for (const seed of [1, 2, 3, 42, 99, 777, 0xffff_ffff]) made.push(ClimbLayout.generate(seed))
  const names = ['the level’s tree', 'the default seed', 'seed 1', 'seed 2', 'seed 3', 'seed 42', 'seed 99', 'seed 777', 'seed 2³²−1']
  made.forEach((l, k) => {
    test(names[k], () => {
      const g = golden.layouts[k]
      const t = layoutValues(l)
      expect(t.seed).toBe(g.seed)
      expect(t.placements.length).toBe(g.placements.length)
      t.placements.forEach((row, i) => exactRow(row, g.placements[i], `placement ${i}`))
      t.boxes.forEach((row, i) => exactRow(row, g.boxes[i], `box ${i}`))
      expect(t.stops.length).toBe(g.stops.length)
      t.stops.forEach((row, i) => exactRow(row, g.stops[i], `stop ${i}`))
      t.slotBoxes.forEach((row, i) => exactRow(row, g.slotBoxes[i], `slot boxes ${i}`))
      exactRow(t.wings, g.wings, 'wings slot')
      exactRow(t.exit, g.exit, 'exit slot')
      exactRow([t.crownY, t.viewTopY, t.cameraTopLimit], [g.crownY, g.viewTopY, g.cameraTopLimit], 'crown, view top, camera top')
      expect(t.hops.length).toBe(g.hops.length)
      t.hops.forEach((row, i) => exactRow(row, g.hops[i], `hop ${i}`))
    })
  })
})

// MARK: Statics

function allLooks(): PerchLook.PerchLook[] {
  const out: PerchLook.PerchLook[] = []
  for (const k of PerchKind.allPerchKinds) {
    for (const c of PerchColor.choices(k)) for (const big of [false, true]) out.push(PerchLook.create(k, c, big))
  }
  out.push(PerchLook.create('branch', null, false, 'nest'), PerchLook.create('leaf', 'purple'),
    PerchLook.create('branch', null, false, 'bug'))
  return out
}

describe('the layout’s and the perch’s helpers', () => {
  const g = golden.statics
  const span = closed(0, 0)
  test('ends, boxes, half spans, show spans, for every look', () => {
    exactRow(end(ClimbLayout.endGround), g.ground, 'the ground')
    const looks = allLooks()
    expect(looks.length).toBe(g.looks.length)
    looks.forEach((l, i) => {
      const [name, nums] = g.looks[i] as [string, number[]]
      expect(PerchLook.name(l)).toBe(name)
      // Swift's literals are `Float`s: the same arguments, rounded as Swift rounds them.
      const [x1, y1, r1, x2, y2, r2] = [210.7, -3333.3, 731.9, -480.1, -77.7, 912.3].map(Math.fround)
      const exact = [...look(l), b(PerchLook.isValid(l)), ClimbLayout.halfSpan(l),
        ...end(ClimbLayout.endPerch(l, x1, y1, 1, r1)), ...end(ClimbLayout.endPerch(l, x2, y2, -1, r2, 1.6)),
        ...box(Perch.reachBox(l, x1, y1, 1, r1)), ...box(Perch.reachBox(l, x2, y2, -1, r2, 1.6, 30))]
      exactRow(exact, nums.slice(0, exact.length), name)
      const s1 = Perch.showSpanLook(l, Math.fround(333.3), 1, Math.fround(777.7), null, span)
      const t = [s1.lowerBound, s1.upperBound]
      const s2 = Perch.showSpanLook(l, Math.fround(-123.4), -1, 612.5, 1.6, span)
      t.push(s2.lowerBound, s2.upperBound)
      t.forEach((v, j) => near(v, nums[exact.length + j], `${name} show span ${j}`))
    })
  })
  test('slots, branch middles, fork spreads, zoom, clampX, the stops’ problems', () => {
    const slots = [ClimbLayout.createSlot(412.25, -900.5),
      ClimbLayout.createSlot(Perch.branchMiddle(-1, Math.fround(941.3)), -10_000, -1, Math.fround(941.3))]
    slots.forEach((s, i) => exactRow([...end(ClimbLayout.endOfSlot(s)), ...ClimbLayout.boxes(s, false, 30).flatMap(box)], g.slots[i], `slot ${i}`))
    exactRow([[-1, 600], [1, 950], [1, 777.77], [-1, 512.3]].map(([s, r]) => Perch.branchMiddle(s, Math.fround(r))), g.branchMiddle, 'branch middles')
    const forks = ClimbSentences.forkLooks()
    const spreads = forks.map((f) => ClimbLayout.forkSpread(f[0].map((_, i) => f.map((sentence) => sentence[i]))) ?? -1)
    exactRow(spreads, g.forkSpreads, 'fork spreads')
    const zooms = [[-900, 800, 4 / 3], [-1150, 1150, 4 / 3], [0, 200, 4 / 3], [-1200, 300, 16 / 9]]
      .map(([lo, hi, a]) => ClimbCamera.zoomToShow(closed(lo, hi), a))
    zooms.forEach((z, i) => near(z, g.zoom[i], `zoom ${i}`, 1e-6, 1e-6))
    const xs = [[-3000, 1440], [3000, 1920], [100, 3000], [-200, 1600]].map(([x, w]) => ClimbCamera.clampX(x, w))
    exactRow(xs, g.clampX, 'clampX')
    expect(ClimbSentences.problems()).toEqual(g.problems)
    const bad = [ClimbStop.create([PerchLook.create('leaf', 'purple')]), ClimbStop.create([]),
      ClimbStop.create([0, 1, 2, 3].map(() => PerchLook.create('flower')))]
    expect(ClimbSentences.problems(bad)).toEqual(g.badProblems)
    expect(forks.map((f) => f.map((s) => s.map(look)))).toEqual(g.forkLooks)
  })
})

// MARK: Reach

describe('the reach model', () => {
  const g = golden.reach
  test('simulated hops: landed, flight used, time', () => {
    let k = 0
    for (const runs of [false, true]) {
      for (const dx of [0, 200, 400, 680, 900, 1200, -500]) {
        for (const dy of [20, 150, 300, 440, 580]) {
          const h = ReachModel.hop(dx, dy, FlightAbility.tallTree, runs)
          exactRow([b(runs), dx, dy, b(h.landed), h.flightUsed, h.time], g.hops[k], `hop ${dx}, ${dy}, runs ${runs}`)
          k += 1
        }
      }
    }
    // Out of reach: she falls until the model gives up.
    const never = ReachModel.hop(3000, 580, FlightAbility.tallTree)
    exactRow([0, 3000, 580, b(never.landed), never.flightUsed, never.time], g.hops[k], 'a hop out of reach')
  })
  test('the envelope and its queries', () => {
    const env = ReachModel.measure(FlightAbility.tallTree, false, 100, 1500)
    expect(env.rise.length).toBe(g.envelope.length)
    env.rise.forEach((r, i) => near(r, g.envelope[i], `rise at ${i * 100}`, 0, ENVELOPE))
    ;[0, 50, 680, 1234, 1500, 1600].forEach((dx, i) => near(ReachModel.maxRise(env, dx), g.maxRise[i], `maxRise ${dx}`, 0, ENVELOPE))
    ;[100, 400, 590, 700].forEach((r, i) => expect(ReachModel.maxDx(env, r)).toBe(g.maxDx[i]))
    const allows = [[680, 440], [600, 300], [1300, 200], [900, 500]].map(([dx, dy]) => b(ReachModel.allows(dx, dy, env)))
    expect(allows).toEqual(g.allows)
  })
})

// MARK: Perches

const STATES: Perch.PerchState[] = ['arriving', 'idle', 'shaking', 'breaking', 'leaving', 'gone', 'regrowing']
const dropBox = { minX: 0, minY: 0, maxX: 0, maxY: 0 }

function perchRow(p: Perch.Perch, full: boolean): number[] {
  const row = [STATES.indexOf(p.state), p.stateTime, p.pictureShown, b(Perch.standable(p)), STABILITY.indexOf(p.stability)]
  if (!full) return row
  return [...row, p.x, p.surfaceY, p.left, p.right, p.moved, p.movedY, p.grown, p.appear, p.tilt, Perch.shakeOffset(p),
    Perch.dipAmount(p), Perch.surfaceX(p), Perch.walkWidth(p), Perch.drawX(p, 0.5), Perch.drawY(p, 0.5),
    ...box(Perch.drawBox(p, dropBox))]
}

/** The first five values (state, state clock, picture, standable, stability) are exact; the rest near. */
function perchCompare(actual: number[], expected: number[], at: string, offset: number): void {
  expect(actual.length).toBe(expected.length)
  actual.forEach((v, i) => {
    if (i < offset + 5) {
      same32(v, expected[i], `${at}[${i}]`)
    } else {
      near(v, expected[i], `${at}[${i}]`)
    }
  })
}

/** Swift's default role. */
const PATH: Perch.PerchRole = { kind: 'path', section: 0 }

test('seven scripted perches, step by step', () => {
  const made = [
    Perch.create(PerchLook.create('leaf', 'red'), 300, -900, 'crumbly', PATH, 0, 0, null, 77),
    Perch.create(PerchLook.create('puff'), 0, -500, 'stable', PATH, 0, 0, null, 5),
    Perch.create(PerchLook.create('flower', 'blue'), -200, -800, 'trap', PATH, 0, 0, null, 9),
    Perch.create(PerchLook.create('leaf', 'yellow', true), 100, -1200, 'stable', PATH, 0, 0, null, 0x7ee5_0002),
    Perch.create(PerchLook.create('branch'), 0, -1000, 'stable', PATH, 1, 800, null, 4),
    Perch.create(PerchLook.create('branch'), 0, -1400, 'crumbly', PATH, -1, 700, null, 12),
    Perch.create(PerchLook.create('leaf', 'green', true), 0, -2000, 'stable', { kind: 'exit' }, 0, 0, 1.6, 902),
  ]
  made.forEach((p, i) => {
    const rows = golden.perches[i] as Row[]
    perchCompare(perchRow(p, true), rows[0], `perch ${i} at rest`, 0)
    for (let step = 1; step <= 700; step++) {
      if (step === 1 && i % 2 === 0) Perch.arrive(p, 700)
      if (step === 1 && i === 5) Perch.arrive(p, 0)
      if (step === 100) Perch.retirePicture(p)
      if (step === 300) Perch.landed(p, 900)
      if (step === 450 && i === 1) Perch.dismiss(p)
      if (step === 460 && i === 4) Perch.breakApart(p)
      if (step === 600) Perch.regrow(p)
      const shown: number[] = []
      if (step === 650) {
        Perch.show(p, 55.5, -777.25)
        shown.push(p.left, p.right, p.y, p.moved, p.movedY, Perch.drawX(p, 0.3), Perch.drawY(p, 0.3))
      }
      Perch.update(p, GameLoop.dt)
      p.glow = (step % 10) / 10
      const row = [b(Perch.takeBreak(p)), Math.fround(p.glow), ...perchRow(p, step % 4 === 0), ...shown]
      perchCompare(row, rows[step], `perch ${i} step ${step}`, 2)
    }
  })
})

// MARK: Courses

const PHASES: Fallback.Phase[] = ['idle', 'tumble', 'float', 'settle']
type Recorder = { rows: Row[]; events: Row[]; quads: Row[]; hops: number[] }

/** Records what main.swift's `ClimbRun.step` records, every step. */
function recorder(run: Run.ClimbRun): Recorder {
  const rec: Recorder = { rows: [], events: [], quads: [], hops: [] }
  const r = Quads.create(null)
  const view: Camera.CameraView = { x: 0, y: 0, width: 1440, height: 1080 }
  const span = closed(0, 0)
  const index = (p: Perch.Perch | null): number => (p === null ? -1 : run.course.perches.indexOf(p))
  const log = (name: number, more: number[]): void => { rec.events.push([run.steps, name, ...more]) }
  const c = run.course
  const events = c.events
  if (events === null) throw new Error('the rig sets the course’s events')
  ClimbCourse.setEvents(c, {
    climbLanded: (p, impact) => { events.climbLanded(p, impact); log(0, [index(p), impact]) },
    climbPerchShakes: (p) => { events.climbPerchShakes(p); log(1, [index(p)]) },
    climbPerchBroke: (p) => { events.climbPerchBroke(p); log(2, [index(p)]) },
    climbPerchRegrew: (p) => { events.climbPerchRegrew(p); log(3, [index(p)]) },
    climbFellOff: (x, y, broke) => { events.climbFellOff(x, y, broke); log(4, [x, y, b(broke)]) },
    climbCaught: (x, y) => { events.climbCaught(x, y); log(5, [x, y]) },
    climbSettled: (p) => { events.climbSettled(p); log(6, [index(p)]) },
  })
  run.onStep = () => {
    const f = c.fallback
    const p = run.player
    const has = ClimbCourse.candidateSpan(c, 1, span)
    const row = [p.x, p.y, p.vx, p.vy, b(p.grounded), p.supportPlatform ?? -1, index(c.standingOn), PHASES.indexOf(f.phase),
      f.phaseTime, f.targetIndex, f.puff, f.history.length, PerchDebris.liveCount(c.debris), run.hold.axis, b(run.hold.jump),
      run.terrain.platforms.length, b(p.ignoresControls), b(p.levitating), f.misses, f.breaks, f.settledCount,
      has ? 1 : -1, has ? span.lowerBound : 0, has ? span.upperBound : 0, debrisTint(c.debris)]
    if (run.steps % 8 === 0) for (const q of c.perches) row.push(STATES.indexOf(q.state), q.x, q.surfaceY, q.left, q.right)
    rec.rows.push(row)
    if (run.steps % 20 !== 0) return
    Player.updatePose(p, 0.5, 0)
    view.x = p.x
    view.y = p.y - 238
    run.painter.drawn.length = 0
    Quads.beginFrame(r)
    ClimbCourse.draw(c, r, view, 0.5)
    const before = r.quadCount
    Fallback.draw(c.fallback, r, p)
    rec.quads.push([run.steps, ...run.painter.drawn.map(index), -9, ...readQuads(r, before)])
    Quads.endFrame(r)
  }
  return rec
}

/** The live debris's tints, summed (r + 2g + 3b over the pieces alive), as main.swift sums them. */
function debrisTint(debris: PerchDebris.PerchDebris): number {
  let t = 0
  for (const p of debris.pieces) if (p.alive) t += p.color.r + 2 * p.color.g + 3 * p.color.b
  return t
}

function readQuads(r: Quads.Quads, from: number): number[] {
  const out: number[] = []
  for (let q = from; q < r.quadCount; q++) {
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    for (let i = 0; i < 15; i++) out.push(r.data[o + i])
    out.push(r.data[o + 15] % 256)
  }
  return out
}

/**
 * The puff's quads: its clock is a `Float` on iOS that drifts as it adds 1/120 s each step (about
 * 3e-4 s after 10 s), and its motes rise 120 units/s, so their places and sizes differ by up to
 * ~0.06; a tenth of a unit.
 */
const QUAD_FLOOR = 0.1
/** Steps a landing may come early or late in the whole tree's climb: her flight sums v·dt in
 *  doubles, Swift's in `Float`, and once in 9 400 steps a landing falls one step apart. */
const CLIMB_STEPS = 2

/** Columns of a course row compared exactly: everything but her position and speed, the fall-back's
 *  puff, the span and the debris's tints. */
const NEAR_COLUMNS = new Set([0, 1, 2, 3, 10, 13, 22, 23, 24])

function compareCourse(name: string, rec: Recorder): void {
  const g = (golden.courses as Record<string, Recorder>)[name]
  expect(rec.hops).toEqual(g.hops)
  expect(rec.rows.length).toBe(g.rows.length)
  rec.rows.forEach((row, k) => {
    const want = g.rows[k]
    expect(row.length).toBe(want.length)
    row.forEach((v, i) => {
      const perchCol = i >= 25 ? (i - 25) % 5 : -1
      if (NEAR_COLUMNS.has(i) || perchCol > 0) {
        near(v, want[i], `${name} step ${k + 1} column ${i}`)
      } else {
        same32(v, want[i], `${name} step ${k + 1} column ${i}`)
      }
    })
  })
  expect(rec.events.length).toBe(g.events.length)
  rec.events.forEach((e, k) => e.forEach((v, i) => near(v, g.events[k][i], `${name} event ${k}[${i}]`, 1e-4, 1e-3)))
  expect(rec.quads.length).toBe(g.quads.length)
  rec.quads.forEach((q, k) => {
    const sep = g.quads[k].indexOf(-9)
    expect(q.slice(0, sep + 1)).toEqual(g.quads[k].slice(0, sep + 1))
    expect(q.length).toBe(g.quads[k].length)
    q.forEach((v, i) => {
      // A mote at the very end of its rise is drawn 0 wide either way; where it sits then (the
      // top or the bottom of its loop) depends on which side of a whole number the clock's
      // fraction falls, a `Float` on iOS.
      const quad = Math.floor((i - sep - 1) / 16)
      const w = g.quads[k][sep + 1 + quad * 16 + 6]
      if (i > sep && Math.abs(w) < 0.5) return
      near(v, g.quads[k][i], `${name} quads at ${q[0]}[${i}]`, 2e-3, QUAD_FLOOR)
    })
  })
}

const courseTest = Run.courseReady ? test : test.todo
const hopTo = (run: Run.ClimbRun, rec: Recorder, p: Perch.Perch): void => { rec.hops.push(b(Run.hop(run, p))) }

describe('the course, step by step', () => {
  courseTest(`a trap breaks, she floats back two hops, it regrows (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5, 3), { x: 0, y: 0 })
    const rec = recorder(run)
    const p = [0, 1, 2, 3, 4].map((i) => ClimbCourse.perch(run.course, i))
    for (let i = 0; i < 4; i++) hopTo(run, rec, p[i])
    for (let t = 0; !Fallback.running(run.course.fallback) && t < 240; t++) Run.step(run)
    for (let t = 0; Fallback.running(run.course.fallback) && t < 600; t++) Run.step(run)
    Run.idle(run, 60)
    hopTo(run, rec, p[2])
    hopTo(run, rec, p[3])
    Run.idle(run, 240)
    compareCourse('trap', rec)
  })
  courseTest(`a missed hop floats her back two hops (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const rec = recorder(run)
    for (let i = 0; i < 4; i++) hopTo(run, rec, ClimbCourse.perch(run.course, i))
    for (let t = 0; !Fallback.running(run.course.fallback) && t < 480; t++) Run.step(run, Run.far)
    for (let t = 0; Fallback.running(run.course.fallback) && t < 600; t++) Run.step(run)
    Run.idle(run, 60)
    compareCourse('miss', rec)
  })
  courseTest(`falling from the first hop is just a landing (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const rec = recorder(run)
    hopTo(run, rec, ClimbCourse.perch(run.course, 0))
    for (let t = 0; t < 480; t++) Run.step(run, Run.far)
    compareCourse('ground', rec)
  })
  courseTest(`a crumbly candidate breaks for good; the right one holds; the decoys leave (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const rec = recorder(run)
    const path = [0, 1, 2, 3, 4, 5].map((i) => ClimbCourse.perch(run.course, i))
    for (const q of path) hopTo(run, rec, q)
    const data = Run.candidates[0]
    const c = ClimbCourse.bringCandidates(run.course, 1, data.looks, data.target)
    for (let t = 0; !c.every(Perch.arrived) && t < 480; t++) Run.step(run)
    hopTo(run, rec, c[1])
    for (let t = 0; !Fallback.running(run.course.fallback) && t < 480; t++) Run.step(run)
    for (let t = 0; Fallback.running(run.course.fallback) && t < 600; t++) Run.step(run)
    Run.idle(run, 240)
    hopTo(run, rec, path[5])
    hopTo(run, rec, c[2])
    ClimbCourse.dismissDecoys(run.course, 1)
    Run.idle(run, 240)
    compareCourse('crumbly', rec)
  })
  courseTest(`every look breaking tints its debris (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const rec = recorder(run)
    const L = PerchLook.create
    const rounds = [[L('leaf', 'green'), L('leaf', 'yellow'), L('leaf', 'red')], [L('flower', 'red'), L('flower', 'pink'),
      L('flower', 'yellow')], [L('flower', 'blue'), L('flower', 'purple'), L('puff')], [L('branch'), L('leaf', 'green', true),
      L('branch')]]
    for (const looks of rounds) {
      const c = ClimbCourse.bringCandidates(run.course, 1, looks, 9)
      Run.idle(run, 300)
      for (const p of c) {
        Perch.breakApart(p)
        Run.idle(run, 40)
      }
    }
    compareCourse('breaks', rec)
  })
  courseTest(`branch candidates in floating slots, the wings and exit perches (${Run.courseNeeds})`, () => {
    const run = Run.create(Run.ladder(5), { x: 0, y: 0 })
    const rec = recorder(run)
    const data = Run.candidates[3]
    ClimbCourse.bringCandidates(run.course, 1, [data.looks[0], PerchLook.create('leaf'), data.looks[1]], 1)
    ClimbCourse.bringWingsPerch(run.course)
    ClimbCourse.bringExitPerch(run.course)
    Run.idle(run, 400)
    ClimbCourse.dismissDecoys(run.course, 1)
    Run.idle(run, 200)
    compareCourse('finale', rec)
  })
})

// MARK: Camera

test('a scripted camera follow, step by step', () => {
  const cam = ClimbCamera.create()
  cam.aspect = 4 / 3
  const rows: Row[] = []
  const view: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
  let tick = 0
  const rec = (): void => {
    const v = ClimbCamera.frame(cam, 0.5, 4 / 3, view)
    rows.push([cam.x.value, cam.y.value, cam.zoom.value, cam.lead.value, cam.feetShare.value, cam.raise.value, v.x, v.y, v.width, v.height])
  }
  const recEvery = (): void => {
    tick += 1
    if (tick % 2 === 0) rec()
  }
  const update = (x: number, y: number, vx = 0, frozen = false, facing = x > 0 ? 1 : -1, ceremonyY: number | null = null): void => {
    target.x = x
    target.y = y
    target.vx = vx
    target.facing = facing
    target.frozen = frozen
    target.ceremonyY = ceremonyY
    ClimbCamera.update(cam, GameLoop.dt, target)
  }
  const settle = (x: number, y: number, vx = 0, frozen = false): void => {
    for (let i = 0; i < 300; i++) {
      update(x, y, vx, frozen)
      recEvery()
    }
  }
  const show = (lo: number, hi: number): void => {
    ClosedRange.set(cam.show, lo, hi)
    cam.hasShow = true
  }
  settle(-1400, 0)
  settle(1400, -3000, 300)
  cam.reading = true
  settle(0, -3000, 0, true)
  cam.reading = false
  cam.lookUp = 180
  settle(0, -3000)
  cam.lookUp = 0
  cam.topLimit = -5000
  settle(0, -9000)
  cam.topLimit = ClimbCamera.Tuning.topLimit
  settle(0, -2000)
  let y = -2000
  let vy = 0
  while (y < 0) {
    vy = Math.min(1900, vy + 4950 * GameLoop.dt)
    y = Math.min(0, y + vy * GameLoop.dt)
    update(0, y, 0, false, 1)
    recEvery()
  }
  settle(300, -3000)
  show(-900, 800)
  settle(300, -3000)
  show(-1150, 1150)
  settle(0, -3000)
  show(700, 900)
  settle(-1000, -3000)
  settle(0, 0)
  cam.hasShow = false
  settle(0, -3000)
  for (let i = 0; i < 200; i++) {
    update(0, -4000, 0, false, 1, -4500)
    recEvery()
  }
  ClimbCamera.reset(cam, 2000, -100)
  rec()
  expect(rows.length).toBe(golden.camera.length)
  rows.forEach((row, k) => row.forEach((v, i) => near(v, golden.camera[k][i], `camera row ${k}[${i}]`)))
})

// MARK: The whole tree

courseTest(`the pilot climbs the level’s whole tree as on iOS (${Run.courseNeeds})`, () => {
  const layout = ClimbLayout.generate(ClimbLayout.Tuning.seed, ClimbSentences.forkLooks())
  const run = Run.create(layout)
  const course = run.course
  const order: Perch.Perch[] = layout.placements.map((_, i) => ClimbCourse.perch(course, i))
  const brought = new Set<number>()
  const dismissed = new Set<number>()
  let goal = 0
  let done = false
  const log: number[] = []
  const path: number[] = []
  const aim = PilotTarget.create(0, 0, 0)
  const waitFor = (perches: Perch.Perch[]): void => {
    for (let t = 0; !perches.every(Perch.arrived) && t < Math.fround(5); t = Math.fround(t + Math.fround(GameLoop.dt))) Run.step(run)
  }
  while (run.time < 600 && !done) {
    if (run.steps % 60 === 0) path.push(run.steps, run.player.x, run.player.y)
    if (Fallback.running(course.fallback)) {
      Run.step(run)
      continue
    }
    const on = course.standingOn
    const k = on === null ? -1 : order.indexOf(on)
    if (run.player.grounded && on !== null && k >= 0) {
      const r = on.role
      if (r.kind === 'stop' && r.stop <= 4 && !brought.has(r.stop)) {
        const data = Run.candidates[r.stop - 1]
        const c = ClimbCourse.bringCandidates(course, r.stop, data.looks, data.target)
        order.splice(k + 1, 0, c[data.target])
        brought.add(r.stop)
        log.push(run.steps, 100 + r.stop)
        waitFor(c)
        continue
      }
      if (r.kind === 'candidate' && !dismissed.has(r.stop)) {
        ClimbCourse.dismissDecoys(course, r.stop)
        dismissed.add(r.stop)
      } else if (r.kind === 'stop' && r.stop === 5 && course.wingsPerch === null) {
        order.push(ClimbCourse.bringWingsPerch(course))
        log.push(run.steps, 200)
        waitFor([order[order.length - 1]])
        continue
      } else if (r.kind === 'wings' && course.exitPerch === null) {
        order.push(ClimbCourse.bringExitPerch(course))
        log.push(run.steps, 300)
        waitFor([order[order.length - 1]])
        continue
      } else if (r.kind === 'exit') {
        done = true
        continue
      }
      if (goal !== k + 1) {
        ClimbPilot.reset(run.pilot)
        log.push(run.steps, k + 1)
      }
      goal = k + 1
    }
    if (goal >= order.length) break
    Run.step(run, PilotTarget.setPerch(aim, order[goal]))
  }
  const g = golden.climb
  expect([b(done), course.fallback.misses, course.fallback.breaks, run.groundLandings]).toEqual([g.done, g.misses, g.breaks, g.ground])
  near(run.steps, g.steps, 'steps', 0, CLIMB_STEPS)
  // The goals in order (every perch, and every perch brought in), each reached within a step or two.
  expect(log.filter((_, i) => i % 2 === 1)).toEqual(g.log.filter((_, i) => i % 2 === 1))
  log.forEach((v, i) => near(v, g.log[i], `goal ${i >> 1} step`, 0, CLIMB_STEPS))
  // Where she is every 60 steps: once a landing is a step apart she is up to a step's travel from
  // the Swift's (her fastest is a jump's take-off or a fall, under 1 900 units/s: 16 a step).
  path.forEach((v, i) => near(v, g.path[i], `path ${i}`, 0, i % 3 === 0 ? 0 : 16 * CLIMB_STEPS))
}, 60_000)
