// Port of FairyWings/Engine/Core/Math.swift (Rng, spawnCount)

/**
 * A small, fast, seeded random number generator (mulberry32, the one the old game used, so seeds
 * from the spec reproduce the same sequences). Swift's is a value type: use `copy` to fork a
 * sequence, never share one record where Swift made a copy.
 */
export type Rng = {
  /** The raw 32-bit state. */
  state: number
}

export function create(seed: number): Rng {
  return { state: seed >>> 0 }
}

/**
 * Restarts the generator at `seed`, exactly as `create(seed)` would start, without making a record:
 * draw code that seeds a generator per frame or per item reseeds one module-level scratch.
 */
export function seed(rng: Rng, seed: number): Rng {
  rng.state = seed >>> 0
  return rng
}

/** Forks the sequence: a new generator at the same point. Load time only. */
export function copy(rng: Rng): Rng {
  return { state: rng.state }
}

/** The next raw 32-bit output. */
export function nextUInt32(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0
  const s = rng.state
  let t = Math.imul(s ^ (s >>> 15), s | 1)
  t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t
  return (t ^ (t >>> 14)) >>> 0
}

/** Uniform in 0..<1, exactly the old game's value (output / 2³²). */
export function nextDouble(rng: Rng): number {
  return nextUInt32(rng) / 4294967296
}

/** Uniform in 0..<1 with 24 bits, as Swift's Float version (never returns 1). */
export function next(rng: Rng): number {
  return (nextUInt32(rng) >>> 8) * (1 / 16777216)
}

/** Uniform in a…b. */
export function range(rng: Rng, a: number, b: number): number {
  return a + (b - a) * next(rng)
}

/** Uniform in −m…+m (the spec's "±m"). */
export function spread(rng: Rng, m: number): number {
  return (next(rng) * 2 - 1) * m
}

/** True with probability p. */
export function chance(rng: Rng, p: number): boolean {
  return next(rng) < p
}

/** A whole number in 0..<n (n > 0). The product is rounded to 32-bit like Swift's Float. */
export function int(rng: Rng, n: number): number {
  return Math.min(Math.trunc(Math.fround(next(rng) * n)), n - 1)
}

/** −1 or +1, evenly. */
export function sign(rng: Rng): number {
  return next(rng) < 0.5 ? -1 : 1
}

/** Spawning at a fractional rate (spec 15.3): floor(n) plus one more with probability fract(n). */
export function spawnCount(n: number, rng: Rng): number {
  const whole = Math.floor(n)
  return whole + (next(rng) < n - whole ? 1 : 0)
}
