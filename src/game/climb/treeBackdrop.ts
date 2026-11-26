// Port of FairyWings/Game/Climb/TreeBackdrop.swift
// `TreeManifest` and `TreeSegments` have methods, so they are their own modules beside this one
// (`treeManifest.ts`, `treeSegments.ts`).
// NOTE: iOS draws a procedural stand-in tree (trunk, roots, branches, foliage clumps, bark plates
// and marks: `Branch`, `Clump`, `Plate`, `Mark`, `branches`, `clumps`, `marks`, `plates`,
// `trunkWidth(at:)`, `trunkTopY`, the private palette and grooves) when `scenes/tree` is missing.
// The art exists, so the stand-in is not ported and its tunables (`haze`, `leafHaze`, `trunkBase`,
// `trunkTop`, `flare`, `flareHeight`, `flareSlabs`, `trunkFoot`, `trunkIntoCrown`, `branchEvery`,
// `branchLength`, `branchThick`, `branchAngle`, `firstBranch`, `trunkClumps`, `crownClumps`, `roots`,
// `markEvery`, `plateEvery`, `vineChance` and the colours `bark`, `barkDark`, `barkLight`, `moss`,
// `leafDark`, `leaf`, `leafLight`, `vine`) are left out. Without `segments` (headless assets in
// tests) the sky, the glows, the clouds and the grass are drawn and the tree is not.
import { smooth, sat } from '../../engine/core/math'
import type * as Span from '../../engine/core/span'
import * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as ParallaxBackground from '../../engine/render/parallaxBackground'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import * as TreeSegments from './treeSegments'

/** Tunables (DESIGN §8; the look is a starting point). */
export const Tuning = {
  /** The tree's parallax: it follows this share of the camera's sideways motion, and all of its vertical motion. */
  factorX: 0.6,
  factorY: 1,
  /** The clouds' parallax (sideways, up and down). */
  cloudFactorX: 0.25,
  cloudFactorY: 0.45,
  /** The clear colour at the ground and at the crown (a little warmer and lighter up there). */
  skyLow: Color.rgb(30, 148, 251),
  skyHigh: Color.rgb(112, 178, 244),
  /** The real art's haze and saturation (through the view style). */
  artHaze: 0.12,
  artSaturation: 0.92,
  /** The crown reaches this far down from the crown tip, this wide (the halo behind it is sized by them). */
  crownDepth: 820,
  crownWidth: 1700,
  /**
   * Clouds: one row every this many units of cloud space, at most 2 per row, across this span (they
   * drift sideways at this speed, units/s, wrapping), and none below this cloud height (near the
   * ground), world units.
   */
  cloudRow: 430,
  cloudSpan: 3600,
  cloudSpeed: 16,
  cloudLowest: -560,
  /**
   * The sun and the crown's halo show once the view is this far below the crown tip, fading in over
   * this much more climb, world units.
   */
  glowFrom: 4200,
  glowFade: 2200,
  /** Things further than this outside the view aren't drawn, world units. */
  margin: 200,
  /** The sun's colour. */
  sun: Color.rgb(255, 236, 190),
} as const

/** Level 3's painted puffy clouds (Swift's tuple `(texture, frames)`). */
export type CloudArt = { texture: Texture.Texture; frames: SkyFrame.SkyFrame[] }

/**
 * The tall tree's backdrop (DESIGN §8): everything behind the perches, drawn in the climb story's
 * backdrop slot, back to front —
 *
 * 1. the sky: the clear colour, warming a little toward the top of the tree, with the meadow's far
 *    sky (the level's first parallax layer) sinking slowly behind as she climbs;
 * 2. a soft sun and a warm halo round the crown near the top (the half-resolution glow layer);
 * 3. cloud puffs drifting by at mid parallax, so the climb *feels* vertical;
 * 4. the giant tree, horizontal parallax 0.6, vertical 1.0 (locked to the world, so its foot is at
 *    the ground and its crown ends about 900 above the wings perch): the stacked art
 *    (`TreeSegments`);
 * 5. the meadow's grass strip at y = 0 (the level's ground layer), in front of the tree's foot.
 *
 * Drawing culls to the view and allocates nothing.
 */
export type TreeBackdrop = {
  readonly crownY: number
  /** A UInt32. */
  readonly seed: number
  /** The level's parallax layers (the far sky, and the grass strip at the ground). */
  readonly background: ParallaxBackground.ParallaxBackground
  /** The stacked art (null: headless assets, no tree drawn; see the header). */
  readonly segments: TreeSegments.TreeSegments | null
  /** Level 3's painted puffy clouds (`sky-things` frames); null draws the cloud shader. Set once at load. */
  cloudArt: CloudArt | null
  // Private state (this module only).
  /** Seconds since it was made (the clouds drift). */
  time: number
  /** The clear colour this frame (handed to `r.clearColor`). */
  readonly clear: Color.Color
  /** The art's haze colour this frame. */
  readonly haze: Color.Color
}

/**
 * A backdrop for a tree whose crown tip is at `crownY` (world y), placed from `seed`. `segments`
 * null: no tree (see the header). Load time.
 */
export function create(
  crownY: number,
  seed: number,
  background: ParallaxBackground.ParallaxBackground,
  segments: TreeSegments.TreeSegments | null,
): TreeBackdrop {
  return {
    crownY, seed, background, segments, cloudArt: null, time: 0, clear: Color.rgb(0, 0, 0), haze: Color.rgb(0, 0, 0),
  }
}

const NO_HOLES: Span.Span[] = []

/**
 * Draws the whole backdrop for `view` (the world camera's view) and leaves the renderer on it (also
 * sets `r.clearColor`). `glowLayer`: the sun and the crown's halo may use the half-resolution glow
 * layer (the story says no while the wing ceremony needs both of the frame's glow layers). Frame
 * path.
 */
export function draw(backdrop: TreeBackdrop, r: Quads.Quads, view: Camera.CameraView, glowLayer: boolean): void {
  const height = Math.max(1, -backdrop.crownY)
  const up = sat(-view.y / height)
  r.clearColor = Color.lerpInto(backdrop.clear, Tuning.skyLow, Tuning.skyHigh, smooth(up))
  ParallaxBackground.drawBack(backdrop.background, r, view)

  const tx = view.x * Tuning.factorX
  const ty = view.y * Tuning.factorY
  Quads.setView(r, tx, ty, view.width, view.height)
  drawGlows(backdrop, r, view, tx, glowLayer)
  drawClouds(backdrop, r, view)
  if (backdrop.segments !== null) {
    const haze = Color.lerpInto(backdrop.haze, Tuning.skyLow, Tuning.skyHigh, up)
    TreeSegments.draw(backdrop.segments, r, tx, ty, view.width, view.height, haze)
  }
  if (Camera.bottom(view) > -Tuning.margin * 4) {
    ParallaxBackground.drawGround(backdrop.background, r, view, NO_HOLES)
  }
  Quads.setViewCamera(r, view)
}

/** One step: the clouds drift. */
export function update(backdrop: TreeBackdrop, dt: number): void {
  backdrop.time += dt
}

const CROWN_HALO = Color.rgb(255, 240, 200)

/** The soft sun high up, and the warm halo behind the crown (in the tree's view). */
function drawGlows(backdrop: TreeBackdrop, r: Quads.Quads, view: Camera.CameraView, cx: number, glowLayer: boolean): void {
  const below = view.y - backdrop.crownY
  const k = 1 - sat((below - Tuning.glowFrom) / Tuning.glowFade)
  if (!(k > 0.01)) return
  if (glowLayer) Quads.beginGlowLayer(r)
  const sy = view.y - 0.36 * view.height
  Quads.shape(r, Shape.glow, cx + 0.32 * view.width, sy, 1500, 1500, Tuning.sun, 0.5 * k, Blend.additive, 0.3)
  Quads.shape(r, Shape.glow, 0, backdrop.crownY + 360, Tuning.crownWidth * 1.7, Tuning.crownDepth * 2.2, CROWN_HALO, 0.4 * k,
    Blend.additive, 0.2)
  if (glowLayer) Quads.endGlowLayer(r)
}

const CLOUD_SHADE = Color.rgb(150, 186, 236)

/** Cloud puffs at mid parallax, in rows (none near the ground), drifting sideways. */
function drawClouds(backdrop: TreeBackdrop, r: Quads.Quads, view: Camera.CameraView): void {
  const cx = view.x * Tuning.cloudFactorX
  const cy = view.y * Tuning.cloudFactorY
  Quads.setView(r, cx, cy, view.width, view.height)
  const half = view.height / 2 + Tuning.margin + 300
  const lo = Math.floor((cy - half) / Tuning.cloudRow)
  const hi = Math.ceil((cy + half) / Tuning.cloudRow)
  for (let row = lo; row <= hi; row++) {
    const y = row * Tuning.cloudRow
    if (!(y < Tuning.cloudLowest)) continue
    const n = Math.trunc(hash(row, 11) * 2.4)
    for (let k = 0; k < Math.min(n, 2); k++) drawCloud(backdrop, r, view, cx, cy, row, y, k)
  }
}

function drawCloud(
  backdrop: TreeBackdrop, r: Quads.Quads, view: Camera.CameraView, cx: number, cy: number, row: number, y: number, k: number,
): void {
  const a = hash(row, 17 + k * 7)
  const b = hash(row, 29 + k * 5)
  const speed = Tuning.cloudSpeed * (0.6 + 0.8 * b) * (hash(row, 3) < 0.5 ? -1 : 1)
  let x = a * Tuning.cloudSpan + speed * backdrop.time
  x = x - Math.floor(x / Tuning.cloudSpan) * Tuning.cloudSpan - Tuning.cloudSpan / 2 + cx
  const w = 300 + 320 * b
  const h = w * (0.48 + 0.1 * a)
  const yy = y + (a - 0.5) * Tuning.cloudRow * 0.6
  if (!(Math.abs(x - cx) < view.width / 2 + w && Math.abs(yy - cy) < view.height / 2 + h)) return
  const clouds = backdrop.cloudArt
  if (clouds !== null && clouds.frames.length > 0) {
    const f = clouds.frames[Math.trunc(hash(row, 41 + k) * 1000) % clouds.frames.length]
    CloudsArt.atlasPart(r, clouds.texture, f, x, yy, w, null, 0, Color.WHITE, 0.92)
    return
  }
  Quads.shape(r, Shape.cloud, x + 14, yy + 18, w, h, CLOUD_SHADE, 0.45, Blend.alpha, 0.7)
  Quads.shape(r, Shape.cloud, x, yy, w, h, Color.WHITE, 0.86, Blend.alpha, 0.55)
}

/** A repeatable 0…1 value for an integer and a salt (a UInt32; no state, no allocation). */
export function hash(n: number, salt: number): number {
  let h = (Math.imul(n | 0, 0x9e37_79b1) ^ Math.imul(salt >>> 0, 0x85eb_ca77)) >>> 0
  h = (h ^ (h >>> 15)) >>> 0
  h = Math.imul(h, 0x2c1b_3c6d) >>> 0
  h = (h ^ (h >>> 12)) >>> 0
  h = Math.imul(h, 0x297a_2d39) >>> 0
  h = (h ^ (h >>> 15)) >>> 0
  return (h >>> 8) * (1 / 16_777_216)
}
