// Port of FairyWings/Engine/Core/Math.swift
// `Span`, `Spring`, `Damped` and `Rng` (with `spawnCount`) are their own modules beside this one.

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

/** t²(3 − 2t) for t in 0…1 (t is not clamped). */
export function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/** Hermite step from a to b. */
export function smoothstep(a: number, b: number, x: number): number {
  return smooth(sat((x - a) / (b - a)))
}

/** Moves v toward target by at most maxDelta. */
export function approach(v: number, target: number, maxDelta: number): number {
  if (v < target) return Math.min(v + maxDelta, target)
  return Math.max(v - maxDelta, target)
}

/**
 * Swift `Float` timers (docs/PORTING.md §5 "Timers count in 32 bits"): a timer is accumulated in
 * 32 bits and compared with `f32(limit)`, so it crosses its limit on the same step as on iOS.
 */
export const f32 = Math.fround

/** t + dt as Swift's `Float` adds them (dt is rounded too: `Float(1/120)`). */
export function f32Add(t: number, dt: number): number {
  return Math.fround(t + Math.fround(dt))
}

/** t − dt as Swift's `Float` subtracts them. */
export function f32Sub(t: number, dt: number): number {
  return Math.fround(t - Math.fround(dt))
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
