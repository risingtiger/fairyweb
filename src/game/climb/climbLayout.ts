// Port of FairyWings/Game/Climb/ClimbLayout.swift
// The nested types (`SectionRule`, `Placement`, `Slot`, `Stop`, `End`) stay in this module; the
// statics of `End` are prefixed `end…` to tell them from the layout's own. The private `Generator`
// and `Tally` are the body's business.
//
// Everything that decides where a perch goes is worked out in 32 bits, as Swift's `Float`s are
// (`f32` after every operation): one comparison landing the other way would send the re-rolls down
// another path and the whole tree would differ from iOS. tests/game/climb/golden.test.ts checks the
// layout against the real Swift generator value for value.
import type * as ClosedRange from '../../engine/core/closedRange'
import { closed } from '../../engine/core/closedRange'
import { clamp, f32 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as AABB from '../../engine/physics/aabb'
import * as SideWalls from '../world/sideWalls'
import * as ClimbPilot from './climbPilot'
import * as ClimbPlayfield from './climbPlayfield'
import * as Perch from './perch'
import * as PerchKind from './perchKind'
import * as PerchLook from './perchLook'
import * as PerchMetrics from './perchMetrics'

const WINGS_LOOK: Readonly<PerchLook.PerchLook> = { kind: 'flower', color: 'yellow', big: true, extra: 'none' }
const EXIT_LOOK: Readonly<PerchLook.PerchLook> = { kind: 'leaf', color: 'green', big: true, extra: 'none' }

/** Tunables (DESIGN §5). */
export const Tuning = {
  /** The default seed (a UInt32). */
  seed: 0x7ee5_0002,
  /**
   * Every hop needs at most this much sideways travel (take-off spot to landing spot, the worst
   * case of both perches' drift) and this much rise (with both perches' bob), world units. Both sit
   * inside 75 % of the reach envelope at walking-fly speed for `FlightAbility.tallTree` (the climb
   * tests check every hop against `ReachModel`).
   */
  maxHopDx: 680,
  maxHopRise: 440,
  /** Horizontal hops between perch middles, world units (straight up off a fork is allowed). */
  hopDx: closed(150, 950),
  /** Drawn perches (with all their drift) stay at least this far apart, world units. */
  clearance: 30,
  /** A perch's body (with drift) stays this far above the ground, world units. */
  groundClearance: 10,
  /** Floating perches keep their drawn body (with sway) this far inside the playfield, world units. */
  edgeMargin: 20,
  /**
   * The fork row sits this far above its reading stop, world units, its slots this far either side
   * of the stop (never past ±`slotLimit`).
   */
  forkRise: closed(380, 400),
  forkSpread: closed(680, 700),
  slotLimit: 1200,
  /**
   * When the fork's candidates are known (`generate(forks)`), its slots sit only as far apart as the
   * widest neighbours need: both drawn halves with their sway, plus this gap, world units (so all
   * three fit on screen while she picks).
   */
  forkGap: closed(30, 40),
  /**
   * A reading stop sits within this far of the middle so its fork fits, world units; stop 4 (whose
   * fork is two branches from the edges) within `branchStopRange`.
   */
  stopRange: 420,
  branchStopRange: 60,
  /**
   * The next section's first perch sits about this far above the fork row, within this far sideways
   * of the stop, world units. After fork 4 (branches at both edges) it's a big leaf, so it's
   * reachable from either branch.
   */
  afterFork: closed(370, 385),
  afterForkDx: 50,
  /** Fork 4's branch slots reach this far in from the edges, world units. */
  branchSlotReach: closed(930, 950),
  /**
   * The wings slot: this far above stop 5 and this far to one side; the exit slot this far above
   * the wings slot and this far to the other side; the crown tip this far above the wings slot, and
   * this much sky above that, world units.
   */
  wingsRise: 410,
  wingsOffset: 450,
  exitRise: 300,
  exitOffset: 780,
  crownAboveWings: 900,
  skyAboveCrown: 260,
  /** The wings perch and the exit perch (DESIGN §7), and the exit leaf's size. Shared: never edit. */
  wingsLook: WINGS_LOOK,
  exitLook: EXIT_LOOK,
  exitScale: 1.6,
  /** Branches on the single path reach this far in, world units. */
  branchReach: closed(600, 950),
  /** Give up re-rolling a section after this many tries. */
  sectionTries: 400,
  /** Tries for one perch before the section is re-rolled. */
  perchTries: 120,
  /**
   * Path perches marked as traps actually break (DESIGN §4.3). Off: a perch giving way for no
   * reason felt random, so only a wrong pick after a clue crumbles now. The trap's place is still
   * drawn from the seed, so the rest of the tuned layout stays exactly as it was.
   */
  pathTraps: false,
} as const

/** One section's rules (DESIGN §5 table). */
export type SectionRule = {
  /** Single-path perches before the reading stop. */
  count: number
  /** Rise between perches, world units. */
  rise: ClosedRange.ClosedRange
  /** Largest horizontal hop between perch middles, world units. */
  maxDx: number
  /** One trap somewhere on the path (only when `Tuning.pathTraps` is on). */
  trap: boolean
}

/** S1 (warm-up) … S5. */
export const sections: readonly Readonly<SectionRule>[] = [
  { count: 6, rise: closed(200, 330), maxDx: 600, trap: false },
  { count: 7, rise: closed(220, 400), maxDx: 950, trap: true },
  { count: 7, rise: closed(220, 400), maxDx: 950, trap: true },
  { count: 8, rise: closed(220, 400), maxDx: 950, trap: true },
  { count: 6, rise: closed(220, 400), maxDx: 950, trap: false },
]

/** One perch's place. */
export type Placement = {
  look: PerchLook.PerchLook
  /**
   * The middle of its walking surface at rest, world units (for a branch, worked out from `side`
   * and `reach`).
   */
  x: number
  y: number
  /** Branches: the edge it grows from (−1, +1) and how far in its tip reaches; 0 otherwise. */
  side: number
  reach: number
  stability: Perch.PerchStability
  role: Perch.PerchRole
  /** Its own seed (drift phases), a UInt32. */
  seed: number
}

/**
 * Swift's memberwise `Placement(...)`. Its defaults (`side` 0, `reach` 0, `stability` stable) sit
 * before the required `role` and `seed`: pass `undefined` to take them. Load time.
 */
export function createPlacement(
  look: PerchLook.PerchLook,
  x: number,
  y: number,
  side = 0,
  reach = 0,
  stability: Perch.PerchStability = 'stable',
  role: Perch.PerchRole,
  seed: number,
): Placement {
  return { look, x, y, side, reach, stability, role, seed: seed >>> 0 }
}

/** A place a perch can be brought in later (a fork candidate, the wings perch, the exit perch). */
export type Slot = {
  /**
   * The middle of the walking surface, world units (for a branch slot, the middle of a branch of
   * `reach` from `side`).
   */
  x: number
  y: number
  /** Branch slots: the edge (−1, +1) and the reach; 0 for floating slots. */
  side: number
  reach: number
}

/** Swift's memberwise `Slot(x:y:side:reach:)`. Load time. */
export function createSlot(x: number, y: number, side = 0, reach = 0): Slot {
  return { x, y, side, reach }
}

/** True for a branch slot. (`Slot.isBranch`.) */
export function isBranch(slot: Slot): boolean {
  return slot.side !== 0
}

/**
 * A reading stop: which placement it happens on, and its fork's slots in order (left to right;
 * empty for the final stop).
 */
export type Stop = {
  /** 1…5. */
  number: number
  /** Index into `placements`. */
  perch: number
  slots: Slot[]
}

/** The fifth stop has no fork. (`Stop.isFinal`.) */
export function isFinal(stop: Stop): boolean {
  return stop.slots.length === 0
}

/**
 * Where every perch of the tall tree goes (DESIGN §5): pure data, made by a seeded, deterministic
 * generator from the section rules, then checked hop by hop against the reach model.
 *
 * The climb goes S1 → reading stop 1 → fork 1 → S2 → … → S5 → reading stop 5 → the wings perch
 * slot → the exit perch slot, zig-zagging across the whole playfield. `placements` holds the
 * single-path perches and the reading-stop perches in climb order (bottom to top); the forks'
 * slots, the wings slot and the exit slot are positions only (which look goes in which slot comes
 * from the reading data). Made once and shared read only.
 */
export type ClimbLayout = {
  /** The seed it was made from (a UInt32). */
  seed: number
  /** The single-path and reading-stop perches, bottom to top. */
  placements: Placement[]
  /** The five reading stops, in order. */
  stops: Stop[]
  /** Where the wings perch and the exit perch come in. */
  wingsSlot: Slot
  exitSlot: Slot
  /** The crown tip, world y; the highest the view's top edge goes, world y. */
  crownY: number
  viewTopY: number
}

/** Swift's memberwise `ClimbLayout(...)` (the generator's; tests make small ones). Load time. */
export function create(
  seed: number,
  placements: Placement[],
  stops: Stop[],
  wingsSlot: Slot,
  exitSlot: Slot,
  crownY: number,
  viewTopY: number,
): ClimbLayout {
  return { seed: seed >>> 0, placements, stops, wingsSlot, exitSlot, crownY, viewTopY }
}

/** The highest the camera centre goes (for `ClimbCamera.topLimit`). */
export function cameraTopLimit(layout: ClimbLayout): number {
  return f32(layout.viewTopY + 540)
}

/** The stop a placement is on, if it is one (Swift `stop(at:)`). */
export function stop(layout: ClimbLayout, placement: number): Stop | null {
  for (const st of layout.stops) {
    if (st.perch === placement) return st
  }
  return null
}

// MARK: Hops

/** One end of a hop: its walkable stretch at rest, height, and how far it can drift. */
export type End = {
  left: number
  right: number
  y: number
  sway: number
  bob: number
  /** How far she can push it down by landing (puffs), world units. */
  dip: number
}

/** Swift's memberwise `End(left:right:y:sway:bob:dip:)`. Load time. */
export function createEnd(left: number, right: number, y: number, sway = 0, bob = 0, dip = 0): End {
  return { left, right, y, sway, bob, dip }
}

/** The middle of its walkable stretch. (`End.middle`.) */
export function middle(end: End): number {
  return f32(end.left + end.right) / 2
}

/** The ground between the side walls. (`End.ground`.) Shared: never edit. */
export const endGround: Readonly<End> = {
  left: ClimbPlayfield.left + SideWalls.Tuning.inset,
  right: ClimbPlayfield.right - SideWalls.Tuning.inset,
  y: 0,
  sway: 0,
  bob: 0,
  dip: 0,
}

/** A kind's metrics at a scale, as Swift's `Float`s (`PerchMetrics.of` in 32 bits). */
function metrics32(kind: PerchKind.PerchKind, scale: number): PerchMetrics.PerchMetrics {
  const m = PerchMetrics.of(kind, f32(scale))
  return {
    walkWidth: f32(m.walkWidth), bodyWidth: f32(m.bodyWidth), bodyHeight: f32(m.bodyHeight), bodyAbove: f32(m.bodyAbove),
    stem: f32(m.stem), sway: m.sway, swayPeriod: f32(m.swayPeriod), bob: m.bob, bobPeriod: f32(m.bobPeriod), tilt: f32(m.tilt),
  }
}

/** A perch's end; `scale` null as for `Perch.create`. (`End.perch(look:x:y:side:reach:scale:)`.) */
export function endPerch(
  look: PerchLook.PerchLook,
  x: number,
  y: number,
  side = 0,
  reach = 0,
  scale: number | null = null,
): End {
  const m = metrics32(look.kind, scale ?? (look.big ? 1.3 : 1))
  if (look.kind === 'branch') {
    const edge = ClimbPlayfield.edge(side)
    const inner = f32(edge - side * Perch.Tuning.branchInset)
    const tip = f32(edge - f32(side * f32(reach - Perch.Tuning.branchTipShort)))
    return createEnd(Math.min(inner, tip), Math.max(inner, tip), y)
  }
  const half = m.walkWidth / 2
  return createEnd(f32(x - half), f32(x + half), y, m.sway, m.bob, look.kind === 'puff' ? Perch.Tuning.dipMax / 2 : 0)
}

/** A placement's end. (`End.of(_ p: Placement)`.) */
export function endOfPlacement(placement: Placement): End {
  return endPerch(placement.look, placement.x, placement.y, placement.side, placement.reach)
}

/** The look a branch slot's end and box assume. */
const BRANCH_LOOK: Readonly<PerchLook.PerchLook> = { kind: 'branch', color: 'brown', big: false, extra: 'none' }

/**
 * A slot's end, assuming the hardest look that could go there (the narrowest walkable stretch and
 * the most drift of any floating look), or the branch itself. (`End.of(_ s: Slot)`.)
 */
export function endOfSlot(slot: Slot): End {
  if (isBranch(slot)) return endPerch(BRANCH_LOOK, slot.x, slot.y, slot.side, slot.reach)
  const half = 140 // a flower's open face (normal puffs never go in a fork slot)
  return createEnd(f32(slot.x - half), f32(slot.x + half), slot.y, 60, 22, Perch.Tuning.dipMax / 2)
}

/** What a hop needs at worst (Swift's tuple `(dx, dy)`), world units. */
export type HopNeed = { dx: number; dy: number }

/** One hop of the climb (Swift's tuple `(from, to)`). */
export type Hop = { from: End; to: End }

/**
 * What a hop from `a` to `b` needs at worst: sideways travel from the take-off spot (well inside
 * `a`, as far toward `b` as `a` goes) to the landing spot (well inside `b`'s near end), with both
 * drifted apart; and the rise with both bobbed apart, world units. (Swift `need(from:to:)`.)
 */
export function need(a: End, b: End): HopNeed {
  const dy = f32(f32(f32(f32(a.y - b.y) + a.bob) + b.bob) + a.dip)
  if (middle(b) >= middle(a)) {
    const land = f32(f32(b.left + b.sway) + ClimbPilot.Tuning.landInset)
    const takeoff = Math.min(f32(f32(a.right - a.sway) - ClimbPilot.Tuning.takeoffInset), land)
    return { dx: Math.max(0, f32(land - takeoff)), dy }
  }
  const land = f32(f32(b.right - b.sway) - ClimbPilot.Tuning.landInset)
  const takeoff = Math.max(f32(f32(a.left + a.sway) + ClimbPilot.Tuning.takeoffInset), land)
  return { dx: Math.max(0, f32(takeoff - land)), dy }
}

/** True if a hop's needs fit the baked reach rule. */
export function fits(n: HopNeed): boolean {
  return n.dx <= Tuning.maxHopDx && n.dy <= Tuning.maxHopRise
}

/**
 * Every hop of the climb in order (from, to), including each fork's stop → slot and slot → next
 * section's first perch, and stop 5 → wings slot → exit slot. A new array: load time and tests.
 */
export function hops(layout: ClimbLayout): Hop[] {
  const out: Hop[] = []
  let prev: End = endGround
  let forkSlots: Slot[] = []
  layout.placements.forEach((p, i) => {
    const e = endOfPlacement(p)
    if (forkSlots.length === 0) {
      out.push({ from: prev, to: e })
    } else {
      for (const s of forkSlots) out.push({ from: endOfSlot(s), to: e })
      forkSlots = []
    }
    const st = stop(layout, i)
    if (st !== null) {
      for (const s of st.slots) out.push({ from: e, to: endOfSlot(s) })
      forkSlots = st.slots
    }
    prev = e
  })
  const wings = endPerch(Tuning.wingsLook, layout.wingsSlot.x, layout.wingsSlot.y)
  out.push({ from: prev, to: wings })
  out.push({ from: wings, to: endPerch(Tuning.exitLook, layout.exitSlot.x, layout.exitSlot.y, 0, 0, Tuning.exitScale) })
  return out
}

// MARK: Boxes

/** A placement's drawn body with all its drift. (Swift `box(_ p: Placement, margin:)`.) */
export function box(placement: Placement, margin = 0): AABB.AABB {
  return Perch.reachBox(placement.look, placement.x, placement.y, placement.side, placement.reach, null, margin)
}

/** The biggest looks a floating slot's boxes assume: a big leaf, a big flower, a big puff. */
const BIG_LEAF: Readonly<PerchLook.PerchLook> = { kind: 'leaf', color: 'green', big: true, extra: 'none' }
const BIG_FLOWER: Readonly<PerchLook.PerchLook> = { kind: 'flower', color: 'red', big: true, extra: 'none' }
const BIG_PUFF: Readonly<PerchLook.PerchLook> = { kind: 'puff', color: 'white', big: true, extra: 'none' }

/**
 * A slot's boxes: one for each of the biggest looks that could go there (a big leaf is the widest,
 * a big puff hangs lowest, a big flower in between). A fork's middle slot sits right above the
 * stop, so it takes no puff (its ball would hang down to her head): `puff` false.
 */
export function boxes(slot: Slot, puff = true, margin = 0): AABB.AABB[] {
  if (isBranch(slot)) return [Perch.reachBox(BRANCH_LOOK, slot.x, slot.y, slot.side, slot.reach, null, margin)]
  const looks = puff ? [BIG_LEAF, BIG_FLOWER, BIG_PUFF] : [BIG_LEAF, BIG_FLOWER]
  return looks.map((look) => Perch.reachBox(look, slot.x, slot.y, 0, 0, null, margin))
}

/** A slot's box for one look. (Swift `box(_ s: Slot, look:scale:margin:)`.) */
export function boxLook(slot: Slot, look: PerchLook.PerchLook, scale: number | null = null, margin = 0): AABB.AABB {
  return Perch.reachBox(look, slot.x, slot.y, slot.side, slot.reach, scale, margin)
}

/** Half of a floating look's drawn width with all its sway, world units. */
export function halfSpan(look: PerchLook.PerchLook): number {
  const m = metrics32(look.kind, look.big ? 1.3 : 1)
  return f32(m.bodyWidth / 2 + m.sway)
}

/**
 * How far apart a three-slot fork's slots need to be for these candidates (slot by slot, the widest
 * of each slot's looks), before the gap: the widest neighbouring pair's half spans added. Null if a
 * slot's looks aren't all floating ones (the default spread is used). (Swift `forkSpread(for:)`.)
 */
export function forkSpread(slots: readonly (readonly PerchLook.PerchLook[])[]): number | null {
  const allFloat = slots.every((looks) => looks.length > 0 && looks.every((l) => PerchKind.floats(l.kind)))
  if (slots.length !== 3 || !allFloat) return null
  const half = slots.map((looks) => Math.max(...looks.map(halfSpan)))
  return Math.max(f32(half[0] + half[1]), f32(half[1] + half[2]))
}

// MARK: Generating

/**
 * The tall tree for a seed. `forks` gives, per fork 1…3, the candidates' looks in slot order of
 * every sentence that can be read there (the default and any alternates): each fork is then spaced
 * for them (`Tuning.forkGap`) and kept inside the playfield. Without them, every fork gets
 * `Tuning.forkSpread`. Throws (Swift's `precondition`) if a section cannot be laid out, naming the
 * seed and why. Load time.
 */
export function generate(
  seed: number = Tuning.seed,
  forks: readonly (readonly (readonly PerchLook.PerchLook[])[])[] = [],
): ClimbLayout {
  const g = makeGenerator(seed >>> 0, forks)
  return run(g)
}

/**
 * The layout generator's working state (DESIGN §5 rules). Re-rolls a section until every rule
 * holds; deterministic for a seed. Swift's is a struct, copied whole to re-roll a section
 * (`self = saved`): `snapshot` and `restore` copy every field, arrays included.
 */
type Generator = {
  rng: Rng.Rng
  readonly seed: number
  placements: Placement[]
  stops: Stop[]
  boxes: AABB.AABB[]
  /** Where the path is now (the last perch's end) and the fork slots the next perch must be reachable from. */
  cur: End
  curX: number
  curY: number
  forkSlots: Slot[]
  lastStopX: number
  /** The zig-zag: which way the path heads, and how many more hops that way. */
  dir: number
  runLeft: number
  /** Which side the next path branch grows from. */
  branchSide: number
  floatQueue: PerchLook.PerchLook[]
  /** Per fork 1…3, slot by slot, every look that can go there (empty: not known). */
  readonly forkSlotLooks: readonly (readonly (readonly PerchLook.PerchLook[])[])[]
  /** Why sections were re-rolled (for the message if a seed can't be laid out at all). Swift's
   *  `Tally` is a class: every copy of the generator shares it. */
  readonly tally: Map<string, number>
}

/** The fields a re-roll puts back (everything but the seed, the fork looks and the shared tally). */
type Saved = Omit<Generator, 'seed' | 'forkSlotLooks' | 'tally'>

function makeGenerator(seed: number, forks: readonly (readonly (readonly PerchLook.PerchLook[])[])[]): Generator {
  const forkSlotLooks = forks.map((sentences) => {
    const count = sentences.reduce((n, looks) => Math.max(n, looks.length), 0)
    const slots: PerchLook.PerchLook[][] = []
    for (let i = 0; i < count; i++) slots.push(sentences.filter((looks) => i < looks.length).map((looks) => looks[i]))
    return slots
  })
  return {
    rng: Rng.create(seed), seed, placements: [], stops: [], boxes: [], cur: endGround,
    curX: ClimbPlayfield.start.x, curY: 0, forkSlots: [], lastStopX: 0, dir: 1, runLeft: 2, branchSide: -1,
    floatQueue: [], forkSlotLooks, tally: new Map(),
  }
}

/** A copy of the generator's state (Swift's `let saved = self`). Records in the arrays are never changed once in. */
function snapshot(g: Generator): Saved {
  return {
    rng: Rng.copy(g.rng), placements: g.placements.slice(), stops: g.stops.slice(), boxes: g.boxes.slice(),
    cur: g.cur, curX: g.curX, curY: g.curY, forkSlots: g.forkSlots.slice(), lastStopX: g.lastStopX, dir: g.dir,
    runLeft: g.runLeft, branchSide: g.branchSide, floatQueue: g.floatQueue.slice(),
  }
}

/** Swift's `self = saved`: every field back, arrays copied again (the snapshot serves every re-roll). */
function restore(g: Generator, s: Saved): void {
  g.rng.state = s.rng.state
  g.placements = s.placements.slice()
  g.stops = s.stops.slice()
  g.boxes = s.boxes.slice()
  g.cur = s.cur
  g.curX = s.curX
  g.curY = s.curY
  g.forkSlots = s.forkSlots.slice()
  g.lastStopX = s.lastStopX
  g.dir = s.dir
  g.runLeft = s.runLeft
  g.branchSide = s.branchSide
  g.floatQueue = s.floatQueue.slice()
}

function note(g: Generator, s: string): void {
  g.tally.set(s, (g.tally.get(s) ?? 0) + 1)
}

/** Swift's `Rng.range(a, b)` in `Float`: a + (b − a) × next. */
function range32(rng: Rng.Rng, a: number, b: number): number {
  return f32(a + f32(f32(b - a) * Rng.next(rng)))
}

/** Swift's `Rng.spread(m)` in `Float`: (next × 2 − 1) × m. */
function spread32(rng: Rng.Rng, m: number): number {
  return f32(f32(Rng.next(rng) * 2 - 1) * m)
}

function run(g: Generator): ClimbLayout {
  sections.forEach((rule, i) => {
    const saved = snapshot(g)
    let done = false
    for (let t = 0; t < Tuning.sectionTries; t++) {
      if (section(g, i + 1, rule)) {
        done = true
        break
      }
      const r = g.rng.state
      restore(g, saved)
      g.rng.state = r
      Rng.nextUInt32(g.rng)
    }
    if (!done) {
      const notes = [...g.tally].map(([k, v]) => `"${k}": ${v}`).join(', ')
      throw new Error(`the tall tree's layout could not place section ${i + 1} for seed ${g.seed}: [${notes}]`)
    }
  })
  // The finale: the wings slot above stop 5, off to one side; the exit slot above it on the other.
  const stop5 = g.placements[g.stops[4].perch]
  const s = stop5.x > 0 ? -1 : 1
  const wings = createSlot(f32(stop5.x + s * Tuning.wingsOffset), f32(stop5.y - Tuning.wingsRise))
  const exit = createSlot(f32(wings.x - s * Tuning.exitOffset), f32(wings.y - Tuning.exitRise))
  const crown = f32(wings.y - Tuning.crownAboveWings)
  return create(g.seed, g.placements, g.stops, wings, exit, crown, f32(crown - Tuning.skyAboveCrown))
}

/** The next floating look from a shuffled queue that holds every kind and colour. */
function nextFloatingLook(g: Generator): PerchLook.PerchLook {
  if (g.floatQueue.length === 0) {
    const q: PerchLook.PerchLook[] = [
      PerchLook.create('leaf', 'green'), PerchLook.create('leaf', 'yellow'),
      PerchLook.create('leaf', 'red'), PerchLook.create('puff'),
      PerchLook.create('flower', 'red'), PerchLook.create('flower', 'pink'),
      PerchLook.create('flower', 'yellow'), PerchLook.create('flower', 'blue'),
      PerchLook.create('flower', 'purple'), PerchLook.create('puff'), PerchLook.create('leaf', 'green'),
    ]
    for (let i = q.length - 1; i > 0; i--) {
      const j = Rng.int(g.rng, i + 1)
      const t = q[i]
      q[i] = q[j]
      q[j] = t
    }
    g.floatQueue = q
  }
  const look = g.floatQueue.pop()
  if (look === undefined) throw new Error('the float queue is never empty here')
  return look
}

/** True if a placement fits everything placed so far. */
function clear(g: Generator, b: AABB.AABB): boolean {
  if (b.maxY > -Tuning.groundClearance) return false
  for (const other of g.boxes) {
    if (AABB.intersects(other, b)) return false
  }
  return true
}

/** True if every hop into `end` (from the last perch, or from every fork slot) fits. */
function reachable(g: Generator, end: End): boolean {
  if (g.forkSlots.length === 0) return fits(need(g.cur, end))
  for (const s of g.forkSlots) {
    if (!fits(need(endOfSlot(s), end))) return false
  }
  return true
}

/** The furthest a floating perch's middle may be from the middle of the playfield. */
function bound(look: PerchLook.PerchLook): number {
  const m = metrics32(look.kind, look.big ? 1.3 : 1)
  return f32(f32(f32(ClimbPlayfield.halfWidth - m.bodyWidth / 2) - m.sway) - Tuning.edgeMargin)
}

function place(g: Generator, p: Placement): void {
  g.placements.push(p)
  g.boxes.push(box(p, Tuning.clearance))
  const moved = f32(p.x - g.curX)
  g.cur = endOfPlacement(p)
  g.curX = p.x
  g.curY = p.y
  g.forkSlots = []
  // The zig-zag: count hops in the current direction, then turn.
  if ((moved > 0) === (g.dir > 0)) {
    g.runLeft -= 1
  } else {
    g.dir = moved > 0 ? 1 : -1
    g.runLeft = 1 + Rng.int(g.rng, 2)
  }
  if (g.runLeft <= 0) {
    g.dir = -g.dir
    g.runLeft = 2 + Rng.int(g.rng, 2)
  }
}

/** The reading stops' big leaves, by stop number 1…5. */
const STOP_COLORS: readonly PerchLook.PerchLook['color'][] = ['yellow', 'red', 'green', 'yellow', 'red']

/**
 * Builds one section: its path, its reading stop and its fork (or, for S5, just the stop). False if
 * something wouldn't fit (the caller re-rolls).
 */
function section(g: Generator, n: number, rule: Readonly<SectionRule>): boolean {
  const branchAt = 1 + Rng.int(g.rng, Math.max(1, rule.count - 2))
  const trapAt = rule.trap ? 2 + Rng.int(g.rng, Math.max(1, rule.count - 3)) : -1
  for (let k = 0; k < rule.count; k++) {
    if (!pathPerch(g, n, rule, k, branchAt, trapAt)) {
      note(g, `perch ${k}`)
      return false
    }
  }
  if (!readingStop(g, n, rule)) {
    note(g, 'stop')
    return false
  }
  const stopIndex = g.placements.length - 1
  const st = g.placements[stopIndex]
  g.lastStopX = st.x
  if (n === 5) {
    g.stops.push({ number: n, perch: stopIndex, slots: [] })
    // Leave room for the finale above it.
    return finaleFits(g, st)
  }
  if (fork(g, n, st, stopIndex)) return true
  note(g, 'fork')
  return false
}

/** Places the section's perch `k` on the single path (up to `perchTries` tries); false if none fit. */
function pathPerch(g: Generator, n: number, rule: Readonly<SectionRule>, k: number, branchAt: number, trapAt: number): boolean {
  const afterFork = g.forkSlots.length > 0
  for (let attempt = 0; attempt < Tuning.perchTries; attempt++) {
    const seedK = Rng.nextUInt32(g.rng)
    const rise = afterFork ? range32(g.rng, Tuning.afterFork.lowerBound, Tuning.afterFork.upperBound)
      : range32(g.rng, rule.rise.lowerBound, rule.rise.upperBound)
    const y = f32(g.curY - rise)
    const p = k === branchAt && !afterFork ? pathBranch(g, n, rule, y, seedK)
      : pathFloater(g, n, rule, y, seedK, afterFork, attempt)
    if (p === null) continue
    if (k === trapAt && Tuning.pathTraps) p.stability = 'trap'
    const ok = clear(g, box(p)) && reachable(g, endOfPlacement(p))
      && (afterFork || Math.abs(f32(p.x - g.curX)) <= Tuning.hopDx.upperBound)
    if (!ok) {
      if (p.look.kind !== 'branch' && !afterFork) g.floatQueue.unshift(p.look)
      continue
    }
    if (p.look.kind === 'branch') g.branchSide = -g.branchSide
    place(g, p)
    return true
  }
  return false
}

/** A branch from this section's side, reaching toward the path (null: its tip is too far off). */
function pathBranch(g: Generator, n: number, rule: Readonly<SectionRule>, y: number, seedK: number): Placement | null {
  const side = g.branchSide
  const reach = range32(g.rng, Tuning.branchReach.lowerBound, Tuning.branchReach.upperBound)
  const p = createPlacement(PerchLook.create('branch'), Perch.branchMiddle(side, reach), y, side, reach, 'stable',
    { kind: 'path', section: n }, seedK)
  const tipEnd = f32(ClimbPlayfield.edge(side) - f32(side * f32(reach - Perch.Tuning.branchTipShort)))
  if (Math.abs(f32(tipEnd - g.curX)) > rule.maxDx + 200) return null
  return p
}

/**
 * A floating perch: the next from the queue heading the zig-zag's way (after a few misses, the
 * other way too), or after a fork a leaf near the stop. Null (its look back in the queue) if it
 * would poke out of the playfield or sit too close sideways.
 */
function pathFloater(
  g: Generator, n: number, rule: Readonly<SectionRule>, y: number, seedK: number, afterFork: boolean, attempt: number,
): Placement | null {
  const look = afterFork ? PerchLook.create('leaf', n % 2 === 0 ? 'green' : 'yellow', n === 5) : nextFloatingLook(g)
  let x: number
  if (afterFork) {
    x = f32(g.lastStopX + spread32(g.rng, Tuning.afterForkDx))
  } else {
    // Head the zig-zag's way; after a few misses, try the other way too.
    const d = attempt % 3 === 2 ? -g.dir : g.dir
    x = f32(g.curX + d * range32(g.rng, Tuning.hopDx.lowerBound, rule.maxDx))
  }
  if (Math.abs(x) > bound(look)) {
    if (!afterFork) g.floatQueue.unshift(look)
    return null
  }
  const p = createPlacement(look, x, y, 0, 0, 'stable', { kind: 'path', section: n }, seedK)
  if (!afterFork && Math.abs(f32(x - g.curX)) < Tuning.hopDx.lowerBound) {
    g.floatQueue.unshift(look)
    return null
  }
  return p
}

/** The reading stop: a wide, sturdy big leaf near the middle so its fork fits. False if none fit. */
function readingStop(g: Generator, n: number, rule: Readonly<SectionRule>): boolean {
  const stopColor = STOP_COLORS[n - 1]
  for (let t = 0; t < Tuning.perchTries; t++) {
    const look = PerchLook.create('leaf', stopColor, true)
    const r = n === 4 ? Tuning.branchStopRange : Tuning.stopRange
    const x = range32(g.rng, -r, r)
    const y = f32(g.curY - range32(g.rng, rule.rise.lowerBound, rule.rise.upperBound))
    const p = createPlacement(look, x, y, 0, 0, 'stable', { kind: 'stop', stop: n }, Rng.nextUInt32(g.rng))
    const dx = Math.abs(f32(p.x - g.curX))
    if (!(dx >= Tuning.hopDx.lowerBound && dx <= Tuning.hopDx.upperBound && clear(g, box(p))
      && reachable(g, endOfPlacement(p)))) continue
    place(g, p)
    return true
  }
  return false
}

/** The fork row above stop `n` (spaced for its candidates when they're known). False if none fit. */
function fork(g: Generator, n: number, st: Placement, stopIndex: number): boolean {
  const known = n - 1 < g.forkSlotLooks.length ? g.forkSlotLooks[n - 1] : []
  for (let t = 0; t < Tuning.perchTries; t++) {
    const rowY = f32(st.y - range32(g.rng, Tuning.forkRise.lowerBound, Tuning.forkRise.upperBound))
    const slots = n === 4 ? branchSlots(g, rowY) : floatingSlots(g, st, rowY, known)
    if (!forkFits(g, st, slots, known)) continue
    for (let i = 0; i < slots.length; i++) g.boxes.push(...slotBoxes(slots, i, known, Tuning.clearance))
    g.stops.push({ number: n, perch: stopIndex, slots })
    g.forkSlots = slots
    g.curY = rowY
    return true
  }
  return false
}

/** Fork 4: a branch from each edge. */
function branchSlots(g: Generator, rowY: number): Slot[] {
  const slots: Slot[] = []
  for (const side of [-1, 1]) {
    const reach = range32(g.rng, Tuning.branchSlotReach.lowerBound, Tuning.branchSlotReach.upperBound)
    slots.push(createSlot(Perch.branchMiddle(side, reach), rowY, side, reach))
  }
  return slots
}

/** Forks 1–3: three floating slots, the middle one over the stop. */
function floatingSlots(g: Generator, st: Placement, rowY: number, known: readonly (readonly PerchLook.PerchLook[])[]): Slot[] {
  const needed = forkSpread(known)
  const spread = needed !== null ? f32(needed + range32(g.rng, Tuning.forkGap.lowerBound, Tuning.forkGap.upperBound))
    : range32(g.rng, Tuning.forkSpread.lowerBound, Tuning.forkSpread.upperBound)
  const slots: Slot[] = []
  for (let i = -1; i <= 1; i++) {
    slots.push(createSlot(clamp(f32(st.x + i * spread), -Tuning.slotLimit, Tuning.slotLimit), rowY))
  }
  return slots
}

/**
 * A slot's boxes: its known candidates' own (kept inside the playfield, drift and all), or the
 * biggest looks that could go there.
 */
function slotBoxes(slots: readonly Slot[], i: number, known: readonly (readonly PerchLook.PerchLook[])[], margin = 0): AABB.AABB[] {
  const s = slots[i]
  if (!isBranch(s) && i < known.length && known[i].length > 0) return known[i].map((look) => boxLook(s, look, null, margin))
  return boxes(s, !(slots.length === 3 && i === 1), margin)
}

/** Every slot reachable from the stop, clear of everything, its known candidates inside the playfield. */
function forkFits(g: Generator, st: Placement, slots: readonly Slot[], known: readonly (readonly PerchLook.PerchLook[])[]): boolean {
  const from = endOfPlacement(st)
  let ok = true
  slots.forEach((s, i) => {
    if (!fits(need(from, endOfSlot(s))) || !slotBoxes(slots, i, known).every((b) => clear(g, b))) ok = false
    if (!isBranch(s) && i < known.length && known[i].some((look) => Math.abs(s.x) > bound(look))) ok = false
  })
  return ok
}

/** True if the wings and exit slots fit above stop 5 without touching anything. */
function finaleFits(g: Generator, stop5: Placement): boolean {
  const s = stop5.x > 0 ? -1 : 1
  const wx = f32(stop5.x + s * Tuning.wingsOffset)
  const wy = f32(stop5.y - Tuning.wingsRise)
  const ex = f32(wx - s * Tuning.exitOffset)
  const ey = f32(wy - Tuning.exitRise)
  const wingsBox = Perch.reachBox(Tuning.wingsLook, wx, wy, 0, 0)
  const exitBox = Perch.reachBox(Tuning.exitLook, ex, ey, 0, 0, Tuning.exitScale)
  const exitM = metrics32('leaf', Tuning.exitScale)
  const exitBound = f32(f32(f32(ClimbPlayfield.halfWidth - exitM.bodyWidth / 2) - 40) - Tuning.edgeMargin)
  const c = Tuning.clearance
  const grown = AABB.create(f32(wingsBox.minX - c), f32(wingsBox.minY - c), f32(wingsBox.maxX + c), f32(wingsBox.maxY + c))
  return clear(g, wingsBox) && clear(g, exitBox) && !AABB.intersects(grown, exitBox)
    && Math.abs(wx) <= bound(Tuning.wingsLook) && Math.abs(ex) <= exitBound
}
