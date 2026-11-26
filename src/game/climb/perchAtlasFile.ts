// Port of FairyWings/Game/Climb/AtlasPerchPainter.swift (PerchAtlasFile)
import type * as Assets from '../assets'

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
export function decode(json: Assets.Json): PerchAtlasFile | null {
  if (!isObject(json) || typeof json.image !== 'string' || !isObject(json.frames)) return null
  const frames = new Map<string, Frame>()
  for (const [name, e] of Object.entries(json.frames)) {
    const f = frame(e)
    if (f === null) return null
    frames.set(name, f)
  }
  return { image: json.image, frames }
}

type JsonObject = { readonly [key: string]: Assets.Json }

function isObject(json: Assets.Json | undefined): json is JsonObject {
  return typeof json === 'object' && json !== null && !Array.isArray(json)
}

function isNumber(json: Assets.Json | undefined): json is number {
  return typeof json === 'number'
}

/** One frame's entry, or null if it hasn't the shape (Swift's decoder then fails the whole file). */
function frame(e: Assets.Json): Frame | null {
  if (!isObject(e) || !isNumber(e.x) || !isNumber(e.y) || !isNumber(e.w) || !isNumber(e.h)) return null
  const anchor = e.anchor
  if (!Array.isArray(anchor) || !anchor.every((v: Assets.Json) => isNumber(v))) return null
  const s = e.surface
  let surface: Surface | null = null
  if (s !== undefined && s !== null) {
    if (!isObject(s) || !isNumber(s.left) || !isNumber(s.right) || !isNumber(s.y)) return null
    surface = { left: s.left, right: s.right, y: s.y }
  }
  return { x: e.x, y: e.y, w: e.w, h: e.h, anchor: (anchor as number[]).slice(), surface }
}
