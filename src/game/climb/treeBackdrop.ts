// Port of FairyWings/Game/Climb/TreeBackdrop.swift
// SKELETON: signatures only
// `TreeManifest` and `TreeSegments` have methods, so they are their own modules beside this one
// (`treeManifest.ts`, `treeSegments.ts`).
// NOTE: iOS draws a procedural stand-in tree (trunk, roots, branches, foliage clumps, bark plates
// and marks: `Branch`, `Clump`, `Plate`, `Mark`, `branches`, `clumps`, `marks`, `plates`,
// `trunkWidth(at:)`, `trunkTopY`, the private palette and grooves) when `scenes/tree` is missing.
// The art exists, so the stand-in is not ported, `segments` is required, and its tunables (`haze`,
// `leafHaze`, `trunkBase`, `trunkTop`, `flare`, `flareHeight`, `flareSlabs`, `trunkFoot`,
// `trunkIntoCrown`, `branchEvery`, `branchLength`, `branchThick`, `branchAngle`, `firstBranch`,
// `trunkClumps`, `crownClumps`, `roots`, `markEvery`, `plateEvery`, `vineChance` and the colours
// `bark`, `barkDark`, `barkLight`, `moss`, `leafDark`, `leaf`, `leafLight`, `vine`) are left out.
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as ParallaxBackground from '../../engine/render/parallaxBackground'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as SkyFrame from '../clouds/skyFrame'
import type * as TreeSegments from './treeSegments'
import { notPorted } from '../notPorted'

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
  /** The stacked art. */
  readonly segments: TreeSegments.TreeSegments
  /** Level 3's painted puffy clouds (`sky-things` frames); null draws the cloud shader. Set once at load. */
  cloudArt: CloudArt | null
  // + private state
}

/** A backdrop for a tree whose crown tip is at `crownY` (world y), placed from `seed`. Load time. */
export function create(
  _crownY: number,
  _seed: number,
  _background: ParallaxBackground.ParallaxBackground,
  _segments: TreeSegments.TreeSegments,
): TreeBackdrop {
  return notPorted('TreeBackdrop.create')
}

/**
 * Draws the whole backdrop for `view` (the world camera's view) and leaves the renderer on it (also
 * sets `r.clearColor`). `glowLayer`: the sun and the crown's halo may use the half-resolution glow
 * layer (the story says no while the wing ceremony needs both of the frame's glow layers). Frame
 * path.
 */
export function draw(_backdrop: TreeBackdrop, _r: Quads.Quads, _view: Camera.CameraView, _glowLayer: boolean): void {
  return notPorted('TreeBackdrop.draw')
}

/** One step: the clouds drift. */
export function update(_backdrop: TreeBackdrop, _dt: number): void {
  return notPorted('TreeBackdrop.update')
}

/** A repeatable 0…1 value for an integer and a salt (a UInt32; no state, no allocation). */
export function hash(_n: number, _salt: number): number {
  return notPorted('TreeBackdrop.hash')
}
