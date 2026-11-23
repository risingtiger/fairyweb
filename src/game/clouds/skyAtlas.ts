// Port of FairyWings/Game/Clouds/CloudsArt.swift (SkyAtlas)
// SKELETON: signatures only
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import { notPorted } from '../notPorted'
import type * as SkyFrame from './skyFrame'

/** An atlas decoded once: its texture and its frames by name (looked up at load time only). */
export type SkyAtlas = {
  readonly texture: Texture.Texture
  // + private state (frames: Map<string, SkyFrame>)
}

/**
 * The atlas JSON's shape (Swift's private Decodable `File`): each frame's rectangle in the image,
 * pixels; its anchor `[x, y]` (missing values: the frame's middle); its visible span `[w, h]` and a
 * second point `[x, y]` when the packer measured them; a stepping cloud's walking line. Keys the
 * file may leave out are optional.
 */
export type AtlasFile = {
  readonly frames: {
    readonly [name: string]: {
      readonly x: number
      readonly y: number
      readonly w: number
      readonly h: number
      readonly anchor: readonly number[]
      readonly span?: readonly number[]
      readonly mark?: readonly number[]
      readonly surface?: { readonly left: number; readonly right: number; readonly y: number }
    }
  }
}

/**
 * Decodes `atlas` (`atlas.json` checked against `AtlasFile`). Null: the art isn't there (`atlas`
 * null), or its JSON hasn't that shape.
 */
export function create(_atlas: Assets.Atlas | null): SkyAtlas | null {
  return notPorted('SkyAtlas.create')
}

/** A frame by name (load time). The record is shared: copy it before changing it. */
export function frame(_atlas: SkyAtlas, _name: string): SkyFrame.SkyFrame | null {
  return notPorted('SkyAtlas.frame')
}

/**
 * Every frame whose name starts with `prefix`, in name order (shorter names first, then
 * alphabetical) (load time). A new array of the shared records.
 */
export function frames(_atlas: SkyAtlas, _prefix: string): SkyFrame.SkyFrame[] {
  return notPorted('SkyAtlas.frames')
}
