// Port of FairyWings/Game/Climb/PerchPainter.swift (DebrisPiece)
import * as Color from '../../engine/render/color'
import { sat } from '../../engine/core/math'

/**
 * What a piece is (the painter picks a shape or sprite for it): numbered as Swift's `UInt8` raw
 * values, because it is stored per piece, switched on in the per-piece loop and indexes the atlas
 * painter's debris sprites.
 * `seed`: a dandelion seed floating off a burst puff. `petal`: a petal fluttering down off a
 * flower. `leafBit`: a torn bit of leaf. `barkChip`: a chip of bark off a snapped branch.
 * `sparkle`: a twinkle (a trap regrowing).
 */
export const Kind = { seed: 0, petal: 1, leafBit: 2, barkChip: 3, sparkle: 4 } as const
export type Kind = (typeof Kind)[keyof typeof Kind]

/**
 * One loose bit from a break, or a sparkle. A Swift value type kept in a fixed array
 * (`PerchDebris.pieces`): respawning writes the fields of the existing record (its `color` with
 * `Color.copy`), never a new record.
 */
export type DebrisPiece = {
  kind: Kind
  alive: boolean
  /** Position now and a step ago, velocity, world units and units/s. */
  x: number
  y: number
  prevX: number
  prevY: number
  vx: number
  vy: number
  /** Rotation (rad) and spin (rad/s). */
  rotation: number
  spin: number
  /** Size, world units. */
  size: number
  /** Seconds alive and how long it lives. */
  age: number
  life: number
  /** A flutter phase (rad) and its tint (a record owned by this piece). */
  phase: number
  color: Color.Color
}

/** Swift's `DebrisPiece()`: every field at its default (a seed, not alive, white, life 1). Load time. */
export function create(): DebrisPiece {
  return {
    kind: Kind.seed, alive: false, x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, rotation: 0, spin: 0, size: 0, age: 0,
    life: 1, phase: 0, color: Color.copy(Color.WHITE, Color.rgb(0, 0, 0)),
  }
}

/** 0 at birth … 1 when it dies. */
export function progress(piece: DebrisPiece): number {
  return sat(piece.age / piece.life)
}
