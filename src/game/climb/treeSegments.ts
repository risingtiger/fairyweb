// Port of FairyWings/Game/Climb/TreeBackdrop.swift (TreeSegments)
import { f32 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import type * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import * as Assets from '../assets'
import * as TreeArt from './treeArt'
import * as TreeManifest from './treeManifest'

/** One segment in place. */
export type Placed = {
  readonly texture: Texture.Texture
  /** Its top edge (world y), drawn size and horizontal centre (world units). */
  readonly top: number
  readonly width: number
  readonly height: number
  readonly centreX: number
  /** The share of its height (from its top edge) that fades in over the one above. */
  readonly fade: number
}

/**
 * The real tree, stacked from the asset package's segments (DESIGN §8–§9.2): the base with its grass
 * row at y = 0, a seeded run of the three middles (never the same one twice in a row), and the top
 * with its crown row at the layout's crown. Each is drawn `worldWidth` wide with its trunk centre on
 * x = 0; neighbours overlap (at least `overlap` × height; a little more where the run has to meet
 * the top exactly) and the lower one, drawn after, fades in over the overlap with the renderer's top
 * fade, hiding the seam.
 */
export type TreeSegments = {
  /** Top first (the drawing order): each lower one goes over the one above it. Read only. */
  readonly placed: readonly Placed[]
}

/**
 * Stacks the segments the manifest names, or null when the base, the top or every middle is
 * missing. `texture` looks a segment's texture up by name (null: not loaded). `seed` is a UInt32.
 * Load time.
 */
export function create(
  manifest: TreeManifest.TreeManifest,
  texture: (name: string) => Texture.Texture | null,
  crownY: number,
  seed: number,
): TreeSegments | null {
  if (!(manifest.worldWidth > 0)) return null
  const baseDef = first(manifest.segments, (s) => s.groundRow !== null)
  const topDef = first(manifest.segments, (s) => s.crownRow !== null)
  if (baseDef === null || topDef === null) return null
  const baseTex = texture(baseDef.name)
  const topTex = texture(topDef.name)
  if (baseTex === null || topTex === null) return null
  const middles = manifest.segments.filter((s) => s.groundRow === null && s.crownRow === null && texture(s.name) !== null)
  if (middles.length === 0) return null
  // In 32 bits, as the Swift's `Float`s (how many middles is a decision made on them).
  const ww = f32(manifest.worldWidth)
  const height = (s: TreeManifest.Segment): number => f32(f32(s.h * ww) / Math.max(1, s.w))
  const centre = (s: TreeManifest.Segment): number => f32(f32(f32(f32(s.w / 2) - s.trunkX) * ww) / Math.max(1, s.w))
  const overlap = f32(Math.max(0, manifest.overlap))

  const baseH = height(baseDef)
  const baseTop = f32(f32(-(baseDef.groundRow ?? 0) * ww) / Math.max(1, baseDef.w))
  const topH = height(topDef)
  const topTop = f32(f32(crownY) - f32(f32((topDef.crownRow ?? 0) * ww) / Math.max(1, topDef.w)))
  const topBottom = f32(topTop + topH)
  // How many middles: the fewest that cover the gap with at least `overlap` at each joint.
  let sum = 0
  for (const m of middles) sum = f32(sum + height(m))
  const meanH = f32(sum / middles.length)
  const gap = f32(baseTop - topBottom)
  let n = 0
  if (gap > 0) {
    n = 1
    while (f32(n * meanH) < f32(gap + f32(f32((n + 1) * overlap) * meanH))) n += 1
  }
  // Pick them (seeded, never the same twice in a row), then share the overlap out evenly.
  const rng = Rng.create((seed ^ 0x5e6_0001) >>> 0)
  const run: TreeManifest.Segment[] = []
  let last = -1
  for (let i = 0; i < n; i++) {
    let k = Rng.int(rng, middles.length)
    if (middles.length > 1 && k === last) k = (k + 1 + Rng.int(rng, middles.length - 1)) % middles.length
    run.push(middles[k])
    last = k
  }
  let total = 0
  for (const s of run) total = f32(total + height(s))
  const joint = f32(f32(total - gap) / (n + 1))
  // Bottom up: the base, the middles, the top; then reverse for drawing (top first).
  const stack: Placed[] = []
  stack.push({
    texture: baseTex, top: baseTop, width: ww, height: baseH, centreX: centre(baseDef),
    fade: n > 0 || gap < 0 ? f32(Math.max(0, joint) / baseH) : 0,
  })
  let nextBottom = f32(baseTop + joint)
  for (const s of run) {
    const tex = texture(s.name)
    if (tex === null) continue
    const h = height(s)
    const top = f32(nextBottom - h)
    stack.push({ texture: tex, top, width: ww, height: h, centreX: centre(s), fade: f32(Math.max(0, joint) / h) })
    nextBottom = f32(top + joint)
  }
  stack.push({ texture: topTex, top: topTop, width: ww, height: topH, centreX: centre(topDef), fade: 0 })
  return { placed: stack.reverse() }
}

/** The first segment `test` accepts, or null. */
function first(
  segments: readonly TreeManifest.Segment[], test: (s: TreeManifest.Segment) => boolean,
): TreeManifest.Segment | null {
  for (const s of segments) if (test(s)) return s
  return null
}

/**
 * The stacked tree for a level's assets (`tree.json` + the segment textures), or null (no manifest:
 * headless assets; or it can't be stacked). Swift's convenience `init?(assets:crownY:seed:)`. Load
 * time.
 */
export function createAssets(assets: Assets.Assets, crownY: number, seed: number): TreeSegments | null {
  const data = Assets.data(assets, TreeArt.manifest)
  if (data === null) return null
  const manifest = TreeManifest.decode(data)
  if (manifest === null) return null
  return create(manifest, (name) => Assets.texture(assets, name), crownY, seed)
}

/** The view each segment is drawn through (`ViewStyle()` with the haze, saturation and fade set). */
const style: Quads.ViewStyle = { ...Quads.PLAIN_STYLE }

/**
 * Draws the segments in view, top first, each through its own view (the camera at (x, y) and that
 * size, with its top fade, `haze` toward the sky (`TreeBackdrop.Tuning.artHaze`) and a touch less
 * saturation). Leaves the last view set. Frame path (`haze` is read at once, so a scratch colour is
 * fine).
 */
export function draw(
  segments: TreeSegments,
  r: Quads.Quads,
  x: number,
  y: number,
  width: number,
  height: number,
  haze: Color.Color,
): void {
  const top = y - height / 2
  const bottom = y + height / 2
  style.hazeColor = haze
  style.hazeAmount = ART_HAZE
  style.saturation = ART_SATURATION
  for (const p of segments.placed) {
    if (!(p.top < bottom && p.top + p.height > top)) continue
    style.topFade = p.fade
    style.imageHeight = p.height
    Quads.setViewStyle(r, x, y, width, height, style)
    Quads.image(r, p.texture, p.centreX, p.top + p.height / 2, p.width, p.height)
  }
}

/** `TreeBackdrop.Tuning.artHaze` and `.artSaturation` (that module imports this one). */
const ART_HAZE = 0.12
const ART_SATURATION = 0.92
