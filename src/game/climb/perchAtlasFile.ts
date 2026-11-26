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
  if (!isObject(json)) return null
  const image = field(json, 'image')
  const entries = field(json, 'frames')
  if (typeof image !== 'string' || !isObject(entries)) return null
  const frames = new Map<string, Frame>()
  for (const name of Object.keys(entries)) {
    const f = frame(entries[name])
    if (f === null) return null
    frames.set(name, f)
  }
  return { image, frames }
}

type JsonObject = { readonly [key: string]: Assets.Json }

function isObject(json: Assets.Json): json is JsonObject {
  return typeof json === 'object' && json !== null && !Array.isArray(json)
}

/** A key's value, or null when it is absent. */
function field(o: JsonObject, key: string): Assets.Json {
  return key in o ? o[key] : null
}

/** One frame's entry, or null if it hasn't the shape (Swift's decoder then fails the whole file). */
function frame(e: Assets.Json): Frame | null {
  if (!isObject(e)) return null
  const x = field(e, 'x')
  const y = field(e, 'y')
  const w = field(e, 'w')
  const h = field(e, 'h')
  const anchor = field(e, 'anchor')
  if (typeof x !== 'number' || typeof y !== 'number' || typeof w !== 'number' || typeof h !== 'number') return null
  if (!Array.isArray(anchor) || !anchor.every((v: Assets.Json) => typeof v === 'number')) return null
  const s = field(e, 'surface')
  if (s === null) return { x, y, w, h, anchor: (anchor as number[]).slice(), surface: null }
  if (!isObject(s)) return null
  const left = field(s, 'left')
  const right = field(s, 'right')
  const sy = field(s, 'y')
  if (typeof left !== 'number' || typeof right !== 'number' || typeof sy !== 'number') return null
  return { x, y, w, h, anchor: (anchor as number[]).slice(), surface: { left, right, y: sy } }
}
