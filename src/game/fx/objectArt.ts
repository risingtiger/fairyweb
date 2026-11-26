// Port of FairyWings/Game/FX/ObjectArt.swift

// The painted objects every level shares (docs/objects/prompt.md, units F and G;
// `scripts/assets/process_objects.py` makes the atlas): the magic door's frame and its two leaves,
// the touch pad's icons and the heart. `Assets` loads it once and keeps it from level to level;
// null — and the shader shapes are drawn — until it's in the bundle with every frame.

import * as Quads from '../../engine/render/quads'
import { Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'

/** The atlas (`sprites/objects/objects.json` + its texture). */
export const atlas = 'objects'
export const folder = 'sprites/objects'

/** One painted shape: the renderer's shape the picture stands in for, and the picture (the Swift
 *  tuple `(Shape, SkyFrame)`). */
export type PaintedSkin = { shape: Shape; frame: SkyFrame.SkyFrame }

export type ObjectArt = {
  readonly texture: Texture.Texture
  /** The door's frame (anchored at the middle of its feet) and its leaves (each anchored at its
   *  hinge; its `mark` is that hinge from the frame's feet, frame atlas pixels). */
  readonly doorFrame: SkyFrame.SkyFrame
  readonly leafLeft: SkyFrame.SkyFrame
  readonly leafRight: SkyFrame.SkyFrame
  /** The renderer's shapes the pictures stand in for, and each picture. */
  readonly skins: readonly PaintedSkin[]
}

/** Which picture paints which shape: the touch pad's icons and the hint bubble's hand, and the heart
 *  particles (the Swift's private static `painted`). */
const painted: readonly { name: string; shape: Shape }[] = [
  { name: 'icon-jump', shape: Shape.arrow }, { name: 'icon-catch', shape: Shape.hand },
  { name: 'icon-magic', shape: Shape.twinkles }, { name: 'icon-wand', shape: Shape.wand },
  { name: 'icon-wings', shape: Shape.butterfly }, { name: 'heart', shape: Shape.heart },
]

/** Decodes the objects atlas; null when it is missing (`atlas` null), doesn't parse, or lacks the
 *  door's frames, a leaf's hinge mark or any painted icon. Load time. */
export function create(atlas: Assets.Atlas | null): ObjectArt | null {
  const sky = SkyAtlas.create(atlas)
  if (!sky) return null
  const doorFrame = SkyAtlas.frame(sky, 'door-frame')
  const leafLeft = SkyAtlas.frame(sky, 'door-leaf-left')
  const leafRight = SkyAtlas.frame(sky, 'door-leaf-right')
  if (!doorFrame || !leafLeft || !leafRight || !leafLeft.hasMark || !leafRight.hasMark) return null
  const skins: PaintedSkin[] = []
  for (const { name, shape } of painted) {
    const frame = SkyAtlas.frame(sky, name)
    if (!frame) return null
    skins.push({ shape, frame })
  }
  return { texture: sky.texture, doorFrame, leafLeft, leafRight, skins }
}

/** Paints the icon shapes (the touch pad's icons and the hint bubble's hand) and the heart on `r`
 *  from now on (`art` null: the shaders again). Load time. */
export function installSkins(art: ObjectArt | null, r: Quads.Quads): void {
  for (const { shape } of painted) Quads.setSkin(r, shape, null)
  if (!art) return
  for (const { shape, frame: f } of art.skins) {
    // The subject fills the shape's quad along its longer side.
    const k = 1 / Math.max(f.span.x, f.span.y)
    Quads.setSkin(r, shape, { texture: art.texture, u0: f.u0, v0: f.v0, u1: f.u1, v1: f.v1, w: f.w * k, h: f.h * k })
  }
}
