// Port of FairyWings/Engine/Core/Math.swift
// PROVISIONAL: the shared-contract subset (docs/ENGINE-API.md Part 1) so the engine packages can
// be built in parallel. The engine-logic package replaces this file with the full port.

/** A 2D vector, world units. Stored state only: frame-path maths is written out in scalars. */
export type Vec2 = { x: number; y: number }

/** 2π. */
export const TAU = Math.PI * 2

/** Keeps x in [lo, hi]. */
export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(Math.max(x, lo), hi)
}

/** Clamp to 0…1 (the spec's `sat`). */
export function sat(x: number): number {
  return Math.min(Math.max(x, 0), 1)
}

/** Straight blend, t unclamped. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** t²(3 − 2t) for t in 0…1. */
export function smooth(t: number): number {
  const x = sat(t)
  return x * x * (3 - 2 * x)
}

/** Hermite step from a to b. */
export function smoothstep(a: number, b: number, x: number): number {
  return smooth((x - a) / (b - a))
}

/** Moves v toward target by at most maxDelta. */
export function approach(v: number, target: number, maxDelta: number): number {
  if (v < target) return Math.min(v + maxDelta, target)
  return Math.max(v - maxDelta, target)
}

/** Fractional part, always 0..<1. */
export function fract(x: number): number {
  return x - Math.floor(x)
}

/** Spec hsl (h in turns, wrapping) to rgb 0…1, written into `out`. */
export function hslToRGB(h: number, s: number, l: number, out: { r: number; g: number; b: number }): typeof out {
  const hue = fract(h)
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = hue * 6
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const m = l - c / 2
  const sector = Math.trunc(hp)
  out.r = m + (sector === 0 || sector >= 5 ? c : sector === 1 || sector === 4 ? x : 0)
  out.g = m + (sector === 1 || sector === 2 ? c : sector === 0 || sector === 3 ? x : 0)
  out.b = m + (sector === 3 || sector === 4 ? c : sector === 2 || sector >= 5 ? x : 0)
  return out
}
