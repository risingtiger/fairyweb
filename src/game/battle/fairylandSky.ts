// Port of FairyWings/Game/Battle/FairylandSky.swift
import { sat, TAU } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as Assets from '../assets'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'
import * as BattleArt from './battleArt'

/**
 * The dragon fights' backdrop (docs/level4/DESIGN.md §2): high in a sunny sky over fairyland.
 * Back to front, each layer moving with the camera at its own rate (parallax): the sky and its
 * sun, far snowy peaks, woodland hills with brooks, the lands below (meadows, streams, little
 * houses, fairies, gnomes and wildlife), a bank of puffy cloud over the lands (thick in places,
 * thin in others, gone in others), sparkles in the sunshine, and near clouds drifting past in
 * front of everyone. The layers loop sideways forever (the camera pans right between fights).
 * Painted layers (`BattleArt.layers`) are used when they're there; until then the land is drawn
 * from shapes and the clouds are the clouds' own painted puffs.
 */
export type FairylandSky = {
  // Private state: nothing here is read from outside.
  readonly layers: ReadonlyMap<string, Texture.Texture>
  readonly things: SkyAtlas.SkyAtlas | null
  readonly puffs: readonly SkyFrame.SkyFrame[]
  readonly wisps: readonly SkyFrame.SkyFrame[]
  time: number
}

/** A painted layer's place: where its bottom is (fraction of the stage's height below its
 *  middle) and how tall it's drawn (fraction of that height). */
export type LayerPlace = { readonly bottom: number; readonly height: number }

/** Tunables (world units: the stage's, its middle at the camera's height). */
export const Tuning = {
  /** How much of the camera's sideways move each layer follows (1: with the stage). */
  skyDepth: 0.02,
  peaksDepth: 0.07,
  hillsDepth: 0.16,
  landsDepth: 0.3,
  bankDepth: 0.5,
  nearDepth: 1.35,
  /** The horizon, a fraction of the stage's height below its middle. */
  horizon: 0.04,
  /** The clouds drift left this fast on their own, units/s (the bank, and the near ones). */
  bankDrift: 14,
  nearDrift: 40,
  /** Sparkles in the sunshine. */
  motes: 36,
  /** The painted layers, as the delivery's stage mock-up placed them
   *  (art-incoming/level4/delivery-report.md, "Stage placement"): the land layers loop every
   *  1.33 stage heights (a 4:3 screen's width). */
  peaks: { bottom: 0.225, height: 0.445 } as LayerPlace,
  hills: { bottom: 0.368, height: 0.445 } as LayerPlace,
  lands: { bottom: 0.55, height: 0.445 } as LayerPlace,
  bank: { bottom: 0.536, height: 0.333 } as LayerPlace,
  // (Lower than the mock-up's, so they pass under the friends rather than over Pip.)
  near: { bottom: 0.86, height: 0.445 } as LayerPlace,
} as const

/** Finds the painted layers among the level's textures; the sky things' puffs and wisps. Load time. */
export function create(assets: Assets.Assets, things: SkyAtlas.SkyAtlas | null): FairylandSky {
  const found = new Map<string, Texture.Texture>()
  for (const name of BattleArt.layers) {
    const t = Assets.texture(assets, name)
    if (t !== null) found.set(name, t)
  }
  return {
    layers: found, things,
    puffs: things !== null ? SkyAtlas.frames(things, 'cloud-puffy-') : [],
    wisps: things !== null ? SkyAtlas.frames(things, 'cloud-wispy-') : [],
    time: 0,
  }
}

export function update(sky: FairylandSky, dt: number): void {
  sky.time += dt
}

// MARK: Drawing

/** The sky, the peaks, the hills and the lands (everything far behind the dragon when it
 *  passes in the distance). Sets the view to `view`. Frame path. */
export function drawFar(sky: FairylandSky, r: Quads.Quads, view: Camera.CameraView): void {
  const v = view
  Quads.setViewCamera(r, v)
  drawSky(sky, r, v)
  const h = v.height
  const horizon = Tuning.horizon * h
  if (!drawLayer(sky, r, v, BattleArt.peaks, Tuning.peaksDepth, Tuning.peaks.bottom * h, Tuning.peaks.height * h)) {
    drawPeaks(r, v, horizon)
  }
  if (!drawLayer(sky, r, v, BattleArt.hills, Tuning.hillsDepth, Tuning.hills.bottom * h, Tuning.hills.height * h)) {
    drawHills(r, v, horizon)
  }
  if (!drawLayer(sky, r, v, BattleArt.lands, Tuning.landsDepth, Tuning.lands.bottom * h, Tuning.lands.height * h)) {
    drawLands(sky, r, v)
  }
}

/** The bank of cloud over the lands, then the sparkles in the sun. Frame path. */
export function drawBank(sky: FairylandSky, r: Quads.Quads, view: Camera.CameraView): void {
  const v = view
  Quads.setViewCamera(r, v)
  const h = v.height
  const drift = -Tuning.bankDrift * sky.time
  if (!drawLayer(sky, r, v, BattleArt.cloudBank, Tuning.bankDepth, Tuning.bank.bottom * h, Tuning.bank.height * h, drift)) {
    drawBankPuffs(sky, r, v, drift)
  }
  drawMotes(sky, r, v)
}

/** The near clouds drifting past in front of everyone. Frame path. */
export function drawNear(sky: FairylandSky, r: Quads.Quads, view: Camera.CameraView): void {
  const v = view
  Quads.setViewCamera(r, v)
  const h = v.height
  const drift = -Tuning.nearDrift * sky.time
  if (drawLayer(sky, r, v, BattleArt.cloudsNear, Tuning.nearDepth, Tuning.near.bottom * h, Tuning.near.height * h, drift, 0.9)) {
    return
  }
  const things = sky.things
  if (things === null || sky.puffs.length === 0) return
  const span = 1.7 * v.width
  for (let i = 0; i < 3; i++) {
    const base = v.x * (1 - Tuning.nearDepth) + drift + (i * span) / 3
    const x = v.x - span / 2 + positiveMod(base - (v.x - span / 2), span)
    const f = sky.puffs[(i * 2 + 1) % sky.puffs.length]
    CloudsArt.skyFrame(r, things.texture, f, x, (0.52 + 0.06 * i) * h, 2.4, Color.WHITE, 0.85)
  }
}

/** One painted layer, looping sideways: `height` tall with its bottom at `bottom`, moving
 *  `depth` of the camera's move (plus its own `drift`). False when it isn't painted. */
function drawLayer(
  sky: FairylandSky, r: Quads.Quads, v: Camera.CameraView, name: string, depth: number, bottom: number, height: number,
  drift = 0, alpha = 1,
): boolean {
  const tex = sky.layers.get(name) ?? null
  if (tex === null) return false
  const tw = (height * tex.width) / tex.height
  const base = v.x * (1 - depth) + drift
  const left = v.x - v.width / 2
  let x = left + positiveMod(base - left, tw) - tw
  const y = bottom - height / 2
  while (x - tw / 2 < left + v.width + tw) {
    Quads.image(r, tex, x, y, tw + 1, height, 0, 0, 1, 1, Color.WHITE, alpha)
    x += tw
  }
  return true
}

const SKY_TOP = Color.rgb(150, 196, 250)
const SKY_HORIZON = Color.rgb(255, 240, 220)
const SUN_GLOW = Color.rgba(255, 246, 200, 0.75)
const SUN = Color.rgba(255, 252, 230, 0.95)
const SUN_RAY = Color.rgba(255, 244, 200, 0.18)
const band = Color.rgba(0, 0, 0, 0)

function drawSky(sky: FairylandSky, r: Quads.Quads, v: Camera.CameraView): void {
  const h = v.height
  const w = v.width
  const cx = v.x * (1 - Tuning.skyDepth) + Tuning.skyDepth * v.x
  const painted = sky.layers.get(BattleArt.sky) ?? null
  if (painted !== null) {
    const sc = Math.max((w * 1.1) / painted.width, (h * 1.04) / painted.height)
    Quads.image(r, painted, cx, -0.05 * h, painted.width * sc, painted.height * sc)
    // The painted sky has its own sun and rays.
    return
  }
  // A gradient: deep blue up top to warm cream at the horizon.
  const bands = 6
  for (let k = 0; k < bands; k++) {
    const u = k / (bands - 1)
    Quads.shape(r, Shape.box, v.x, -h / 2 + ((k + 0.5) * h) / bands, w + 4, h / bands + 4,
      Color.lerpInto(band, SKY_TOP, SKY_HORIZON, u), 1, Blend.alpha, 0)
  }
  // The sun, high on the left, and its slow rays (the painted sky has its own).
  const sunX = v.x - 0.3 * w
  const sunY = -0.36 * h
  Quads.shape(r, Shape.glow, sunX, sunY, 0.9 * h, 0.9 * h, SUN_GLOW, 1, Blend.additive, 0.4)
  Quads.shape(r, Shape.disc, sunX, sunY, 150, 150, SUN, 1, Blend.alpha, 0.85)
  for (let k = 0; k < 7; k++) {
    const a = 0.3 * sky.time + (k / 7) * TAU
    Quads.shape(r, Shape.beam, sunX + Math.cos(a) * 0.36 * h, sunY + Math.sin(a) * 0.36 * h, 0.72 * h, 90, SUN_RAY, 1,
      Blend.additive, 0, a)
  }
  const things = sky.things
  if (things === null || sky.wisps.length === 0) return
  for (let i = 0; i < 3; i++) {
    const f = sky.wisps[i % sky.wisps.length]
    const x = v.x * (1 - 0.04) + (i - 1) * 0.55 * w - 6 * sky.time
    CloudsArt.skyFrame(r, things.texture, f, v.x - w / 2 + positiveMod(x - (v.x - w / 2), 1.6 * w) - 0.3 * w,
      (-0.34 + 0.1 * i) * h, 1.1, Color.WHITE, 0.6)
  }
}

const rng = Rng.create(0)
const PEAK_HAZE = Color.rgb(150, 160, 214)
const SNOW = Color.rgb(250, 252, 255)
const PEAK_FADE = Color.rgba(255, 240, 230, 0.2)

/** Far snowy peaks: rows of turned squares half sunk below the horizon, snow on their tips. */
function drawPeaks(r: Quads.Quads, v: Camera.CameraView, horizon: number): void {
  const spacing = 520
  const base = v.x * (1 - Tuning.peaksDepth)
  const left = v.x - v.width / 2 - spacing
  let i = Math.floor((left - base) / spacing)
  while (base + i * spacing < v.x + v.width / 2 + spacing) {
    Rng.seed(rng, Math.imul(i, 7919) + 17)
    const x = base + i * spacing + Rng.spread(rng, 120)
    const size = Rng.range(rng, 420, 640)
    const top = horizon - size * 0.62
    Quads.shape(r, Shape.box, x, top + size * 0.71, size, size, PEAK_HAZE, 1, Blend.alpha, 0.06, Math.PI / 4)
    Quads.shape(r, Shape.box, x, top + size * 0.2, size * 0.24, size * 0.24, SNOW, 1, Blend.alpha, 0.06, Math.PI / 4)
    i += 1
  }
  Quads.shape(r, Shape.fade, v.x, horizon - 40, v.width + 4, 160, PEAK_FADE)
}

const HILLS_BACK = Color.rgb(140, 196, 150)
const HILL = Color.rgb(128, 188, 140)
const TREE = Color.rgb(70, 140, 96)

/** Rolling woodland hills with dark little trees. */
function drawHills(r: Quads.Quads, v: Camera.CameraView, horizon: number): void {
  const spacing = 420
  const base = v.x * (1 - Tuning.hillsDepth)
  const left = v.x - v.width / 2 - spacing
  let i = Math.floor((left - base) / spacing)
  Quads.shape(r, Shape.box, v.x, horizon + 0.25 * v.height, v.width + 4, 0.5 * v.height, HILLS_BACK, 1, Blend.alpha, 0)
  while (base + i * spacing < v.x + v.width / 2 + spacing) {
    Rng.seed(rng, Math.imul(i, 104_729) + 3)
    const x = base + i * spacing
    const w = Rng.range(rng, 560, 760)
    Quads.shape(r, Shape.disc, x, horizon + 90, w, 230, HILL, 1, Blend.alpha, 0.85)
    for (let k = 0; k < 4; k++) {
      Quads.shape(r, Shape.disc, x + Rng.spread(rng, 0.35 * w), horizon + 40 + Rng.range(rng, 0, 60) + k * 6, 46, 70, TREE, 1,
        Blend.alpha, 0.85)
    }
    i += 1
  }
}

const LANDS = Color.rgb(146, 210, 120)
const MEADOW_LIGHT = Color.rgb(176, 226, 120)
const MEADOW_DARK = Color.rgb(120, 196, 110)
const BROOK = Color.rgb(160, 210, 250)
const WALL = Color.rgb(250, 236, 214)
const ROOF = Color.rgb(220, 90, 110)
const FAIRY = Color.rgba(255, 250, 220, 0.9)
const flower = Color.rgba(0, 0, 0, 0)

/** The lands below: meadows, a winding brook, little houses and twinkling fairies. */
function drawLands(sky: FairylandSky, r: Quads.Quads, v: Camera.CameraView): void {
  const h = v.height
  Quads.shape(r, Shape.box, v.x, 0.38 * h, v.width + 4, 0.36 * h, LANDS, 1, Blend.alpha, 0)
  const spacing = 360
  const base = v.x * (1 - Tuning.landsDepth)
  const left = v.x - v.width / 2 - spacing
  let i = Math.floor((left - base) / spacing)
  while (base + i * spacing < v.x + v.width / 2 + spacing) {
    Rng.seed(rng, Math.imul(i, 15_485_863) + 11)
    drawLandPatch(sky, r, base + i * spacing, h, i)
    i += 1
  }
}

/** A meadow patch, the brook, flowers, sometimes a little house, a twinkling fairy (from `rng`). */
function drawLandPatch(sky: FairylandSky, r: Quads.Quads, x: number, h: number, i: number): void {
  Quads.shape(r, Shape.disc, x, 0.3 * h + Rng.spread(rng, 30), 380, 110, Rng.chance(rng, 0.5) ? MEADOW_LIGHT : MEADOW_DARK, 1,
    Blend.alpha, 0.85)
  Quads.shape(r, Shape.disc, x + 60, 0.27 * h + 40 * Math.sin(i * 1.3), 300, 26, BROOK, 1, Blend.alpha, 0.85,
    0.2 * Math.sin(i * 0.9))
  for (let k = 0; k < 3; k++) {
    Quads.shape(r, Shape.disc, x + Rng.spread(rng, 170), 0.32 * h + Rng.spread(rng, 40), 18, 18,
      Color.hslInto(flower, Rng.next(rng), 0.8, 0.7), 1, Blend.alpha, 0.85)
  }
  if (Rng.chance(rng, 0.4)) {
    const hx = x + Rng.spread(rng, 120)
    const hy = 0.26 * h
    Quads.shape(r, Shape.box, hx, hy, 46, 40, WALL, 1, Blend.alpha, 0.2)
    Quads.shape(r, Shape.box, hx, hy - 30, 40, 40, ROOF, 1, Blend.alpha, 0.2, Math.PI / 4)
  }
  const tw = 0.5 + 0.5 * Math.sin(3 * sky.time + i)
  Quads.shape(r, Shape.sparkle, x + Rng.spread(rng, 150), 0.22 * h + Rng.spread(rng, 50), 40 * tw, 40 * tw, FAIRY, 1,
    Blend.additive)
}

/** The bank of cloud from the clouds' painted puffs: thick in places, thin in others, gone in
 *  others (a slow pattern along the world). */
function drawBankPuffs(sky: FairylandSky, r: Quads.Quads, v: Camera.CameraView, drift: number): void {
  const things = sky.things
  if (things === null || sky.puffs.length === 0) return
  const spacing = 300
  const base = v.x * (1 - Tuning.bankDepth) + drift
  const left = v.x - v.width / 2 - 2 * spacing
  let i = Math.floor((left - base) / spacing)
  while (base + i * spacing < v.x + v.width / 2 + 2 * spacing) {
    // How thick the bank is here: 0 clear … 1 covered.
    const cover = sat(0.5 + 0.55 * Math.sin(i * 0.21) + 0.3 * Math.sin(i * 0.53 + 1.7))
    Rng.seed(rng, Math.imul(i, 2_654_435) + 5)
    if (Rng.next(rng) < cover) {
      const f = sky.puffs[Rng.int(rng, sky.puffs.length)]
      CloudsArt.skyFrame(r, things.texture, f, base + i * spacing + Rng.spread(rng, 60), v.height * (0.3 + 0.12 * Rng.next(rng)),
        1.2 + 0.8 * cover, Color.WHITE, 0.95)
    }
    i += 1
  }
}

const MOTE = Color.rgba(255, 250, 225, 0.85)

/** Sparkles drifting in the sunshine (worked out from the clock: nothing to keep). */
function drawMotes(sky: FairylandSky, r: Quads.Quads, v: Camera.CameraView): void {
  const time = sky.time
  for (let i = 0; i < Tuning.motes; i++) {
    Rng.seed(rng, i * 977 + 1)
    const speed = Rng.range(rng, 20, 60)
    const span = v.width * 1.2
    const x = v.x - span / 2 + positiveMod(Rng.range(rng, 0, span) - speed * time - v.x * 0.6, span)
    const y = v.height * Rng.range(rng, -0.45, 0.4) + 30 * Math.sin(time * Rng.range(rng, 0.5, 1.2) + i)
    const tw = 0.5 + 0.5 * Math.sin(time * Rng.range(rng, 2, 5) + i)
    const s = Rng.range(rng, 18, 44) * tw
    Quads.shape(r, Shape.sparkle, x, y, s, s, MOTE, 1, Blend.additive, 0, 0.4 * time)
  }
}

/** `a` modulo `m`, always 0 ≤ result < m. */
export function positiveMod(a: number, m: number): number {
  const r = a % m
  return r < 0 ? r + m : r
}
