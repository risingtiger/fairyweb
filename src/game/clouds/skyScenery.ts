// Port of FairyWings/Game/Clouds/SkyScenery.swift
import { closed } from '../../engine/core/closedRange'
import { f32, sat, smoothstep, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import * as Assets from '../assets'
import * as CloudsArt from './cloudsArt'
import * as CloudCourse from './cloudCourse'
import * as SkyAtlas from './skyAtlas'
import * as SkyFrame from './skyFrame'
import * as SkyFrameView from './skyFrameView'

/** Tunables. */
export const Tuning = {
  /** The sky picture's horizon row (its canvas is 1536×1024). */
  skyHorizonRow: 594,
  /**
   * The castles: the cloud bank's row in their canvas, the canvas width on screen at the start
   * (screen units), how much it grows per row the camera glides, and the most.
   */
  castleBankRow: 600,
  castleWidth: 900,
  castleGrowth: 0.035,
  castleMaxGrowth: 1.9,
  /**
   * The seas, far to near: canvas scale, where their canvas's row 600 sits below the horizon
   * (screen units), and how much of the camera's sideways motion they follow.
   */
  seaScale: [0.85, 1.15, 1.6],
  seaDrop: [10, 40, 110],
  seaParallax: [0.05, 0.12, 0.24],
  /** Scenery per row: background clouds, and the chances of a tree crown and a dandelion clock. */
  cloudsPerRow: 3,
  canopyChance: 0.55,
  clockChance: 0.3,
  /** Row units per atlas pixel: background clouds, crowns, clocks, small seeds. */
  cloudScale: 1.25,
  canopyScale: 1.15,
  clockScale: 0.5,
  seedScale: 0.16,
  /** Drifting seeds. */
  seeds: 16,
  seed: 808,
  /** Things fade in this far ahead (rows), over this many rows, and out this near. */
  farthest: 7,
  fadeIn: 1.5,
  nearFade: closed(0.12, 0.4),
  /** Far things take on the sky's haze (toward white, at most this much, over this many rows). */
  hazeMost: 0.45,
  hazeOver: 6,
} as const

/** One piece of scenery at a fixed place and depth. */
export type Piece = {
  /** Its own record (mirrored or not), not shared with the atlas. */
  frame: SkyFrame.SkyFrame
  x: number
  y: number
  depth: number
  scale: number
  alpha: number
  bobPhase: number
}

/** A small drifting seed. */
export type Seed = {
  x: number
  y: number
  depth: number
  vx: number
  vy: number
  phase: number
  size: number
}

/**
 * The cloud level's backdrop (docs/level3/DESIGN.md §5): the sky, Twinkle's castles far away on
 * the horizon (growing very slowly as the camera glides on) and three bands of cloud sea in front
 * of them, all in screen space; then the scenery set among the rows at every depth — background
 * clouds (soft, no outline, so the stepping clouds stand out), the crowns of giant trees poking up
 * through the sea, whole dandelion clocks — and small dandelion seeds drifting by.
 */
export type SkyScenery = {
  readonly sky: Texture.Texture | null
  readonly castles: Texture.Texture | null
  readonly seas: readonly (Texture.Texture | null)[]
  readonly things: SkyAtlas.SkyAtlas | null
  /** The scenery, deepest first. Read only. */
  pieces: Piece[]
  /** Read only. */
  seeds: Seed[]
  /** Indices into `seeds`, deepest first (sorted each step, no allocation). Read only. */
  seedOrder: number[]
  /** Where each horizon cut sits in its 1536×1024 canvas (from clouds.json): x, y, w, h. */
  cut: Map<string, Cut>
  seedFrame: SkyFrame.SkyFrame | null
  rng: Rng.Rng
  time: number
}

/** A horizon cut's rectangle in its canvas (Swift's `SIMD4(x, y, w, h)`). */
export type Cut = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** `clouds.json`'s shape (Swift's private Decodable `Manifest`): where each horizon cut sits in its
 *  1536×1024 canvas, pixels. */
export type ManifestFile = {
  readonly layers: { readonly [name: string]: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }
}

/** Looks its art up in `assets` (`CloudsArt` names), reads `clouds.json` (`ManifestFile`; a file
 *  without that shape leaves the cuts empty) and lays the scenery out among `course`'s rows. Load
 *  time. */
export function create(assets: Assets.Assets, course: CloudCourse.CloudCourse): SkyScenery {
  const things = SkyAtlas.create(Assets.atlas(assets, CloudsArt.things))
  const s: SkyScenery = {
    sky: Assets.texture(assets, CloudsArt.sky),
    castles: Assets.texture(assets, CloudsArt.castles),
    seas: CloudsArt.seas.map((n) => Assets.texture(assets, n)),
    things, pieces: [], seeds: [], seedOrder: [], cut: new Map(),
    seedFrame: things === null ? null : SkyAtlas.frame(things, 'dandelion-seed'),
    rng: Rng.create(Tuning.seed), time: 0,
  }
  const m = Assets.data(assets, CloudsArt.manifest)
  if (m !== null && isManifest(m)) {
    for (const [name, l] of Object.entries(m.layers)) s.cut.set(name, { x: l.x, y: l.y, w: l.w, h: l.h })
  }
  layOut(s, course)
  for (let i = 0; i < Tuning.seeds; i++) {
    const seed: Seed = { x: 0, y: 0, depth: 0, vx: 0, vy: 0, phase: 0, size: 1 }
    respawn(s, seed, f32(-1.5 + f32((i % 6) * f32(0.9))), true)
    s.seeds.push(seed)
    s.seedOrder.push(i)
  }
  return s
}

function isManifest(j: Assets.Json): j is ManifestFile {
  if (typeof j !== 'object' || j === null || Array.isArray(j)) return false
  const layers = (j as { readonly [k: string]: Assets.Json }).layers ?? null
  if (typeof layers !== 'object' || layers === null || Array.isArray(layers)) return false
  return Object.values(layers).every((l) => typeof l === 'object' && l !== null && !Array.isArray(l) &&
    ['x', 'y', 'w', 'h'].every((k) => typeof (l as { readonly [k: string]: Assets.Json })[k] === 'number'))
}

/** Swift's `TAU` (`2 * Float.pi`; Swift's `Float.pi` is rounded down, so this is 6.283185, not `f32(2π)`). */
const FLOAT_TAU = 6.2831850051879883

/** Swift's `rng.range(a, b)` in `Float`. */
function range32(rng: Rng.Rng, a: number, b: number): number {
  return f32(a + f32(f32(b - a) * Rng.next(rng)))
}

/** A frame record of the piece's own, mirrored or not. */
function ownFrame(f: SkyFrame.SkyFrame, mirror: boolean): SkyFrame.SkyFrame {
  const out = SkyFrame.create(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
  return mirror ? SkyFrame.mirrored(f, out) : SkyFrame.copy(f, out)
}

/** Scatters the scenery among the rows (made once). Worked in `Float`s as Swift does. */
function layOut(s: SkyScenery, course: CloudCourse.CloudCourse): void {
  const things = s.things
  if (things === null) return
  const rng = s.rng
  const clouds = SkyAtlas.frames(things, 'cloud-')
  const crowns: SkyFrame.SkyFrame[] = []
  for (const n of ['canopy-green', 'canopy-blossom', 'canopy-pine', 'canopy-golden']) {
    const f = SkyAtlas.frame(things, n)
    if (f !== null) crowns.push(f)
  }
  const clock = SkyAtlas.frame(things, 'dandelion-clock')
  const list: Piece[] = []
  const tau = FLOAT_TAU
  for (let row = -2; row < CloudCourse.rowCount(course); row++) {
    const k = row
    for (let n = 0; n < Tuning.cloudsPerRow; n++) {
      if (clouds.length === 0) continue
      const pick = clouds[Rng.int(rng, clouds.length)]
      const frame = ownFrame(pick, Rng.chance(rng, 0.5))
      const high = Rng.chance(rng, f32(0.55))
      const x = range32(rng, -2300, 2300)
      const y = high ? range32(rng, -760, -330) : range32(rng, 170, 520)
      const depth = f32(k + range32(rng, f32(0.15), f32(0.95)))
      const scale = f32(f32(Tuning.cloudScale) * range32(rng, f32(0.75), f32(1.3)))
      const alpha = range32(rng, f32(0.8), f32(0.95))
      list.push({ frame, x, y, depth, scale, alpha, bobPhase: range32(rng, 0, tau) })
    }
    if (crowns.length > 0 && Rng.chance(rng, f32(Tuning.canopyChance))) {
      const pick = crowns[Rng.int(rng, crowns.length)]
      const frame = ownFrame(pick, Rng.chance(rng, 0.5))
      const x = range32(rng, -2200, 2200)
      const y = range32(rng, 420, 600)
      const depth = f32(k + range32(rng, f32(0.2), f32(0.85)))
      const scale = f32(f32(Tuning.canopyScale) * range32(rng, f32(0.85), f32(1.2)))
      list.push({ frame, x, y, depth, scale, alpha: 1, bobPhase: 0 })
    }
    if (clock !== null && Rng.chance(rng, f32(Tuning.clockChance))) {
      const x = range32(rng, -1900, 1900)
      const y = range32(rng, -560, -120)
      const depth = f32(k + range32(rng, f32(0.2), f32(0.9)))
      const scale = f32(f32(Tuning.clockScale) * range32(rng, f32(0.8), f32(1.2)))
      list.push({ frame: ownFrame(clock, false), x, y, depth, scale, alpha: f32(0.95), bobPhase: range32(rng, 0, tau) })
    }
  }
  // NOTE: Swift's `sorted` is not stable; pieces never share a depth in practice, so the order matches.
  list.sort((a, b) => b.depth - a.depth)
  s.pieces = list
}

// MARK: Step

export function update(s: SkyScenery, dt: number, cameraDepth: number): void {
  s.time += dt
  for (let i = 0; i < s.seeds.length; i++) {
    const sd = s.seeds[i]
    sd.phase += dt
    sd.x += (sd.vx + 30 * Math.sin(0.9 * sd.phase)) * dt
    sd.y += (sd.vy + 14 * Math.sin(1.7 * sd.phase + 1)) * dt
    if (sd.depth - cameraDepth < Tuning.nearFade.lowerBound || sd.y < -1300 || Math.abs(sd.x) > 2600) {
      respawn(s, sd, cameraDepth, false)
    }
  }
  const order = s.seedOrder
  for (let i = 1; i < order.length; i++) {
    const k = order[i]
    const d = s.seeds[k].depth
    let j = i - 1
    while (j >= 0 && s.seeds[order[j]].depth < d) {
      order[j + 1] = order[j]
      j -= 1
    }
    order[j + 1] = k
  }
}

function respawn(s: SkyScenery, sd: Seed, cameraDepth: number, anywhere: boolean): void {
  const rng = s.rng
  sd.depth = f32(cameraDepth + (anywhere ? range32(rng, f32(0.6), 6) : range32(rng, 3.5, 6.5)))
  sd.x = range32(rng, -2000, 2000)
  sd.y = range32(rng, -700, 300)
  sd.vx = range32(rng, -50, 50)
  sd.vy = range32(rng, -30, -8)
  sd.phase = range32(rng, 0, 20)
  sd.size = range32(rng, f32(0.7), f32(1.3))
}

// MARK: Drawing

/** 0…1: how much of something at `delta` rows ahead shows (fading in far off, out up close). Frame path. */
export function presence(delta: number): number {
  const far = sat((Tuning.farthest - delta) / Tuning.fadeIn)
  const near = smoothstep(Tuning.nearFade.lowerBound, Tuning.nearFade.upperBound, delta)
  return far * near
}

/** The haze (toward white) on something `delta` rows ahead. Frame path. */
export function haze(delta: number): number {
  return Tuning.hazeMost * sat((delta - 1) / Tuning.hazeOver)
}

/**
 * Where the castles' tallest towers are on the screen (screen units): the flight away aims there.
 * Event time (a new record).
 */
export function castlesOnScreen(s: SkyScenery, view: SkyFrameView.SkyFrameView): Vec2 {
  const hy = SkyFrameView.horizonY(view)
  const c = s.cut.get(CloudsArt.castles) ?? null
  if (c === null) return { x: -view.x * 0.03, y: hy - 60 }
  const grow = Math.min(Tuning.castleMaxGrowth, 1 + Tuning.castleGrowth * Math.max(0, view.depth + 1.5))
  const sc = (Tuning.castleWidth / 1536) * grow
  return { x: -view.x * 0.03 + (c.x + c.w / 2 - 768) * sc, y: hy + 14 + (c.y + 0.35 * c.h - Tuning.castleBankRow) * sc }
}

/** The sky, the castles and the cloud sea (screen view). Frame path. */
export function drawHorizon(s: SkyScenery, r: Quads.Quads, view: SkyFrameView.SkyFrameView): void {
  const w = view.screenWidth
  const hy = SkyFrameView.horizonY(view)
  if (s.sky !== null) {
    // Wide enough, and tall enough above and below the horizon (it moves with `lift`).
    const sc = Math.max(w / 1536, (540 - hy) / (1024 - Tuning.skyHorizonRow), (hy + 540) / Tuning.skyHorizonRow) * 1.02
    const top = hy - Tuning.skyHorizonRow * sc
    Quads.image(r, s.sky, 0, top + 512 * sc, 1536 * sc, 1024 * sc)
  }
  const castle = s.cut.get(CloudsArt.castles) ?? null
  if (s.castles !== null && castle !== null) {
    const grow = Math.min(Tuning.castleMaxGrowth, 1 + Tuning.castleGrowth * Math.max(0, view.depth + 1.5))
    const sc = (Tuning.castleWidth / 1536) * grow
    const ox = -view.x * 0.03
    const bank = hy + 14
    const cx = ox + (castle.x + castle.w / 2 - 768) * sc
    const cy = bank + (castle.y + castle.h / 2 - Tuning.castleBankRow) * sc
    Quads.image(r, s.castles, cx, cy, castle.w * sc, castle.h * sc)
  }
  for (let i = 0; i < s.seas.length; i++) drawSea(s, r, view, i, w, hy)
}

function drawSea(s: SkyScenery, r: Quads.Quads, view: SkyFrameView.SkyFrameView, i: number, w: number, hy: number): void {
  const tex = s.seas[i]
  const c = s.cut.get(CloudsArt.seas[i]) ?? null
  if (tex === null || c === null) return
  const sc = Tuning.seaScale[i]
  const tile = 1536 * sc
  const top = hy + Tuning.seaDrop[i] + (c.y - 600) * sc
  const h = c.h * sc
  const offset = -view.x * Tuning.seaParallax[i] + 40 * Math.sin(0.05 * s.time + i)
  const first = Math.floor((-w / 2 - offset) / tile)
  const last = Math.floor((w / 2 - offset) / tile)
  for (let k = first; k <= last; k++) {
    const mirrored = (k & 1) !== 0
    Quads.image(r, tex, offset + (k + 0.5) * tile, top + h / 2, tile + 1, h, mirrored ? 1 : 0, 0, mirrored ? 0 : 1, 1)
  }
}

const at = { x: 0, y: 0 }

/** One piece of scenery (screen view). Frame path. */
export function drawPiece(s: SkyScenery, r: Quads.Quads, i: number, view: SkyFrameView.SkyFrameView): void {
  const things = s.things
  if (things === null) return
  const p = s.pieces[i]
  const delta = p.depth - view.depth
  const show = presence(delta) * p.alpha
  if (!(show > 0.01)) return
  const sc = SkyFrameView.scale(view, p.depth)
  const bob = p.bobPhase === 0 ? 0 : 10 * Math.sin(0.6 * s.time + p.bobPhase)
  SkyFrameView.screen(view, p.x, p.y + bob, p.depth, at)
  const size = p.frame.w * p.scale * sc
  if (!(at.x + size > -view.screenWidth / 2 - 60 && at.x - size < view.screenWidth / 2 + 60)) return
  CloudsArt.skyFrame(r, things.texture, p.frame, at.x, at.y, p.scale * sc, Color.WHITE, show, 0, 0, haze(delta))
}

/** One drifting seed (screen view). Frame path. */
export function drawSeed(s: SkyScenery, r: Quads.Quads, i: number, view: SkyFrameView.SkyFrameView): void {
  const things = s.things
  const f = s.seedFrame
  if (things === null || f === null) return
  const sd = s.seeds[i]
  const delta = sd.depth - view.depth
  const show = presence(delta)
  if (!(show > 0.01)) return
  const sc = SkyFrameView.scale(view, sd.depth)
  SkyFrameView.screen(view, sd.x, sd.y, sd.depth, at)
  CloudsArt.skyFrame(r, things.texture, f, at.x, at.y, Tuning.seedScale * sd.size * sc, Color.WHITE, 0.9 * show, 0,
    0.2 * Math.sin(1.3 * sd.phase), haze(delta))
}
