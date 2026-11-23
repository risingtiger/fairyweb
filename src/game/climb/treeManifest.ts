// Port of FairyWings/Game/Climb/TreeBackdrop.swift (TreeManifest)
// SKELETON: signatures only
import type * as Assets from '../assets'
import { notPorted } from '../notPorted'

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
export function decode(_json: Assets.Json): TreeManifest | null {
  return notPorted('TreeManifest.decode')
}
