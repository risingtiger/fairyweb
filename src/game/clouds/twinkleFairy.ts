// Port of FairyWings/Game/Clouds/TwinkleFairy.swift
// SKELETON: signatures only
// The file's other types are their own modules: `Glide` (glide.ts), `FreeFlight`
// (freeFlight.ts), `HoverLoop` (hoverLoop.ts).
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /**
   * World units per sheet pixel: `process_castle.py` makes her standing figure 640 px tall, so
   * she stands 345 units (Crystal and Pip are about 305).
   */
  scale: 345.0 / 640,
  /** Her wings: world units per wing-sheet pixel, and how far they fold as they beat. */
  wingsScale: 0.62,
  fold: 0.3,
  /** Wingbeats per second, flying and standing. */
  flapFlying: 3.2,
  flapResting: 0.6,
  /** Hovering, she bobs this high at this rate (rad/s). */
  bob: 14,
  bobRate: 2.1,
  /** Her mouth (talking): frames swap this many times a second. */
  chatter: 7,
  /** The back socket when the sheet has none: from her feet, sheet pixels (facing right). */
  backFallback: { x: -45, y: -422 },
  /** The stand-in's height, world units. */
  height: 345,
} as const

/**
 * Twinkle the fairy (docs/level3/DESIGN.md §10.2), whose castle it is: Pip's friend, a little
 * taller and more delicate than Crystal, all in yellow, with big see-through wings dotted with
 * every colour. She waits on her balcony, flies up to meet them, talks, flies back down with them
 * and points out the dragon. In the air she plays her hover loop (her fly frames without it).
 * Drawn side-on (facing right in the art, mirrored to face left), her wings (`twinkle-wings`, one
 * frame with its pivot at the root) on her back socket, flapping.
 */
export type TwinkleFairy = {
  /**
   * Her fight frames (`twinkle-fight`: drawn at her scale, the pivot on her feet like her own
   * sheet's), with their back and spine sockets (her wings tilt with her spine).
   */
  readonly fightSheet: SpriteSheet.SpriteSheet | null
  /** The dragon fights: a frame of `fightSheet` shown instead of her own (null: her own, the start). */
  fightFrame: number | null
  /** Feet, world units, now and a step ago. Read only. All start 0. */
  x: number
  y: number
  prevX: number
  prevY: number
  /** Starts 1. */
  facing: number
  /** In the air (flying or hovering) rather than standing. Read only. The four flags below start false. */
  flying: boolean
  /** Saying a line. */
  talking: boolean
  /** Saying hello: her hand goes up and stays up until the greeting is over. */
  greeting: boolean
  /** Pointing out the dragon (standing). */
  pointing: boolean
  // + private state (sheets, frames, sockets, hover loop, glide, hoverAt, landing, landFacing, time, flap)
}

/**
 * Her sheet, her wings' and (the dragon fights) her fight sheet. A null sheet is not drawn (the
 * Swift's stand-in is not ported: the art exists). Load time.
 */
export function create(
  _sheet: SpriteSheet.SpriteSheet | null, _wings: SpriteSheet.SpriteSheet | null,
  _fight: SpriteSheet.SpriteSheet | null = null,
): TwinkleFairy {
  return notPorted('TwinkleFairy.create')
}

/** Stands her at (x, y) (feet). */
export function put(_t: TwinkleFairy, _x: number, _y: number, _facing: number): void {
  return notPorted('TwinkleFairy.put')
}

/** Flies her to (toX, toY) (feet) in `time` seconds; she hovers there (or `land`s on it). */
export function fly(_t: TwinkleFairy, _toX: number, _toY: number, _time: number, _arc = 0, _launch = false): void {
  return notPorted('TwinkleFairy.fly')
}

/** Flies her down to stand at (toX, toY), turning to face `facing` once she's down (if given). */
export function land(
  _t: TwinkleFairy, _toX: number, _toY: number, _time: number, _arc = 0, _facing: number | null = null,
): void {
  return notPorted('TwinkleFairy.land')
}

/** Hovers her at (px, py) (feet) from now, bobbing (no glide; moving the point each step carries her). */
export function hover(_t: TwinkleFairy, _px: number, _py: number): void {
  return notPorted('TwinkleFairy.hover')
}

/** A cutscene puts her feet at (x, y) this step, after `update` (her tumble out of the sky). */
export function place(_t: TwinkleFairy, _x: number, _y: number): void {
  return notPorted('TwinkleFairy.place')
}

/** On her way somewhere (not hovering or standing). */
export function moving(_t: TwinkleFairy): boolean {
  return notPorted('TwinkleFairy.moving')
}

export function update(_t: TwinkleFairy, _dt: number): void {
  return notPorted('TwinkleFairy.update')
}

/**
 * Her wings (behind her), then her; with a `fightFrame`, that frame of her fight sheet instead,
 * `rotation` turning her whole (tumbling). Frame path.
 */
export function draw(_t: TwinkleFairy, _r: Quads.Quads, _alpha: number, _rotation = 0): void {
  return notPorted('TwinkleFairy.draw')
}
