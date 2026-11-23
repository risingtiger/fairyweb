// Port of FairyWings/Game/Climb/TreeBackdrop.swift (TreeSegments)
// SKELETON: signatures only
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import type * as TreeManifest from './treeManifest'
import { notPorted } from '../notPorted'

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
  // + private state
}

/**
 * Stacks the segments the manifest names, or null when the base, the top or every middle is
 * missing. `texture` looks a segment's texture up by name (null: not loaded). `seed` is a UInt32.
 * Load time.
 */
export function create(
  _manifest: TreeManifest.TreeManifest,
  _texture: (name: string) => Texture.Texture | null,
  _crownY: number,
  _seed: number,
): TreeSegments | null {
  return notPorted('TreeSegments.create')
}

/**
 * The stacked tree for a level's assets (`tree.json` + the segment textures), or null (the caller
 * throws on the web: the tree's art is required). Swift's convenience `init?(assets:crownY:seed:)`.
 * Load time.
 */
export function createAssets(_assets: Assets.Assets, _crownY: number, _seed: number): TreeSegments | null {
  return notPorted('TreeSegments.createAssets')
}

/**
 * Draws the segments in view, top first, each through its own view (the camera at (x, y) and that
 * size, with its top fade, `haze` toward the sky (`TreeBackdrop.Tuning.artHaze`) and a touch less
 * saturation). Leaves the last view set. Frame path (`haze` is read at once, so a scratch colour is
 * fine).
 */
export function draw(
  _segments: TreeSegments,
  _r: Quads.Quads,
  _x: number,
  _y: number,
  _width: number,
  _height: number,
  _haze: Color.Color,
): void {
  return notPorted('TreeSegments.draw')
}
