// Port of FairyWings/Game/Clouds/CloudCourse.swift
// The file's `SteppingCloud` is its own module (steppingCloud.ts); `CloudLook` is data and stays here.
import { closed } from '../../engine/core/closedRange'
import * as Rng from '../../engine/core/rng'
import { clamp, f32 } from '../../engine/core/math'
import * as SteppingCloud from './steppingCloud'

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

/** Swift's `Rng.range(a, b)` in `Float`: a + (b − a) × next. */
function range32(rng: Rng.Rng, a: number, b: number): number {
  return f32(a + f32(f32(b - a) * Rng.next(rng)))
}

/** Swift's `Rng.spread(m)` in `Float`: (next × 2 − 1) × m. */
function spread32(rng: Rng.Rng, m: number): number {
  return f32(f32(Rng.next(rng) * 2 - 1) * m)
}

/** The next surface height: y + spread(step), kept within `Tuning.height` (Float). */
function nextHeight(rng: Rng.Rng, y: number): number {
  return clamp(f32(y + spread32(rng, Tuning.step)), Tuning.height.lowerBound, Tuning.height.upperBound)
}

/**
 * Lays the path out. `challengeRows` are the reading challenges' clouds (each near the middle, the
 * right one of its three ahead of it). Load time. Worked in 32 bits as Swift's `Float`s are.
 */
export function create(
  looks: readonly CloudLook[] = cloudLookFallback, seed: number = Tuning.seed, rows: number = Tuning.rows,
  challengeRows: ReadonlySet<number> = new Set(),
): CloudCourse {
  const rng = Rng.create(seed)
  const list: SteppingCloud.SteppingCloud[] = []
  let x = 0
  let y = 0
  let lastLook = -1
  let straights = 0
  let challengeX = 0
  let lastChoice = 2
  for (let row = 0; row < rows; row++) {
    let look = Rng.int(rng, looks.length)
    if (look === lastLook) look = (look + 1 + Rng.int(rng, looks.length - 1)) % looks.length
    const size = range32(rng, f32(Tuning.size.lowerBound), f32(Tuning.size.upperBound))
    const art = f32(f32(Tuning.artScale) * size)
    const half = f32(f32(looks[look].walk * art) / 2)
    let lean = 0
    if (row > 0 && challengeRows.has(row - 1)) {
      // The right one of a challenge's three: any of the three ways (never the same as the last
      // challenge's).
      lean = Rng.int(rng, 3) - 1
      if (lean === lastChoice) lean = ((lean + 2 + Rng.int(rng, 2)) % 3) - 1
      lastChoice = lean
      straights = lean === 0 ? straights + 1 : 0
      x = f32(challengeX + lean * Tuning.choiceStep)
      y = f32(nextHeight(rng, y) - Tuning.choiceRise)
    } else if (row > 1 && challengeRows.has(row - 2)) {
      // Straight ahead of the challenge's cloud again, wherever the right one was.
      lean = -lastChoice
      straights = lean === 0 ? straights + 1 : 0
      x = f32(challengeX + (lean === 0 ? spread32(rng, Tuning.straight) : 0))
      y = nextHeight(rng, y)
    } else if (row > 0 && challengeRows.has(row)) {
      // A challenge's cloud: near the middle, straight ahead if it's there already, else
      // diagonally toward it.
      if (Math.abs(x) <= Tuning.challengeMid && straights < 2) {
        lean = 0
        x = f32(x + spread32(rng, Tuning.straight))
      } else {
        lean = x > 0 ? -1 : 1
        x = f32(x + lean * clamp(Math.abs(x), Tuning.diagonal.lowerBound, Tuning.diagonal.upperBound))
      }
      straights = lean === 0 ? straights + 1 : 0
      x = clamp(x, f32(-Tuning.reach + half), f32(Tuning.reach - half))
      challengeX = x
      y = nextHeight(rng, y)
    } else if (row > 0) {
      // Straight ahead now and then; otherwise diagonally, toward the middle near an edge.
      const room = f32(f32(Tuning.reach - half) - Tuning.diagonal.upperBound)
      if (straights < 2 && Rng.chance(rng, f32(Tuning.straightChance))) {
        lean = 0
      } else if (x > room) {
        lean = -1
      } else if (x < -room) {
        lean = 1
      } else {
        lean = Rng.chance(rng, 0.5) ? 1 : -1
      }
      straights = lean === 0 ? straights + 1 : 0
      x = f32(x + (lean === 0 ? spread32(rng, Tuning.straight)
        : f32(lean * range32(rng, Tuning.diagonal.lowerBound, Tuning.diagonal.upperBound))))
      x = clamp(x, f32(-Tuning.reach + half), f32(Tuning.reach - half))
      y = nextHeight(rng, y)
    }
    const standIn = f32(f32(f32(Tuning.standIn) * looks[look].height) * art)
    list.push(SteppingCloud.create(row, row, look, size, x, y, half, standIn, art, lean))
    lastLook = look
  }
  const rowStart: number[] = []
  for (let r = 0; r <= rows; r++) rowStart.push(r)
  return { clouds: list, rowStart, looks }
}

export function rowCount(c: CloudCourse): number {
  return c.rowStart.length - 1
}

/** The clouds of row `r` (empty past the last), into `out`. Frame path. */
export function row(c: CloudCourse, r: number, out: RowRange): RowRange {
  if (!(r >= 0 && r < rowCount(c))) {
    out.lowerBound = 0
    out.upperBound = 0
    return out
  }
  out.lowerBound = c.rowStart[r]
  out.upperBound = c.rowStart[r + 1]
  return out
}

/** Row `r`'s first cloud (null: none). */
export function first(c: CloudCourse, r: number): SteppingCloud.SteppingCloud | null {
  if (!(r >= 0 && r < rowCount(c))) return null
  const lo = c.rowStart[r]
  return lo < c.rowStart[r + 1] ? c.clouds[lo] : null
}

/** Row `r`'s last cloud (null: none). */
export function last(c: CloudCourse, r: number): SteppingCloud.SteppingCloud | null {
  if (!(r >= 0 && r < rowCount(c))) return null
  const hi = c.rowStart[r + 1]
  return c.rowStart[r] < hi ? c.clouds[hi - 1] : null
}

/** The cloud after `i` on the path, if any. */
export function next(c: CloudCourse, i: number): SteppingCloud.SteppingCloud | null {
  return i + 1 < c.clouds.length ? c.clouds[i + 1] : null
}

/** A cloud like the path's but not on it (`index` −1): a decoy that drops in beside a challenge's next cloud. Event time. */
export function decoy(
  c: CloudCourse, row: number, x: number, y: number, look: number, size: number, lean: number,
): SteppingCloud.SteppingCloud {
  const art = f32(f32(Tuning.artScale) * size)
  return SteppingCloud.create(row, -1, look, size, x, y, f32(f32(c.looks[look].walk * art) / 2),
    f32(f32(f32(Tuning.standIn) * c.looks[look].height) * art), art, lean)
}
