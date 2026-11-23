// Swift's `ClosedRange<Float>` (`a...b`), which recipes and tunables use for "uniform in [min, max]".
// No Swift file of its own: it is the standard library type. Made at load time only.

/** Uniform [lowerBound, upperBound]; a single value is `closed(x, x)`. The Swift names are kept. */
export type ClosedRange = { readonly lowerBound: number; readonly upperBound: number }

/** Swift's `lowerBound...upperBound`. Like Swift, a reversed range is an error. Load time only. */
export function closed(lowerBound: number, upperBound: number): ClosedRange {
  if (!(lowerBound <= upperBound)) throw new Error(`Range requires lowerBound <= upperBound (${lowerBound}...${upperBound})`)
  return { lowerBound, upperBound }
}
