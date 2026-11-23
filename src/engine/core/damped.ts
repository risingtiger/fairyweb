// Port of FairyWings/Engine/Core/Math.swift (Damped)

/**
 * The critically damped follower from spec 15.3: glides toward a target over roughly `smoothing`
 * seconds without ever overshooting, and keeps its velocity between calls.
 */
export type Damped = { value: number; velocity: number }

export function create(value = 0): Damped {
  return { value, velocity: 0 }
}

/** Moves toward `target`; `smoothing` is roughly the time (s) it takes to get there. Returns the new value. */
export function follow(d: Damped, target: number, smoothing: number, dt: number): number {
  const omega = 2 / Math.max(0.0001, smoothing)
  const x = omega * dt
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const change = d.value - target
  const temp = (d.velocity + omega * change) * dt
  d.velocity = (d.velocity - omega * temp) * decay
  d.value = target + (change + temp) * decay
  return d.value
}

/** Jumps straight to `value` at rest. */
export function reset(d: Damped, value: number): void {
  d.value = value
  d.velocity = 0
}
