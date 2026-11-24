// Port of FairyWings/Engine/FX/ParticlePool.swift
import type { ClosedRange } from '../core/closedRange'
import { closed } from '../core/closedRange'
import { f32, f32Add, lerp, TAU, type Vec2 } from '../core/math'
import * as Rng from '../core/rng'
import * as Color from '../render/color'
import * as Quads from '../render/quads'
import { Blend, Shape } from '../render/shape'

/**
 * A spray recipe (spec 10.1): how many particles, where they fly, how they look and fade. Recipes
 * are plain values; build them once with `makeSpray` (module-level constants) and spray them as
 * often as you like.
 *
 * Ranges are uniform [min, max] (`closed(a, b)`, Swift's `a...b`; a single value is `closed(x, x)`).
 * Directions are radians: 0 right, π/2 down, −π/2 up, π left.
 */
export type Spray = {
  /** Particles per spray (× the spray's scale, rounded). */
  count: number
  /** Launch shape and its parameter. */
  shape: Shape
  param: number
  /** Launch direction and ± spread (π = any direction). */
  direction: number
  spread: number
  /** Spread evenly round a circle (angle = i/n × 2π ± spread) instead. */
  even: boolean
  /** Every other particle mirrors its angle (two-sided bursts). */
  mirror: boolean
  /** Launch speed, units/s (× scale). */
  speed: ClosedRange
  /** Added to the launch vy, units/s (negative = up). */
  rise: number
  /** Start position jitter: ± across (x), ± up/down (y), world units. */
  jitter: Vec2
  /** Lifetime, seconds. */
  life: ClosedRange
  /** Size at birth and at death, world units. */
  size: ClosedRange
  end: ClosedRange
  /** Fraction of velocity lost per second. */
  drag: number
  /** Units/s², + is down. */
  gravity: number
  /** Spin is U(±spin) rad/s; initial rotation U(±tilt) rad. */
  spin: number
  tilt: number
  /** Streaks: width grows by |v| × stretch (seconds of travel) and the quad turns along the velocity. */
  stretch: number
  /** Fade in over this many seconds; fade out over this fraction of the life. */
  fadeIn: number
  fadeOut: number
  /** Colours picked at random. */
  colors: Color.Color[]
  /** With probability `shineChance` a particle is a highlight instead: colour from `shine`, additive. */
  shine: Color.Color[]
  shineChance: number
  /** Blend of the ordinary (non-shine) particles. */
  blend: Blend
}

/** One particle's launch values for `emit` (everything a spray would pick). */
export type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  size0: number
  size1: number
  fadeIn: number
  fadeOut: number
  gravity: number
  drag: number
  rotation: number
  spin: number
  stretch: number
  shape: Shape
  param: number
  /** Read when emitted (its components are copied), never kept. */
  color: Color.Color
  blend: Blend
}

/**
 * A fixed-capacity particle pool (spec 10.1): structure-of-arrays storage allocated once, dead
 * particles removed by swapping in the last one, nothing allocated after `create`.
 *
 * The game makes one pool per space: world effects (4 000), the sentence sign (1 600, screen
 * space), the wand stream (900, screen space). Positions are in whatever space you draw it in.
 */
export type ParticlePool = {
  /** The most particles alive at once. */
  readonly capacity: number
  /** Particles alive now. Read only. */
  count: number
  /** The pool's own random numbers (seed 1234 by default, as in the old game). */
  rng: Rng.Rng
  // Structure of arrays, all `capacity` long. Private.
  readonly x: Float64Array
  readonly y: Float64Array
  readonly vx: Float64Array
  readonly vy: Float64Array
  /**
   * The age (a timer, PORTING §5) and the life it is compared with, Swift `Float`s: 32-bit storage
   * holds exactly the values iOS has (and measured faster here than doubles rounded by hand).
   */
  readonly age: Float32Array
  readonly life: Float32Array
  readonly size0: Float64Array
  readonly size1: Float64Array
  readonly fadeIn: Float64Array
  readonly fadeOut: Float64Array
  readonly gravity: Float64Array
  readonly drag: Float64Array
  readonly rotation: Float64Array
  readonly spin: Float64Array
  readonly stretch: Float64Array
  readonly param: Float64Array
  readonly shape: Uint8Array
  /** The colour, copied component by component (Swift stores a copy of the struct). */
  readonly red: Float64Array
  readonly green: Float64Array
  readonly blue: Float64Array
  readonly alpha: Float64Array
  readonly blend: Uint8Array
}

/** Swift's `Spray()` with the given fields changed; arrays and the jitter are copied. Load time only. */
export function makeSpray(fields: Partial<Spray> = {}): Spray {
  const jitter = fields.jitter ?? { x: 0, y: 0 }
  return {
    count: fields.count ?? 10,
    shape: fields.shape ?? Shape.sparkle,
    param: fields.param ?? 0,
    direction: fields.direction ?? 0,
    spread: fields.spread ?? Math.PI,
    even: fields.even ?? false,
    mirror: fields.mirror ?? false,
    speed: fields.speed ?? closed(100, 200),
    rise: fields.rise ?? 0,
    jitter: { x: jitter.x, y: jitter.y },
    life: fields.life ?? closed(0.5, 1),
    size: fields.size ?? closed(30, 40),
    end: fields.end ?? closed(10, 10),
    drag: fields.drag ?? 0,
    gravity: fields.gravity ?? 0,
    spin: fields.spin ?? 0,
    tilt: fields.tilt ?? 0,
    stretch: fields.stretch ?? 0,
    fadeIn: fields.fadeIn ?? 0.04,
    fadeOut: fields.fadeOut ?? 0.4,
    colors: (fields.colors ?? [Color.WHITE]).slice(),
    shine: (fields.shine ?? []).slice(),
    shineChance: fields.shineChance ?? 0,
    blend: fields.blend ?? Blend.alpha,
  }
}

/** Swift's `Particle(x:y:)`: every other field at its default. Load time; reuse one with `resetParticle`. */
export function makeParticle(x: number, y: number): Particle {
  return resetParticle(
    {
      x: 0, y: 0, vx: 0, vy: 0, life: 0, size0: 0, size1: 0, fadeIn: 0, fadeOut: 0, gravity: 0, drag: 0,
      rotation: 0, spin: 0, stretch: 0, shape: Shape.sparkle, param: 0, color: Color.WHITE, blend: Blend.alpha,
    },
    x,
    y,
  )
}

/** Puts a scratch particle back to `Particle(x:y:)` (frame path: reuse one module-level record). */
export function resetParticle(p: Particle, x: number, y: number): Particle {
  p.x = x
  p.y = y
  p.vx = 0
  p.vy = 0
  p.life = 1
  p.size0 = 20
  p.size1 = 5
  p.fadeIn = 0.04
  p.fadeOut = 0.4
  p.gravity = 0
  p.drag = 0
  p.rotation = 0
  p.spin = 0
  p.stretch = 0
  p.shape = Shape.sparkle
  p.param = 0
  p.color = Color.WHITE
  p.blend = Blend.alpha
  return p
}

export function create(capacity: number, seed = 1234): ParticlePool {
  const floats = (): Float64Array => new Float64Array(capacity)
  return {
    capacity, count: 0, rng: Rng.create(seed),
    x: floats(), y: floats(), vx: floats(), vy: floats(), age: new Float32Array(capacity), life: new Float32Array(capacity),
    size0: floats(), size1: floats(), fadeIn: floats(), fadeOut: floats(), gravity: floats(),
    drag: floats(), rotation: floats(), spin: floats(), stretch: floats(), param: floats(),
    shape: new Uint8Array(capacity).fill(Shape.sparkle),
    red: floats().fill(1), green: floats().fill(1), blue: floats().fill(1), alpha: floats().fill(1),
    blend: new Uint8Array(capacity).fill(Blend.alpha),
  }
}

/** Removes every particle. */
export function clear(pool: ParticlePool): void {
  pool.count = 0
}

/** Adds one particle. Dropped silently if the pool is full. */
export function emit(pool: ParticlePool, p: Particle): void {
  if (!(pool.count < pool.capacity)) return
  const i = pool.count
  pool.count += 1
  pool.x[i] = p.x
  pool.y[i] = p.y
  pool.vx[i] = p.vx
  pool.vy[i] = p.vy
  pool.age[i] = 0
  // A particle's age is a timer (PORTING §5) and its life the limit it is compared with: both in
  // 32 bits, as Swift's `Float`s, so it dies on the same step as on iOS.
  pool.life[i] = Math.max(f32(p.life), f32(0.0001))
  pool.size0[i] = p.size0
  pool.size1[i] = p.size1
  pool.fadeIn[i] = p.fadeIn
  pool.fadeOut[i] = Math.max(p.fadeOut, 0.001)
  pool.gravity[i] = p.gravity
  pool.drag[i] = p.drag
  pool.rotation[i] = p.rotation
  pool.spin[i] = p.spin
  pool.stretch[i] = p.stretch
  pool.param[i] = p.param
  pool.shape[i] = p.shape
  pool.red[i] = p.color.r
  pool.green[i] = p.color.g
  pool.blue[i] = p.color.b
  pool.alpha[i] = p.color.a
  pool.blend[i] = p.blend
}

/** The particle `spray` fills and emits (every field is set each time). */
const sprayed = makeParticle(0, 0)
/** The particle `ring` and `glow` reset and emit. */
const single = makeParticle(0, 0)

/**
 * Launches `recipe` from (x, y). `scale` multiplies both count and speed; `facing` −1 mirrors the
 * angles (π − angle); `colors` overrides the recipe's palette (pass a stored array).
 */
export function spray(
  pool: ParticlePool, px: number, py: number, recipe: Spray, scale = 1, facing = 1, colors: Color.Color[] | null = null,
): void {
  const n = sprayCount(recipe.count, scale)
  if (!(n > 0)) return
  const palette = colors ?? recipe.colors
  const rng = pool.rng
  for (let i = 0; i < n; i++) {
    let angle = recipe.even
      ? (i / n) * TAU + Rng.spread(rng, recipe.spread)
      : recipe.direction + Rng.spread(rng, recipe.spread)
    let mirrored = facing < 0
    if (recipe.mirror && i % 2 === 1) mirrored = !mirrored
    if (mirrored) angle = Math.PI - angle
    const speed = Rng.range(rng, recipe.speed.lowerBound, recipe.speed.upperBound) * scale
    const p = sprayed
    // Swift evaluates `Particle(x:y:)`'s arguments left to right: the x jitter is drawn first.
    p.x = px + Rng.spread(rng, recipe.jitter.x)
    p.y = py + Rng.spread(rng, recipe.jitter.y)
    p.vx = Math.cos(angle) * speed
    p.vy = Math.sin(angle) * speed + recipe.rise
    p.life = rangeFloat(rng, recipe.life.lowerBound, recipe.life.upperBound)
    p.size0 = Rng.range(rng, recipe.size.lowerBound, recipe.size.upperBound)
    p.size1 = Rng.range(rng, recipe.end.lowerBound, recipe.end.upperBound)
    p.fadeIn = recipe.fadeIn
    p.fadeOut = recipe.fadeOut
    p.drag = recipe.drag
    p.gravity = recipe.gravity
    p.stretch = recipe.stretch
    p.spin = Rng.spread(rng, recipe.spin)
    p.rotation = Rng.spread(rng, recipe.tilt)
    p.shape = recipe.shape
    p.param = recipe.param
    pickColor(p, rng, recipe, palette)
    emit(pool, p)
  }
}

/**
 * round(count × scale), half away from zero (Swift's `rounded()`), with the product rounded to
 * 32 bits as Swift's `Float` does: 15 × 2.1 is 31.5 in doubles (32 particles) but 31.499998 in
 * Float (31), and 25 × 0.58 is 14.499999999999998 in doubles (14) but 14.5 in Float (15).
 */
function sprayCount(count: number, scale: number): number {
  const product = Math.fround(Math.fround(count) * Math.fround(scale))
  return product < 0 ? -Math.round(-product) : Math.round(product)
}

function pickColor(p: Particle, rng: Rng.Rng, recipe: Spray, palette: Color.Color[]): void {
  if (recipe.shineChance > 0 && recipe.shine.length > 0 && Rng.next(rng) < recipe.shineChance) {
    p.color = recipe.shine[Rng.int(rng, recipe.shine.length)]
    p.blend = Blend.additive
    return
  }
  p.color = palette.length === 0 ? Color.WHITE : palette[Rng.int(rng, palette.length)]
  p.blend = recipe.blend
}

/**
 * Swift's `rng.range(a, b)` = `a + (b − a) × next()` with every operation rounded to 32 bits: the
 * life must be the very `Float` iOS draws, or a particle on a step boundary dies a step apart.
 * Uses one random number, like `Rng.range`.
 */
function rangeFloat(rng: Rng.Rng, a: number, b: number): number {
  const lo = f32(a)
  return f32(lo + f32(f32(f32(b) - lo) * Rng.next(rng)))
}

/** One Ring particle growing from `size0` to `size1` over `life` (default fades). */
export function ring(
  pool: ParticlePool, x: number, y: number, size0: number, size1: number, life: number, color: Color.Color,
  thickness = 0.1, blend: Blend = Blend.alpha,
): void {
  const p = resetParticle(single, x, y)
  p.life = life
  p.size0 = size0
  p.size1 = size1
  p.shape = Shape.ring
  p.param = thickness
  p.color = color
  p.blend = blend
  emit(pool, p)
}

/** One Glow particle growing (or shrinking) from `size0` to `size1` over `life`. */
export function glow(
  pool: ParticlePool, x: number, y: number, size0: number, size1: number, life: number, color: Color.Color,
  param = 0.5, blend: Blend = Blend.additive,
): void {
  const p = resetParticle(single, x, y)
  p.life = life
  p.size0 = size0
  p.size1 = size1
  p.shape = Shape.glow
  p.param = param
  p.color = color
  p.blend = blend
  emit(pool, p)
}

/**
 * One step: age, drag, gravity, move, spin; dead ones are swap-removed. The age counts in 32 bits
 * (`f32Add`, PORTING §5); everything else is doubles.
 */
export function update(pool: ParticlePool, dt: number): void {
  const { x, y, vx, vy, age, life, gravity, drag, rotation, spin } = pool
  let i = 0
  while (i < pool.count) {
    age[i] = f32Add(age[i], dt)
    if (age[i] >= life[i]) {
      pool.count -= 1
      if (i !== pool.count) move(pool, pool.count, i)
      continue
    }
    const keep = Math.max(0, 1 - drag[i] * dt)
    vx[i] *= keep
    vy[i] = vy[i] * keep + gravity[i] * dt
    x[i] += vx[i] * dt
    y[i] += vy[i] * dt
    rotation[i] += spin[i] * dt
    i += 1
  }
}

/**
 * Draws every particle into the renderer's current view: all alpha-blended ones first, then all
 * additive ones (glows on top), as spec 10.1 says.
 */
export function draw(pool: ParticlePool, r: Quads.Quads): void {
  drawPass(pool, r, Blend.alpha)
  drawPass(pool, r, Blend.additive)
}

/** The colour handed to each quad (read at once by the renderer, so one scratch serves them all). */
const tint: Color.Color = { r: 1, g: 1, b: 1, a: 1 }

function drawPass(pool: ParticlePool, r: Quads.Quads, pass: Blend): void {
  const { x, y, vx, vy, age, life, size0, size1, fadeIn, fadeOut, rotation, stretch, param, shape, blend } = pool
  const count = pool.count
  for (let i = 0; i < count; i++) {
    if (blend[i] !== pass) continue
    const t = age[i] / life[i]
    const fade = Math.min(1, age[i] / Math.max(fadeIn[i], 0.0001), (1 - t) / fadeOut[i])
    const s = lerp(size0[i], size1[i], t)
    let w = s
    let rot = rotation[i]
    if (stretch[i] > 0) {
      const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i])
      w = s + speed * stretch[i]
      rot = Math.atan2(vy[i], vx[i])
    }
    Color.set(tint, pool.red[i], pool.green[i], pool.blue[i], pool.alpha[i])
    Quads.shape(r, shape[i] as Shape, x[i], y[i], w, s, tint, Math.max(fade, 0), pass, param[i], rot)
  }
}

function move(pool: ParticlePool, j: number, i: number): void {
  pool.x[i] = pool.x[j]
  pool.y[i] = pool.y[j]
  pool.vx[i] = pool.vx[j]
  pool.vy[i] = pool.vy[j]
  pool.age[i] = pool.age[j]
  pool.life[i] = pool.life[j]
  pool.size0[i] = pool.size0[j]
  pool.size1[i] = pool.size1[j]
  pool.fadeIn[i] = pool.fadeIn[j]
  pool.fadeOut[i] = pool.fadeOut[j]
  pool.gravity[i] = pool.gravity[j]
  pool.drag[i] = pool.drag[j]
  pool.rotation[i] = pool.rotation[j]
  pool.spin[i] = pool.spin[j]
  pool.stretch[i] = pool.stretch[j]
  pool.param[i] = pool.param[j]
  pool.shape[i] = pool.shape[j]
  pool.red[i] = pool.red[j]
  pool.green[i] = pool.green[j]
  pool.blue[i] = pool.blue[j]
  pool.alpha[i] = pool.alpha[j]
  pool.blend[i] = pool.blend[j]
}
