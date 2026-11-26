// Port of FairyWings/Game/Climb/TreeBackdrop.swift (TreeManifest)
import type * as Assets from '../assets'

/** One segment of the stacked tree. */
export type Segment = {
  name: string
  /** Pixel size. */
  w: number
  h: number
  /** The trunk's centre and width, pixels. */
  trunkX: number
  trunkWidth: number
  /** The base's grass line (goes at world y = 0) and the top's topmost foliage row, pixels; null when absent. */
  groundRow: number | null
  crownRow: number | null
}

/**
 * The backdrop manifest (`scenes/tree/tree.json`, DESIGN §9.2): each segment's size, where its trunk
 * runs, the base's grass row and the top's crown row; how wide a segment is drawn and how much
 * neighbours overlap.
 */
export type TreeManifest = {
  segments: Segment[]
  /** How wide a segment is drawn, world units. */
  worldWidth: number
  /** The share of a segment's height that overlaps its neighbour. */
  overlap: number
}

/**
 * Reads the manifest's JSON (null if it doesn't have that shape). `json` is the parsed file
 * (`Assets.data`); Swift decodes the raw `Data`. Missing `groundRow` / `crownRow` become null.
 * Load time.
 */
export function decode(json: Assets.Json): TreeManifest | null {
  if (!isObject(json)) return null
  const list = field(json, 'segments')
  const worldWidth = field(json, 'worldWidth')
  const overlap = field(json, 'overlap')
  if (!Array.isArray(list) || typeof worldWidth !== 'number' || typeof overlap !== 'number') return null
  const segments: Segment[] = []
  for (const e of list as readonly Assets.Json[]) {
    const s = segment(e)
    if (s === null) return null
    segments.push(s)
  }
  return { segments, worldWidth, overlap }
}

type JsonObject = { readonly [key: string]: Assets.Json }

function isObject(json: Assets.Json): json is JsonObject {
  return typeof json === 'object' && json !== null && !Array.isArray(json)
}

/** A key's value, or null when it is absent. */
function field(o: JsonObject, key: string): Assets.Json {
  return key in o ? o[key] : null
}

function segment(e: Assets.Json): Segment | null {
  if (!isObject(e)) return null
  const name = field(e, 'name')
  const w = field(e, 'w')
  const h = field(e, 'h')
  const trunkX = field(e, 'trunkX')
  const trunkWidth = field(e, 'trunkWidth')
  if (typeof name !== 'string' || typeof w !== 'number' || typeof h !== 'number' || typeof trunkX !== 'number'
    || typeof trunkWidth !== 'number') return null
  const groundRow = field(e, 'groundRow')
  const crownRow = field(e, 'crownRow')
  if ((groundRow !== null && typeof groundRow !== 'number') || (crownRow !== null && typeof crownRow !== 'number')) return null
  return { name, w, h, trunkX, trunkWidth, groundRow, crownRow }
}
