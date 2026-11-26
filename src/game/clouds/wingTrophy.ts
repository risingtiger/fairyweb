// Port of FairyWings/Game/Clouds/WingTrophy.swift
import { approach, f32, f32Add, f32Sub, lerp, sat, smooth, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as SentenceSign from '../reading/sentenceSign'
import * as CloudPip from './cloudPip'
import * as SkyAtlas from './skyAtlas'
import * as SkyFrame from './skyFrame'

/** Tunables (screen units). */
export const Tuning = {
  /** Orbs to fill the wings. */
  goal: 40,
  /** Each pair's width, in wing-badge heights, so they stand about as tall as the badge. */
  rainbowWidth: 1.3,
  emeraldWidth: 1.15,
  /** The space from the badge to the rainbow pair, and between the pairs (badge heights). */
  gap: 0.2,
  between: 0.12,
  /**
   * The wing badge (screen units from the top left) until the HUD has laid it out: about where it
   * sits on an iPad mini.
   */
  badgeRight: 420,
  badgeMiddle: 65,
  badgeHeight: 82,
  /** The unfilled wings' opacity, and the filled part's. */
  ghost: 0.2,
  /** An orb takes this long to fly up, seconds; the fill eases to its new level this fast. */
  flyFor: 1.2,
  fillRate: 0.6,
  /** Drifting down: seconds, and the sway. */
  driftFor: 3.4,
  sway: 70,
  flyers: 48,
} as const

export type State = 'waiting' | 'glowing' | 'drifting' | 'given'

/**
 * The prize waiting at the top, just right of the HUD's wing badge (docs/level3/DESIGN.md §8):
 * Crystal's rainbow wings and Pip's emerald wings, small, floating there from the start, nearly
 * see-through. Every orb of light she collects flies up to them after a challenge, and the wings
 * fill in from the bottom, more solid with each. Full, they glow, then drift down to the two of
 * them. Screen space: `send` launches an orb; `update`; `draw` in the screen view.
 */
export type WingTrophy = {
  readonly texture: Texture.Texture | null
  readonly rainbow: SkyFrame.SkyFrame | null
  readonly emerald: SkyFrame.SkyFrame | null
  /** Read only. Start 'waiting', 0. */
  state: State
  stateTime: number
  /** Orbs arrived, and the fill shown (0…1). Read only. Start 0. */
  arrived: number
  fill: number
  /** Its sparkles (capacity 900, seed 78), screen space. */
  readonly particles: ParticlePool.ParticlePool
  /**
   * Where each pair is drifting to (screen units; the story sets them every step while they
   * drift: write the fields, never another record): Crystal's back, Pip's back; and how big they
   * should end up (screen width). Start (0, 0), (0, 0), 200, 180.
   */
  readonly rainbowTarget: Vec2
  readonly emeraldTarget: Vec2
  rainbowEndWidth: number
  emeraldEndWidth: number
  /**
   * 0…1: how much the pair shows in the corner (the story fades them right down while a sentence
   * is up there, so they never get in its way). Starts 1.
   */
  veil: number
  flyers: Flyer[]
  pulse: number
  /** The trophy's clock (a Swift `Float`: the glow's sparkles come on its twelfths). */
  time: number
  rng: Rng.Rng
  screenWidth: number
  /** The HUD's wing badge: its right edge and middle (screen units from the top left) and its height. */
  badgeRight: number
  badgeMiddle: number
  badgeHeight: number
}

/** An orb flying up (a Swift struct in a fixed array: rewritten in place). */
export type Flyer = {
  active: boolean
  from: Vec2
  to: Vec2
  /** Seconds before it sets off, and seconds since it was sent (Swift `Float`s). */
  delay: number
  time: number
  hue: number
  bend: number
}

/** Its frames `wings-rainbow` and `pip-wings-emerald` from the open-wings atlas. Load time. */
export function create(atlas: SkyAtlas.SkyAtlas | null): WingTrophy {
  const flyers: Flyer[] = []
  for (let i = 0; i < Tuning.flyers; i++) {
    flyers.push({ active: false, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, delay: 0, time: 0, hue: 0, bend: 0 })
  }
  return {
    texture: atlas === null ? null : atlas.texture,
    rainbow: atlas === null ? null : SkyAtlas.frame(atlas, 'wings-rainbow'),
    emerald: atlas === null ? null : SkyAtlas.frame(atlas, 'pip-wings-emerald'),
    state: 'waiting', stateTime: 0, arrived: 0, fill: 0, particles: ParticlePool.create(900, 78),
    rainbowTarget: { x: 0, y: 0 }, emeraldTarget: { x: 0, y: 0 }, rainbowEndWidth: 200, emeraldEndWidth: 180, veil: 1,
    flyers, pulse: 0, time: 0, rng: Rng.create(77), screenWidth: 1440,
    badgeRight: Tuning.badgeRight, badgeMiddle: Tuning.badgeMiddle, badgeHeight: Tuning.badgeHeight,
  }
}

/** The goal arrived. */
export function full(t: WingTrophy): boolean {
  return t.arrived >= Tuning.goal
}

/** Orbs still flying up. */
export function busy(t: WingTrophy): boolean {
  for (let i = 0; i < t.flyers.length; i++) if (t.flyers[i].active) return true
  return false
}

/** The rainbow pair's width while they wait (screen units). */
export function rainbowWidth(t: WingTrophy): number {
  return Tuning.rainbowWidth * t.badgeHeight
}

/** The emerald pair's width while they wait (screen units). */
export function emeraldWidth(t: WingTrophy): number {
  return Tuning.emeraldWidth * t.badgeHeight
}

/** Where pair `k` (0 the rainbow, 1 the emerald) floats: its middle, just right of the badge, into `out`. Frame path. */
export function home(t: WingTrophy, k: number, out: Vec2): Vec2 {
  const rw = rainbowWidth(t)
  const rainbowX = -t.screenWidth / 2 + t.badgeRight + Tuning.gap * t.badgeHeight + rw / 2
  out.x = k === 0 ? rainbowX : rainbowX + rw / 2 + Tuning.between * t.badgeHeight + emeraldWidth(t) / 2
  out.y = -540 + t.badgeMiddle
  return out
}

/**
 * The HUD's wing badge is the rectangle (badgeX, badgeY, badgeWidth, badgeHeight) on a screen
 * screenWidth × screenHeight (all points, from the top left; the game fills the screen). Ignored
 * while either is empty (the badge is hidden). Swift's `sit(besideBadge: CGRect, screen: CGSize)`,
 * spelled out. Called every step.
 */
export function sit(
  t: WingTrophy, badgeX: number, badgeY: number, badgeWidth: number, badgeHeight: number, _screenWidth: number,
  screenHeight: number,
): void {
  if (!(badgeWidth > 0 && badgeHeight > 0 && screenHeight > 0)) return
  const k = 1080 / screenHeight
  t.badgeRight = (badgeX + badgeWidth) * k
  t.badgeMiddle = (badgeY + badgeHeight / 2) * k
  t.badgeHeight = badgeHeight * k
}

/** Swift's `rng.spread(m)` in `Float`. */
function spread32(rng: Rng.Rng, m: number): number {
  return f32(f32(Rng.next(rng) * 2 - 1) * f32(m))
}

const target = { x: 0, y: 0 }

/** An orb flies up from screen point (fromX, fromY) after `delay` seconds. */
export function send(t: WingTrophy, fromX: number, fromY: number, hue: number, delay: number): void {
  let i = 0
  while (i < t.flyers.length && t.flyers[i].active) i++
  if (i === t.flyers.length) {
    t.arrived += 1
    return
  }
  const toRainbow = (t.arrived + i) % 2 === 0
  home(t, toRainbow ? 0 : 1, target)
  const spread = 0.2 * t.badgeHeight
  const f = t.flyers[i]
  f.active = true
  f.from.x = fromX
  f.from.y = fromY
  f.to.x = target.x + spread32(t.rng, spread)
  f.to.y = target.y + spread32(t.rng, 0.75 * spread)
  f.delay = f32(delay)
  f.time = 0
  f.hue = hue
  f.bend = spread32(t.rng, 260)
}

/** Full and given: they glow (the story then calls `drift`). */
export function glow(t: WingTrophy): void {
  t.state = 'glowing'
  t.stateTime = 0
}

/** They set off down to the two of them. */
export function drift(t: WingTrophy): void {
  t.state = 'drifting'
  t.stateTime = 0
}

/** True once they've reached their wearers. */
export function arrivedDown(t: WingTrophy): boolean {
  return t.state === 'drifting' && t.stateTime >= f32(Tuning.driftFor)
}

export function given(t: WingTrophy): void {
  t.state = 'given'
  t.stateTime = 0
}

// MARK: Step

const fp = { x: 0, y: 0 }
const hp = { x: 0, y: 0 }

export function update(t: WingTrophy, dt: number, screenWidth: number): void {
  t.screenWidth = screenWidth
  t.time = f32Add(t.time, dt)
  t.stateTime = f32Add(t.stateTime, dt)
  t.pulse = Math.max(0, t.pulse - 2.5 * dt)
  for (let i = 0; i < t.flyers.length; i++) {
    const f = t.flyers[i]
    if (f.active) stepFlyer(t, f, dt)
  }
  const want = Math.min(1, t.arrived / Tuning.goal)
  t.fill = approach(t.fill, want, Tuning.fillRate * dt)
  if (t.state === 'glowing' && ticked(t.time, dt, 12)) {
    home(t, Rng.chance(t.rng, 0.5) ? 0 : 1, hp)
    const x = hp.x + spread32(t.rng, 0.5 * t.badgeHeight)
    const y = hp.y + spread32(t.rng, 0.35 * t.badgeHeight)
    ParticlePool.spray(t.particles, x, y, SentenceSign.ReadingFX.glint)
  }
  ParticlePool.update(t.particles, dt)
}

/** Swift's `Int(time × n) != Int((time − dt) × n)` in `Float`: the clock passed an n-th of a second. */
function ticked(time: number, dt: number, n: number): boolean {
  return Math.trunc(f32(time * n)) !== Math.trunc(f32(f32Sub(time, dt) * n))
}

function stepFlyer(t: WingTrophy, f: Flyer, dt: number): void {
  f.time = f32Add(f.time, dt)
  if (f.time >= f32(f.delay + f32(Tuning.flyFor))) {
    f.active = false
    t.arrived += 1
    t.pulse = 1
    ParticlePool.spray(t.particles, f.to.x, f.to.y, SentenceSign.ReadingFX.wandSplash, 1.4)
    return
  }
  if (f.time > f.delay && ticked(f.time, dt, 40)) {
    flyerPoint(f, fp)
    ParticlePool.spray(t.particles, fp.x, fp.y, SentenceSign.ReadingFX.wandGlint)
  }
}

function flyerPoint(f: Flyer, out: Vec2): Vec2 {
  const u = smooth(sat((f.time - f.delay) / Tuning.flyFor))
  const midX = (f.from.x + f.to.x) / 2 + f.bend
  const midY = (f.from.y + f.to.y) / 2 - 220
  const a = 1 - u
  out.x = a * a * f.from.x + 2 * a * u * midX + u * u * f.to.x
  out.y = a * a * f.from.y + 2 * a * u * midY + u * u * f.to.y
  return out
}

// MARK: Drawing

const RAINBOW_GLOW = Color.rgb(255, 170, 240)
const EMERALD_GLOW = Color.rgb(140, 255, 190)
const FILL_LINE = Color.rgb(255, 250, 220)
const part = SkyFrame.create(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
const at = { x: 0, y: 0 }
const halo = Color.rgba(0, 0, 0, 1)
const core = Color.rgba(0, 0, 0, 1)

/** Screen view. Frame path. */
export function draw(t: WingTrophy, r: Quads.Quads, _alpha: number): void {
  const texture = t.texture
  if (texture === null) return
  for (let k = 0; k < 2; k++) drawPair(t, r, texture, k)
  for (let i = 0; i < t.flyers.length; i++) {
    const f = t.flyers[i]
    if (!(f.active && f.time > f.delay)) continue
    flyerPoint(f, fp)
    Color.hslInto(halo, f.hue, 0.95, 0.62)
    Color.whitenedInto(core, halo, 0.5)
    Quads.orb(r, fp.x, fp.y, 44, halo, 0.8, core, 1, 0.45)
  }
  ParticlePool.draw(t.particles, r)
}

function drawPair(t: WingTrophy, r: Quads.Quads, texture: Texture.Texture, k: number): void {
  const f = k === 0 ? t.rainbow : t.emerald
  if (f === null) return
  const bob = 0.04 * t.badgeHeight * Math.sin(1.6 * t.time)
  home(t, k, at)
  at.y += bob * (k === 0 ? 1 : -1)
  let width = k === 0 ? rainbowWidth(t) : emeraldWidth(t)
  let flap = 1 - 0.08 * (0.5 + 0.5 * Math.sin(2.2 * t.time + k))
  if (t.state === 'drifting' || t.state === 'given') {
    const u = smooth(sat(t.stateTime / Tuning.driftFor))
    const to = k === 0 ? t.rainbowTarget : t.emeraldTarget
    const sway = Tuning.sway * Math.sin(3 * t.stateTime + k) * (1 - u)
    at.x = lerp(at.x, to.x, u) + sway
    at.y = lerp(at.y, to.y, u) - 60 * Math.sin(Math.PI * u)
    width = lerp(width, k === 0 ? t.rainbowEndWidth : t.emeraldEndWidth, u)
    flap = 1 - 0.25 * (0.5 + 0.5 * Math.sin(9 * t.stateTime + k))
    if (t.state === 'given') return
  }
  const scale = width / f.w
  const glowing = t.state === 'glowing' || t.state === 'drifting'
  const g = (glowing ? 0.6 + 0.4 * Math.sin(5 * t.time) : 0.25 * t.pulse + 0.12) * t.veil
  Quads.shape(r, Shape.glow, at.x, at.y, width * 1.6, width * 1.2, k === 0 ? RAINBOW_GLOW : EMERALD_GLOW, g, Blend.additive, 0.3)
  const shown = glowing ? 1 : t.fill
  // The whole pair, faint…
  if (shown < 1) CloudPip.drawOpenWings(r, texture, f, at.x, at.y, scale, flap, Tuning.ghost * t.veil)
  // …and the filled part, solid, from the bottom up.
  if (!(shown > 0.001)) return
  const cut = f.h * (1 - shown)
  SkyFrame.copy(f, part)
  part.v0 = f.v0 + (f.v1 - f.v0) * (1 - shown)
  part.h = f.h - cut
  part.anchor.y = f.anchor.y - cut
  CloudPip.drawOpenWings(r, texture, part, at.x, at.y, scale, flap, t.veil, 0.25 * t.pulse + (glowing ? 0.15 + 0.15 * Math.sin(7 * t.time) : 0))
  if (shown < 1) {
    // A shimmering line where the fill has reached.
    const lineY = at.y + (cut - f.anchor.y) * scale
    Quads.shape(r, Shape.glow, at.x, lineY, width * flap * 0.9, 0.11 * width, FILL_LINE, (0.5 + 0.3 * Math.sin(6 * t.time)) * t.veil,
      Blend.additive, 0.4)
  }
}
