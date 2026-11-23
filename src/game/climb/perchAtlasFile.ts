// Port of FairyWings/Game/Climb/AtlasPerchPainter.swift (PerchAtlasFile)
// SKELETON: signatures only
import type * as Assets from '../assets'
import { notPorted } from '../notPorted'

/** A perch's walkable line inside its frame, pixels. */
export type Surface = {
  left: number
  right: number
  y: number
}

/** One frame. */
export type Frame = {
  /** Its rectangle in the image, pixels. */
  x: number
  y: number
  w: number
  h: number
  /**
   * Floating perches: the middle of the walking surface; branches: the edge end of the surface
   * (where it meets the canvas edge); extras: where they sit (bottom middle). `[x, y]`, pixels
   * inside the frame; may be shorter (the sprite then defaults the missing values).
   */
  anchor: number[]
  /** The walkable line (perches only; null when the JSON has none). */
  surface: Surface | null
}

/**
 * One atlas file from the asset package (`sprites/climb/perches.json`, `extras.json`; DESIGN §9.2):
 * the image it describes and, for each frame, its rectangle in the image, its reference point
 * (`anchor`) and, for perches, its walkable line (`surface`). All values are pixels inside the
 * frame rectangle, y down.
 */
export type PerchAtlasFile = {
  /** The image's file name (e.g. "perches.png"). */
  image: string
  frames: Map<string, Frame>
}

/**
 * Reads an atlas's JSON (null if it doesn't have that shape: `{ image, frames: { name: { x, y, w,
 * h, anchor, surface? } } }`). `json` is the file's parsed value (`Assets.Atlas.json`); Swift
 * decodes the raw `Data` straight into this type. Load time.
 */
export function decode(_json: Assets.Json): PerchAtlasFile | null {
  return notPorted('PerchAtlasFile.decode')
}
