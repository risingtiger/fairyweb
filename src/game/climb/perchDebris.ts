// Port of FairyWings/Game/Climb/PerchPainter.swift (PerchDebris)
import { approach, f32, f32Add, TAU } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as DebrisPiece from './debrisPiece'
import * as Perch from './perch'

/** Tunables. */
export const Tuning = {
  /** Pieces alive at once. */
  capacity: 160,
  /** How many bits each break throws, by kind. */
  seeds: 22,
  petals: 14,
  leafBits: 9,
  barkChips: 9,
  regrowSparkles: 14,
  /** Gravity on falling bits, units/s²; petals and leaf bits fall at most this fast, units/s. */
  gravity: 1500,
  flutterFall: 170,
  /** Seeds rise this fast at most, units/s, and slow down by this share per second. */
  seedRise: 70,
  drag: 0.8,
} as const

/**
 * A small fixed pool of loose bits from breaking perches (seeds, petals, leaf bits, bark chips) and
 * regrow sparkles. Made once; nothing allocates afterwards. When it's full the oldest bit makes way.
 */
export type PerchDebris = {
  /** `Tuning.capacity` pieces, made once and reused in place (read `alive` before drawing one). */
  readonly pieces: readonly DebrisPiece.DebrisPiece[]
  // Private state (this module only).
  /** `pieces`, writable. */
  readonly pool: DebrisPiece.DebrisPiece[]
  next: number
  readonly rng: Rng.Rng
}

/** The leaf bits a snapped branch drops beside its bark chips. */
const BRANCH_LEAF = Color.rgb(96, 176, 70)
/** The regrow sparkles' tint. */
const SPARKLE = Color.rgb(255, 246, 200)

/** The pool, every piece dead. Load time. */
export function create(): PerchDebris {
  const pool: DebrisPiece.DebrisPiece[] = []
  for (let i = 0; i < Tuning.capacity; i++) pool.push(DebrisPiece.create())
  return { pieces: pool, pool, next: 0, rng: Rng.create(31_337) }
}

/** How many bits are alive now. */
export function liveCount(debris: PerchDebris): number {
  let n = 0
  for (const p of debris.pool) if (p.alive) n += 1
  return n
}

/** Forgets every bit. */
export function clear(debris: PerchDebris): void {
  for (const p of debris.pool) p.alive = false
}

/**
 * The bits a perch throws when it breaks (by its kind, tinted by its colour; `accent` tints a
 * branch's bark chips). Frame path (the course calls it from its step).
 */
export function burst(debris: PerchDebris, perch: Perch.Perch, color: Color.Color, accent: Color.Color): void {
  const rng = debris.rng
  const x = perch.brokeX
  const y = perch.brokeY
  const w = perch.look.kind === 'branch' ? Perch.walkWidth(perch) : perch.metrics.bodyWidth
  switch (perch.look.kind) {
    case 'puff': {
      const cy = y + perch.metrics.bodyHeight * 0.32
      for (let i = 0; i < Tuning.seeds; i++) {
        const a = Rng.range(rng, 0, TAU)
        const r = Rng.range(rng, 0.2, 1) * perch.metrics.bodyWidth * 0.5
        const sx = x + Math.cos(a) * r
        const sy = cy + Math.sin(a) * r * 0.8
        const vx = Math.cos(a) * Rng.range(rng, 40, 160)
        const vy = Math.sin(a) * Rng.range(rng, 40, 120) - Rng.range(rng, 10, Tuning.seedRise)
        const size = Rng.range(rng, 46, 70)
        spawn(debris, DebrisPiece.Kind.seed, sx, sy, vx, vy, size, Rng.range(rng, 2.2, 3.2), color)
      }
      return
    }
    case 'flower':
      for (let i = 0; i < Tuning.petals; i++) {
        const a = Rng.range(rng, 0, TAU)
        const vx = Math.cos(a) * Rng.range(rng, 60, 200)
        const vy = Rng.range(rng, -220, -60)
        const size = Rng.range(rng, 54, 80)
        spawn(debris, DebrisPiece.Kind.petal, x + Math.cos(a) * w * 0.38, y + 50 + Math.sin(a) * 40, vx, vy, size,
          Rng.range(rng, 1.4, 2.0), color)
      }
      return
    case 'leaf':
      for (let i = 0; i < Tuning.leafBits; i++) {
        const sx = x + Rng.spread(rng, 30)
        const sy = y + Rng.range(rng, 20, 80)
        const vx = Rng.spread(rng, 220)
        const vy = Rng.range(rng, -260, -80)
        const size = Rng.range(rng, 30, 52)
        spawn(debris, DebrisPiece.Kind.leafBit, sx, sy, vx, vy, size, Rng.range(rng, 1.2, 1.8), color)
      }
      return
    case 'branch':
      burstBranch(debris, perch, y, accent)
      return
  }
}

/** A snapped branch: bark chips and a few leaf bits from where it broke. */
function burstBranch(debris: PerchDebris, perch: Perch.Perch, y: number, accent: Color.Color): void {
  const rng = debris.rng
  const snap = (Perch.rootX(perch) + Perch.tipX(perch)) / 2
  for (let i = 0; i < Tuning.barkChips; i++) {
    const sx = snap + Rng.spread(rng, 30)
    const sy = y + Rng.range(rng, 10, 60)
    const vx = Rng.spread(rng, 240)
    const vy = Rng.range(rng, -420, -120)
    const size = Rng.range(rng, 22, 40)
    spawn(debris, DebrisPiece.Kind.barkChip, sx, sy, vx, vy, size, Rng.range(rng, 1.0, 1.5), accent)
  }
  for (let i = 0; i < 4; i++) {
    const sx = snap + Rng.spread(rng, 60)
    const sy = y + Rng.range(rng, 40, 100)
    const vx = Rng.spread(rng, 160)
    const vy = Rng.range(rng, -200, -60)
    const size = Rng.range(rng, 30, 46)
    spawn(debris, DebrisPiece.Kind.leafBit, sx, sy, vx, vy, size, Rng.range(rng, 1.2, 1.8), BRANCH_LEAF)
  }
}

/** A ring of twinkles round a point (a trap growing back sturdy). Frame path. */
export function sparkle(debris: PerchDebris, x: number, y: number, width: number): void {
  const rng = debris.rng
  for (let i = 0; i < Tuning.regrowSparkles; i++) {
    const a = TAU * i / Tuning.regrowSparkles + Rng.spread(rng, 0.2)
    const vy = -Rng.range(rng, 40, 120)
    const size = Rng.range(rng, 40, 70)
    spawn(debris, DebrisPiece.Kind.sparkle, x + Math.cos(a) * width * 0.5, y + Math.sin(a) * 70, Math.cos(a) * 60, vy, size,
      Rng.range(rng, 0.6, 1.0), SPARKLE)
  }
}

/** One step: the bits flutter, float and fall. Frame path. */
export function update(debris: PerchDebris, dt: number): void {
  for (const p of debris.pool) {
    if (!p.alive) continue
    p.prevX = p.x
    p.prevY = p.y
    p.age = f32Add(p.age, dt)
    if (p.age >= p.life) {
      p.alive = false
      continue
    }
    move(p, dt)
  }
}

function move(p: DebrisPiece.DebrisPiece, dt: number): void {
  switch (p.kind) {
    case DebrisPiece.Kind.seed:
      p.vx -= p.vx * Tuning.drag * dt
      p.vy = approach(p.vy, -Tuning.seedRise * 0.5, 60 * dt)
      p.x += (p.vx + Math.sin(2.2 * p.age + p.phase) * 30) * dt
      p.y += p.vy * dt
      return
    case DebrisPiece.Kind.petal:
    case DebrisPiece.Kind.leafBit:
      p.vx -= p.vx * Tuning.drag * dt
      p.vy = Math.min(Tuning.flutterFall, p.vy + Tuning.gravity * 0.5 * dt)
      p.x += (p.vx + Math.sin(4 * p.age + p.phase) * 90) * dt
      p.y += p.vy * dt
      p.rotation = 0.7 * Math.sin(3.5 * p.age + p.phase)
      return
    case DebrisPiece.Kind.barkChip:
      p.vy += Tuning.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rotation += p.spin * dt
      return
    case DebrisPiece.Kind.sparkle:
      p.vy *= 1 - 2 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rotation += 3 * dt
      return
  }
}

/** A new bit in the first free slot from `next` (the oldest one when none is free). */
function spawn(
  debris: PerchDebris, kind: DebrisPiece.Kind, x: number, y: number, vx: number, vy: number, size: number, life: number,
  color: Readonly<Color.Color>,
): void {
  const pieces = debris.pool
  let slot = -1
  for (let k = 0; k < pieces.length; k++) {
    const i = (debris.next + k) % pieces.length
    if (!pieces[i].alive) {
      slot = i
      break
    }
  }
  if (slot < 0) slot = debris.next
  debris.next = (slot + 1) % pieces.length
  const p = pieces[slot]
  p.kind = kind
  p.alive = true
  p.x = x
  p.y = y
  p.prevX = x
  p.prevY = y
  p.vx = vx
  p.vy = vy
  p.rotation = Rng.range(debris.rng, 0, TAU)
  p.spin = Rng.spread(debris.rng, 9)
  p.size = size
  p.age = 0
  p.life = f32(life)
  p.phase = Rng.range(debris.rng, 0, TAU)
  Color.copy(color, p.color)
}
