// Level 5 (The Castle Gardens): rich multi-layer parallax Castle Gardens backdrop.
// Draws the 5 painted parallax textures (`garden-sky`, `garden-spires`, `garden-castle`,
// `garden-hedges`, `garden-ground`) when available, and falls back to a charming procedural
// fairytale castle scene (pink rooftops, arched windows, spiral turrets, waving banners,
// royal hedges, fountains, and lush flowerbeds) before the painted textures arrive.
import { f32Add, lerp } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import type * as GardenArt from './gardenArt'

export const Tuning = {
  /** Camera rest y (same ground framing as Level 1's meadow). */
  restY: -335,
  /** Gentle parallax factors back to front: sky, far spires, mid castle, near hedges, ground. */
  skyFactorX: 0.02,
  skyFactorY: 0.03,
  spiresFactorX: 0.07,
  spiresFactorY: 0.06,
  castleFactorX: 0.16,
  castleFactorY: 0.14,
  hedgesFactorX: 0.34,
  hedgesFactorY: 0.26,
  /** Meadow-compatible layer scale & ground cobblestone path row (2172×724, path centre at row 405). */
  skyScale: 1080 / 724,
  groundScale: 1.474,
  groundRow: 405,
} as const

export type GardenBackdrop = {
  readonly scenes: GardenArt.GardenScenes
  time: number
}

export function create(scenes: GardenArt.GardenScenes): GardenBackdrop {
  return { scenes, time: 0 }
}

export function update(backdrop: GardenBackdrop, dt: number): void {
  backdrop.time = f32Add(backdrop.time, dt)
}

/** Draws all 5 parallax layers of the Castle Gardens, back to front. Frame path (zero allocs). */
export function draw(backdrop: GardenBackdrop, r: Quads.Quads, view: Camera.CameraView): void {
  // Game.render calls drawBackdrop before Quads.setViewCamera: switch into world camera space first.
  Quads.setViewCamera(r, view)
  const s = backdrop.scenes
  const t = backdrop.time

  // 1. Sky
  if (s.sky !== null) {
    drawTiled(r, s.sky, view, Tuning.skyScale, -875, Tuning.skyFactorX, Tuning.skyFactorY)
  } else {
    drawProceduralSky(r, view, t)
  }

  // 2. Far castle spires, pink rooftops & banners
  if (s.spires !== null) {
    drawTiled(r, s.spires, view, 1.48, -860, Tuning.spiresFactorX, Tuning.spiresFactorY)
  } else {
    drawProceduralSpires(r, view, t)
  }

  // 3. Mid-ground grand castle walls, arched windows, spiral towers & fluttering banners
  if (s.castle !== null) {
    drawTiled(r, s.castle, view, 1.56, -975, Tuning.castleFactorX, Tuning.castleFactorY)
  } else {
    drawProceduralCastle(r, view, t)
  }

  // 4. Near royal gardens: manicured hedges, arches, fountains & blooming flowerbeds
  if (s.hedges !== null) {
    drawTiled(r, s.hedges, view, 1.38, -885, Tuning.hedgesFactorX, Tuning.hedgesFactorY)
  } else {
    drawProceduralHedges(r, view, t)
  }

  // 5. Foreground garden ground lawn & cobblestone path (path centre at y = 0)
  if (s.ground !== null) {
    drawTiled(r, s.ground, view, Tuning.groundScale, -Tuning.groundRow * Tuning.groundScale, 1, 1)
  } else {
    drawProceduralGround(r, view)
  }
}

/** Draws a horizontally tiled parallax texture covering the full camera view. */
function drawTiled(
  r: Quads.Quads, tex: Texture.Texture, view: Camera.CameraView, scale: number, topAtRest: number,
  factorX: number, factorY: number,
): void {
  const tileW = tex.width * scale
  const tileH = tex.height * scale
  if (tileW <= 1 || tileH <= 1) return
  const yTop = topAtRest + (view.y - Tuning.restY) * (1 - factorY)
  const cy = yTop + tileH * 0.5
  const leftEdge = view.x - view.width * 0.5
  const rightEdge = view.x + view.width * 0.5
  const offset = view.x * (1 - factorX)
  const firstTile = Math.floor((leftEdge - offset) / tileW) - 1
  const lastTile = Math.ceil((rightEdge - offset) / tileW) + 1
  for (let i = firstTile; i <= lastTile; i++) {
    const cx = offset + (i + 0.5) * tileW
    Quads.image(r, tex, cx, cy, tileW, tileH)
  }
}

// MARK: Procedural fairytale castle garden fallback (zero allocations on frame path)

const SKY_TOP = Color.rgb(138, 198, 255)
const SKY_MID = Color.rgb(198, 224, 255)
const SKY_WARM = Color.rgb(255, 232, 240)
const SUN_GLOW = Color.rgba(255, 246, 206, 0.65)
const CLOUD_COLOR = Color.rgba(255, 252, 255, 0.85)

const FAR_WALL = Color.rgb(225, 212, 242)
const FAR_SHADE = Color.rgb(204, 188, 230)
const FAR_PINK = Color.rgb(245, 160, 204)
const FAR_GOLD = Color.rgb(255, 226, 134)

const CASTLE_STONE = Color.rgb(248, 240, 246)
const CASTLE_TRIM = Color.rgb(230, 212, 232)
const CASTLE_ROOF = Color.rgb(244, 118, 178)
const CASTLE_ROOF_LIGHT = Color.rgb(255, 162, 206)
const SPIRAL_STRIPE = Color.rgb(235, 198, 238)
const WINDOW_FRAME = Color.rgb(196, 164, 214)
const WINDOW_GLASS = Color.rgb(122, 188, 246)
const WINDOW_GLINT = Color.rgba(255, 248, 226, 0.72)

const BANNER_PINK = Color.rgb(250, 108, 168)
const BANNER_GOLD = Color.rgb(255, 214, 96)
const BANNER_MINT = Color.rgb(112, 222, 196)
const BANNER_LILAC = Color.rgb(186, 132, 248)
const BANNERS: readonly Color.Color[] = [BANNER_PINK, BANNER_GOLD, BANNER_MINT, BANNER_LILAC]

const HEDGE_BACK = Color.rgb(74, 168, 104)
const HEDGE_FRONT = Color.rgb(94, 194, 116)
const HEDGE_LIGHT = Color.rgb(138, 218, 134)
const ARCH_STONE = Color.rgb(242, 234, 238)
const FOUNTAIN_WATER = Color.rgba(146, 226, 255, 0.85)

const GRASS_TOP = Color.rgb(114, 206, 106)
const GRASS_DEEP = Color.rgb(72, 158, 82)
const PATH_STONE = Color.rgb(232, 218, 198)
const PATH_EDGE = Color.rgb(206, 188, 168)

const FLOWER_COLORS: readonly Color.Color[] = [
  Color.rgb(255, 124, 182),
  Color.rgb(255, 216, 98),
  Color.rgb(198, 138, 255),
  Color.rgb(255, 156, 116),
]

function drawProceduralSky(r: Quads.Quads, view: Camera.CameraView, t: number): void {
  const w = view.width + 64
  const h = view.height + 64
  // Layered pastel morning sky bands.
  Quads.shape(r, Shape.box, view.x, view.y - h * 0.25, w, h * 0.56, SKY_TOP)
  Quads.shape(r, Shape.box, view.x, view.y + h * 0.05, w, h * 0.45, SKY_MID)
  Quads.shape(r, Shape.box, view.x, view.y + h * 0.28, w, h * 0.34, SKY_WARM)

  // Warm fairytale sun glow.
  const sunX = view.x - view.width * 0.24 - view.x * Tuning.skyFactorX * 0.25
  const sunY = view.y - view.height * 0.28
  Quads.shape(r, Shape.glow, sunX, sunY, 540, 540, SUN_GLOW, 1, Blend.additive, 0.75)

  // Soft drifting clouds.
  const span = 1800
  const scroll = view.x * (1 - Tuning.skyFactorX) + t * 14
  const start = Math.floor((view.x - view.width * 0.6 - scroll) / span) - 1
  const end = Math.ceil((view.x + view.width * 0.6 - scroll) / span) + 1
  for (let i = start; i <= end; i++) {
    const bx = scroll + i * span
    drawCloud(r, bx + 220, view.y - 340, 1.0)
    drawCloud(r, bx + 860, view.y - 420, 0.85)
    drawCloud(r, bx + 1420, view.y - 290, 1.1)
  }
}

function drawCloud(r: Quads.Quads, x: number, y: number, s: number): void {
  Quads.shape(r, Shape.disc, x, y, 220 * s, 72 * s, CLOUD_COLOR)
  Quads.shape(r, Shape.disc, x - 62 * s, y - 16 * s, 128 * s, 68 * s, CLOUD_COLOR)
  Quads.shape(r, Shape.disc, x + 54 * s, y - 20 * s, 140 * s, 74 * s, CLOUD_COLOR)
}

function drawProceduralSpires(r: Quads.Quads, view: Camera.CameraView, t: number): void {
  const span = 1400
  const offset = view.x * (1 - Tuning.spiresFactorX)
  const baseY = -120 + (view.y - Tuning.restY) * (1 - Tuning.spiresFactorY)
  const first = Math.floor((view.x - view.width * 0.6 - offset) / span) - 1
  const last = Math.ceil((view.x + view.width * 0.6 - offset) / span) + 1
  for (let i = first; i <= last; i++) {
    const bx = offset + i * span
    // Distant fairytale spires with pink conical roofs & fluttering pennants.
    drawFarTower(r, bx + 180, baseY, 120, 440, t, i * 3)
    drawFarTower(r, bx + 540, baseY, 160, 560, t, i * 3 + 1)
    drawFarTower(r, bx + 980, baseY, 130, 480, t, i * 3 + 2)
    // Connecting distant curtain wall.
    Quads.shape(r, Shape.box, bx + 580, baseY - 110, 920, 220, FAR_SHADE)
  }
}

function drawFarTower(r: Quads.Quads, x: number, baseY: number, w: number, h: number, t: number, seed: number): void {
  Quads.shape(r, Shape.box, x, baseY - h * 0.5, w, h, FAR_WALL)
  // Pink spire cone built from tapered rounded tiers.
  const roofBase = baseY - h
  for (let k = 0; k < 5; k++) {
    const u = k / 5
    const rw = lerp(w * 1.24, w * 0.16, u)
    const ry = roofBase - k * 34 - 16
    Quads.shape(r, Shape.box, x, ry, rw, 44, FAR_PINK)
  }
  // Golden finial & waving banner.
  const tipY = roofBase - 196
  Quads.shape(r, Shape.star, x, tipY, 26, 26, FAR_GOLD)
  const wave = Math.sin(t * 3.4 + seed) * 10
  Quads.shape(r, Shape.box, x + 36, tipY + 14 + wave * 0.35, 68, 22, BANNERS[Math.abs(seed) % BANNERS.length]!, 1, Blend.alpha, 0.92, wave * 0.015)
}

function drawProceduralCastle(r: Quads.Quads, view: Camera.CameraView, t: number): void {
  const span = 1600
  const offset = view.x * (1 - Tuning.castleFactorX)
  const baseY = -40 + (view.y - Tuning.restY) * (1 - Tuning.castleFactorY)
  const first = Math.floor((view.x - view.width * 0.6 - offset) / span) - 1
  const last = Math.ceil((view.x + view.width * 0.6 - offset) / span) + 1
  for (let i = first; i <= last; i++) {
    const bx = offset + i * span
    // Main storybook palace wall.
    Quads.shape(r, Shape.box, bx + 500, baseY - 220, 820, 440, CASTLE_STONE)
    Quads.shape(r, Shape.box, bx + 500, baseY - 435, 850, 26, CASTLE_TRIM)

    // Arched castle windows across the facade.
    for (let w = 0; w < 4; w++) {
      drawArchedWindow(r, bx + 220 + w * 186, baseY - 260, 74, 134)
    }

    // Left spiral turret with pink rooftop & banner.
    drawSpiralTurret(r, bx + 110, baseY, 170, 560, t, i * 2)
    // Right grand spiral tower with pink rooftop & festive banners.
    drawSpiralTurret(r, bx + 920, baseY, 196, 640, t, i * 2 + 1)

    // Festive garland bunting draping between the two towers!
    for (let b = 0; b < 7; b++) {
      const u = (b + 0.5) / 7
      const gx = lerp(bx + 190, bx + 830, u)
      const sag = 4 * u * (1 - u) * 74
      const sway = Math.sin(t * 2.8 + b * 0.7) * 4
      const gy = baseY - 420 + sag + sway
      Quads.shape(r, Shape.disc, gx, gy, 42, 46, BANNERS[(b + Math.abs(i)) % BANNERS.length]!)
    }
  }
}

function drawSpiralTurret(r: Quads.Quads, x: number, baseY: number, w: number, h: number, t: number, seed: number): void {
  // Tower shaft.
  Quads.shape(r, Shape.box, x, baseY - h * 0.5, w, h, CASTLE_STONE)
  Quads.shape(r, Shape.box, x - w * 0.36, baseY - h * 0.5, w * 0.24, h, CASTLE_TRIM, 1, Blend.alpha, 0.55)
  // Decorative spiral ribbon bands wrapping upward!
  for (let s = 0; s < 5; s++) {
    const sy = baseY - 90 - s * 102
    Quads.shape(r, Shape.box, x, sy, w * 1.04, 24, SPIRAL_STRIPE, 1, Blend.alpha, 0.78, -0.22)
  }
  // Ornate upper castle window.
  drawArchedWindow(r, x, baseY - h + 150, 66, 120)
  // Balcony parapet.
  Quads.shape(r, Shape.box, x, baseY - h, w * 1.22, 34, CASTLE_TRIM)
  // Tall pink conical rooftop.
  const roofBase = baseY - h - 14
  for (let k = 0; k < 6; k++) {
    const u = k / 6
    const rw = lerp(w * 1.32, w * 0.14, u)
    const ry = roofBase - k * 34 - 16
    Quads.shape(r, Shape.box, x, ry, rw, 46, k % 2 === 0 ? CASTLE_ROOF : CASTLE_ROOF_LIGHT)
  }
  // Golden pole & fluttering castle banner.
  const tipY = roofBase - 224
  Quads.shape(r, Shape.box, x, tipY - 26, 8, 66, FAR_GOLD)
  Quads.shape(r, Shape.star, x, tipY - 62, 30, 30, FAR_GOLD)
  const wave = Math.sin(t * 4.0 + seed) * 12
  Quads.shape(r, Shape.box, x + 48, tipY - 40 + wave * 0.3, 92, 28, BANNERS[Math.abs(seed) % BANNERS.length]!, 1, Blend.alpha, 0.96, wave * 0.018)
  // Hanging vertical pennant banner on the tower wall.
  const hangSway = Math.sin(t * 2.2 + seed) * 0.04
  Quads.shape(r, Shape.box, x, baseY - h + 46, 36, 98, BANNERS[(Math.abs(seed) + 1) % BANNERS.length]!, 1, Blend.alpha, 0.94, hangSway)
  Quads.shape(r, Shape.star, x, baseY - h + 44, 18, 18, FAR_GOLD)
}

function drawArchedWindow(r: Quads.Quads, x: number, y: number, w: number, h: number): void {
  // Stone frame.
  Quads.shape(r, Shape.disc, x, y - h * 0.25, w + 16, w + 16, WINDOW_FRAME)
  Quads.shape(r, Shape.box, x, y + h * 0.1, w + 16, h * 0.75, WINDOW_FRAME)
  // Sky-lit stained glass pane.
  Quads.shape(r, Shape.disc, x, y - h * 0.25, w, w, WINDOW_GLASS)
  Quads.shape(r, Shape.box, x, y + h * 0.1, w, h * 0.72, WINDOW_GLASS)
  // Mullion cross & warm sunlit glint.
  Quads.shape(r, Shape.box, x, y, 6, h * 0.85, CASTLE_STONE)
  Quads.shape(r, Shape.box, x, y - h * 0.12, w, 6, CASTLE_STONE)
  Quads.shape(r, Shape.disc, x - w * 0.18, y - h * 0.26, w * 0.28, w * 0.28, WINDOW_GLINT)
}

function drawProceduralHedges(r: Quads.Quads, view: Camera.CameraView, t: number): void {
  const span = 1200
  const offset = view.x * (1 - Tuning.hedgesFactorX)
  const baseY = 18 + (view.y - Tuning.restY) * (1 - Tuning.hedgesFactorY)
  const first = Math.floor((view.x - view.width * 0.6 - offset) / span) - 1
  const last = Math.ceil((view.x + view.width * 0.6 - offset) / span) + 1
  for (let i = first; i <= last; i++) {
    const bx = offset + i * span
    // Lush rolling castle hedges.
    for (let h = 0; h < 6; h++) {
      const hx = bx + h * 200
      Quads.shape(r, Shape.disc, hx, baseY - 78, 250, 195, HEDGE_BACK)
      Quads.shape(r, Shape.disc, hx + 90, baseY - 58, 230, 155, HEDGE_FRONT)
      Quads.shape(r, Shape.disc, hx + 40, baseY - 122, 110, 62, HEDGE_LIGHT, 1, Blend.alpha, 0.5)
    }
    // Garden stone archway & sparkling fountain every span.
    const ax = bx + 420
    Quads.shape(r, Shape.box, ax - 76, baseY - 105, 34, 190, ARCH_STONE)
    Quads.shape(r, Shape.box, ax + 76, baseY - 105, 34, 190, ARCH_STONE)
    Quads.shape(r, Shape.box, ax, baseY - 196, 192, 42, ARCH_STONE)
    // Sparkling fountain beside the arch.
    const fx = bx + 860
    Quads.shape(r, Shape.box, fx, baseY - 26, 164, 44, ARCH_STONE)
    Quads.shape(r, Shape.box, fx, baseY - 72, 32, 76, ARCH_STONE)
    Quads.shape(r, Shape.box, fx, baseY - 106, 98, 26, ARCH_STONE)
    const splash = Math.sin(t * 6.5 + i) * 10
    Quads.shape(r, Shape.disc, fx, baseY - 134 + splash * 0.4, 54, 46, FOUNTAIN_WATER)
    Quads.shape(r, Shape.disc, fx - 34, baseY - 88, 24, 56, FOUNTAIN_WATER, 1, Blend.alpha, 0.72, 0.25)
    Quads.shape(r, Shape.disc, fx + 34, baseY - 88, 24, 56, FOUNTAIN_WATER, 1, Blend.alpha, 0.72, -0.25)

    // Colorful garden flowerbeds along the hedge base.
    for (let f = 0; f < 10; f++) {
      const flx = bx + 70 + f * 112
      const fly = baseY - 28 - (f % 3) * 16
      const col = FLOWER_COLORS[(f + Math.abs(i)) % FLOWER_COLORS.length]!
      const bob = Math.sin(t * 2.4 + f) * 3
      Quads.shape(r, Shape.disc, flx, fly + bob, 26, 26, col)
      Quads.shape(r, Shape.disc, flx, fly + bob, 10, 10, FAR_GOLD)
    }
  }
}

function drawProceduralGround(r: Quads.Quads, view: Camera.CameraView): void {
  const w = view.width + 128
  // Manicured castle lawn & deep foreground grass below y = 0.
  Quads.shape(r, Shape.box, view.x, 155, w, 310, GRASS_DEEP)
  Quads.shape(r, Shape.box, view.x, 18, w, 56, GRASS_TOP)
  // Charming cobblestone garden path right along the walking line.
  Quads.shape(r, Shape.box, view.x, 22, w, 28, PATH_EDGE)
  Quads.shape(r, Shape.box, view.x, 20, w, 20, PATH_STONE)
  const step = 110
  const first = Math.floor((view.x - view.width * 0.55) / step)
  const last = Math.ceil((view.x + view.width * 0.55) / step)
  for (let i = first; i <= last; i++) {
    const sx = i * step
    Quads.shape(r, Shape.box, sx, 22, 68, 12, CASTLE_STONE, 1, Blend.alpha, 0.65)
    // Tiny grass & flower tufts along the lawn edge.
    const fCol = FLOWER_COLORS[Math.abs(i) % FLOWER_COLORS.length]!
    Quads.shape(r, Shape.disc, sx + 38, 48 + (Math.abs(i) % 3) * 8, 18, 18, fCol, 1, Blend.alpha, 0.85)
    Quads.shape(r, Shape.disc, sx + 38, 48 + (Math.abs(i) % 3) * 8, 7, 7, FAR_GOLD)
  }
}
