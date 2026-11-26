// Port of FairyWingsTests/ClimbLayoutTests.swift: the tall tree's layout (DESIGN §5) and the reach
// model it's checked against (DESIGN §3).
import { describe, expect, test } from 'bun:test'
import { closed } from '../../../src/engine/core/closedRange'
import * as ClosedRange from '../../../src/engine/core/closedRange'
import * as AABB from '../../../src/engine/physics/aabb'
import * as ClimbCamera from '../../../src/game/climb/climbCamera'
import * as ClimbLayout from '../../../src/game/climb/climbLayout'
import * as ClimbPlayfield from '../../../src/game/climb/climbPlayfield'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchColor from '../../../src/game/climb/perchColor'
import * as PerchKind from '../../../src/game/climb/perchKind'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as PerchMetrics from '../../../src/game/climb/perchMetrics'
import * as ReachModel from '../../../src/game/climb/reachModel'
import * as ClimbSentences from '../../../src/game/climbReading/climbSentences'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as Tree from '../../../src/game/world/tree'
import * as Run from './climbRun'

const layout = ClimbLayout.generate()
const tallTree = FlightAbility.tallTree

describe('the reach model', () => {
  test('the reach envelope for the tall tree flight', () => {
    const env = ReachModel.measure(tallTree, false, 100, 1500)
    // The relative climb limit caps every hop just under 600, however far across.
    expect(Math.abs(ReachModel.maxRise(env, 0) - 600)).toBeLessThanOrEqual(6)
    expect(Math.abs(ReachModel.maxRise(env, 600) - 600)).toBeLessThanOrEqual(6)
    // Far enough across, the flight runs out before she gets there.
    expect(ReachModel.maxRise(env, 1500)).toBeLessThan(300)
    // The baked hop rule sits inside 75 % of it in height…
    expect(ClimbLayout.Tuning.maxHopRise).toBeLessThanOrEqual(0.75 * ReachModel.maxRise(env, ClimbLayout.Tuning.maxHopDx))
    // …and in flight time, at the corners of the rule.
    for (const dy of [150, 300, ClimbLayout.Tuning.maxHopRise]) {
      const used = ReachModel.flightTime(ClimbLayout.Tuning.maxHopDx, dy, tallTree)
      expect(used).not.toBeNull()
      expect(used ?? 99).toBeLessThanOrEqual(0.75 * 2.4)
    }
    // Running flies further than walking.
    expect(ReachModel.maxDx(ReachModel.measure(tallTree, true, 100, 1700), 400)).toBeGreaterThan(ReachModel.maxDx(env, 400))
  })
})

describe('the layout', () => {
  test('it is deterministic per seed', () => {
    expect(ClimbLayout.generate()).toEqual(layout)
    expect(ClimbLayout.generate(99)).toEqual(ClimbLayout.generate(99))
    expect(ClimbLayout.generate(99)).not.toEqual(layout)
  })

  test('sections, stops and forks follow the table', () => {
    // Path perches per section, then its stop.
    const counts = [0, 0, 0, 0, 0, 0]
    const traps = [0, 0, 0, 0, 0, 0]
    const branchSides: number[][] = [[], [], [], [], [], []]
    for (const p of layout.placements) {
      if (p.role.kind !== 'path') continue
      const s = p.role.section
      counts[s] += 1
      if (p.stability === 'trap') traps[s] += 1
      if (p.look.kind === 'branch') branchSides[s].push(p.side)
    }
    expect(counts.slice(1)).toEqual([6, 7, 7, 8, 6])
    expect(traps.slice(1)).toEqual([0, 0, 0, 0, 0]) // no traps: only a wrong pick after a clue crumbles
    for (let s = 1; s <= 5; s++) expect(branchSides[s].length).toBeGreaterThan(0) // a branch in every section
    const sides = branchSides.flat()
    for (let i = 1; i < sides.length; i++) expect(sides[i]).not.toBe(sides[i - 1]) // branches alternate sides
    // Five stops, sturdy and wide; forks 1–3 with three slots, fork 4 with two branch slots.
    expect(layout.stops.map((st) => st.number)).toEqual([1, 2, 3, 4, 5])
    for (const st of layout.stops) {
      const p = layout.placements[st.perch]
      expect(p.role).toEqual({ kind: 'stop', stop: st.number })
      expect(p.stability).toBe('stable')
      expect(p.look.kind === 'branch' || (p.look.kind === 'leaf' && p.look.big)).toBe(true) // wide: a big leaf or a branch
      if (st.number <= 3) {
        expect(st.slots.length).toBe(3)
        expect(st.slots.every((s) => !ClimbLayout.isBranch(s))).toBe(true)
        expect(Math.abs(st.slots[0].x - (p.x - (st.slots[2].x - p.x)))).toBeLessThan(0.01)
        expect(Math.abs(st.slots[1].x - p.x)).toBeLessThan(0.01)
        const spread = st.slots[2].x - p.x
        expect(spread >= 600 && spread <= 700).toBe(true)
      } else if (st.number === 4) {
        expect(st.slots.map((s) => s.side)).toEqual([-1, 1]) // left edge, right edge
        for (const s of st.slots) expect(s.reach >= 500 && s.reach <= 950).toBe(true)
      } else {
        expect(ClimbLayout.isFinal(st)).toBe(true)
      }
      for (const s of st.slots) {
        expect(p.y - s.y >= 380 && p.y - s.y <= 440).toBe(true) // fork row 380–440 above the stop
        expect(Math.abs(s.x)).toBeLessThanOrEqual(1200 + 0.01)
      }
    }
    // The finale.
    const stop5 = layout.placements[layout.stops[4].perch]
    expect(Math.abs(stop5.y - layout.wingsSlot.y - 420)).toBeLessThanOrEqual(20)
    expect(Math.abs(layout.wingsSlot.x - stop5.x)).toBeGreaterThan(200) // off to one side
    expect(layout.exitSlot.y).toBeLessThan(layout.wingsSlot.y)
    expect(Math.abs(layout.wingsSlot.y - layout.crownY - 900)).toBeLessThanOrEqual(1)
    expect(Math.abs(layout.exitSlot.y + 15_500)).toBeLessThanOrEqual(1500) // the exit is around y ≈ −15 500
    expect(layout.viewTopY).toBeLessThan(layout.crownY)
  })

  test('every kind and colour appears', () => {
    for (const kind of PerchKind.allPerchKinds) {
      for (const color of PerchColor.choices(kind)) {
        expect(layout.placements.some((p) => p.look.kind === kind && p.look.color === color)).toBe(true)
      }
    }
    expect(layout.placements.every((p) => PerchLook.isValid(p.look))).toBe(true)
    // The single path keeps clue extras for the forks.
    expect(layout.placements.every((p) => p.look.extra === 'none')).toBe(true)
  })

  test('the zig-zag spans the playfield', () => {
    const xs = layout.placements.map((p) => p.x)
    expect(Math.min(...xs)).toBeLessThan(-800)
    expect(Math.max(...xs)).toBeGreaterThan(800)
    // Runs of hops one way, then the other: the direction changes at least a dozen times.
    let turns = 0
    for (let i = 2; i < xs.length; i++) if ((xs[i] - xs[i - 1]) * (xs[i - 1] - xs[i - 2]) < 0) turns += 1
    expect(turns).toBeGreaterThanOrEqual(12)
    for (const p of layout.placements) {
      if (p.look.kind === 'branch') continue
      const m = PerchMetrics.of(p.look.kind, p.look.big ? 1.3 : 1)
      expect(Math.abs(p.x) + m.bodyWidth / 2 + m.sway).toBeLessThanOrEqual(ClimbPlayfield.halfWidth) // inside the playfield
    }
    // Climbing all the way: every perch higher than the one before.
    for (let i = 1; i < layout.placements.length; i++) expect(layout.placements[i].y).toBeLessThan(layout.placements[i - 1].y)
  })

  test('no two perches overlap, even at the ends of their drift', () => {
    const boxes: [string, AABB.AABB][] = layout.placements.map((p, i) => [`perch ${i}`, ClimbLayout.box(p)])
    layout.stops.forEach((st, n) => {
      const data = n < Run.candidates.length ? Run.candidates[n].looks : []
      st.slots.forEach((s, i) => {
        const look = i < data.length ? data[i] : PerchLook.create('leaf', null, true)
        boxes.push([`stop ${n + 1} slot ${i}`, ClimbLayout.boxLook(s, look)])
      })
    })
    boxes.push(['wings', ClimbLayout.boxLook(layout.wingsSlot, ClimbLayout.Tuning.wingsLook)])
    boxes.push(['exit', ClimbLayout.boxLook(layout.exitSlot, ClimbLayout.Tuning.exitLook, ClimbLayout.Tuning.exitScale)])
    const touching: string[] = []
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (AABB.intersects(boxes[i][1], boxes[j][1])) touching.push(`${boxes[i][0]} and ${boxes[j][0]}`)
      }
    }
    expect(touching).toEqual([])
  })

  test('every hop is inside three quarters of the reach envelope', () => {
    const env = ReachModel.measure(tallTree, false, 50, 1300)
    const hops = ClimbLayout.hops(layout)
    // Into each of the 39 placements (four of them from every slot of the fork below), out to every
    // fork slot, and the finale's two.
    expect(hops.length).toBe(34 + 5 - 4 + (3 * 3 * 2 + 2 * 2) + 2)
    hops.forEach((hop, k) => {
      const need = ClimbLayout.need(hop.from, hop.to)
      const at = `hop ${k}: ${JSON.stringify(need)}`
      if (!ClimbLayout.fits(need)) throw new Error(`${at} does not fit`)
      if (need.dy > 0.75 * ReachModel.maxRise(env, need.dx)) throw new Error(`${at} height`)
      const used = ReachModel.flightTime(need.dx, Math.max(need.dy, 1), tallTree)
      if (used === null) throw new Error(`${at} can't be made`)
      if (used > 0.75 * 2.4) throw new Error(`${at} flight time ${used}`)
    })
    // Rises 200–460 along the single path (a fork's row sits between a stop and the next perch).
    for (let i = 1; i < layout.placements.length; i++) {
      const st = ClimbLayout.stop(layout, i - 1)
      if (st !== null && !ClimbLayout.isFinal(st)) continue
      const rise = layout.placements[i - 1].y - layout.placements[i].y
      expect(rise >= 200 && rise <= 460).toBe(true)
    }
  }, 60_000)

  test('other seeds also make a valid tree', () => {
    for (const seed of [1, 2, 3, 42, 777]) {
      const l = ClimbLayout.generate(seed)
      expect(l.stops.length).toBe(5)
      for (const hop of ClimbLayout.hops(l)) expect(ClimbLayout.fits(ClimbLayout.need(hop.from, hop.to))).toBe(true)
    }
  })
})

describe('the level’s forks', () => {
  /**
   * The level's own layout spaces each fork for the candidates of every sentence that can be read
   * there: they never touch (drift and all) nor touch any other perch, stay inside the playfield,
   * every hop still fits, and the camera can show a whole fork on a 4:3 iPad without hitting its
   * zoom limit.
   */
  test('they fit their candidates on screen', () => {
    const tree = Tree.climbLayoutTree()
    ClimbLayout.hops(tree).forEach((hop) => expect(ClimbLayout.fits(ClimbLayout.need(hop.from, hop.to))).toBe(true))
    const forks = ClimbSentences.forkLooks()
    expect(forks.length).toBe(4)
    const boxes: [string, AABB.AABB][] = tree.placements.map((p, i) => [`perch ${i}`, ClimbLayout.box(p)])
    const slotBoxes: { fork: number; name: string; box: AABB.AABB }[] = []
    const sp = closed(0, 0)
    for (let n = 0; n < 4; n++) {
      const st = tree.stops[n]
      forks[n].forEach((looks, k) => {
        expect(st.slots.length).toBe(looks.length)
        let span: ClosedRange.ClosedRange | null = null
        st.slots.forEach((s, i) => {
          const look = looks[i]
          const box = ClimbLayout.boxLook(s, look)
          if (k === 0) boxes.push([`stop ${n + 1} slot ${i}`, box])
          slotBoxes.push({ fork: n, name: `stop ${n + 1} slot ${i} ${PerchLook.name(look)}`, box })
          if (PerchKind.floats(look.kind)) {
            const m = PerchMetrics.of(look.kind, look.big ? 1.3 : 1)
            expect(Math.abs(s.x) + m.bodyWidth / 2 + m.sway).toBeLessThanOrEqual(ClimbPlayfield.halfWidth)
          }
          Perch.showSpanLook(look, s.x, s.side, s.reach, null, sp)
          span = span === null ? closed(sp.lowerBound, sp.upperBound)
            : closed(Math.min(span.lowerBound, sp.lowerBound), Math.max(span.upperBound, sp.upperBound))
        })
        if (span === null) throw new Error('a fork without slots')
        expect(ClimbCamera.zoomToShow(span, 4 / 3)).toBeLessThan(ClimbCamera.Tuning.maxZoom)
      })
      if (n < 3) {
        const spread = st.slots[2].x - st.slots[1].x
        const needed = ClimbLayout.forkSpread([0, 1, 2].map((i) => forks[n].map((l) => l[i]))) ?? 0
        expect(spread >= needed + 30 && spread <= needed + 40).toBe(true)
      }
    }
    const touching: string[] = []
    for (const { fork, name, box } of slotBoxes) {
      for (const [other, b] of boxes) {
        if (!other.startsWith(`stop ${fork + 1} slot`) && AABB.intersects(box, b)) touching.push(`${name} and ${other}`)
      }
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (AABB.intersects(boxes[i][1], boxes[j][1])) touching.push(`${boxes[i][0]} and ${boxes[j][0]}`)
      }
    }
    expect(touching).toEqual([])
  })
})
