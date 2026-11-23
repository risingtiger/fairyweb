// Port of FairyWings/Game/Climb/ClimbLayout.swift
// SKELETON: signatures only
// The nested types (`SectionRule`, `Placement`, `Slot`, `Stop`, `End`) stay in this module; the
// statics of `End` are prefixed `end…` to tell them from the layout's own. The private `Generator`
// and `Tally` are the body's business.
import type * as ClosedRange from '../../engine/core/closedRange'
import { closed } from '../../engine/core/closedRange'
import type * as AABB from '../../engine/physics/aabb'
import * as SideWalls from '../world/sideWalls'
import * as ClimbPlayfield from './climbPlayfield'
import type * as Perch from './perch'
import type * as PerchLook from './perchLook'
import { notPorted } from '../notPorted'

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
  _look: PerchLook.PerchLook,
  _x: number,
  _y: number,
  _side = 0,
  _reach = 0,
  _stability: Perch.PerchStability = 'stable',
  _role: Perch.PerchRole,
  _seed: number,
): Placement {
  return notPorted('ClimbLayout.createPlacement')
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
export function createSlot(_x: number, _y: number, _side = 0, _reach = 0): Slot {
  return notPorted('ClimbLayout.createSlot')
}

/** True for a branch slot. (`Slot.isBranch`.) */
export function isBranch(_slot: Slot): boolean {
  return notPorted('ClimbLayout.isBranch')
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
export function isFinal(_stop: Stop): boolean {
  return notPorted('ClimbLayout.isFinal')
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
  _seed: number,
  _placements: Placement[],
  _stops: Stop[],
  _wingsSlot: Slot,
  _exitSlot: Slot,
  _crownY: number,
  _viewTopY: number,
): ClimbLayout {
  return notPorted('ClimbLayout.create')
}

/** The highest the camera centre goes (for `ClimbCamera.topLimit`). */
export function cameraTopLimit(_layout: ClimbLayout): number {
  return notPorted('ClimbLayout.cameraTopLimit')
}

/** The stop a placement is on, if it is one (Swift `stop(at:)`). */
export function stop(_layout: ClimbLayout, _placement: number): Stop | null {
  return notPorted('ClimbLayout.stop')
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
export function createEnd(_left: number, _right: number, _y: number, _sway = 0, _bob = 0, _dip = 0): End {
  return notPorted('ClimbLayout.createEnd')
}

/** The middle of its walkable stretch. (`End.middle`.) */
export function middle(_end: End): number {
  return notPorted('ClimbLayout.middle')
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

/** A perch's end; `scale` null as for `Perch.create`. (`End.perch(look:x:y:side:reach:scale:)`.) */
export function endPerch(
  _look: PerchLook.PerchLook,
  _x: number,
  _y: number,
  _side = 0,
  _reach = 0,
  _scale: number | null = null,
): End {
  return notPorted('ClimbLayout.endPerch')
}

/** A placement's end. (`End.of(_ p: Placement)`.) */
export function endOfPlacement(_placement: Placement): End {
  return notPorted('ClimbLayout.endOfPlacement')
}

/**
 * A slot's end, assuming the hardest look that could go there (the narrowest walkable stretch and
 * the most drift of any floating look), or the branch itself. (`End.of(_ s: Slot)`.)
 */
export function endOfSlot(_slot: Slot): End {
  return notPorted('ClimbLayout.endOfSlot')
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
export function need(_a: End, _b: End): HopNeed {
  return notPorted('ClimbLayout.need')
}

/** True if a hop's needs fit the baked reach rule. */
export function fits(_need: HopNeed): boolean {
  return notPorted('ClimbLayout.fits')
}

/**
 * Every hop of the climb in order (from, to), including each fork's stop → slot and slot → next
 * section's first perch, and stop 5 → wings slot → exit slot. A new array: load time and tests.
 */
export function hops(_layout: ClimbLayout): Hop[] {
  return notPorted('ClimbLayout.hops')
}

// MARK: Boxes

/** A placement's drawn body with all its drift. (Swift `box(_ p: Placement, margin:)`.) */
export function box(_placement: Placement, _margin = 0): AABB.AABB {
  return notPorted('ClimbLayout.box')
}

/**
 * A slot's boxes: one for each of the biggest looks that could go there (a big leaf is the widest,
 * a big puff hangs lowest, a big flower in between). A fork's middle slot sits right above the
 * stop, so it takes no puff (its ball would hang down to her head): `puff` false.
 */
export function boxes(_slot: Slot, _puff = true, _margin = 0): AABB.AABB[] {
  return notPorted('ClimbLayout.boxes')
}

/** A slot's box for one look. (Swift `box(_ s: Slot, look:scale:margin:)`.) */
export function boxLook(_slot: Slot, _look: PerchLook.PerchLook, _scale: number | null = null, _margin = 0): AABB.AABB {
  return notPorted('ClimbLayout.boxLook')
}

/** Half of a floating look's drawn width with all its sway, world units. */
export function halfSpan(_look: PerchLook.PerchLook): number {
  return notPorted('ClimbLayout.halfSpan')
}

/**
 * How far apart a three-slot fork's slots need to be for these candidates (slot by slot, the widest
 * of each slot's looks), before the gap: the widest neighbouring pair's half spans added. Null if a
 * slot's looks aren't all floating ones (the default spread is used). (Swift `forkSpread(for:)`.)
 */
export function forkSpread(_slots: readonly (readonly PerchLook.PerchLook[])[]): number | null {
  return notPorted('ClimbLayout.forkSpread')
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
  _seed: number = Tuning.seed,
  _forks: readonly (readonly (readonly PerchLook.PerchLook[])[])[] = [],
): ClimbLayout {
  return notPorted('ClimbLayout.generate')
}
