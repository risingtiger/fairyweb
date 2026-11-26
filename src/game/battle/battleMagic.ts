// Port of FairyWings/Game/Battle/BattleMagic.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as ParticlePool from '../../engine/fx/particlePool'
import { f32, f32Add, f32Sub, fract, sat, smooth, smoothstep, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import * as Glide from '../clouds/glide'
import type * as SkyFrame from '../clouds/skyFrame'
import * as TwinkleFairy from '../clouds/twinkleFairy'
import * as Effects from '../fx/effects'
import type * as BattleArt from './battleArt'
import * as WandTier from './wandTier'

/**
 * The magic thrown in the dragon fights (docs/level4/DESIGN.md §4): Crystal's zap (purple
 * lightning crackling from her wand tip to the dragon, a dazzling burst of light in its middle),
 * her fizzle (a few sparks when she's too far away), Twinkle's golden star (`magic-star`, bursting
 * with `magic`) and Pip's glowing seed (green, bursting into leaves and sparkles). Shots fly, and
 * `arrivals` says which arrived this step, so the story can make the dragon flinch.
 */
export type BattleMagic = {
  /** In flight. Read only. */
  readonly shots: Shot[]
  readonly bolts: Bolt[]
  readonly bursts: Burst[]
  /** The shots that reached their target this step (their kinds; emptied every step). Read only. */
  readonly arrivals: Kind[]
  // Private state.
  readonly effects: Effects.Effects
  readonly battle: BattleArt.BattleThings | null
  readonly magic: SpriteSheet.SpriteSheet | null
  readonly star: SpriteSheet.SpriteSheet | null
  readonly fGlow: readonly number[]
  readonly fBurst: readonly number[]
  readonly fStar: readonly number[]
  time: number
}

/** Tunables (world units: the stage's). */
export const Tuning = {
  /** The zap's lightning shows this long, seconds, its zigzag changing this often. */
  boltFor: 0.55,
  crackleEvery: 0.05,
  /** Its thickness (the purple glow round it, its white-hot core) and its jag. */
  boltWidth: 120,
  coreWidth: 26,
  jag: 70,
  /** The burst of light it makes, seconds and size. */
  burstFor: 0.9,
  burstSize: 900,
  /** Twinkle's star and Pip's seed fly this long, the seed arcing this high. */
  starFlight: 0.55,
  seedFlight: 0.8,
  seedArc: 260,
  /** Twinkle's magic is drawn at her scale. */
  magicScale: TwinkleFairy.Tuning.scale * 1.3,
} as const

export type Kind = 'star' | 'seed'

/** A thrown star or seed (a Swift struct). */
export type Shot = {
  kind: Kind
  glide: Glide.Glide
  time: number
}

/** The zap's lightning (a Swift struct). */
export type Bolt = {
  from: Vec2
  to: Vec2
  time: number
  /** Her wand tier's accent (a shared constant). */
  glow: Color.Color
}

/** `Burst.Look`. */
export type BurstLook = 'zap' | 'star' | 'seed' | 'fizzle'

/** A burst of light where magic landed (a Swift struct). */
export type Burst = {
  look: BurstLook
  at: Vec2
  time: number
  glow: Color.Color
  size: number
}

export function create(
  effects: Effects.Effects, battle: BattleArt.BattleThings | null, magic: SpriteSheet.SpriteSheet | null,
  star: SpriteSheet.SpriteSheet | null,
): BattleMagic {
  return {
    shots: [], bolts: [], bursts: [], arrivals: [], effects, battle, magic, star,
    fGlow: frames(magic, 'glow', 2), fBurst: frames(magic, 'burst', 4), fStar: frames(star, 'star', 3), time: 0,
  }
}

/** Frames `<prefix>-1` … `<prefix>-n` that are there (Swift's `compactMap`). Load time. */
function frames(sheet: SpriteSheet.SpriteSheet | null, prefix: string, n: number): number[] {
  const out: number[] = []
  if (sheet === null) return out
  for (let i = 1; i <= n; i++) {
    const f = SpriteSheet.frame(sheet, `${prefix}-${i}`)
    if (f !== null) out.push(f)
  }
  return out
}

/** A shot or a bolt is still showing. */
export function busy(m: BattleMagic): boolean {
  return m.shots.length > 0 || m.bolts.length > 0
}

// MARK: Casting

const ZAP_GLOW = Color.rgba(255, 240, 255, 0.95)
const ZAP_RING = Color.rgba(180, 110, 255, 0.85)

/** Crystal's zap hits: lightning from her wand tip to `to`, a dazzling burst there. `glow` is her
 *  wand tier's (a shared constant, kept). Event time. */
export function zap(m: BattleMagic, fromX: number, fromY: number, toX: number, toY: number, glow: Color.Color): void {
  m.bolts.push({ from: { x: fromX, y: fromY }, to: { x: toX, y: toY }, time: 0, glow })
  m.bursts.push({ look: 'zap', at: { x: toX, y: toY }, time: 0, glow, size: Tuning.burstSize })
  const p = m.effects.particles
  ParticlePool.glow(p, toX, toY, 1100, 300, 0.6, ZAP_GLOW, 0.3)
  for (let k = 0; k < 3; k++) {
    ParticlePool.ring(p, toX, toY, 60, 700 + 260 * k, 0.55 + 0.15 * k, k === 1 ? Color.withAlpha(glow, 0.85) : ZAP_RING, 0.07)
  }
  ParticlePool.spray(p, toX, toY, Effects.Recipe.confettiBurst, 1.6)
  ParticlePool.spray(p, toX, toY, Effects.Recipe.sparkles, 2.4, 1, Effects.Palette.violets)
  ParticlePool.spray(p, fromX, fromY, Effects.Recipe.sparkles, 1.0)
}

/** Too far away: a few sparks pop off her wand tip and nothing more. Event time. */
export function fizzle(m: BattleMagic, atX: number, atY: number, glow: Color.Color): void {
  m.bursts.push({ look: 'fizzle', at: { x: atX, y: atY }, time: 0, glow, size: 260 })
  ParticlePool.spray(m.effects.particles, atX, atY, Effects.Recipe.tired, 1)
  ParticlePool.glow(m.effects.particles, atX, atY, 200, 60, 0.3, Color.withAlpha(glow, 0.7), 0.6)
}

const STAR_GLOW = Color.rgba(255, 230, 120, 0.9)
const SEED_GLOW = Color.rgba(150, 255, 170, 0.9)

/** Twinkle throws her golden star from `from` at `to`. Event time. */
export function throwStar(m: BattleMagic, fromX: number, fromY: number, toX: number, toY: number): void {
  m.shots.push({ kind: 'star', glide: Glide.create(fromX, fromY, toX, toY, Tuning.starFlight), time: 0 })
  ParticlePool.glow(m.effects.particles, fromX, fromY, 320, 80, 0.35, STAR_GLOW)
}

/** Pip throws his magic seed from `from` at `to`, on an arc. Event time. */
export function throwSeed(m: BattleMagic, fromX: number, fromY: number, toX: number, toY: number): void {
  m.shots.push({ kind: 'seed', glide: Glide.create(fromX, fromY, toX, toY, Tuning.seedFlight, Tuning.seedArc), time: 0 })
  ParticlePool.glow(m.effects.particles, fromX, fromY, 240, 60, 0.3, SEED_GLOW)
}

// MARK: Step

const at: Vec2 = { x: 0, y: 0 }

/** One step: shots fly (arrivals burst), bolts and bursts age and go. Frame path. */
export function update(m: BattleMagic, dt: number): void {
  m.time = f32Add(m.time, dt)
  m.arrivals.length = 0
  let i = 0
  while (i < m.shots.length) {
    const s = m.shots[i]
    s.time = f32Add(s.time, dt)
    Glide.step(s.glide, dt, at)
    if (Glide.done(s.glide)) {
      m.arrivals.push(s.kind)
      arrived(m, s.kind, at.x, at.y)
      removeAt(m.shots, i)
      continue
    }
    if (Math.trunc(f32(s.time * 30)) !== Math.trunc(f32(f32Sub(s.time, dt) * 30))) {
      ParticlePool.spray(m.effects.particles, at.x, at.y, Effects.Recipe.starTrail, 2, 1,
        s.kind === 'star' ? Effects.Palette.golds : GREENS)
    }
    i += 1
  }
  for (const b of m.bolts) b.time = f32Add(b.time, dt)
  removeBoltsDone(m.bolts)
  for (const b of m.bursts) b.time = f32Add(b.time, dt)
  removeBurstsDone(m.bursts)
}

/** Swift `Array.remove(at:)`: the rest move down, in order. */
function removeAt<T>(list: T[], i: number): void {
  for (let j = i; j < list.length - 1; j++) list[j] = list[j + 1]
  list.length -= 1
}

/** Swift `bolts.removeAll { $0.time >= Tuning.boltFor }`, in place, keeping the order. */
function removeBoltsDone(list: Bolt[]): void {
  let kept = 0
  for (let j = 0; j < list.length; j++) {
    if (list[j].time >= f32(Tuning.boltFor)) continue
    list[kept++] = list[j]
  }
  list.length = kept
}

/** Swift `bursts.removeAll { $0.time >= Tuning.burstFor }`, in place, keeping the order. */
function removeBurstsDone(list: Burst[]): void {
  let kept = 0
  for (let j = 0; j < list.length; j++) {
    if (list[j].time >= f32(Tuning.burstFor)) continue
    list[kept++] = list[j]
  }
  list.length = kept
}

const GREENS: Color.Color[] = [Color.rgb(140, 255, 150), Color.rgb(200, 255, 120), Color.rgb(255, 250, 200)]
const STAR_BURST = Color.rgb(255, 220, 90)
const SEED_BURST = Color.rgb(130, 240, 140)
const STAR_RING = Color.rgba(255, 210, 80, 0.85)
const SEED_RING = Color.rgba(110, 230, 130, 0.85)

/** A shot arrived: its burst (an event: the burst's record is made here). */
function arrived(m: BattleMagic, kind: Kind, px: number, py: number): void {
  const ps = m.effects.particles
  if (kind === 'star') {
    m.bursts.push({ look: 'star', at: { x: px, y: py }, time: 0, glow: STAR_BURST, size: 700 })
    ParticlePool.spray(ps, px, py, Effects.Recipe.goldFountain, 1.4)
    ParticlePool.ring(ps, px, py, 60, 620, 0.6, STAR_RING, 0.08)
    return
  }
  m.bursts.push({ look: 'seed', at: { x: px, y: py }, time: 0, glow: SEED_BURST, size: 620 })
  ParticlePool.spray(ps, px, py, Effects.Recipe.confettiBurst, 1.2, 1, GREENS)
  ParticlePool.ring(ps, px, py, 60, 560, 0.55, SEED_RING, 0.08)
}

// MARK: Drawing

/** Shots, then bolts, then bursts. Frame path. */
export function draw(m: BattleMagic, r: Quads.Quads): void {
  for (const s of m.shots) drawShot(m, r, s)
  for (const b of m.bolts) drawBolt(m, r, b)
  for (const b of m.bursts) drawBurst(m, r, b)
}

const SHOT_STAR_GLOW = Color.rgba(255, 220, 90, 0.8)
const SHOT_STAR = Color.rgb(255, 214, 60)
const SHOT_SEED_GLOW = Color.rgba(140, 255, 160, 0.75)
const SEED_BROWN = Color.rgb(150, 110, 60)
const SEED_GREEN = Color.rgb(90, 200, 100)
const SEED_SPARKLE = Color.rgba(230, 255, 210, 0.9)

function drawShot(m: BattleMagic, r: Quads.Quads, s: Shot): void {
  Glide.point(s.glide, at)
  const px = at.x
  const py = at.y
  if (s.kind === 'star') {
    const rot = Math.atan2(s.glide.to.y - s.glide.from.y, s.glide.to.x - s.glide.from.x)
    if (m.star !== null && m.fStar.length > 0) {
      Quads.sprite(r, m.star, m.fStar[Math.trunc(f32(s.time * 14)) % m.fStar.length], px, py, Tuning.magicScale, false,
        Color.WHITE, 1, Blend.alpha, rot)
      return
    }
    Quads.shape(r, Shape.glow, px, py, 260, 260, SHOT_STAR_GLOW, 1, Blend.additive)
    Quads.shape(r, Shape.star, px, py, 130, 130, SHOT_STAR, 1, Blend.alpha, 0, 8 * s.time)
    return
  }
  Quads.shape(r, Shape.glow, px, py, 240, 240, SHOT_SEED_GLOW, 1, Blend.additive)
  const battle = m.battle
  if (battle !== null && battle.seeds.length > 0) {
    const f = battle.seeds[Math.trunc(f32(s.time * 12)) % battle.seeds.length]
    CloudsArt.atlasPart(r, battle.texture, f, px, py, 120)
    return
  }
  Quads.shape(r, Shape.disc, px, py, 70, 86, SEED_BROWN, 1, Blend.alpha, 0.85, 9 * s.time)
  Quads.shape(r, Shape.disc, px, py - 30, 80, 36, SEED_GREEN, 1, Blend.alpha, 0.85, 9 * s.time)
  Quads.shape(r, Shape.sparkle, px, py, 130, 130, SEED_SPARKLE, 1, Blend.additive, 0, 4 * s.time)
}

const BOLT_HAZE = Color.rgb(160, 90, 255)
const BOLT_GLOW = Color.rgb(190, 110, 255)
const BOLT_CORE = Color.rgb(255, 250, 255)
const rng = Rng.create(0)
const tint = Color.rgba(0, 0, 0, 0)

/** Lightning from `from` to `to`: the painted bolt stretched between them, or a zigzag of
 *  glows that changes every `crackleEvery` (a white-hot core in a purple glow). */
function drawBolt(m: BattleMagic, r: Quads.Quads, b: Bolt): void {
  const fadeOut = 1 - smoothstep(0.6, 1, b.time / Tuning.boltFor)
  const dx = b.to.x - b.from.x
  const dy = b.to.y - b.from.y
  const len = Math.sqrt(dx * dx + dy * dy)
  if (!(len > 1)) return
  const rot = Math.atan2(dy, dx)
  const tick = Math.trunc(f32(b.time / f32(Tuning.crackleEvery)))
  Quads.shape(r, Shape.glow, (b.from.x + b.to.x) / 2, (b.from.y + b.to.y) / 2, len * 1.1, 2.4 * Tuning.boltWidth, BOLT_HAZE,
    0.45 * fadeOut, Blend.additive, 0.6, rot)
  const battle = m.battle
  if (battle !== null && battle.bolts.length > 0) {
    const f = battle.bolts[tick % battle.bolts.length]
    // The painted bolt is cut exactly from its wand end to its target end.
    const w = len
    Quads.image(r, battle.texture, (b.from.x + b.to.x) / 2, (b.from.y + b.to.y) / 2, w, (w * f.h) / f.w, f.u0, f.v0, f.u1,
      f.v1, Color.WHITE, fadeOut, Blend.alpha, rot)
    return
  }
  Rng.seed(rng, Math.imul(tick, 7_919) + 31)
  const n = 8
  const nx = -dy / len
  const ny = dx / len
  let prevX = b.from.x
  let prevY = b.from.y
  for (let k = 1; k <= n; k++) {
    const u = k / n
    const jag = k === n ? 0 : Rng.spread(rng, Tuning.jag) * Math.sin(Math.PI * u)
    const nextX = b.from.x + dx * u + nx * jag
    const nextY = b.from.y + dy * u + ny * jag
    const sdx = nextX - prevX
    const sdy = nextY - prevY
    const sl = Math.sqrt(sdx * sdx + sdy * sdy)
    const sr = Math.atan2(sdy, sdx)
    const midX = (prevX + nextX) * 0.5
    const midY = (prevY + nextY) * 0.5
    Quads.shape(r, Shape.glow, midX, midY, sl * 1.3, Tuning.boltWidth, BOLT_GLOW, 0.8 * fadeOut, Blend.additive, 0.2, sr)
    Quads.shape(r, Shape.glow, midX, midY, sl * 1.15, Tuning.coreWidth, BOLT_CORE, fadeOut, Blend.additive, -0.5, sr)
    if (k % 2 === 0) {
      Quads.shape(r, Shape.sparkle, nextX, nextY, 110, 110, Color.withAlphaInto(tint, b.glow, 0.9 * fadeOut), 1, Blend.additive,
        0, 6 * b.time + k)
    }
    prevX = nextX
    prevY = nextY
  }
}

const ZAP_HAZE = Color.rgb(200, 140, 255)
const STAR_HAZE = Color.rgb(255, 220, 100)
const STAR_SHAPE = Color.rgb(255, 230, 110)
const SEED_HAZE = Color.rgb(140, 250, 150)
const WHITE_RGB = Color.rgb(255, 255, 255)

function drawBurst(m: BattleMagic, r: Quads.Quads, b: Burst): void {
  const u = sat(b.time / Tuning.burstFor)
  const grow = smooth(sat(u * 2.2))
  const fade = 1 - smoothstep(0.45, 1, u)
  const s = b.size * (0.3 + 0.7 * grow)
  const battle = m.battle
  switch (b.look) {
    case 'zap':
      if (battle !== null && battle.bursts.length > 0) {
        drawFrameBurst(r, battle, battle.bursts, b, u, fade)
        return
      }
      drawZapBurst(r, b, u, s, fade)
      return
    case 'star':
      if (m.magic !== null && m.fBurst.length === 4) {
        Quads.sprite(r, m.magic, m.fBurst[Math.min(3, Math.trunc(f32(u * 4)))], b.at.x, b.at.y, Tuning.magicScale * 1.4,
          false, Color.WHITE, fade)
        return
      }
      Quads.shape(r, Shape.glow, b.at.x, b.at.y, s, s, STAR_HAZE, 0.8 * fade, Blend.additive)
      Quads.shape(r, Shape.star, b.at.x, b.at.y, 0.4 * s, 0.4 * s, STAR_SHAPE, fade, Blend.alpha, 0, 4 * u)
      return
    case 'seed':
      if (battle !== null && battle.pops.length > 0) {
        drawFrameBurst(r, battle, battle.pops, b, u, fade)
        return
      }
      Quads.shape(r, Shape.glow, b.at.x, b.at.y, s, s, SEED_HAZE, 0.7 * fade, Blend.additive)
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + u
        Quads.shape(r, Shape.disc, b.at.x + Math.cos(a) * s * 0.3 * grow, b.at.y + Math.sin(a) * s * 0.3 * grow, 60, 30,
          SEED_GREEN, fade, Blend.alpha, 0.85, a)
      }
      return
    case 'fizzle':
      if (battle !== null && battle.sparks.length > 0) {
        drawFrameBurst(r, battle, battle.sparks, b, u, fade)
        return
      }
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + 1.3
        const d = 30 + 90 * u
        Quads.shape(r, Shape.sparkle, b.at.x + Math.cos(a) * d, b.at.y + Math.sin(a) * d + 60 * u * u, 50 * fade, 50 * fade,
          Color.withAlphaInto(tint, b.glow, fade), 1, Blend.additive)
      }
      return
  }
}

/** A painted burst: its frames played once over the burst's life. */
function drawFrameBurst(
  r: Quads.Quads, battle: BattleArt.BattleThings, list: readonly SkyFrame.SkyFrame[], b: Burst, u: number,
  fade: number,
): void {
  const f = list[Math.min(list.length - 1, Math.trunc(f32(u * list.length)))]
  CloudsArt.atlasPart(r, battle.texture, f, b.at.x, b.at.y, b.size, null, 0, Color.WHITE, fade)
}

function drawZapBurst(r: Quads.Quads, b: Burst, u: number, s: number, fade: number): void {
  Quads.shape(r, Shape.glow, b.at.x, b.at.y, s * 1.4, s * 1.4, ZAP_HAZE, 0.7 * fade, Blend.additive, 0.3)
  Quads.shape(r, Shape.glow, b.at.x, b.at.y, s * 0.6, s * 0.6, Color.WHITE, fade, Blend.additive)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 2 * u
    const c = k % 2 === 0 ? Color.withAlphaInto(tint, b.glow, 0.8 * fade) : Color.withAlphaInto(tint, WHITE_RGB, 0.8 * fade)
    Quads.shape(r, Shape.glow, b.at.x + Math.cos(a) * s * 0.35, b.at.y + Math.sin(a) * s * 0.35, s * 0.7, 40, c, 1,
      Blend.additive, 0, a)
  }
  Quads.shape(r, Shape.sparkle, b.at.x, b.at.y, s, s, Color.WHITE, fade, Blend.additive, 0, 3 * u)
}

/** A wand's length, world units (a painted one's visible length, the topper about 0.78 along it). */
export function wandLength(painted: boolean, size: number): number {
  return (painted ? 135 : 190) * size
}

const shimmer = Color.rgba(0, 0, 0, 0)

/** Draws Crystal's wand `tier` with its grip at `grip`, pointing `angle` radians (0: right), `size`
 *  times its usual length; `glow` 0 … 1 lights its topper. The painted wand when it's there. Frame path. */
export function drawWand(
  r: Quads.Quads, battle: BattleArt.BattleThings | null, tier: number, gripX: number, gripY: number, angle: number,
  size: number, glow: number, time: number, alpha = 1,
): void {
  const t = WandTier.at(tier)
  const painted = battle !== null ? battle.wands[Math.min(Math.max(tier, 0), WandTier.count - 1)] : null
  const length = wandLength(painted !== null, size)
  const dirX = Math.cos(angle)
  const dirY = Math.sin(angle)
  const tipX = gripX + dirX * (length * 0.78)
  const tipY = gripY + dirY * (length * 0.78)
  if (glow > 0.01) {
    const g = 260 * size * (0.6 + 0.4 * glow)
    Quads.shape(r, Shape.glow, tipX, tipY, g, g, t.glow, 0.7 * glow * alpha, Blend.additive, 0.4)
  }
  if (battle !== null && painted !== null) {
    CloudsArt.atlasPart(r, battle.texture, painted, gripX, gripY, length, null, angle, Color.WHITE, alpha)
    return
  }
  Quads.shape(r, Shape.box, gripX + dirX * (length * 0.32), gripY + dirY * (length * 0.32), length * 0.85, 14 * size, t.stick,
    alpha, Blend.alpha, 0.5, angle)
  const starSize = (70 + 6 * tier) * size
  Quads.shape(r, Shape.star, tipX, tipY, starSize, starSize, t.topper, alpha, Blend.alpha, t.points > 5 ? 0.45 : 0.38,
    angle + 0.4 * Math.sin(2 * time))
  if (tier === WandTier.count - 1) {
    // The grandest: its star shimmers through every colour.
    Quads.shape(r, Shape.star, tipX, tipY, starSize * 0.7, starSize * 0.7, Color.hslInto(shimmer, fract(0.5 * time), 0.9, 0.7, alpha),
      1, Blend.alpha, 0, -angle - 0.6 * time)
  }
  Quads.shape(r, Shape.sparkle, tipX, tipY, starSize * 1.4, starSize * 1.4, Color.WHITE, (0.4 + 0.5 * glow) * alpha,
    Blend.additive, 0, 1.5 * time)
}
