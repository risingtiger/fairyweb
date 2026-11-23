// Port of FairyWings/Game/FX/ObjectArt.swift
// SKELETON: signatures only

// The painted objects every level shares (docs/objects/prompt.md, units F and G;
// `scripts/assets/process_objects.py` makes the atlas): the magic door's frame and its two leaves,
// the touch pad's icons and the heart. `Assets` loads it once and keeps it from level to level;
// null — and the shader shapes are drawn — until it's in the bundle with every frame.

import type * as Quads from '../../engine/render/quads'
import type { Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import type * as SkyFrame from '../clouds/skyFrame'
import { notPorted } from '../notPorted'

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

/** Decodes the objects atlas; null when it is missing (`atlas` null), doesn't parse, or lacks the
 *  door's frames, a leaf's hinge mark or any painted icon. Load time. */
export function create(_atlas: Assets.Atlas | null): ObjectArt | null {
  return notPorted('ObjectArt.create')
}

/** Paints the icon shapes (the touch pad's icons and the hint bubble's hand) and the heart on `r`
 *  from now on (`art` null: the shaders again). Load time. */
export function installSkins(_art: ObjectArt | null, _r: Quads.Quads): void {
  return notPorted('ObjectArt.installSkins')
}
