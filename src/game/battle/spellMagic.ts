// Port of FairyWings/Game/Battle/SpellMagic.swift
// The boss's spell magic (docs/level4/DESIGN.md §9), all in **screen space** (x right from the
// screen's middle, y down, 1080 tall), so it sits over everything. Its classes are their own
// modules: `SpellTrail` → spellTrail.ts, `SpellOrb` → spellOrb.ts, `RuneGlyphs` → runeGlyphs.ts.
// Each draws from the `boss-things` atlas, or from shapes when there's no art (the tests).
import { f32, fract, sat, smooth, TAU } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as BattleArt from './battleArt'
import * as RuneGlyphs from './runeGlyphs'

const rng = Rng.create(0)
const glowTint = Color.rgba(0, 0, 0, 0)

// MARK: - Lightning

/** Crackling lightning from `from` to `to`: a zigzag (new with each `seed`, a UInt32) of a coloured
 *  glow and a white-hot core, `segments` long. Frame path. */
export function drawLightning(
  r: Quads.Quads, fromX: number, fromY: number, toX: number, toY: number, glow: number, core: number, jag: number,
  segments: number, seed: number, color: Color.Color, alpha = 1,
): void {
  const dx = toX - fromX
  const dy = toY - fromY
  const len = Math.sqrt(dx * dx + dy * dy)
  if (!(len > 1) || !(segments > 0)) return
  Rng.seed(rng, seed)
  const nx = -dy / len
  const ny = dx / len
  Color.withAlphaInto(glowTint, color, 0.8 * alpha)
  let prevX = fromX
  let prevY = fromY
  for (let k = 1; k <= segments; k++) {
    const u = k / segments
    const off = k === segments ? 0 : Rng.spread(rng, jag) * Math.sin(Math.PI * u)
    const nextX = fromX + dx * u + nx * off
    const nextY = fromY + dy * u + ny * off
    const sdx = nextX - prevX
    const sdy = nextY - prevY
    const sl = Math.sqrt(sdx * sdx + sdy * sdy)
    const rot = Math.atan2(sdy, sdx)
    const midX = (prevX + nextX) * 0.5
    const midY = (prevY + nextY) * 0.5
    Quads.shape(r, Shape.glow, midX, midY, sl * 1.35, glow, glowTint, 1, Blend.additive, 0.2, rot)
    Quads.shape(r, Shape.box, midX, midY, sl + core, core, Color.WHITE, alpha, Blend.alpha, 1, rot)
    prevX = nextX
    prevY = nextY
  }
}

// MARK: - The thread to her

/** A faint thread of light from Crystal to the orb, so it's plain the orb is hers: a rippling strand
 *  with little lights running up it to the orb. Frame path. */
export function drawSpellThread(r: Quads.Quads, fromX: number, fromY: number, toX: number, toY: number, time: number): void {
  const dx = toX - fromX
  const dy = toY - fromY
  const len = Math.sqrt(dx * dx + dy * dy)
  if (!(len > 1)) return
  const nx = -dy / len
  const ny = dx / len
  let prevX = fromX
  let prevY = fromY
  for (let k = 1; k <= SpellThread.segments; k++) {
    threadPoint(fromX, fromY, dx, dy, nx, ny, k / SpellThread.segments, time)
    const sdx = pointX - prevX
    const sdy = pointY - prevY
    const sl = Math.sqrt(sdx * sdx + sdy * sdy)
    const rot = Math.atan2(sdy, sdx)
    const midX = (prevX + pointX) * 0.5
    const midY = (prevY + pointY) * 0.5
    Quads.shape(r, Shape.glow, midX, midY, sl * 1.5, SpellThread.glow, SpellThread.color, SpellThread.glowAlpha, Blend.additive,
      0.2, rot)
    Quads.shape(r, Shape.box, midX, midY, sl + 1, SpellThread.core, Color.WHITE, SpellThread.coreAlpha, Blend.alpha, 1, rot)
    prevX = pointX
    prevY = pointY
  }
  for (let k = 0; k < SpellThread.lights; k++) {
    const u = fract(SpellThread.lightSpeed * time + k / SpellThread.lights)
    threadPoint(fromX, fromY, dx, dy, nx, ny, u, time)
    const s = SpellThread.lightSize * (0.7 + 0.3 * Math.sin(7 * time + k)) * Math.sin(Math.PI * u)
    Quads.shape(r, Shape.sparkle, pointX, pointY, s, s, Color.WHITE, 0.75, Blend.additive, 0, 2 * time + k)
  }
}

/** The thread's point `u` of the way along, rippling (Swift's local `point`), into `pointX`, `pointY`. */
let pointX = 0
let pointY = 0

function threadPoint(fromX: number, fromY: number, dx: number, dy: number, nx: number, ny: number, u: number, time: number): void {
  const off = Math.sin(Math.PI * u) *
    (SpellThread.ripple * Math.sin(9 * u - 2.4 * time) + 0.5 * SpellThread.ripple * Math.sin(21 * u + 3.1 * time))
  pointX = fromX + dx * u + nx * off
  pointY = fromY + dy * u + ny * off
}

/** The thread's look. */
export const SpellThread = {
  segments: 28,
  /** How far it ripples either way; its soft glow and white core, how thick and how strong. */
  ripple: 16,
  glow: 26,
  glowAlpha: 0.3,
  core: 2.5,
  coreAlpha: 0.4,
  color: Color.rgb(205, 175, 255),
  /** The little lights running up it: how many, how fast (trips a second), how big. */
  lights: 5,
  lightSpeed: 0.3,
  lightSize: 44,
} as const

// MARK: - The storm of runes

/** The whole screen lighting up (`u` 0 … 1 building to the explosion): a wash of light, rays
 *  turning from the middle, rings of ancient runes turning opposite ways, lightning from the orb
 *  all round. Frame path. */
export function drawRuneStorm(
  r: Quads.Quads, art: BattleArt.BossThings | null, orbX: number, orbY: number, u: number, time: number,
): void {
  if (!(u > 0.001)) return
  const w = Quads.screenWidth(r)
  const cx = orbX
  const cy = -40
  const e = smooth(u)
  Quads.shape(r, Shape.glow, cx, cy, 2.6 * w, 2.6 * w, STORM_WASH, 0.65 * e, Blend.additive, -0.6)
  // Rays turning.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + 0.5 * time
    const len = 1.2 * w
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    Quads.shape(r, Shape.beam, cx + (dx * len) / 2, cy + (dy * len) / 2, len, 300 + 200 * e, k % 2 === 0 ? WHITE_RGB : STORM_RAY,
      0.32 * e, Blend.additive, 0.5, a)
  }
  // Rings of runes, each with its circle, growing in one after another.
  const rings = SpellStorm.rings
  for (let j = 0; j < rings.length; j++) drawStormRing(r, art, rings[j], j, cx, cy, u, time)
  // Lightning from the orb out across the screen, thicker as it builds.
  const tick = Math.trunc(f32(time / f32(0.06)))
  const arcs = 3 + Math.trunc(f32(9 * e))
  for (let i = 0; i < arcs; i++) {
    Rng.seed(rng, Math.imul(tick, 53) + Math.imul(i, 211) + 5)
    const toX = Rng.spread(rng, 0.55 * w)
    const toY = Rng.spread(rng, 540)
    drawLightning(r, orbX, orbY, toX, toY, 60, 6, 110, 7, tick + 7 * i, STORM_BOLT, 0.5 + 0.5 * e)
  }
}

const STORM_WASH = Color.rgb(170, 130, 255)
const STORM_RAY = Color.rgb(210, 180, 255)
const STORM_CIRCLE = Color.rgb(235, 225, 255)
const STORM_RUNE = Color.rgb(225, 205, 255)
const STORM_BOLT = Color.rgb(190, 150, 255)
const WHITE_RGB = Color.rgb(255, 255, 255)

/** One of the storm's rings: its circle (painted, or two rings), then its runes turning. */
function drawStormRing(
  r: Quads.Quads, art: BattleArt.BossThings | null, ring: StormRing, j: number, cx: number, cy: number, u: number, time: number,
): void {
  const g = smooth(sat(u * 3 - j * 0.55))
  if (!(g > 0.01)) return
  const radius = ring.radius * (0.6 + 0.4 * g)
  if (art !== null && art.circle !== null) {
    CloudsArt.atlasPart(r, art.texture, art.circle, cx, cy, 2 * radius, null, ring.spin * time, Color.WHITE, 0.85 * g)
  } else {
    Quads.shape(r, Shape.ring, cx, cy, 2 * radius + 90, 2 * radius + 90, STORM_CIRCLE, 0.85 * g, Blend.additive, 0.012)
    Quads.shape(r, Shape.ring, cx, cy, 2 * radius - 90, 2 * radius - 90, STORM_CIRCLE, 0.65 * g, Blend.additive, 0.012)
  }
  for (let i = 0; i < ring.n; i++) {
    const a = (i / ring.n) * TAU + ring.spin * time
    RuneGlyphs.draw(r, art, i + 3 * j, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, ring.size, a + Math.PI / 2,
      STORM_RUNE, g)
  }
}

/** One of the storm's rune rings: radius (screen units), how many runes, their size, spin (rad/s). */
export type StormRing = { readonly radius: number; readonly n: number; readonly size: number; readonly spin: number }

/** The storm's rune rings (kept here so a frame doesn't make the list again). */
export const SpellStorm = {
  rings: [
    { radius: 230, n: 8, size: 74, spin: 0.7 },
    { radius: 420, n: 12, size: 90, spin: -0.45 },
    { radius: 640, n: 16, size: 104, spin: 0.3 },
  ] as readonly StormRing[],
} as const
