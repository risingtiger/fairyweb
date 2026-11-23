// Port of FairyWings/Engine/Core/Math.swift (Spring)

/**
 * A damped spring toward `target`, as in the spec: velocity += (−k·(value − target) − c·velocity)·dt;
 * value += velocity·dt. A "kick" adds straight to the velocity.
 */
export type Spring = {
  /** Stiffness k (1/s²). Bigger snaps back faster. */
  stiffness: number
  /** Damping c (1/s). Bigger wobbles less. */
  damping: number
  value: number
  velocity: number
  target: number
}

export function create(stiffness: number, damping: number, value = 0, target = 0): Spring {
  return { stiffness, damping, value, velocity: 0, target }
}

/** Advances one step (semi-implicit Euler). */
export function update(s: Spring, dt: number): void {
  s.velocity += (-s.stiffness * (s.value - s.target) - s.damping * s.velocity) * dt
  s.value += s.velocity * dt
}

/** Adds `v` to the velocity (a "kick of v"). */
export function kick(s: Spring, v: number): void {
  s.velocity += v
}
