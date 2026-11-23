// Float comparisons for the engine tests. Swift's `Float` is 32-bit and ours are doubles, so a
// golden value from Swift is matched within `tolerance × max(1, |expected|)`.
import { expect } from 'bun:test'

export function near(actual: number, expected: number, tolerance: number, what = ''): void {
  const ok = Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected))
  if (!ok) expect(`${what}: ${actual}`).toBe(`${what}: ${expected} ± ${tolerance}`)
}

export function nearAll(actual: readonly number[], expected: readonly number[], tolerance: number, what = ''): void {
  expect(actual.length).toBe(expected.length)
  for (let i = 0; i < expected.length; i++) near(actual[i], expected[i], tolerance, `${what}[${i}]`)
}

/** Absolute tolerance, for long simulations whose 32-bit rounding noise accumulates in world units. */
export function nearAbs(actual: number, expected: number, tolerance: number, what = ''): void {
  if (!(Math.abs(actual - expected) <= tolerance)) expect(`${what}: ${actual}`).toBe(`${what}: ${expected} ± ${tolerance}`)
}
