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
 * Decodes `atlas` (its JSON: `{ frames: { name: { x, y, w, h, anchor: [x, y], span?: [w, h],
 * mark?: [x, y], surface?: { left, right, y } } } }`). Null: the art isn't there (`atlas` null),
 * or its JSON doesn't parse.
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
