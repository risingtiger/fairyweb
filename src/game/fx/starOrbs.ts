// Port of FairyWings/Game/FX/StarOrbs.swift

// The earned stars (spec 10.8): one little light per word read, each its own colour, popping out
// under the word, waiting there ("come get me"), then swooping off to join a swirl of orbs round
// Twinkle — looping in front of and behind her with comet tails. During the wing ceremony the
// swirl can follow an escort point instead, with its own radius and spin.
//
// Positions are in whatever space the caller uses (the quest: world units). Each step:
// `update(orbs, dt, centerX, centerY)` with Twinkle's position; draw `'back'` before Twinkle and
// the fairy and `'front'` after them.

import { f32, f32Add, f32Sub, fract, sat, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Spring from '../../engine/core/spring'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'

/** Which half of the swirl to draw. */
export type Layer = 'back' | 'front'

/** Tunables (spec 10.8). */
export const Tuning = {
  /** Typical swirl radius, units. */
  radius: 120,
  /** Spring speed (rad/s, × each orb's speed factor) and damping ratio: they overshoot and swoop. */
  stiffness: 6.5,
  damping: 0.42,
  /** Wander push, units/s². */
  wander: 140,
  /** Halo, body and core diameters, units. */
  halo: 130,
  body: 34,
  core: 30,
  /** Tail samples and how often one is taken, s. */
  tail: 10,
  tailEvery: 1 / 40,
  /** A waiting orb's spring (rad/s, ratio) and bob, units. */
  waitStiffness: 7,
  waitDamping: 0.9,
  waitBob: 10,
  /** Popping: launch speed up, and the pop spring. */
  popSpeed: 300,
  /** The most orbs kept (one per word: the tall tree's five stops can read up to about 42 words
   *  with the reading pool's longer phrases). */
  capacity: 48,
} as const

/** One orb (the Swift's private struct `Orb`): a kept record, refilled in place by `pop`. */
type Orb = {
  readonly position: Vec2
  readonly previous: Vec2
  readonly velocity: Vec2
  readonly home: Vec2
  hue: number
  phase: number
  omega: number
  reach: number
  flat: number
  tilt: number
  speed: number
  age: number
  depth: number
  waiting: boolean
  readonly pop: Spring.Spring
  tailHead: number
  tailCount: number
}

export type StarOrbs = {
  /** Orbs alive (swirling and waiting). Read only. */
  count: number
  // Private state.
  /** Every orb, made once at capacity (the first `count` are alive). */
  readonly orbs: readonly Orb[]
  /** Each orb's comet tail: `Tuning.tail` samples per orb, a ring buffer per orb. */
  readonly tailX: Float64Array
  readonly tailY: Float64Array
  readonly rng: Rng.Rng
  time: number
  tailClock: number
  swirl: number
  scale: number
  spin: number
  /** The escort point (Swift `escortCentre: Vec2?`): valid while `hasEscort`. */
  hasEscort: boolean
  escortX: number
  escortY: number
  escortRadius: number
  escortSpin: number
  popped: number
}

/** Per-frame colours (read at once by the renderer). */
const tint = Color.rgb(0, 0, 0)
const core = Color.rgb(0, 0, 0)

function makeOrb(): Orb {
  return {
    position: { x: 0, y: 0 }, previous: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, home: { x: 0, y: 0 },
    hue: 0, phase: 0, omega: 1, reach: 1, flat: 0.5, tilt: 0, speed: 1, age: 0, depth: 0, waiting: true,
    pop: Spring.create(160, 9), tailHead: 0, tailCount: 0,
  }
}

export function create(): StarOrbs {
  const orbs: Orb[] = []
  for (let i = 0; i < Tuning.capacity; i++) orbs.push(makeOrb())
  return {
    count: 0, orbs,
    tailX: new Float64Array(Tuning.capacity * Tuning.tail), tailY: new Float64Array(Tuning.capacity * Tuning.tail),
    rng: Rng.create(4242), time: 0, tailClock: 0, swirl: 0, scale: 1, spin: 1,
    hasEscort: false, escortX: 0, escortY: 0, escortRadius: Tuning.radius, escortSpin: 1, popped: 0,
  }
}

/** True while an orb waits under its word to be rounded up. */
export function waiting(orbs: StarOrbs): boolean {
  for (let i = 0; i < orbs.count; i++) if (orbs.orbs[i].waiting) return true
  return false
}

/** Orbs in the swirl (not waiting). */
export function swirling(orbs: StarOrbs): number {
  let n = 0
  for (let i = 0; i < orbs.count; i++) if (!orbs.orbs[i].waiting) n += 1
  return n
}

/** Position of orb `i` between the last two steps (tests, effects that follow an orb), into `out`.
 *  (Swift's `alpha` default 1 sits before `out`, so it is spelt out.) Frame path. */
export function position(orbs: StarOrbs, i: number, alpha: number, out: Vec2): Vec2 {
  const o = orbs.orbs[i]
  out.x = o.previous.x + (o.position.x - o.previous.x) * alpha
  out.y = o.previous.y + (o.position.y - o.previous.y) * alpha
  return out
}

/** A new orb pops out at (x, y) and floats to wait at (homeX, homeY). Any orb still waiting is
 *  rounded up first. */
export function pop(orbs: StarOrbs, x: number, y: number, homeX: number, homeY: number): void {
  if (waiting(orbs)) roundUp(orbs)
  if (!(orbs.count < Tuning.capacity)) return
  const rng = orbs.rng
  const o = orbs.orbs[orbs.count]
  // Swift makes a fresh `Orb()`: every field is set here.
  o.position.x = x
  o.position.y = y
  o.previous.x = x
  o.previous.y = y
  o.velocity.x = 0
  o.velocity.y = -Tuning.popSpeed
  o.home.x = homeX
  o.home.y = homeY
  o.hue = fract(0.83 + orbs.popped * 0.618034)
  o.phase = Rng.next(rng) * TAU
  o.omega = Rng.range(rng, 1.3, 2.3) * (Rng.next(rng) < 0.25 ? -1 : 1)
  o.reach = Rng.range(rng, 0.55, 1.35)
  o.flat = Rng.range(rng, 0.3, 0.75)
  o.tilt = Rng.spread(rng, 0.7)
  o.speed = Rng.range(rng, 0.75, 1.3)
  o.age = 0
  o.depth = 0
  o.waiting = true
  o.pop.value = 0
  o.pop.velocity = 0
  o.pop.target = 0
  Spring.kick(o.pop, 9)
  o.tailHead = 0
  for (let k = 0; k < Tuning.tail; k++) {
    orbs.tailX[orbs.count * Tuning.tail + k] = x
    orbs.tailY[orbs.count * Tuning.tail + k] = y
  }
  o.tailCount = 1
  orbs.count += 1
  orbs.popped += 1
}

/** The waiting orb takes its place in the swirl. */
export function roundUp(orbs: StarOrbs): void {
  for (let i = 0; i < orbs.count; i++) {
    const o = orbs.orbs[i]
    if (!o.waiting) continue
    o.waiting = false
    Spring.kick(o.pop, 5)
  }
}

/** Throws every orb outward from (x, y) at 0.6–1 × `speed` (± 0.5 rad). */
export function fling(orbs: StarOrbs, x: number, y: number, speed: number): void {
  const rng = orbs.rng
  for (let i = 0; i < orbs.count; i++) {
    const o = orbs.orbs[i]
    const a = Math.atan2(o.position.y - y, o.position.x - x) + Rng.spread(rng, 0.5)
    const s = Rng.range(rng, 0.6, 1) * speed
    o.velocity.x += Math.cos(a) * s
    o.velocity.y += Math.sin(a) * s
  }
}

/** The swirl follows (centerX, centerY) instead of Twinkle, easing to `radius` and `spin` (the
 *  ceremony). Swift's `escort(center: Vec2, …)`, the Vec2 spelt out. Called every step. */
export function escort(orbs: StarOrbs, centerX: number, centerY: number, radius: number, spin: number): void {
  orbs.hasEscort = true
  orbs.escortX = centerX
  orbs.escortY = centerY
  orbs.escortRadius = radius
  orbs.escortSpin = spin
}

/** Back to swirling round Twinkle. */
export function clearEscort(orbs: StarOrbs): void {
  orbs.hasEscort = false
}

/** Forgets every orb. */
export function clear(orbs: StarOrbs): void {
  orbs.count = 0
  orbs.popped = 0
}

/** One step; (centerX, centerY) is Twinkle. */
export function update(orbs: StarOrbs, dt: number, centerX: number, centerY: number): void {
  // A timer (PORTING §5): through the twinkle it shows and hides each orb's sparkle (tw > 0.94).
  orbs.time = f32Add(orbs.time, dt)
  const cx = orbs.hasEscort ? orbs.escortX : centerX
  const cy = orbs.hasEscort ? orbs.escortY : centerY
  const ease = Math.min(1, 2.5 * dt)
  orbs.scale += ((orbs.hasEscort ? orbs.escortRadius / Tuning.radius : 1) - orbs.scale) * ease
  orbs.spin += ((orbs.hasEscort ? orbs.escortSpin : 1) - orbs.spin) * ease
  orbs.swirl += orbs.spin * dt
  // The tail's sampling clock is a timer too.
  orbs.tailClock = f32Add(orbs.tailClock, dt)
  const sample = orbs.tailClock >= f32(Tuning.tailEvery)
  if (sample) orbs.tailClock = f32Sub(orbs.tailClock, Tuning.tailEvery)
  for (let i = 0; i < orbs.count; i++) stepOrb(orbs, i, dt, cx, cy, sample)
}

/** One orb's step: toward its spot in the swirl (or under its word), the tail sampled. */
function stepOrb(orbs: StarOrbs, i: number, dt: number, cx: number, cy: number, sample: boolean): void {
  const t = orbs.time
  const o = orbs.orbs[i]
  o.age += dt
  Spring.update(o.pop, dt)
  o.previous.x = o.position.x
  o.previous.y = o.position.y
  let tx: number
  let ty: number
  let omega: number
  let zeta: number
  let ex = 0
  let ey = 0
  if (o.waiting) {
    tx = o.home.x
    ty = o.home.y + Tuning.waitBob * Math.sin(3 * t + o.phase)
    omega = Tuning.waitStiffness
    zeta = Tuning.waitDamping
    o.depth = 1
  } else {
    const a = o.phase + orbs.swirl * o.omega
    const r = Tuning.radius * orbs.scale * o.reach * (1 + 0.3 * Math.sin(0.6 * t * o.speed + 3 * o.phase))
    const lx = Math.cos(a) * r
    const ly = Math.sin(a) * r * o.flat
    const ct = Math.cos(o.tilt)
    const st = Math.sin(o.tilt)
    tx = cx + (lx * ct - ly * st)
    ty = cy + (lx * st + ly * ct)
    ty += 18 * orbs.scale * Math.sin(0.9 * t * o.speed + 2 * o.phase)
    omega = Tuning.stiffness * o.speed
    zeta = Tuning.damping
    ex = Tuning.wander * Math.sin(1.7 * t * o.speed + 5 * o.phase)
    ey = Tuning.wander * Math.cos(1.3 * t * o.speed + 7 * o.phase)
    o.depth = Math.sin(a)
  }
  const ax = omega * omega * (tx - o.position.x) - 2 * zeta * omega * o.velocity.x + ex
  const ay = omega * omega * (ty - o.position.y) - 2 * zeta * omega * o.velocity.y + ey
  o.velocity.x += ax * dt
  o.velocity.y += ay * dt
  o.position.x += o.velocity.x * dt
  o.position.y += o.velocity.y * dt
  if (!sample) return
  o.tailHead = (o.tailHead + 1) % Tuning.tail
  orbs.tailX[i * Tuning.tail + o.tailHead] = o.position.x
  orbs.tailY[i * Tuning.tail + o.tailHead] = o.position.y
  o.tailCount = Math.min(o.tailCount + 1, Tuning.tail)
}

/** Draws one half of the swirl: `'back'` = the far half of the loop, `'front'` = the near half and
 *  any waiting orb. */
export function draw(orbs: StarOrbs, r: Quads.Quads, alpha: number, layer: Layer): void {
  for (let i = 0; i < orbs.count; i++) {
    const o = orbs.orbs[i]
    const front = o.waiting || o.depth >= 0
    if (front !== (layer === 'front')) continue
    drawOrb(orbs, r, i, alpha)
  }
}

function drawOrb(orbs: StarOrbs, r: Quads.Quads, i: number, alpha: number): void {
  const t = orbs.time
  const o = orbs.orbs[i]
  const grow = sat(o.age / 0.3) * (1 + 0.05 * o.pop.value)
  const near = o.waiting ? 1.6 : 0.82 + 0.26 * o.depth
  const tw = 0.5 + 0.5 * Math.sin(t * (2.5 + 2 * o.speed) + 4 * o.phase)
  Color.hslInto(tint, o.hue + 0.03 * t, 0.95, 0.62)
  const px = o.previous.x + (o.position.x - o.previous.x) * alpha
  const py = o.previous.y + (o.position.y - o.previous.y) * alpha
  // The comet tail, oldest samples faintest.
  const samples = Math.min(o.tailCount, Tuning.tail)
  for (let k = 1; k < samples; k++) {
    const idx = (o.tailHead - k + Tuning.tail) % Tuning.tail
    const f = 1 - k / Tuning.tail
    const s = Tuning.body * near * (0.4 + 0.6 * f) * grow
    Quads.shape(r, Shape.disc, orbs.tailX[i * Tuning.tail + idx], orbs.tailY[i * Tuning.tail + idx], s, s, tint,
      0.6 * f * f, Blend.alpha, 0.3)
  }
  const hs = Tuning.halo * near * grow * (0.85 + 0.3 * tw)
  Quads.shape(r, Shape.glow, px, py, hs, hs, tint, 0.42 + 0.18 * tw, Blend.alpha, 0.2)
  const bs = Tuning.body * near * grow * (o.waiting ? 1.6 : 1)
  Quads.shape(r, Shape.disc, px, py, bs, bs, tint, 0.95, Blend.alpha, 0.4)
  const cs = Tuning.core * near * grow * (0.85 + 0.3 * tw)
  Color.hslInto(core, o.hue, 1, 0.9)
  Quads.shape(r, Shape.orb, px, py, cs, cs, core, 1, Blend.additive)
  if (o.waiting) {
    const ss = 120 + 20 * tw
    Quads.shape(r, Shape.sparkle, px, py, ss, ss, Color.WHITE, 0.85, Blend.additive, 0, 1.5 * t + o.phase)
    return
  }
  if (!(tw > 0.94)) return
  const ss = (70 * near * (tw - 0.94)) / 0.06
  Quads.shape(r, Shape.sparkle, px, py, ss, ss, Color.WHITE, 0.9, Blend.additive)
}
