// Port of FairyWings/Game/Climb/AtlasPerchPainter.swift
// SKELETON: signatures only
// `PerchAtlasFile` and `AtlasSprite` have methods, so they are their own modules beside this one
// (`perchAtlasFile.ts`, `atlasSprite.ts`).
// NOTE: iOS falls back to `PlaceholderPerchPainter` (the procedural stand-in) when the atlases are
// missing or a look has no frame; the stand-in is not ported, the art is required on the web. The
// confirmation wash's colour came from `PlaceholderPerchPainter.Tuning.glow` = rgb(255, 246, 204):
// keep it as a private constant here.
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import type * as AtlasSprite from './atlasSprite'
import type * as Perch from './perch'
import type * as PerchAtlasFile from './perchAtlasFile'
import type * as PerchDebris from './perchDebris'
import type * as PerchLook from './perchLook'
import type * as PerchPainter from './perchPainter'
import { Tuning as PerchTuning } from './perch'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /** Extras are drawn this big, world units: the ladybug and the bird by height, the nest by width. */
  bugHeight: 70,
  nestWidth: 180,
  birdHeight: 116,
  /**
   * A puff's ball is the top share of its frame (the rest is its stem); a flower's bloom too
   * (measured from the delivered art by `scripts/assets/process_level2.py`: the ball ends at 43 %,
   * the bloom and its green cup at 24–25 %, above the stem's pair of leaves).
   */
  puffBall: 0.44,
  flowerBloom: 0.25,
  /**
   * Branches are drawn at least this big: as if their walkable width were this long, world units.
   * The delivered branches are slender, so a short one scaled to its own walkable width would look
   * like a twig; drawn at this scale instead, its walking line keeps its outer end on the branch's
   * tip end and the extra length runs on past the playfield edge.
   */
  branchMinWalk: 620,
  /**
   * Branches whose root end would show are stretched out to this far beyond the edge, sampling
   * this many of the art's first pixel columns, world units / pixels.
   */
  rootBeyond: PerchTuning.branchRootBeyond,
  rootColumns: 3,
} as const

/** A floating perch sprite's geometry for `floating` (Swift's tuple `(w, h, ax, ay, surface)`), pixels. */
export type FloatingDims = { w: number; h: number; ax: number; ay: number; surface: number }

/** A branch sprite's geometry for `branch` (Swift's tuple `(w, h, ax, ay, left, right)`), pixels. */
export type BranchDims = { w: number; h: number; ax: number; ay: number; left: number; right: number }

/** Where a floating perch's sprite goes (Swift's tuple `(centre, size, scale)`), world units. */
export type FloatingPlacement = { centre: Vec2; size: Vec2; scale: number }

/**
 * Where a branch's sprite goes (Swift's tuple `(centre, size, scale, anchorX, rootEndX)`), world
 * units; `size.x` is negative for a mirrored (right-side) branch.
 */
export type BranchPlacement = { centre: Vec2; size: Vec2; scale: number; anchorX: number; rootEndX: number }

/** A zeroed placement for a caller's reusable `out`. Load time. */
export function makeFloatingPlacement(): FloatingPlacement {
  return notPorted('AtlasPerchPainter.makeFloatingPlacement')
}

/** A zeroed placement for a caller's reusable `out`. Load time. */
export function makeBranchPlacement(): BranchPlacement {
  return notPorted('AtlasPerchPainter.makeBranchPlacement')
}

/**
 * The perch painter for the real art (DESIGN §4.3, §9.2): every perch, its extra (bug, nest, bird)
 * and the loose bits from breaks drawn from the asset package's two atlases.
 *
 * - Floating perches are scaled so the frame's `surface` width becomes the perch's walkable width
 *   (`big` 1.3×, the exit leaf 1.6×), anchored at `anchor` on the perch's surface middle, tilted
 *   about it, squashed as a puff dips, faded as they arrive or leave, wobbling as they shake.
 * - Branches are scaled the same way (but never smaller than for a 620-long walk, so short ones
 *   aren't twigs), the surface's tip end on the branch's tip walkable end, and mirrored for
 *   right-side branches; they slide in from beyond the edge as they grow. If the art's root end
 *   would show inside the playfield, its first columns are stretched out past the edge.
 * - Breaking: the sprite is split by UV — a leaf tears into two halves that flutter apart, a puff's
 *   ball pops and its stem drops, a flower's bloom sheds (the petals are debris) and its stem falls,
 *   a branch snaps at the middle (the stub stays). Debris uses the extras' sprites, tinted by the
 *   perch's colour.
 * - The confirmation `glow` washes over it.
 *
 * Every sprite is looked up once at load; drawing allocates nothing.
 */
export type AtlasPerchPainter = {
  readonly perchTexture: Texture.Texture
  readonly extrasTexture: Texture.Texture
  // + private state (the sprites by look, the extras, the debris sprites)
}

/**
 * A painter for two decoded atlases and their textures. Load time.
 * NOTE: iOS leaves a look whose frame is missing to the placeholder; here a missing frame for a
 * valid look (`PerchLook.isValid`) is a missing asset: throw naming the frame.
 */
export function create(
  _perches: PerchAtlasFile.PerchAtlasFile,
  _perchTexture: Texture.Texture,
  _extras: PerchAtlasFile.PerchAtlasFile,
  _extrasTexture: Texture.Texture,
): AtlasPerchPainter {
  return notPorted('AtlasPerchPainter.create')
}

/**
 * A painter for the level's two atlases, or null if either JSON doesn't parse (logs
 * `[climb] the perch atlases are there but can't be read`). Swift's convenience
 * `init?(perches: Atlas, extras: Atlas)`. Load time.
 */
export function createAtlases(_perches: Assets.Atlas, _extras: Assets.Atlas): AtlasPerchPainter | null {
  return notPorted('AtlasPerchPainter.createAtlases')
}

/**
 * The painter for a level's assets: the atlas painter, as a `PerchPainter`. Swift falls back to the
 * placeholder when an atlas is missing or unreadable; here that throws (the art is required). Load
 * time.
 */
export function best(_assets: Assets.Assets): PerchPainter.PerchPainter {
  return notPorted('AtlasPerchPainter.best')
}

/** This painter as a `PerchPainter` (Swift's protocol conformance). Load time: it makes closures. */
export function perchPainter(_painter: AtlasPerchPainter): PerchPainter.PerchPainter {
  return notPorted('AtlasPerchPainter.perchPainter')
}

/**
 * The frame a look is drawn with (null: the atlas has none). Branches pick "branch" or "branch-2"
 * by `seed` (a UInt32). Frame path.
 */
export function sprite(_painter: AtlasPerchPainter, _look: PerchLook.PerchLook, _seed = 0): AtlasSprite.AtlasSprite | null {
  return notPorted('AtlasPerchPainter.sprite')
}

// MARK: Geometry (pure, for drawing and the tests)

/**
 * Where a floating perch's sprite goes: drawn `scale` world units per pixel so the surface spans
 * `walkWidth`, its anchor at (x, y), tilted by `tilt` about the anchor. Fills `out` with the quad's
 * centre and size, world units, and returns it. Frame path; Swift's default `tilt` (0) is spelt out
 * because `out` comes last.
 */
export function floating(
  _s: Readonly<FloatingDims>,
  _walkWidth: number,
  _x: number,
  _y: number,
  _tilt: number,
  _out: FloatingPlacement,
): FloatingPlacement {
  return notPorted('AtlasPerchPainter.floating')
}

/**
 * Where a branch's sprite goes: art growing from the left edge, drawn `scale` world units per pixel
 * so its surface spans the branch's full walkable width (or `Tuning.branchMinWalk`, if that's
 * longer), the surface's outer end at the branch's tip walkable end — so for a branch at least that
 * long its inner end is at the inner walkable end, and a shorter one's extra length runs on past the
 * edge — mirrored for a right-side branch (`side` +1), slid toward the edge while it grows (`grown`
 * 0…1). Fills `out` with the quad's centre and (signed) size, the anchor's world x, and the world x
 * of the art's root end (pixel column 0). Frame path.
 */
export function branch(
  _s: Readonly<BranchDims>,
  _side: number,
  _reach: number,
  _grown: number,
  _surfaceY: number,
  _out: BranchPlacement,
): BranchPlacement {
  return notPorted('AtlasPerchPainter.branch')
}

// MARK: Drawing

/** One perch (the `PerchPainter.draw` slot). Frame path. */
export function draw(_painter: AtlasPerchPainter, _perch: Perch.Perch, _r: Quads.Quads, _alpha: number): void {
  return notPorted('AtlasPerchPainter.draw')
}

/** The loose bits from breaks and the regrow sparkles (the `PerchPainter.drawDebris` slot). Frame path. */
export function drawDebris(_painter: AtlasPerchPainter, _debris: PerchDebris.PerchDebris, _r: Quads.Quads, _alpha: number): void {
  return notPorted('AtlasPerchPainter.drawDebris')
}
