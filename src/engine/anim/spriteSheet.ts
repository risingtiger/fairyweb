// Port of FairyWings/Engine/Anim/SpriteSheet.swift
// PROVISIONAL STUB of the shared contract (docs/ENGINE-API.md Part 1): the data types only. The
// engine-logic package implements this file.
import type { Vec2 } from '../core/math'
import type * as Texture from '../render/texture'

/** One cell of a sheet. */
export type Frame = {
  name: string
  /** Rectangle in the sheet, pixels. */
  x: number
  y: number
  w: number
  h: number
  /** The same rectangle as texture coordinates. */
  u0: number
  v0: number
  u1: number
  v1: number
  /** Head centre relative to the pivot, sheet pixels (y down). */
  headX: number
  headY: number
  /** Socket offsets relative to the pivot, indexed by socket id (null = this frame has none). */
  sockets: (Vec2 | null)[]
}

/** A clip: sheet frame indices played at `fps`. */
export type Clip = { name: string; frames: number[]; fps: number; loop: boolean }

/** A sprite sheet: one texture cut into equal cells, decoded from the sheet JSON (spec 3.1). */
export type SpriteSheet = {
  texture: Texture.Texture
  /** Cell size, pixels. */
  cellW: number
  cellH: number
  /** Pivot within a cell, pixels (usually between the feet). */
  pivotX: number
  pivotY: number
  /** Pivot as a fraction of the cell (the quad's anchor). */
  pivotFractionX: number
  pivotFractionY: number
  /** In reading order of the cells: top row first, left to right. */
  frames: Frame[]
  clips: Map<string, Clip>
  frameIndex: Map<string, number>
  socketNames: Map<string, number>
}

/** Loads `stem + '.json'` and the texture beside it named by the JSON's `image`. */
export function load(_loader: Texture.Loader, stem: string): Promise<SpriteSheet> {
  throw new Error(`SpriteSheet.load is not implemented yet (${stem})`)
}
