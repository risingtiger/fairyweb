// Port of FairyWings/Game/FX/WandStream.swift

// The magic flowing from her wand tip to the lit letter (spec 10.6), in **screen space**: a soft
// violet ribbon of puffs along a curve that bows upward, three strands of little lights winding
// along it, glints shed as it flows, a splash when it lands and a shower of sparkles when it lets
// go.
//
// Each step: `update(ws, dt, tipX, tipY, target)` with the wand tip (world tip minus the camera
// centre) and the read-along's target (null when nothing is lit). Draw it between the sign's
// backdrop and its letters.

import { f32, f32Add, fract, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import { spawnCount } from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as SentenceSign from '../reading/sentenceSign'

/** Tunables (spec 10.6). */
export const Tuning = {
  /** Seconds the stream takes to reach the letter. */
  reachTime: 0.3,
  /** Lights flowing along it, and their speed in line lengths per second. */
  lights: 48,
  flow: 1.1,
  /** Strands, turns along the line, how far out they wind (units) and how fast (rad/s). */
  strands: 3,
  turns: 2,
  windOut: 26,
  windSpeed: 4.5,
  /** The line bows upward by this fraction of its length. */
  bow: 0.14,
  /** Soft puffs along it. */
  puffs: 22,
  /** Glints shed per second. */
  shed: 22,
  /** The stream's particle pool. */
  particles: 900,
  /** The lights' colours (seed 77). */
  colors: [Color.rgb(255, 110, 210), Color.rgb(176, 110, 255), Color.rgb(255, 206, 70),
    Color.rgb(110, 200, 255), Color.rgb(255, 150, 230), Color.rgb(255, 244, 255)] as readonly Color.Color[],
} as const

export type WandStream = {
  /** Its own particles (screen space; capacity 900, seed 77). */
  readonly particles: ParticlePool.ParticlePool
  /** 0…1: how far along the line the stream has reached (0 when there is no target). Read only. */
  reach: number
  // Private state.
  /** Per light: where it is along the line (0…1), its speed and size factors, its colour. */
  readonly u: Float64Array
  readonly speed: Float64Array
  readonly size: Float64Array
  readonly color: Color.Color[]
  readonly rng: Rng.Rng
  time: number
  tipX: number
  tipY: number
  previousTipX: number
  previousTipY: number
  endX: number
  endY: number
  previousEndX: number
  previousEndY: number
  hasTarget: boolean
  splashed: boolean
}

const SPLASH_RING = Color.rgba(255, 214, 90, 0.45)
const PUFF = Color.rgba(120, 50, 200, 0.24)
const PUFF_CORE = Color.rgba(255, 200, 245, 0.38)
const LIGHT_CORE = Color.rgba(255, 252, 240, 0.85)
const TIP_GLOW = Color.rgba(255, 230, 250, 0.5)
const END_SPARKLE = Color.rgba(255, 250, 225, 0.8)
/** The point `curvePoint` and `lightPosition` fill (read at once by their callers). */
const at: Vec2 = { x: 0, y: 0 }
/** The control point `control` fills. */
const ctl: Vec2 = { x: 0, y: 0 }
/** The sparkle `letGo` resets and emits for each light. */
const sparkle = ParticlePool.makeParticle(0, 0)

export function create(): WandStream {
  const rng = Rng.create(77)
  const u = new Float64Array(Tuning.lights)
  const speed = new Float64Array(Tuning.lights)
  const size = new Float64Array(Tuning.lights)
  const color: Color.Color[] = []
  for (let i = 0; i < Tuning.lights; i++) {
    u[i] = Rng.next(rng)
    // Swift's `rng.range(0.8, 1.25)` in `Float`: each light's rate along the line (see `flow`).
    speed[i] = f32(f32(0.8) + f32(f32(f32(1.25) - f32(0.8)) * Rng.next(rng)))
    size[i] = Rng.range(rng, 0.7, 1.3)
    color.push(Tuning.colors[Rng.int(rng, Tuning.colors.length)])
  }
  return {
    particles: ParticlePool.create(Tuning.particles, 77), reach: 0, u, speed, size, color, rng, time: 0,
    tipX: 0, tipY: 0, previousTipX: 0, previousTipY: 0, endX: 0, endY: 0, previousEndX: 0, previousEndY: 0,
    hasTarget: false, splashed: false,
  }
}

/** True while it points at a letter. */
export function active(ws: WandStream): boolean {
  return ws.hasTarget
}

/** One step: the wand tip and the lit letter's body middle on screen (null = nothing lit). The
 *  target is read at once and never kept, so a caller's scratch record may be passed. */
export function update(ws: WandStream, dt: number, tipX: number, tipY: number, target: Readonly<Vec2> | null): void {
  ws.time += dt
  ws.previousTipX = ws.tipX
  ws.previousTipY = ws.tipY
  ws.tipX = tipX
  ws.tipY = tipY
  if (target) flow(ws, dt, target.x, target.y)
  else if (ws.hasTarget) letGo(ws)
  ParticlePool.update(ws.particles, dt)
}

/** A step with a lit letter at (targetX, targetY): reach toward it, splash on arrival, the lights
 *  flow, glints shed along the drawn part. */
function flow(ws: WandStream, dt: number, targetX: number, targetY: number): void {
  if (!ws.hasTarget) {
    ws.hasTarget = true
    ws.reach = 0
    ws.splashed = false
    ws.previousTipX = ws.tipX
    ws.previousTipY = ws.tipY
    ws.previousEndX = targetX
    ws.previousEndY = targetY
  } else {
    ws.previousEndX = ws.endX
    ws.previousEndY = ws.endY
  }
  ws.endX = targetX
  ws.endY = targetY
  // A constant-rate ramp compared with 1: a timer (docs/PORTING.md §5).
  ws.reach = Math.min(1, f32Add(ws.reach, f32(dt) / f32(Tuning.reachTime)))
  if (ws.reach >= 1 && !ws.splashed) {
    ws.splashed = true
    ParticlePool.spray(ws.particles, ws.endX, ws.endY, SentenceSign.ReadingFX.wandSplash)
    ParticlePool.ring(ws.particles, ws.endX, ws.endY, 30, 150, 0.35, SPLASH_RING, 0.06)
  }
  // Each light's place along the line is a constant-rate ramp compared with `reach` (drawn or not,
  // a sparkle or not when it lets go): a timer, counted in 32 bits as on iOS (PORTING §5).
  for (let i = 0; i < Tuning.lights; i++) ws.u[i] = fract(f32Add(ws.u[i], f32(f32(Tuning.flow) * ws.speed[i]) * f32(dt)))
  // Shed glints along the drawn part.
  const glints = spawnCount(Tuning.shed * dt, ws.rng)
  for (let k = 0; k < glints; k++) {
    const p = curvePoint(Rng.next(ws.rng) * ws.reach, ws.tipX, ws.tipY, ws.endX, ws.endY)
    ParticlePool.spray(ws.particles, p.x, p.y, SentenceSign.ReadingFX.wandGlint)
  }
}

/** Every drawn light turns into a sparkle and the stream resets. */
function letGo(ws: WandStream): void {
  ws.hasTarget = false
  const rng = ws.rng
  for (let i = 0; i < Tuning.lights; i++) {
    if (!(ws.u[i] <= ws.reach)) continue
    const p = lightPosition(ws, i, ws.tipX, ws.tipY, ws.endX, ws.endY, ws.time)
    const q = ParticlePool.resetParticle(sparkle, p.x, p.y)
    const a = Rng.next(rng) * TAU
    const s = Rng.range(rng, 30, 120)
    q.vx = Math.cos(a) * s
    q.vy = Math.sin(a) * s - 20
    q.size0 = 32 * ws.size[i]
    q.size1 = 6
    q.life = Rng.range(rng, 0.3, 0.6)
    q.drag = 2.5
    q.spin = Rng.spread(rng, 5)
    q.shape = Shape.sparkle
    q.color = ws.color[i]
    q.blend = Blend.additive
    ParticlePool.emit(ws.particles, q)
  }
  ws.reach = 0
}

// MARK: Geometry

/** The control point: the midpoint pushed upward by 0.14 × the line's length, into `ctl`. */
function control(x0: number, y0: number, x2: number, y2: number): Vec2 {
  const dx = x2 - x0
  const dy = y2 - y0
  const length = Math.sqrt(dx * dx + dy * dy)
  let nx = length > 0.001 ? -dy / length : 0
  let ny = length > 0.001 ? dx / length : -1
  if (ny > 0) {
    nx = -nx
    ny = -ny
  }
  ctl.x = (x0 + x2) * 0.5 + nx * (Tuning.bow * length)
  ctl.y = (y0 + y2) * 0.5 + ny * (Tuning.bow * length)
  return ctl
}

/** The quadratic Bézier from p0 to p2 at u, into `at`. */
function curvePoint(u: number, x0: number, y0: number, x2: number, y2: number): Vec2 {
  const p1 = control(x0, y0, x2, y2)
  const a = 1 - u
  at.x = a * a * x0 + 2 * a * u * p1.x + u * u * x2
  at.y = a * a * y0 + 2 * a * u * p1.y + u * u * y2
  return at
}

/** Light i: on the curve at its u, wound out along the curve's normal (pinched at both ends), into
 *  `at`. */
function lightPosition(ws: WandStream, i: number, x0: number, y0: number, x2: number, y2: number, t: number): Vec2 {
  const p1 = control(x0, y0, x2, y2)
  const s = ws.u[i]
  const a = 1 - s
  const px = a * a * x0 + 2 * a * s * p1.x + s * s * x2
  const py = a * a * y0 + 2 * a * s * p1.y + s * s * y2
  let tx = 2 * a * (p1.x - x0) + 2 * s * (x2 - p1.x)
  let ty = 2 * a * (p1.y - y0) + 2 * s * (y2 - p1.y)
  const tl = Math.sqrt(tx * tx + ty * ty)
  if (tl > 0.001) {
    tx /= tl
    ty /= tl
  } else {
    tx = 1
    ty = 0
  }
  // The normal is (−ty, tx).
  const strand = i % Tuning.strands
  const pinch = Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.7)
  const wind = Math.sin(Tuning.turns * TAU * s - Tuning.windSpeed * t + (TAU * strand) / Tuning.strands)
  const k = wind * Tuning.windOut * pinch
  at.x = px - ty * k
  at.y = py + tx * k
  return at
}

// MARK: Drawing

/** Draws the stream and its particles into the current (screen) view. */
export function draw(ws: WandStream, r: Quads.Quads, alpha: number): void {
  if (ws.hasTarget && ws.reach > 0) drawStream(ws, r, alpha)
  ParticlePool.draw(ws.particles, r)
}

function drawStream(ws: WandStream, r: Quads.Quads, alpha: number): void {
  const x0 = ws.previousTipX + (ws.tipX - ws.previousTipX) * alpha
  const y0 = ws.previousTipY + (ws.tipY - ws.previousTipY) * alpha
  const x2 = ws.previousEndX + (ws.endX - ws.previousEndX) * alpha
  const y2 = ws.previousEndY + (ws.endY - ws.previousEndY) * alpha
  const t = ws.time
  for (let k = 0; k < Tuning.puffs; k++) {
    const p = curvePoint((k / (Tuning.puffs - 1)) * ws.reach, x0, y0, x2, y2)
    const s = 84 + 14 * Math.sin(2 * t + 1.7 * k)
    Quads.shape(r, Shape.glow, p.x, p.y, s, s, PUFF, 1, Blend.alpha, 0.2)
    Quads.shape(r, Shape.glow, p.x, p.y, 0.45 * s, 0.45 * s, PUFF_CORE, 1, Blend.additive, 0.4)
  }
  for (let i = 0; i < Tuning.lights; i++) {
    if (!(ws.u[i] <= ws.reach)) continue
    const p = lightPosition(ws, i, x0, y0, x2, y2, t)
    const tw = 0.85 + 0.15 * Math.sin(5 * t + 2.3 * i)
    const halo = 58 * ws.size[i]
    // One quad: the light's soft halo (alpha) and its hot white core (additive).
    Quads.orb(r, p.x, p.y, halo, ws.color[i], 0.6 * tw, LIGHT_CORE, 1, (17 * tw) / 58)
    if (Math.sin(3 * t + 7.1 * i) > 0.93) {
      const ss = 36 * ws.size[i]
      Quads.shape(r, Shape.sparkle, p.x, p.y, ss, ss, Color.WHITE, 0.8, Blend.additive)
    }
  }
  Quads.shape(r, Shape.glow, x0, y0, 100, 100, TIP_GLOW, 1, Blend.additive, 0.4)
  const e = curvePoint(ws.reach, x0, y0, x2, y2)
  const es = 46 + 8 * Math.sin(6 * t)
  Quads.shape(r, Shape.sparkle, e.x, e.y, es, es, END_SPARKLE, 1, Blend.additive)
}
