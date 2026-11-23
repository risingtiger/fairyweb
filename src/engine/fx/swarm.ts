// Port of FairyWings/Engine/FX/Swarm.swift
import { sat, smooth, TAU, type Vec2 } from '../core/math'
import * as Rng from '../core/rng'

/**
 * A formation flock (spec 7.4 and 10.5): a fixed set of particles, each sprung to a slot of a
 * formation laid out around a moving anchor. With `form` 1 they hold the shape (jittering,
 * rippling as the anchor moves); with `form` 0 they swirl in a cloud; in between they join the
 * shape one after another. `dissolve` lets them leave the shape and swirl apart.
 *
 * Storage is allocated once (`capacity`), positions are kept for interpolation, and nothing is
 * allocated per step. Vec2 fields are records updated in place: set the anchor with
 * `swarm.anchor.x = …; swarm.anchor.y = …`, never by assigning another record to it.
 */
export type Swarm = {
  // Parameters (tweak freely every step).
  /** Formation anchor, world (or screen) units. */
  readonly anchor: Vec2
  /** World units per formation unit (e.g. the letter height). */
  scale: number
  /** 0 = swirling cloud, 1 = holding the formation. */
  form: number
  /** Radius of the swirling cloud, world units. */
  cloudRadius: number
  /** Cloud swirl direction (±1). */
  spin: number
  /** Spring speed, rad/s (default 10). */
  stiffness: number
  /** Damping ratio (default 0.8; < 1 overshoots). */
  damping: number
  /** 0 = keep pace with the anchor, 1 = lag behind it. */
  trail: number
  /** Flow-field push, units/s². */
  turbulence: number
  /** Ripple amount when the anchor moves. */
  flex: number
  /** Wander around the slot, world units (the idle wobble). */
  jitter: number
  /** Formation rotation, radians clockwise. */
  tilt: number

  // State (read only).
  /** The most particles this swarm can hold. */
  readonly capacity: number
  /** Particles in use (= formation slots). */
  count: number
  /** Slot positions in formation units. */
  readonly slots: readonly Vec2[]
  /** Current and previous positions, velocities. */
  readonly position: readonly Vec2[]
  readonly previous: readonly Vec2[]
  readonly velocity: readonly Vec2[]
  /** Stable per-particle seeds in 0..<1 (spec: sd, s2, s3). */
  readonly seed: Float64Array
  /** Private. */
  readonly seed2: Float64Array
  readonly seed3: Float64Array
  readonly lastAnchor: Vec2
  readonly anchorVelocity: Vec2
  ripple: number
  hasAnchor: boolean
}

export function create(capacity: number): Swarm {
  const vectors = (): Vec2[] => Array.from({ length: capacity }, () => ({ x: 0, y: 0 }))
  const s: Swarm = {
    anchor: { x: 0, y: 0 }, scale: 1, form: 1, cloudRadius: 30, spin: 1, stiffness: 10, damping: 0.8, trail: 0,
    turbulence: 0, flex: 0, jitter: 0, tilt: 0,
    capacity, count: 0, slots: vectors(), position: vectors(), previous: vectors(), velocity: vectors(),
    seed: new Float64Array(capacity), seed2: new Float64Array(capacity), seed3: new Float64Array(capacity),
    lastAnchor: { x: 0, y: 0 }, anchorVelocity: { x: 0, y: 0 }, ripple: 0, hasAnchor: false,
  }
  for (let i = 0; i < capacity; i++) {
    const v = fractDouble(Math.sin(12.9898 * i + 4.1414) * 43758.5453)
    s.seed[i] = v
    s.seed2[i] = fractDouble(7.31 * v + 0.13)
    s.seed3[i] = fractDouble(13.7 * v + 0.71)
  }
  return s
}

function fractDouble(x: number): number {
  return x - Math.floor(x)
}

/**
 * Sets the formation (slot positions in formation units, e.g. a glyph's points; copied). Extra
 * points beyond `capacity` are ignored. Existing particles keep their positions; new ones start at
 * the anchor.
 */
export function setFormation(s: Swarm, points: readonly Readonly<Vec2>[]): void {
  const old = s.count
  const n = Math.min(points.length, s.capacity)
  for (let i = 0; i < n; i++) setVec(s.slots[i], points[i].x, points[i].y)
  for (let i = old; i < Math.max(old, n); i++) {
    setVec(s.position[i], s.anchor.x, s.anchor.y)
    setVec(s.previous[i], s.anchor.x, s.anchor.y)
    setVec(s.velocity[i], 0, 0)
  }
  s.count = n
}

/** Puts every particle at rest on its formation point now (anchor + slot × scale, no wobble). */
export function snap(s: Swarm): void {
  for (let i = 0; i < s.count; i++) {
    const px = s.anchor.x + s.slots[i].x * s.scale
    const py = s.anchor.y + s.slots[i].y * s.scale
    setVec(s.position[i], px, py)
    setVec(s.previous[i], px, py)
    setVec(s.velocity[i], 0, 0)
  }
  setVec(s.lastAnchor, s.anchor.x, s.anchor.y)
  setVec(s.anchorVelocity, 0, 0)
  s.hasAnchor = true
}

/**
 * Places every particle uniformly in a disc (r = √U × radius) round (x, y) with a random velocity
 * up to `speed`.
 */
export function scatter(s: Swarm, x: number, y: number, radius: number, speed: number, rng: Rng.Rng): void {
  for (let i = 0; i < s.count; i++) {
    const a = Rng.next(rng) * TAU
    const r = Math.sqrt(Rng.next(rng)) * radius
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    setVec(s.position[i], px, py)
    setVec(s.previous[i], px, py)
    const va = Rng.next(rng) * TAU
    const vs = Rng.next(rng) * speed
    setVec(s.velocity[i], Math.cos(va) * vs, Math.sin(va) * vs)
  }
  setVec(s.lastAnchor, s.anchor.x, s.anchor.y)
  s.hasAnchor = true
}

/**
 * The hide behaviour (spec 7.5): form falls 1.6/s, the cloud grows by 2.5 × `height` per second
 * and turbulence rises to 700, so the orbs leave the shape and swirl apart.
 */
export function dissolve(s: Swarm, dt: number, height: number): void {
  s.form = Math.max(0, s.form - 1.6 * dt)
  s.cloudRadius += 2.5 * height * dt
  s.turbulence = 700
}

/** One simulation step at time `t` (seconds; any steadily increasing clock). */
export function update(s: Swarm, dt: number, t: number): void {
  // 1. Anchor velocity, smoothed, and the ripple it causes.
  const anchorX = s.anchor.x
  const anchorY = s.anchor.y
  if (!s.hasAnchor) {
    setVec(s.lastAnchor, anchorX, anchorY)
    s.hasAnchor = true
  }
  const step = Math.max(dt, 0.0001)
  const rawX = (anchorX - s.lastAnchor.x) / step
  const rawY = (anchorY - s.lastAnchor.y) / step
  setVec(s.lastAnchor, anchorX, anchorY)
  const k = Math.min(1, 12 * dt)
  const av = s.anchorVelocity
  const beforeX = av.x
  const beforeY = av.y
  av.x += (rawX - av.x) * k
  av.y += (rawY - av.y) * k
  const changeX = av.x - beforeX
  const changeY = av.y - beforeY
  s.ripple = Math.min(1.5, s.ripple * Math.exp(-2.2 * dt) + Math.sqrt(changeX * changeX + changeY * changeY) / 1400)
  const speed = Math.sqrt(av.x * av.x + av.y * av.y)
  const dirX = speed > 1 ? av.x / speed : 1
  const dirY = speed > 1 ? av.y / speed : 0
  // 2. Wave and follow velocity.
  const wave = s.flex * s.scale * (0.05 * Math.min(speed / 600, 1.5) + 0.06 * s.ripple)
  const followX = av.x * (1 - s.trail)
  const followY = av.y * (1 - s.trail)
  const ct = Math.cos(s.tilt)
  const st = Math.sin(s.tilt)
  // 3. Each particle.
  for (let i = 0; i < s.count; i++) {
    stepParticle(s, i, dt, t, anchorX, anchorY, dirX, dirY, wave, followX, followY, ct, st)
  }
}

function stepParticle(
  s: Swarm, i: number, dt: number, t: number, anchorX: number, anchorY: number, dirX: number, dirY: number,
  wave: number, followX: number, followY: number, ct: number, st: number,
): void {
  const sd = s.seed[i]
  const s2 = s.seed2[i]
  const s3 = s.seed3[i]
  const h = s.slots[i]
  const along = h.x * dirX + h.y * dirY
  const w = Math.sin(6.5 * along - 8 * t + 0.6 * sd) * wave
  let hx = h.x * s.scale - dirY * w + Math.cos(t * (1.7 + 1.3 * sd) + 40 * sd) * s.jitter
  let hy = h.y * s.scale + dirX * w + Math.sin(t * (2.1 + s2) + 17 * sd) * s.jitter
  if (s.tilt !== 0) {
    const rx = hx * ct - hy * st
    hy = hx * st + hy * ct
    hx = rx
  }
  const f = smooth(sat((s.form - (1 - s3) * 0.45) / 0.55))
  let targetX = hx
  let targetY = hy
  if (f < 1) {
    const a = sd * TAU + t * (1.5 + 1.8 * s2) * s.spin
    const r = s.cloudRadius * (0.3 + 0.7 * s2)
    const cloudX = Math.cos(a) * r
    const cloudY = Math.sin(a) * r * (0.3 + 0.6 * s3) + (s3 - 0.5) * s.cloudRadius * 0.7
    targetX = cloudX + (targetX - cloudX) * f
    targetY = cloudY + (targetY - cloudY) * f
  }
  const omega = s.stiffness * (0.7 + 0.6 * s2)
  const c = 2 * s.damping * omega
  const p = s.position[i]
  const v = s.velocity[i]
  const px = p.x
  const py = p.y
  let accX = omega * omega * (anchorX + targetX - px) + c * (followX - v.x)
  let accY = omega * omega * (anchorY + targetY - py) + c * (followY - v.y)
  const turbulence = s.turbulence
  if (turbulence > 0) {
    accX += turbulence * (Math.sin(0.011 * py + 1.3 * t + 6 * sd) + Math.sin(0.007 * (px + py) - 0.9 * t))
    accY += turbulence * (Math.cos(0.012 * px - 1.1 * t + 5 * sd) + Math.cos(0.008 * (px - py) + 0.7 * t))
  }
  v.x += accX * dt
  v.y += accY * dt
  setVec(s.previous[i], px, py)
  p.x = px + v.x * dt
  p.y = py + v.y * dt
}

/** Particle `i`'s position between the last two steps, written into `out`. */
export function position(s: Swarm, i: number, alpha: number, out: Vec2): Vec2 {
  const a = s.previous[i]
  const b = s.position[i]
  out.x = a.x + (b.x - a.x) * alpha
  out.y = a.y + (b.y - a.y) * alpha
  return out
}

function setVec(v: Vec2, x: number, y: number): void {
  v.x = x
  v.y = y
}
