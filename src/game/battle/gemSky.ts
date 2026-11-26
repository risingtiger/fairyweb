// Port of FairyWings/Game/Battle/GemSky.swift
// (`Potion`, the second class in GemSky.swift, is battle/potion.ts.)
import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import * as ParticlePool from '../../engine/fx/particlePool'
import { f32, f32Add, f32Sub, sat, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import * as Effects from '../fx/effects'
import * as BattleArt from './battleArt'

/**
 * The gems after each dragon (docs/level4/DESIGN.md §5.1): first a shower of them floating
 * through the sky, sparkling; then gems waiting here and there across the sky ahead, turning and
 * bobbing, as the scene pans on. Crystal can catch any of them from the moment they appear: she
 * flies up to one (the nearest in reach glows, a little hand over it) and presses the hand button.
 * It's hers: it bursts into sparkles and a light flies up to the potion at the top of the screen.
 */
export type GemSky = {
  /** The gems there now, exactly (length = how many; at most `Tuning.capacity`). Read only.
   *  NOTE: the filler may recycle `Gem` records from a private free list, but this array holds the live ones only. */
  readonly gems: Gem[]
  /** New gems keep appearing ahead. Read only. */
  spawning: boolean
  /** Gems she has caught in all. Read only. */
  caught: number
  /** Where the gems caught this step were (emptied every step). Read only. */
  readonly caughtNow: Vec2[]
  // Private state.
  readonly effects: Effects.Effects
  readonly battle: BattleArt.BattleThings | null
  /** Gem records not in use (made once, `Tuning.capacity` of them). */
  readonly free: Gem[]
  readonly rng: Rng.Rng
  showerLeft: number
  showerClock: number
  nextX: number
  time: number
}

/** One gem (a Swift struct: copy its fields, don't keep the record). */
export type Gem = {
  /** Index into `BattleArt.gemNames` / `colors`. */
  kind: number
  x: number
  y: number
  vx: number
  vy: number
  phase: number
  age: number
  /** Only shower gems move. */
  drifting: boolean
}

/** Tunables (world units: the stage's). */
export const Tuning = {
  /** The shower: this many gems over this long, floating this fast. */
  showerCount: 70,
  showerFor: 4.5,
  showerSpeed: closed(260, 620) as Readonly<ClosedRange.ClosedRange>,
  /** The gems to catch: this far apart along the way (one every so often), anywhere in this
   *  band of the stage's height (fractions from its middle, y down). */
  spacing: closed(340, 470) as Readonly<ClosedRange.ClosedRange>,
  band: closed(-0.36, 0.34) as Readonly<ClosedRange.ClosedRange>,
  /** Each is drawn this wide; it bobs this far at this rate and turns this fast. */
  size: 120,
  bob: 28,
  bobRate: 2.2,
  turn: 1.6,
  capacity: 96,
} as const

/** Each gem's colour, in `BattleArt.gemNames` order (the stand-ins and their sparkles). */
export const colors: readonly Color.Color[] = [
  Color.rgb(240, 50, 90), Color.rgb(60, 120, 250), Color.rgb(40, 200, 110), Color.rgb(170, 80, 240),
  Color.rgb(255, 190, 40), Color.rgb(220, 240, 255),
]

export function create(effects: Effects.Effects, battle: BattleArt.BattleThings | null): GemSky {
  const free: Gem[] = []
  for (let i = 0; i < Tuning.capacity; i++) {
    free.push({ kind: 0, x: 0, y: 0, vx: 0, vy: 0, phase: 0, age: 0, drifting: false })
  }
  return {
    gems: [], spawning: false, caught: 0, caughtNow: [], effects, battle, free, rng: Rng.create(2626), showerLeft: 0,
    showerClock: 0, nextX: 0, time: 0,
  }
}

/** The shower starts, floating through the view (left from its right side, rising). */
export function shower(sky: GemSky): void {
  sky.showerLeft = Tuning.showerCount
  sky.showerClock = 0
}

/** The shower is still coming or some of it is still drifting through. */
export function showering(sky: GemSky): boolean {
  if (sky.showerLeft > 0) return true
  for (const g of sky.gems) if (g.drifting) return true
  return false
}

/** Gems to catch start appearing from `x` on (just off the right of the screen). */
export function startField(sky: GemSky, x: number): void {
  sky.spawning = true
  sky.nextX = x
}

/** No more new gems (the ones there drift away). */
export function stopField(sky: GemSky): void {
  sky.spawning = false
}

/** Every gem gone at once. */
export function clear(sky: GemSky): void {
  while (sky.gems.length > 0) sky.free.push(sky.gems.pop() as Gem)
  sky.showerLeft = 0
  sky.spawning = false
}

/** A gem record from the free list, filled (Swift's `Gem(…)`). */
function spawn(sky: GemSky, kind: number, x: number, y: number, vx: number, vy: number, phase: number, drifting: boolean): void {
  const g = sky.free.pop() as Gem
  g.kind = kind
  g.x = x
  g.y = y
  g.vx = vx
  g.vy = vy
  g.phase = phase
  g.age = 0
  g.drifting = drifting
  sky.gems.push(g)
}

/** One step: the shower, new gems ahead of `view`, drifting, and the gone ones removed. Frame path. */
export function update(sky: GemSky, dt: number, view: Camera.CameraView): void {
  const v = view
  sky.time += dt
  sky.caughtNow.length = 0
  // The shower: a few more each step until they're all out, from the right and below.
  if (sky.showerLeft > 0) stepShower(sky, dt, v)
  // The field: new ones ahead as the view moves on.
  const rng = sky.rng
  while (sky.spawning && sky.nextX < v.x + v.width / 2 + 300 && sky.gems.length < Tuning.capacity) {
    const y = Rng.range(rng, Tuning.band.lowerBound, Tuning.band.upperBound) * v.height
    const kind = Rng.int(rng, BattleArt.gemNames.length)
    spawn(sky, kind, sky.nextX, y, 0, 0, Rng.range(rng, 0, TAU), false)
    sky.nextX += Rng.range(rng, Tuning.spacing.lowerBound, Tuning.spacing.upperBound)
  }
  let i = 0
  while (i < sky.gems.length) {
    const g = sky.gems[i]
    g.age = f32Add(g.age, dt)
    if (g.drifting) {
      g.x += g.vx * dt
      g.y += g.vy * dt + 40 * Math.sin(2 * sky.time + g.phase) * dt
      if (g.age > 1 && Math.trunc(f32(g.age * 6)) !== Math.trunc(f32(f32Sub(g.age, dt) * 6))) {
        Effects.trail(sky.effects, g.x, g.y)
      }
    }
    const gone = g.x < v.x - v.width / 2 - 300 || g.y < -v.height / 2 - 300 || (g.drifting && g.age > 9)
    if (gone) {
      removeAt(sky, i)
      continue
    }
    i += 1
  }
}

function stepShower(sky: GemSky, dt: number, v: Camera.CameraView): void {
  const rng = sky.rng
  sky.showerClock = f32Add(sky.showerClock, dt)
  const due = Math.trunc(f32(Tuning.showerCount * sat(f32(sky.showerClock / f32(Tuning.showerFor)))))
  while (Tuning.showerCount - sky.showerLeft < due && sky.gems.length < Tuning.capacity) {
    sky.showerLeft -= 1
    const fromRight = Rng.chance(rng, 0.65)
    const x = fromRight ? v.x + v.width / 2 + 120 : v.x + Rng.range(rng, -0.5, 0.5) * v.width
    const y = fromRight ? Rng.range(rng, -0.45, 0.45) * v.height : v.height / 2 + 120
    const speed = Rng.range(rng, Tuning.showerSpeed.lowerBound, Tuning.showerSpeed.upperBound)
    const a = fromRight ? Math.PI + Rng.spread(rng, 0.35) : -Math.PI / 2 + Rng.spread(rng, 0.6)
    const kind = Rng.int(rng, BattleArt.gemNames.length)
    spawn(sky, kind, x, y, Math.cos(a) * speed, Math.sin(a) * speed, Rng.range(rng, 0, TAU), true)
  }
  if (sky.showerLeft <= 0) sky.showerLeft = 0
}

/** Swift `gems.remove(at:)`: the rest move down, in order; the record goes back to the free list. */
function removeAt(sky: GemSky, i: number): Gem {
  const list = sky.gems
  const g = list[i]
  for (let j = i; j < list.length - 1; j++) list[j] = list[j + 1]
  list.length -= 1
  sky.free.push(g)
  return g
}

const grabbed: Vec2 = { x: 0, y: 0 }

/** The hand button pressed with her chest at `her`: the nearest gem to catch within `reach`
 *  is hers (true), bursting into sparkles (`caughtNow` has it this step). Event time. */
export function grab(sky: GemSky, herX: number, herY: number, reach: number): boolean {
  const best = nearest(sky, herX, herY, reach)
  if (best < 0) return false
  const g = removeAt(sky, best)
  at(sky, g, grabbed)
  const px = grabbed.x
  const py = grabbed.y
  sky.caught += 1
  sky.caughtNow.push({ x: px, y: py })
  ParticlePool.spray(sky.effects.particles, px, py, Effects.Recipe.sparkles, 1.4, 1, [colors[g.kind], Color.rgb(255, 255, 255)])
  ParticlePool.ring(sky.effects.particles, px, py, 40, 320, 0.4, Color.withAlpha(colors[g.kind], 0.9), 0.1)
  return true
}

const gemAt: Vec2 = { x: 0, y: 0 }

/** The index of the nearest gem within `reach` of `her` (−1: none). */
function nearest(sky: GemSky, herX: number, herY: number, reach: number): number {
  let best = -1
  let bestDist = reach
  for (let i = 0; i < sky.gems.length; i++) {
    at(sky, sky.gems[i], gemAt)
    const dx = herX - gemAt.x
    const dy = herY - gemAt.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d < bestDist) {
      best = i
      bestDist = d
    }
  }
  return best
}

/** Where gem `g` is now (bobbing about its place), into `out`. Frame path. */
export function at(sky: GemSky, g: Gem, out: Vec2): Vec2 {
  out.x = g.x
  out.y = g.drifting ? g.y : g.y + Tuning.bob * Math.sin(Tuning.bobRate * sky.time + g.phase)
  return out
}

// MARK: Drawing

/** The gems; with her chest at `her` (a record read at once, never kept; null: none), the nearest
 *  within `reach` (the one the hand button would catch) glows gold with a little hand over it. Frame path. */
export function draw(sky: GemSky, r: Quads.Quads, her: Readonly<Vec2> | null = null, reach = 0, time = 0): void {
  const next = her !== null ? nearest(sky, her.x, her.y, reach) : -1
  for (let i = 0; i < sky.gems.length; i++) {
    if (i === next) {
      at(sky, sky.gems[i], gemAt)
      drawInReach(r, gemAt.x, gemAt.y, time)
    }
    drawGem(sky, r, sky.gems[i])
  }
}

const REACH_GLOW = Color.rgb(255, 215, 90)
const REACH_RING = Color.rgba(255, 211, 110, 0.9)
const HAND_GLOW = Color.rgba(255, 220, 120, 0.6)
const HAND = Color.rgb(255, 211, 110)

function drawInReach(r: Quads.Quads, px: number, py: number, t: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(9 * t)
  const s = Tuning.size
  Quads.shape(r, Shape.glow, px, py, 3.4 * s, 3.4 * s, REACH_GLOW, 0.45 + 0.3 * pulse, Blend.additive, 0.5)
  Quads.shape(r, Shape.ring, px, py, (1.7 + 0.2 * pulse) * s, (1.7 + 0.2 * pulse) * s, REACH_RING, 1, Blend.alpha, 0.08)
  const handY = py - 1.25 * s - 14 * Math.abs(Math.sin(5 * t))
  Quads.shape(r, Shape.glow, px, handY, 1.3 * s, 1.3 * s, HAND_GLOW, 1, Blend.additive)
  Quads.shape(r, Shape.hand, px, handY, 0.75 * s, 0.75 * s, HAND)
}

const SPARKLE = Color.rgba(255, 255, 255, 0.9)
const shine = Color.rgba(0, 0, 0, 0)

function drawGem(sky: GemSky, r: Quads.Quads, g: Gem): void {
  at(sky, g, gemAt)
  const px = gemAt.x
  const py = gemAt.y
  const c = colors[g.kind]
  const size = Tuning.size * (g.drifting ? 0.8 : 1) * Math.min(1, 3 * g.age)
  const turn = Tuning.turn * sky.time + g.phase
  // It turns: narrower as it shows its edge.
  const face = 0.55 + 0.45 * Math.abs(Math.cos(turn))
  Quads.shape(r, Shape.glow, px, py, 2.6 * size, 2.6 * size, c, 0.35, Blend.additive, 0.5)
  const battle = sky.battle
  const f = battle !== null ? battle.gems[g.kind] : null
  if (battle !== null && f !== null) {
    CloudsArt.atlasPart(r, battle.texture, f, px, py, size * face, size, 0.15 * Math.sin(turn))
  } else {
    Quads.shape(r, Shape.box, px, py, 0.72 * size * face, 0.72 * size, c, 1, Blend.alpha, 0.25, Math.PI / 4)
    Quads.shape(r, Shape.box, px - 0.08 * size * face, py - 0.1 * size, 0.26 * size * face, 0.22 * size,
      Color.whitenedInto(shine, c, 0.6), 1, Blend.alpha, 0.4, Math.PI / 4)
  }
  const tw = 0.5 + 0.5 * Math.sin(5 * sky.time + 2 * g.phase)
  Quads.shape(r, Shape.sparkle, px + 0.25 * size, py - 0.3 * size, 0.9 * size * tw, 0.9 * size * tw, SPARKLE, 1, Blend.additive, 0,
    turn)
}
