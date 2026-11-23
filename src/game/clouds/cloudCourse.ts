// Port of FairyWings/Game/Clouds/CloudCourse.swift
// SKELETON: signatures only
// The file's `SteppingCloud` is its own module (steppingCloud.ts); `CloudLook` is data and stays here.
import { closed } from '../../engine/core/closedRange'
import { notPorted } from '../notPorted'
import type * as SteppingCloud from './steppingCloud'

/** What a stepping cloud picture measures (from the atlas, or these when the art isn't there). */
export type CloudLook = {
  /** The walking line's length and row, the picture's height, atlas pixels. */
  walk: number
  surfaceY: number
  height: number
}

/** The six pictures as delivered (process_level3.py's numbers), for tests and missing art (Swift's `CloudLook.fallback`). */
export const cloudLookFallback: readonly CloudLook[] = [
  { walk: 701, surfaceY: 18, height: 346 }, { walk: 803, surfaceY: 14, height: 290 },
  { walk: 521, surfaceY: 11, height: 328 }, { walk: 793, surfaceY: 25, height: 366 },
  { walk: 613, surfaceY: 10, height: 362 }, { walk: 743, surfaceY: 20, height: 356 },
]

/** Tunables (row units). */
export const Tuning = {
  /** How many clouds (= rows) are laid out (more than she can cross before the wings fill). */
  rows: 90,
  /** Clouds stay within this either side of the middle (the playfield). */
  reach: 1150,
  /** Row units per atlas pixel for a stepping cloud of size 1. */
  artScale: 0.6,
  /** Each cloud is this much bigger or smaller. */
  size: closed(0.95, 1.2),
  /** A cloud straight ahead is at most this far to either side of the last; one diagonally ahead this far. */
  straight: 60,
  diagonal: closed(460, 760),
  /** The chance the next cloud is straight ahead (never three times running). */
  straightChance: 0.3,
  /** Surface heights, and the most one cloud is above or below the last. */
  height: closed(-80, 80),
  step: 70,
  /** Her feet sink this fraction of a picture's height into its soft top. */
  standIn: 0.11,
  seed: 3131,
  /**
   * A reading challenge's cloud is laid out within this of the middle. The cloud after it (the
   * right one of the three that drop in) lies up-left, straight ahead or up-right of it, this far
   * to the side for a diagonal; the cloud after that is straight ahead of the challenge's cloud
   * again, so the path beyond never gives the answer away.
   */
  challengeMid: 300,
  choiceStep: 700,
  /**
   * The three float this much higher than the clouds about them, so the things on them show above
   * her and Pip (the middle one would be behind them), row units.
   */
  choiceRise: 350,
} as const

/**
 * A row's clouds as indices into `clouds`: `lowerBound..<upperBound` (Swift's `ArraySlice`;
 * empty when equal). Fill one kept record with `row`.
 */
export type RowRange = { lowerBound: number; upperBound: number }

/**
 * The stepping clouds of the whole level (docs/level3/DESIGN.md §3): stepping stones leading into
 * the distance, one cloud a row, each one row further away than the last — straight ahead of it,
 * or diagonally ahead, a good way to its left or right. She only ever flies on to the next one.
 */
export type CloudCourse = {
  /** Every cloud in path order (cloud i is row i). */
  readonly clouds: readonly SteppingCloud.SteppingCloud[]
  /** The index of each row's first cloud (and one past the last row's end). */
  readonly rowStart: readonly number[]
  /** The pictures' measurements. */
  readonly looks: readonly CloudLook[]
}

/**
 * Lays the path out. `challengeRows` are the reading challenges' clouds (each near the middle, the
 * right one of its three ahead of it). Load time.
 */
export function create(
  _looks: readonly CloudLook[] = cloudLookFallback, _seed: number = Tuning.seed, _rows: number = Tuning.rows,
  _challengeRows: ReadonlySet<number> = new Set(),
): CloudCourse {
  return notPorted('CloudCourse.create')
}

export function rowCount(_c: CloudCourse): number {
  return notPorted('CloudCourse.rowCount')
}

/** The clouds of row `r` (empty past the last), into `out`. Frame path. */
export function row(_c: CloudCourse, _r: number, _out: RowRange): RowRange {
  return notPorted('CloudCourse.row')
}

/** Row `r`'s first cloud (null: none). */
export function first(_c: CloudCourse, _r: number): SteppingCloud.SteppingCloud | null {
  return notPorted('CloudCourse.first')
}

/** Row `r`'s last cloud (null: none). */
export function last(_c: CloudCourse, _r: number): SteppingCloud.SteppingCloud | null {
  return notPorted('CloudCourse.last')
}

/** The cloud after `i` on the path, if any. */
export function next(_c: CloudCourse, _i: number): SteppingCloud.SteppingCloud | null {
  return notPorted('CloudCourse.next')
}

/** A cloud like the path's but not on it (`index` −1): a decoy that drops in beside a challenge's next cloud. Event time. */
export function decoy(
  _c: CloudCourse, _row: number, _x: number, _y: number, _look: number, _size: number, _lean: number,
): SteppingCloud.SteppingCloud {
  return notPorted('CloudCourse.decoy')
}
