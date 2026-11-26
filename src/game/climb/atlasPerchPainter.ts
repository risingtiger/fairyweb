// Port of FairyWings/Game/Climb/AtlasPerchPainter.swift
// `PerchAtlasFile` and `AtlasSprite` have methods, so they are their own modules beside this one
// (`perchAtlasFile.ts`, `atlasSprite.ts`).
// NOTE: iOS falls back to `PlaceholderPerchPainter` (the procedural stand-in) when the atlases are
// missing or a look has no frame; the stand-in is not ported, the art is required on the web (a
// look's missing frame throws at load). Headless assets (tests: no atlases at all) get a painter
// that draws nothing (`best`). The confirmation wash's colour came from
// `PlaceholderPerchPainter.Tuning.glow` = rgb(255, 246, 204): `GLOW` below.
import { clamp, lerp, sat, smooth, smoothstep } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as Assets from '../assets'
import * as AtlasSprite from './atlasSprite'
import * as ClimbPlayfield from './climbPlayfield'
import * as DebrisPiece from './debrisPiece'
import * as Perch from './perch'
import * as PerchAtlasFile from './perchAtlasFile'
import * as PerchColor from './perchColor'
import type * as PerchDebris from './perchDebris'
import type * as PerchLook from './perchLook'
import * as PerchMetrics from './perchMetrics'
import type * as PerchPainter from './perchPainter'
import * as TreeArt from './treeArt'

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
  rootBeyond: Perch.Tuning.branchRootBeyond,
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
  return { centre: { x: 0, y: 0 }, size: { x: 0, y: 0 }, scale: 0 }
}

/** A zeroed placement for a caller's reusable `out`. Load time. */
export function makeBranchPlacement(): BranchPlacement {
  return { centre: { x: 0, y: 0 }, size: { x: 0, y: 0 }, scale: 0, anchorX: 0, rootEndX: 0 }
}

/** The confirmation wash (`PlaceholderPerchPainter.Tuning.glow`). */
const GLOW = Color.rgb(255, 246, 204)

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
  // Private state (this module only).
  /** By colour (null where the atlas has no such frame). */
  readonly leaves: Readonly<Record<PerchColor.PerchColor, AtlasSprite.AtlasSprite | null>>
  readonly flowers: Readonly<Record<PerchColor.PerchColor, AtlasSprite.AtlasSprite | null>>
  readonly puff: AtlasSprite.AtlasSprite | null
  /** "branch" and "branch-2" (the perch's seed picks one). */
  readonly branches: readonly AtlasSprite.AtlasSprite[]
  readonly bug: AtlasSprite.AtlasSprite | null
  readonly nest: AtlasSprite.AtlasSprite | null
  readonly bird: AtlasSprite.AtlasSprite | null
  /** Debris by `DebrisPiece.Kind` (the sparkle stays procedural). */
  readonly debrisSprites: readonly (AtlasSprite.AtlasSprite | null)[]
  /** Made once by `perchPainter`. */
  record: PerchPainter.PerchPainter | null
}

/**
 * A painter for two decoded atlases and their textures. Load time.
 * NOTE: iOS leaves a look whose frame is missing to the placeholder; here a missing frame for a
 * valid look (`PerchLook.isValid`) is a missing asset: throw naming the frame.
 */
export function create(
  perches: PerchAtlasFile.PerchAtlasFile,
  perchTexture: Texture.Texture,
  extras: PerchAtlasFile.PerchAtlasFile,
  extrasTexture: Texture.Texture,
): AtlasPerchPainter {
  const perch = (name: string): AtlasSprite.AtlasSprite | null => AtlasSprite.create(perches.frames.get(name) ?? null, perchTexture)
  const extra = (name: string): AtlasSprite.AtlasSprite | null => AtlasSprite.create(extras.frames.get(name) ?? null, extrasTexture)
  const byColour = (prefix: string): Record<PerchColor.PerchColor, AtlasSprite.AtlasSprite | null> => {
    const out = {} as Record<PerchColor.PerchColor, AtlasSprite.AtlasSprite | null>
    for (const c of PerchColor.allPerchColors) out[c] = perch(prefix + PerchColor.word(c))
    return out
  }
  const branches: AtlasSprite.AtlasSprite[] = []
  for (const name of ['branch', 'branch-2']) {
    const b = perch(name)
    if (b !== null) branches.push(b)
  }
  const painter: AtlasPerchPainter = {
    perchTexture, extrasTexture, leaves: byColour('leaf-'), flowers: byColour('flower-'), puff: perch('puff'), branches,
    bug: extra('bug'), nest: extra('nest'), bird: extra('bird'),
    // seed, petal, leaf bit, bark chip (DebrisPiece.Kind order); no sprite for the sparkle.
    debrisSprites: [extra('seed'), extra('petal'), extra('leaf-bit'), extra('bark-chip'), null],
    record: null,
  }
  requireEveryLook(painter)
  return painter
}

/** Throws naming the first frame a look the game can build has no sprite for. */
function requireEveryLook(painter: AtlasPerchPainter): void {
  const missing = (name: string): never => {
    throw new Error(`[climb] the perch atlases have no frame "${name}"`)
  }
  for (const c of PerchColor.choices('leaf')) if (painter.leaves[c] === null) missing(`leaf-${PerchColor.word(c)}`)
  for (const c of PerchColor.choices('flower')) if (painter.flowers[c] === null) missing(`flower-${PerchColor.word(c)}`)
  if (painter.puff === null) missing('puff')
  if (painter.branches.length === 0) missing('branch')
  if (painter.bug === null) missing('bug')
  if (painter.nest === null) missing('nest')
  if (painter.bird === null) missing('bird')
}

/**
 * A painter for the level's two atlases, or null if either JSON doesn't parse (logs
 * `[climb] the perch atlases are there but can't be read`). Swift's convenience
 * `init?(perches: Atlas, extras: Atlas)`. Load time.
 */
export function createAtlases(perches: Assets.Atlas, extras: Assets.Atlas): AtlasPerchPainter | null {
  const p = PerchAtlasFile.decode(perches.json)
  const e = PerchAtlasFile.decode(extras.json)
  if (p === null || e === null) {
    console.log('[climb] the perch atlases are there but can\'t be read')
    return null
  }
  return create(p, perches.texture, e, extras.texture)
}

/** Draws nothing: headless assets (no atlases at all). */
const HEADLESS: PerchPainter.PerchPainter = { draw: () => {}, drawDebris: () => {} }

/**
 * The painter for a level's assets: the atlas painter, as a `PerchPainter`. Swift falls back to the
 * placeholder when an atlas is missing or unreadable; here an unreadable or half-missing pair throws
 * (the art is required), and headless assets (neither atlas) get a painter that draws nothing. Load
 * time.
 */
export function best(assets: Assets.Assets): PerchPainter.PerchPainter {
  const p = Assets.atlas(assets, TreeArt.perches)
  const e = Assets.atlas(assets, TreeArt.extras)
  if (p === null && e === null) return HEADLESS
  if (p === null || e === null) throw new Error(`[climb] a perch atlas (${TreeArt.spriteFolder}) is missing`)
  const painter = createAtlases(p, e)
  if (painter === null) throw new Error(`[climb] the perch atlases (${TreeArt.spriteFolder}) can't be read`)
  return perchPainter(painter)
}

/** This painter as a `PerchPainter` (Swift's protocol conformance). Load time: it makes closures. */
export function perchPainter(painter: AtlasPerchPainter): PerchPainter.PerchPainter {
  if (painter.record !== null) return painter.record
  painter.record = {
    draw: (perch, r, alpha) => draw(painter, perch, r, alpha),
    drawDebris: (debris, r, alpha) => drawDebris(painter, debris, r, alpha),
  }
  return painter.record
}

/**
 * The frame a look is drawn with (null: the atlas has none). Branches pick "branch" or "branch-2"
 * by `seed` (a UInt32). Frame path.
 */
export function sprite(painter: AtlasPerchPainter, look: PerchLook.PerchLook, seed = 0): AtlasSprite.AtlasSprite | null {
  switch (look.kind) {
    case 'leaf': return painter.leaves[look.color]
    case 'flower': return painter.flowers[look.color]
    case 'puff': return painter.puff
    case 'branch': return painter.branches.length === 0 ? null : painter.branches[(seed >>> 0) % painter.branches.length]
  }
}

// MARK: Geometry (pure, for drawing and the tests)

/**
 * Where a floating perch's sprite goes: drawn `scale` world units per pixel so the surface spans
 * `walkWidth`, its anchor at (x, y), tilted by `tilt` about the anchor. Fills `out` with the quad's
 * centre and size, world units, and returns it. Frame path; Swift's default `tilt` (0) is spelt out
 * because `out` comes last.
 */
export function floating(
  s: Readonly<FloatingDims>,
  walkWidth: number,
  x: number,
  y: number,
  tilt: number,
  out: FloatingPlacement,
): FloatingPlacement {
  const k = walkWidth / Math.max(1, s.surface)
  const ox = (s.w / 2 - s.ax) * k
  const oy = (s.h / 2 - s.ay) * k
  const c = Math.cos(tilt)
  const sn = Math.sin(tilt)
  out.centre.x = x + ox * c - oy * sn
  out.centre.y = y + ox * sn + oy * c
  out.size.x = s.w * k
  out.size.y = s.h * k
  out.scale = k
  return out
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
  s: Readonly<BranchDims>,
  side: number,
  reach: number,
  grown: number,
  surfaceY: number,
  out: BranchPlacement,
): BranchPlacement {
  const edge = ClimbPlayfield.edge(side)
  const dir = -side
  const walk = Math.max(1, reach - Perch.Tuning.branchTipShort - Perch.Tuning.branchInset)
  const k = Math.max(walk, Tuning.branchMinWalk) / Math.max(1, s.right - s.left)
  const tipEnd = edge - side * (reach - Perch.Tuning.branchTipShort)
  const slide = -dir * (1 - grown) * reach
  const anchorX = tipEnd - dir * (s.right - s.ax) * k + slide
  const centreX = anchorX + dir * (s.w / 2 - s.ax) * k
  const centreY = surfaceY + (s.h / 2 - s.ay) * k
  out.centre.x = centreX
  out.centre.y = centreY
  out.size.x = s.w * k * dir
  out.size.y = s.h * k
  out.scale = k
  out.anchorX = anchorX
  out.rootEndX = anchorX - dir * s.ax * k
  return out
}

/** Scratch: a sprite's dims as `floating` and `branch` read them, their placements, a UV rectangle. */
const floatingDims: FloatingDims = { w: 0, h: 0, ax: 0, ay: 0, surface: 0 }
const branchDims: BranchDims = { w: 0, h: 0, ax: 0, ay: 0, left: 0, right: 0 }
const placed = makeFloatingPlacement()
const placedBranch = makeBranchPlacement()
const uv = AtlasSprite.makeUvRect()

function dims(s: AtlasSprite.AtlasSprite): FloatingDims {
  floatingDims.w = s.w
  floatingDims.h = s.h
  floatingDims.ax = s.ax
  floatingDims.ay = s.ay
  floatingDims.surface = AtlasSprite.surfaceWidth(s)
  return floatingDims
}

function dimsBranch(s: AtlasSprite.AtlasSprite): BranchDims {
  branchDims.w = s.w
  branchDims.h = s.h
  branchDims.ax = s.ax
  branchDims.ay = s.ay
  branchDims.left = s.surfaceLeft
  branchDims.right = s.surfaceRight
  return branchDims
}

/** The whole frame (`s.uv`) drawn as an image. */
function image(
  r: Quads.Quads, s: AtlasSprite.AtlasSprite, x: number, y: number, w: number, h: number, alpha: number, rotation = 0,
  color: Color.Color = Color.WHITE,
): void {
  const f = s.uv
  Quads.image(r, s.texture, x, y, w, h, f.u0, f.v0, f.u1, f.v1, color, alpha, Blend.alpha, rotation)
}

/** Part of the frame (`uv`, filled by `AtlasSprite.uvColumns`) drawn as an image. */
function imagePart(
  r: Quads.Quads, s: AtlasSprite.AtlasSprite, x: number, y: number, w: number, h: number, alpha: number, rotation = 0,
): void {
  Quads.image(r, s.texture, x, y, w, h, uv.u0, uv.v0, uv.u1, uv.v1, Color.WHITE, alpha, Blend.alpha, rotation)
}

// MARK: Drawing

/** One perch (the `PerchPainter.draw` slot). Frame path. */
export function draw(painter: AtlasPerchPainter, perch: Perch.Perch, r: Quads.Quads, alpha: number): void {
  const s = sprite(painter, perch.look, perch.seed)
  // NOTE: Swift hands a look without a frame to the placeholder; `create` makes sure every look has one.
  if (s === null) return
  const a = perch.appear
  if (perch.state === 'gone' && perch.look.kind !== 'branch') return
  if (a <= 0.001 && perch.state !== 'breaking' && perch.state !== 'gone') return
  if (perch.state === 'breaking') {
    drawBreak(perch, s, r)
    return
  }
  if (perch.state === 'gone') {
    if (!perch.dismissed) drawBranchStub(perch, s, r)
    return
  }
  const x = Perch.drawX(perch, alpha) + Perch.shakeOffset(perch)
  const y = Perch.drawY(perch, alpha)
  if (perch.look.kind === 'branch') {
    drawBranch(perch, s, r, y + Perch.shakeOffset(perch) * 0.6, a)
  } else {
    const grow = perch.state === 'regrowing' ? 0.4 + 0.6 * a : 1
    const p = floating(dims(s), perch.metrics.walkWidth * grow, x, y, perch.tilt, placed)
    if (perch.look.kind === 'puff') {
      const squash = Perch.dipAmount(perch) / 400
      p.size.x *= 1 + squash * 0.6
      p.size.y *= 1 - squash
    }
    image(r, s, p.centre.x, p.centre.y, p.size.x, p.size.y, a, perch.tilt)
  }
  drawExtra(painter, perch, r, x, y, a)
  if (perch.glow > 0.001) drawGlow(perch, r, x, y)
}

/** The confirmation's wash over the perch. */
function drawGlow(perch: Perch.Perch, r: Quads.Quads, x: number, y: number): void {
  const m = perch.metrics
  const isBranch = perch.look.kind === 'branch'
  const w = isBranch ? Perch.walkWidth(perch) + 240 : m.bodyWidth * 1.6
  Quads.shape(r, Shape.glow, isBranch ? Perch.surfaceX(perch) : x, y + PerchMetrics.bodyBelow(m) * 0.3, w,
    m.bodyHeight * 2.4 + 120, GLOW, 0.9 * sat(perch.glow), Blend.additive, 0.3)
}

function drawBranch(p: Perch.Perch, s: AtlasSprite.AtlasSprite, r: Quads.Quads, y: number, tint: number): void {
  const b = branch(dimsBranch(s), p.side, p.reach, p.grown, y, placedBranch)
  image(r, s, b.centre.x, b.centre.y, b.size.x, b.size.y, tint)
  stretchRoot(s, r, b, p.side, tint)
}

/**
 * If the art's root end would show inside the playfield, stretch its first columns out past the
 * edge so the branch always comes in from off-screen.
 */
function stretchRoot(s: AtlasSprite.AtlasSprite, r: Quads.Quads, b: BranchPlacement, side: number, tint: number): void {
  const edge = ClimbPlayfield.edge(side)
  if (!((b.rootEndX - edge) * -side > -1)) return // already beyond the edge
  const far = edge + side * Tuning.rootBeyond
  const len = Math.abs(b.rootEndX - far)
  const dir = -side
  AtlasSprite.uvColumns(s, 0, Tuning.rootColumns, 0, null, uv)
  imagePart(r, s, (b.rootEndX + far) / 2, b.centre.y, len * dir, b.size.y, tint)
}

function drawBranchStub(p: Perch.Perch, s: AtlasSprite.AtlasSprite, r: Quads.Quads): void {
  if (p.look.kind !== 'branch') return
  const b = branch(dimsBranch(s), p.side, p.reach, 1, p.homeY, placedBranch)
  const snap = snapColumn(p, s, b)
  drawColumns(s, r, b, 0, snap, 0, 0, 0, 1)
  stretchRoot(s, r, b, p.side, 1)
}

/** The pixel column where a branch snaps: under the middle of its fully grown length. */
function snapColumn(p: Perch.Perch, s: AtlasSprite.AtlasSprite, b: BranchPlacement): number {
  const tip = ClimbPlayfield.edge(p.side) - p.side * p.reach
  const snapX = (Perch.rootX(p) + tip) / 2
  return clamp(s.ax + (snapX - b.anchorX) * -p.side / Math.max(b.scale, 0.0001), 0, s.w)
}

/**
 * Draws the pixel columns `from`…`to` of a placed branch, turned by `rotation` about world x
 * `pivotX` (on the surface) and dropped by `drop`, world units.
 */
function drawColumns(
  s: AtlasSprite.AtlasSprite, r: Quads.Quads, b: BranchPlacement, from: number, to: number, rotation: number,
  pivotX: number, drop: number, tint: number,
): void {
  if (!(to > from)) return
  const dir = b.size.x < 0 ? -1 : 1
  const k = b.scale
  const x0 = b.rootEndX + dir * from * k
  const x1 = b.rootEndX + dir * to * k
  let cx = (x0 + x1) / 2
  let cy = b.centre.y
  if (rotation !== 0) {
    const surfaceY = b.centre.y - (s.h / 2 - s.ay) * k
    const ox = cx - pivotX
    const oy = cy - surfaceY
    const c = Math.cos(rotation)
    const sn = Math.sin(rotation)
    cx = pivotX + ox * c - oy * sn
    cy = surfaceY + ox * sn + oy * c
  }
  AtlasSprite.uvColumns(s, from, to, 0, null, uv)
  imagePart(r, s, cx, cy + drop, (to - from) * k * dir, b.size.y, tint, rotation)
}

// MARK: Extras

function drawExtra(painter: AtlasPerchPainter, p: Perch.Perch, r: Quads.Quads, x: number, y: number, opacity: number): void {
  if (p.look.extra === 'none' || !(opacity > 0.01)) return
  const w = Perch.walkWidth(p)
  switch (p.look.extra) {
    case 'bug': {
      const s = painter.bug
      if (s === null) return
      const k = Tuning.bugHeight / s.h
      const bx = x + w * ((p.seed >>> 0) % 2 === 0 ? 0.24 : -0.24)
      image(r, s, bx + (s.w / 2 - s.ax) * k, y + (s.h / 2 - s.ay) * k, s.w * k, s.h * k, opacity)
      return
    }
    case 'nest': {
      const s = painter.nest
      if (s === null) return
      const k = Tuning.nestWidth / s.w
      // On the tip half, like the bird, so a fork's camera can show both branches' extras.
      const nx = Perch.surfaceX(p) - p.side * w * 0.15
      image(r, s, nx + (s.w / 2 - s.ax) * k, y + (s.h / 2 - s.ay) * k, s.w * k, s.h * k, opacity)
      return
    }
    case 'bird': {
      const s = painter.bird
      if (s === null) return
      const k = Tuning.birdHeight / s.h
      const face = p.side < 0 ? 1 : -1 // the art faces right: toward the tip of a left branch
      const bx = Perch.surfaceX(p) - p.side * w * 0.12
      image(r, s, bx + face * (s.w / 2 - s.ax) * k, y + (s.h / 2 - s.ay) * k, s.w * k * face, s.h * k, opacity)
      return
    }
  }
}

// MARK: Breaking

function drawBreak(p: Perch.Perch, s: AtlasSprite.AtlasSprite, r: Quads.Quads): void {
  const t = p.stateTime
  const fade = 1 - smoothstep(0.55, 1, sat(t / Perch.Tuning.breakTime))
  switch (p.look.kind) {
    case 'leaf':
      drawLeafTear(p, s, r, t, fade)
      return
    case 'puff':
    case 'flower':
      drawTopPops(p, s, r, t, fade)
      return
    case 'branch':
      drawSnap(p, s, r, t, fade)
      return
  }
}

/** Torn in two by UV: the halves flutter apart and down. */
function drawLeafTear(p: Perch.Perch, s: AtlasSprite.AtlasSprite, r: Quads.Quads, t: number, fade: number): void {
  const f = floating(dims(s), p.metrics.walkWidth, p.brokeX, p.brokeY, 0, placed)
  const mid = s.w / 2
  for (let half = 0; half < 2; half++) {
    const side = half === 0 ? -1 : 1
    const hx = f.centre.x + side * (f.size.x * 0.25 + 80 * t) + Math.sin(5 * t + side) * 20
    const hy = f.centre.y + 120 * t + 360 * t * t
    const rot = side * (0.5 * t + 0.3 * Math.sin(6 * t))
    if (half === 0) AtlasSprite.uvColumns(s, 0, mid, 0, null, uv)
    else AtlasSprite.uvColumns(s, mid, s.w, 0, null, uv)
    imagePart(r, s, hx, hy, f.size.x / 2, f.size.y, fade, rot)
  }
}

/** The top (the ball / the bloom) pops or sheds; the stem below drops. */
function drawTopPops(p: Perch.Perch, s: AtlasSprite.AtlasSprite, r: Quads.Quads, t: number, fade: number): void {
  const puff = p.look.kind === 'puff'
  const f = floating(dims(s), p.metrics.walkWidth, p.brokeX, p.brokeY, 0, placed)
  const split = s.h * (puff ? Tuning.puffBall : Tuning.flowerBloom)
  const topH = split * f.scale
  const stemH = (s.h - split) * f.scale
  const top = f.centre.y - f.size.y / 2
  const pop = sat(t / (puff ? 0.2 : 0.35))
  if (pop < 1) {
    const g = 1 + 0.4 * pop
    AtlasSprite.uvColumns(s, 0, s.w, 0, split, uv)
    imagePart(r, s, f.centre.x, top + topH / 2, f.size.x * g, topH * g, 1 - pop)
  }
  const drop = (puff ? 520 : 420) * t * t
  AtlasSprite.uvColumns(s, 0, s.w, split, s.h, uv)
  imagePart(r, s, f.centre.x + 26 * t, top + topH + stemH / 2 + drop, f.size.x, stemH, fade, 0.4 * t)
}

/** Snapped at the middle: the stub stays, the outer part swings down and falls. */
function drawSnap(p: Perch.Perch, s: AtlasSprite.AtlasSprite, r: Quads.Quads, t: number, fade: number): void {
  const b = branch(dimsBranch(s), p.side, p.reach, 1, p.homeY, placedBranch)
  const snap = snapColumn(p, s, b)
  drawColumns(s, r, b, 0, snap, 0, 0, 0, 1)
  stretchRoot(s, r, b, p.side, 1)
  const dir = -p.side
  const swing = 1.4 * smooth(Math.min(1, t / 0.7)) + 1.6 * Math.max(0, t - 0.7)
  const pivot = b.rootEndX + (b.size.x < 0 ? -1 : 1) * snap * b.scale
  drawColumns(s, r, b, snap, s.w, dir * swing, pivot, 560 * t * t, fade)
}

// MARK: Debris

/** The loose bits from breaks and the regrow sparkles (the `PerchPainter.drawDebris` slot). Frame path. */
export function drawDebris(painter: AtlasPerchPainter, debris: PerchDebris.PerchDebris, r: Quads.Quads, alpha: number): void {
  for (const p of debris.pieces) {
    if (!p.alive) continue
    const x = lerp(p.prevX, p.x, alpha)
    const y = lerp(p.prevY, p.y, alpha)
    const fade = 1 - smoothstep(0.7, 1, DebrisPiece.progress(p))
    const k = p.kind
    const s = k < painter.debrisSprites.length ? painter.debrisSprites[k] : null
    if (s === null) {
      // The sparkle (or a bit the atlas lacks).
      const sparkle = p.kind === DebrisPiece.Kind.sparkle
      Quads.shape(r, sparkle ? Shape.sparkle : Shape.disc, x, y, p.size, p.size * (sparkle ? 1 : 0.6), p.color, fade,
        sparkle ? Blend.additive : Blend.alpha, 0.6, p.rotation)
      continue
    }
    const scale = p.size / Math.max(s.w, s.h)
    // Bark chips are drawn as painted; the pale bits take the perch's colour.
    const tint = p.kind === DebrisPiece.Kind.barkChip ? Color.WHITE : p.color
    const rot = p.kind === DebrisPiece.Kind.seed ? 0.3 * Math.sin(2.2 * p.age + p.phase) : p.rotation
    image(r, s, x, y, s.w * scale, s.h * scale, fade, rot, tint)
  }
}
