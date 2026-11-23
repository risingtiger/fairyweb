// Swift's `ClosedRange<Float>` (`a...b`), which recipes, tunables and some game state use for
// "from min to max". No Swift file of its own: it is the standard library type.

/** [lowerBound, upperBound]; a single value is `closed(x, x)`. The Swift names are kept. */
export type ClosedRange = { lowerBound: number; upperBound: number }

/** Swift's `lowerBound...upperBound` for constants and load-time values. Like Swift, a reversed range is an error. */
export function closed(lowerBound: number, upperBound: number): ClosedRange {
  return set({ lowerBound: 0, upperBound: 0 }, lowerBound, upperBound)
}

/** Frame path: `out = lowerBound...upperBound` into a range you keep. Throws on a reversed range, as Swift traps. */
export function set(out: ClosedRange, lowerBound: number, upperBound: number): ClosedRange {
  if (!(lowerBound <= upperBound)) throw new Error(`Range requires lowerBound <= upperBound (${lowerBound}...${upperBound})`)
  out.lowerBound = lowerBound
  out.upperBound = upperBound
  return out
}

/** Frame path: Swift's assignment of one range to another (copies, never shares the record). */
export function copy(from: ClosedRange, into: ClosedRange): ClosedRange {
  into.lowerBound = from.lowerBound
  into.upperBound = from.upperBound
  return into
}
