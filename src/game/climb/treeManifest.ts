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
  if (!isObject(json) || !Array.isArray(json.segments) || !isNumber(json.worldWidth) || !isNumber(json.overlap)) return null
  const segments: Segment[] = []
  for (const e of json.segments as readonly Assets.Json[]) {
    const s = segment(e)
    if (s === null) return null
    segments.push(s)
  }
  return { segments, worldWidth: json.worldWidth, overlap: json.overlap }
}

type JsonObject = { readonly [key: string]: Assets.Json }

function isObject(json: Assets.Json | undefined): json is JsonObject {
  return typeof json === 'object' && json !== null && !Array.isArray(json)
}

function isNumber(json: Assets.Json | undefined): json is number {
  return typeof json === 'number'
}

/** An optional number: null when absent (or JSON null), undefined when it is something else. */
function optional(json: Assets.Json | undefined): number | null | undefined {
  if (json === undefined || json === null) return null
  return isNumber(json) ? json : undefined
}

function segment(e: Assets.Json): Segment | null {
  if (!isObject(e) || typeof e.name !== 'string' || !isNumber(e.w) || !isNumber(e.h) || !isNumber(e.trunkX)
    || !isNumber(e.trunkWidth)) return null
  const groundRow = optional(e.groundRow)
  const crownRow = optional(e.crownRow)
  if (groundRow === undefined || crownRow === undefined) return null
  return { name: e.name, w: e.w, h: e.h, trunkX: e.trunkX, trunkWidth: e.trunkWidth, groundRow, crownRow }
}
