// Level 5 (The Castle Gardens): floating garden platforms, enchanted carrot patches,
// harvest pop animations, and Rhonoa's picnic basket beacon.
import { f32Add, lerp, sat, smoothstep, TAU } from '../../engine/core/math'
import type * as Terrain from '../../engine/physics/terrain'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import type * as GardenArt from './gardenArt'

export type PlatformKind = 'stone' | 'flowerbox' | 'bannerLedge'
export type PatchTier = 'ground' | 'floating' | 'golden'

export type GardenPlatform = {
  readonly kind: PlatformKind
  /** Centre x, walking surface y, and full walkable width, world units. */
  readonly x: number
  readonly baseY: number
  readonly width: number
  /** Gentle float bob amplitude and phase (radians). */
  readonly bob: number
  readonly phase: number
  /** Mutable `Terrain.Platform` record registered in `terrain.platforms`. */
  readonly surface: MutablePlatform
}

type MutablePlatform = {
  left: number
  right: number
  y: number
  moved: number
  movedY: number
}

export type CarrotPatch = {
  readonly id: number
  readonly x: number
  /** Base y of the patch (0 on the ground, or its platform's `baseY`). */
  readonly baseY: number
  /** Index into `course.platforms`, or -1 when on the ground. */
  readonly platformIndex: number
  readonly tier: PatchTier
  /** How many carrots this patch yields when read. */
  readonly carrots: number
  /** World y updated each step (tracks its floating platform if any). */
  y: number
  harvested: boolean
  /** Seconds since harvested (0 while unharvested). */
  harvestTime: number
  /** Proximity highlight 0 … 1 when Crystal is close enough to read it. */
  highlight: number
}

export type FlyingCarrot = {
  active: boolean
  golden: boolean
  fromX: number
  fromY: number
  toX: number
  toY: number
  time: number
  duration: number
  arc: number
  spin: number
}

export const Tuning = {
  /** Horizontal bounds of the Castle Gardens playfield, world units. */
  leftWall: -560,
  rightWall: 4720,
  /** Where Rhonoa's picnic spot sits in the courtyard (cleanly between Crystal and Rhonoa). */
  basketX: 380,
  basketY: 0,
  /** Minimum carrots before Crystal can return to feed Rhonoa (she may keep hunting for more!). */
  minCarrots: 6,
  /** How close Crystal's centre must be to trigger a carrot patch, world units. */
  patchReachX: 125,
  patchReachY: 165,
  /** How close Crystal must be to Rhonoa's picnic basket to start the finale, world units. */
  basketReachX: 165,
  basketReachY: 190,
  /** Floating platform gentle bob speed (rad/s). */
  bobRate: 1.35,
  /** Pool size for airborne harvested carrots. */
  maxFlying: 16,
  /** Harvest pop flight duration, seconds. */
  flyDuration: 0.95,
} as const

export type GardenCourse = {
  readonly platforms: readonly GardenPlatform[]
  readonly patches: readonly CarrotPatch[]
  readonly flying: readonly FlyingCarrot[]
  readonly totalCarrots: number
  time: number
}

type PlatformSpec = {
  readonly kind: PlatformKind
  readonly x: number
  readonly y: number
  readonly width: number
  readonly bob: number
  readonly phase: number
}

type PatchSpec = {
  readonly x: number
  readonly platformIndex: number
  readonly tier: PatchTier
  readonly carrots: number
}

/** Hand-crafted Castle Gardens layout: gentle stone steps, vine-draped flowerboxes, and castle-window ledges. */
const PLATFORM_SPECS: readonly PlatformSpec[] = [
  // First garden section (easy hops right after the courtyard)
  { kind: 'stone', x: 1080, y: -210, width: 320, bob: 7, phase: 0.4 },
  { kind: 'flowerbox', x: 1520, y: -410, width: 320, bob: 9, phase: 1.4 },
  { kind: 'bannerLedge', x: 1960, y: -610, width: 310, bob: 10, phase: 2.3 },
  // Middle castle courtyard & fountain promenade
  { kind: 'stone', x: 2480, y: -240, width: 330, bob: 8, phase: 3.1 },
  { kind: 'flowerbox', x: 2940, y: -460, width: 320, bob: 10, phase: 4.0 },
  { kind: 'bannerLedge', x: 3380, y: -650, width: 320, bob: 11, phase: 4.9 },
  // Far royal conservatory terrace
  { kind: 'stone', x: 3860, y: -260, width: 330, bob: 8, phase: 5.5 },
  { kind: 'bannerLedge', x: 4260, y: -530, width: 340, bob: 10, phase: 0.9 },
]

/** 10 Enchanted Carrot Patches: 4 ground (2 each), 3 mid floating (3 each), 3 high golden (4 each) = 29 max carrots! */
const PATCH_SPECS: readonly PatchSpec[] = [
  // Ground flowerbeds (easy walk)
  { x: 920, platformIndex: -1, tier: 'ground', carrots: 2 },
  { x: 1620, platformIndex: -1, tier: 'ground', carrots: 2 },
  { x: 2740, platformIndex: -1, tier: 'ground', carrots: 2 },
  { x: 3920, platformIndex: -1, tier: 'ground', carrots: 2 },
  // Mid floating platforms (hop or flutter)
  { x: 1080, platformIndex: 0, tier: 'floating', carrots: 3 },
  { x: 2480, platformIndex: 3, tier: 'floating', carrots: 3 },
  { x: 2940, platformIndex: 4, tier: 'floating', carrots: 3 },
  // High castle-window & banner ledges (golden carrots!)
  { x: 1960, platformIndex: 2, tier: 'golden', carrots: 4 },
  { x: 3380, platformIndex: 5, tier: 'golden', carrots: 4 },
  { x: 4260, platformIndex: 7, tier: 'golden', carrots: 4 },
]

export function create(): GardenCourse {
  const platforms: GardenPlatform[] = PLATFORM_SPECS.map((s) => ({
    kind: s.kind,
    x: s.x,
    baseY: s.y,
    width: s.width,
    bob: s.bob,
    phase: s.phase,
    surface: { left: s.x - s.width * 0.5, right: s.x + s.width * 0.5, y: s.y, moved: 0, movedY: 0 },
  }))
  const patches: CarrotPatch[] = PATCH_SPECS.map((s, id) => {
    const baseY = s.platformIndex >= 0 ? platforms[s.platformIndex]!.baseY : 0
    return {
      id, x: s.x, baseY, platformIndex: s.platformIndex, tier: s.tier, carrots: s.carrots,
      y: baseY, harvested: false, harvestTime: 0, highlight: 0,
    }
  })
  const flying: FlyingCarrot[] = Array.from({ length: Tuning.maxFlying }, () => ({
    active: false, golden: false, fromX: 0, fromY: 0, toX: 0, toY: 0, time: 0,
    duration: Tuning.flyDuration, arc: 180, spin: 0,
  }))
  let totalCarrots = 0
  for (const p of patches) totalCarrots += p.carrots
  return { platforms, patches, flying, totalCarrots, time: 0 }
}

/** Registers every floating garden platform into `terrain.platforms`. Call once in `start`. */
export function attachTerrain(course: GardenCourse, terrain: Terrain.Terrain): void {
  for (const p of course.platforms) terrain.platforms.push(p.surface)
}

/** Moves floating platforms (call in `beforePlayer` so `movedY` carries Crystal cleanly). Frame path. */
export function stepPlatforms(course: GardenCourse, dt: number): void {
  course.time = f32Add(course.time, dt)
  for (let i = 0; i < course.platforms.length; i++) {
    const p = course.platforms[i]!
    const prevY = p.surface.y
    const nextY = p.baseY + Math.sin(course.time * Tuning.bobRate + p.phase) * p.bob
    p.surface.y = nextY
    p.surface.moved = 0
    p.surface.movedY = nextY - prevY
  }
  for (let i = 0; i < course.patches.length; i++) {
    const patch = course.patches[i]!
    if (patch.platformIndex >= 0) patch.y = course.platforms[patch.platformIndex]!.surface.y
    if (patch.harvested) patch.harvestTime = f32Add(patch.harvestTime, dt)
  }
}

/** Updates proximity highlights and flying carrot arcs. Frame path. */
export function update(course: GardenCourse, dt: number, playerX: number, playerY: number): void {
  const py = playerY - 120
  for (let i = 0; i < course.patches.length; i++) {
    const p = course.patches[i]!
    const near = !p.harvested
      && Math.abs(playerX - p.x) <= Tuning.patchReachX
      && Math.abs(py - (p.y - 45)) <= Tuning.patchReachY
    const target = near ? 1 : 0
    p.highlight = sat(p.highlight + (target - p.highlight) * Math.min(1, dt * 8))
  }
  for (let i = 0; i < course.flying.length; i++) {
    const c = course.flying[i]!
    if (!c.active) continue
    c.time = f32Add(c.time, dt)
    if (c.time >= c.duration) c.active = false
  }
}

/** The unharvested patch Crystal is standing beside/over, or null. Frame path. */
export function nearbyPatch(course: GardenCourse, playerX: number, playerY: number): CarrotPatch | null {
  const py = playerY - 120
  let best: CarrotPatch | null = null
  let bestDist = Infinity
  for (let i = 0; i < course.patches.length; i++) {
    const p = course.patches[i]!
    if (p.harvested) continue
    const dx = Math.abs(playerX - p.x)
    const dy = Math.abs(py - (p.y - 45))
    if (dx > Tuning.patchReachX || dy > Tuning.patchReachY) continue
    const d = dx + dy
    if (d < bestDist) {
      bestDist = d
      best = p
    }
  }
  return best
}

/** The next unharvested patch closest to `playerX` (for autopilot / gentle guidance), or null. */
export function nextUnharvested(course: GardenCourse, playerX: number): CarrotPatch | null {
  let best: CarrotPatch | null = null
  let bestDist = Infinity
  for (let i = 0; i < course.patches.length; i++) {
    const p = course.patches[i]!
    if (p.harvested) continue
    const d = Math.abs(p.x - playerX)
    if (d < bestDist) {
      bestDist = d
      best = p
    }
  }
  return best
}

/** True when Crystal is back at Rhonoa's picnic basket ready to share her carrots. */
export function atBasket(playerX: number, playerY: number): boolean {
  return Math.abs(playerX - Tuning.basketX) <= Tuning.basketReachX
    && Math.abs(playerY - Tuning.basketY) <= Tuning.basketReachY
}

/** Marks `patch` harvested and launches its sparkling carrots toward the basket/target point. */
export function harvest(course: GardenCourse, patch: CarrotPatch, targetX: number, targetY: number): number {
  if (patch.harvested) return 0
  patch.harvested = true
  patch.harvestTime = 0
  patch.highlight = 0
  const visualCount = Math.min(patch.carrots, 4)
  let spawned = 0
  for (let i = 0; i < course.flying.length && spawned < visualCount; i++) {
    const c = course.flying[i]!
    if (c.active) continue
    c.active = true
    c.golden = patch.tier === 'golden'
    c.fromX = patch.x + (spawned - (visualCount - 1) * 0.5) * 34
    c.fromY = patch.y - 38
    c.toX = targetX
    c.toY = targetY
    c.time = -spawned * 0.08
    c.duration = Tuning.flyDuration
    c.arc = 180 + spawned * 36
    c.spin = (spawned % 2 === 0 ? 1 : -1) * 5.2
    spawned += 1
  }
  return patch.carrots
}

/** How many patches remain unharvested. */
export function remainingPatches(course: GardenCourse): number {
  let count = 0
  for (let i = 0; i < course.patches.length; i++) {
    if (!course.patches[i]!.harvested) count += 1
  }
  return count
}

// MARK: Drawing (zero allocations)

const STONE_TOP = Color.rgb(240, 234, 242)
const STONE_BODY = Color.rgb(206, 194, 214)
const VINE_GREEN = Color.rgb(88, 186, 108)
const FLOWER_PINK = Color.rgb(255, 134, 192)
const FLOWER_GOLD = Color.rgb(255, 224, 108)
const BOX_CREAM = Color.rgb(252, 242, 232)
const BOX_GOLD = Color.rgb(244, 196, 98)
const BANNER_ROSE = Color.rgb(244, 106, 172)

const SOIL = Color.rgb(122, 82, 54)
const LEAF_DARK = Color.rgb(52, 166, 78)
const LEAF_LIGHT = Color.rgb(106, 218, 104)
const CARROT_ORANGE = Color.rgb(255, 132, 36)
const CARROT_TIP = Color.rgb(255, 168, 62)
const CARROT_GOLD = Color.rgb(255, 218, 72)
const GLOW_MINT = Color.rgba(164, 255, 196, 0.55)
const GLOW_GOLD = Color.rgba(255, 232, 128, 0.72)
const BASKET_BROWN = Color.rgb(198, 136, 74)
const BASKET_RIM = Color.rgb(228, 172, 106)
const CLOTH_PINK = Color.rgb(255, 168, 206)

/** Draws floating platforms, carrot patches, and Rhonoa's picnic basket behind the cast. Frame path. */
export function drawWorld(
  course: GardenCourse, r: Quads.Quads, things: GardenArt.GardenThings | null,
  collectedCarrots: number, readyForFinale: boolean,
): void {
  const t = course.time

  // 1. Floating garden platforms
  for (let i = 0; i < course.platforms.length; i++) {
    drawPlatform(r, course.platforms[i]!, things, t)
  }

  // 2. Enchanted carrot patches
  for (let i = 0; i < course.patches.length; i++) {
    drawPatch(r, course.patches[i]!, things, t)
  }

  // 3. Rhonoa's picnic basket in the courtyard
  drawBasket(r, things, collectedCarrots, readyForFinale, t)
}

/** Draws airborne harvested carrots arcing upward in front of the cast. Frame path. */
export function drawFront(course: GardenCourse, r: Quads.Quads, things: GardenArt.GardenThings | null): void {
  for (let i = 0; i < course.flying.length; i++) {
    const c = course.flying[i]!
    if (!c.active || c.time < 0) continue
    const u = sat(c.time / c.duration)
    const e = smoothstep(0, 1, u)
    const x = lerp(c.fromX, c.toX, e)
    const y = lerp(c.fromY, c.toY, e) - 4 * u * (1 - u) * c.arc
    const s = lerp(0.9, 1.15, Math.sin(u * Math.PI)) * (1 - 0.35 * u * u)
    const rot = c.spin * u
    drawCarrotIcon(r, things, x, y, 82 * s, c.golden, rot)
  }
}

function drawPlatform(
  r: Quads.Quads, p: GardenPlatform, things: GardenArt.GardenThings | null, t: number,
): void {
  const y = p.surface.y
  const frame: SkyFrame.SkyFrame | null = things === null ? null
    : p.kind === 'stone' ? things.platformStone
    : p.kind === 'flowerbox' ? things.platformFlowerbox
    : things.platformBannerLedge
  if (things !== null && frame !== null) {
    // Painted platform: anchor sits directly on the walkable top surface (`y`).
    const drawW = p.width * 1.16
    CloudsArt.atlasPart(r, things.texture, frame, p.x, y, drawW)
    return
  }

  // Soft fairytale float glow beneath platform.
  Quads.shape(r, Shape.glow, p.x, y + 32, p.width * 1.15, 92, p.kind === 'bannerLedge' ? GLOW_GOLD : GLOW_MINT, 1, Blend.additive, 0.32)

  if (p.kind === 'bannerLedge') {
    const sway = Math.sin(t * 3 + p.phase) * 0.05
    Quads.shape(r, Shape.box, p.x, y + 72, 54, 118, BANNER_ROSE, 1, Blend.alpha, 0.96, sway)
    Quads.shape(r, Shape.star, p.x, y + 74, 24, 24, FLOWER_GOLD)
    Quads.shape(r, Shape.box, p.x, y + 18, p.width, 40, BOX_GOLD)
    Quads.shape(r, Shape.box, p.x, y + 8, p.width + 12, 24, BOX_CREAM)
    return
  }

  if (p.kind === 'flowerbox') {
    Quads.shape(r, Shape.box, p.x, y + 26, p.width * 0.92, 54, BOX_CREAM)
    Quads.shape(r, Shape.box, p.x, y + 6, p.width + 8, 22, BOX_GOLD)
    for (let k = -2; k <= 2; k++) {
      const fx = p.x + k * 54
      Quads.shape(r, Shape.disc, fx, y + 24, 24, 24, k % 2 === 0 ? FLOWER_PINK : FLOWER_GOLD)
    }
    return
  }

  // Mossy stone garden step.
  Quads.shape(r, Shape.box, p.x, y + 22, p.width, 44, STONE_BODY)
  Quads.shape(r, Shape.box, p.x, y + 8, p.width + 6, 22, STONE_TOP)
  Quads.shape(r, Shape.box, p.x - p.width * 0.22, y + 26, 94, 16, VINE_GREEN, 1, Blend.alpha, 0.9, 0.14)
  Quads.shape(r, Shape.box, p.x + p.width * 0.24, y + 28, 86, 16, VINE_GREEN, 1, Blend.alpha, 0.9, -0.16)
  Quads.shape(r, Shape.disc, p.x - p.width * 0.25, y + 22, 20, 20, FLOWER_PINK)
  Quads.shape(r, Shape.disc, p.x + p.width * 0.26, y + 24, 18, 18, FLOWER_GOLD)
}

function drawPatch(
  r: Quads.Quads, patch: CarrotPatch, things: GardenArt.GardenThings | null, t: number,
): void {
  const x = patch.x
  const y = patch.y
  if (patch.harvested) {
    // Cozy harvested soil mound with lingering sparkle fade.
    Quads.shape(r, Shape.disc, x, y - 6, 92, 26, SOIL, 1, Blend.alpha, 0.72)
    return
  }

  const golden = patch.tier === 'golden'
  const pulse = 1 + 0.14 * Math.sin(t * 4.2 + patch.id)
  const glowSize = (golden ? 195 : 150) * pulse * (1 + 0.25 * patch.highlight)
  Quads.shape(r, Shape.glow, x, y - 46, glowSize, glowSize * 0.85, golden ? GLOW_GOLD : GLOW_MINT, 1, Blend.additive, 0.48 + 0.3 * patch.highlight)

  // Subtle bouncing sparkle above unharvested patch so kids spot it easily.
  const starY = y - 112 - Math.sin(t * 3.4 + patch.id) * 10
  Quads.shape(r, Shape.star, x, starY, (golden ? 36 : 26) * (1 + 0.2 * patch.highlight), (golden ? 36 : 26) * (1 + 0.2 * patch.highlight),
    golden ? CARROT_GOLD : FLOWER_GOLD, 1, Blend.additive, 0.85, t * 1.4)

  const frame = things === null ? null : (golden ? things.carrotSproutGolden : things.carrotSprout)
  if (things !== null && frame !== null) {
    const sway = Math.sin(t * 2.8 + patch.id) * 0.05
    CloudsArt.atlasPart(r, things.texture, frame, x, y, golden ? 148 : 128, null, sway)
    return
  }

  // Procedural leafy carrot top peeking out of rich garden soil!
  const sway = Math.sin(t * 2.8 + patch.id) * 0.08
  Quads.shape(r, Shape.box, x - 20, y - 46, 20, 62, LEAF_DARK, 1, Blend.alpha, 0.96, -0.35 + sway)
  Quads.shape(r, Shape.box, x + 20, y - 46, 20, 62, LEAF_DARK, 1, Blend.alpha, 0.96, 0.35 + sway)
  Quads.shape(r, Shape.box, x, y - 56, 22, 74, golden ? CARROT_GOLD : LEAF_LIGHT, 1, Blend.alpha, 0.98, sway)
  // Top shoulder of carrot peeking above soil.
  Quads.shape(r, Shape.disc, x, y - 18, 42, 26, golden ? CARROT_GOLD : CARROT_ORANGE)
  Quads.shape(r, Shape.disc, x, y - 6, 98, 30, SOIL)
}

function drawBasket(
  r: Quads.Quads, things: GardenArt.GardenThings | null, collectedCarrots: number,
  readyForFinale: boolean, t: number,
): void {
  const x = Tuning.basketX
  const y = Tuning.basketY
  if (readyForFinale) {
    const pulse = 1 + 0.16 * Math.sin(t * 5)
    Quads.shape(r, Shape.glow, x, y - 55, 250 * pulse, 210 * pulse, GLOW_GOLD, 1, Blend.additive, 0.58)
    // Floating cheerful star beacon above the basket inviting Crystal back to Rhonoa.
    const beaconY = y - 160 - Math.sin(t * 3.8) * 12
    Quads.shape(r, Shape.star, x, beaconY, 44, 44, FLOWER_GOLD, 1, Blend.additive, 0.92, t * 1.8)
  }

  // Peek collected carrots out of the basket!
  const shown = Math.min(collectedCarrots, 7)
  for (let i = 0; i < shown; i++) {
    const spread = (i - (shown - 1) * 0.5) * 16
    drawCarrotIcon(r, things, x + spread, y - 62 - (i % 2) * 8, 56, i === shown - 1 && collectedCarrots >= 10, spread * 0.012)
  }

  if (things !== null && things.picnicBasket !== null) {
    CloudsArt.atlasPart(r, things.texture, things.picnicBasket, x, y, 168)
    return
  }

  // Procedural woven picnic basket with pink cloth trim.
  Quads.shape(r, Shape.box, x, y - 34, 134, 70, BASKET_BROWN)
  Quads.shape(r, Shape.box, x, y - 64, 146, 22, CLOTH_PINK)
  Quads.shape(r, Shape.box, x, y - 56, 142, 16, BASKET_RIM)
}

/** Draws a single carrot (painted sprite or clean procedural vector carrot). Frame path. */
export function drawCarrotIcon(
  r: Quads.Quads, things: GardenArt.GardenThings | null, x: number, y: number, size: number,
  golden: boolean, rot = 0,
): void {
  const frame = things === null ? null : (golden ? things.carrotGolden : things.carrotSingle)
  if (things !== null && frame !== null) {
    CloudsArt.atlasPart(r, things.texture, frame, x, y, size, null, rot)
    return
  }
  const bodyColor = golden ? CARROT_GOLD : CARROT_ORANGE
  const tipColor = golden ? FLOWER_GOLD : CARROT_TIP
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  // Leafy plume at top.
  const lx = x + s * size * 0.36
  const ly = y - c * size * 0.36
  Quads.shape(r, Shape.box, lx - size * 0.1, ly, size * 0.16, size * 0.34, LEAF_LIGHT, 1, Blend.alpha, 0.96, rot - 0.35)
  Quads.shape(r, Shape.box, lx + size * 0.1, ly, size * 0.16, size * 0.34, LEAF_DARK, 1, Blend.alpha, 0.96, rot + 0.35)
  // Tapered carrot body.
  Quads.shape(r, Shape.box, x, y, size * 0.34, size * 0.62, bodyColor, 1, Blend.alpha, 0.98, rot)
  Quads.shape(r, Shape.disc, x - s * size * 0.22, y + c * size * 0.22, size * 0.2, size * 0.28, tipColor, 1, Blend.alpha, 0.98, rot)
  if (golden) {
    Quads.shape(r, Shape.star, x, y - size * 0.08, size * 0.42, size * 0.42, FLOWER_GOLD, 1, Blend.additive, 0.72, rot + TAU * 0.1)
  }
}
