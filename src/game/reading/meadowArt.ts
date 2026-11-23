// Port of FairyWings/Game/Reading/MeadowArt.swift
// SKELETON: signatures only

// Level 1's painted things (docs/objects/prompt.md; `scripts/assets/process_objects.py` makes the
// atlas): the toy bodies in every shape and colour, the add-ons the game lays over them (face,
// tooth, spots, top hat, chick, dish, bench) and the floating islands. Null — and the meadow draws
// its shader stand-ins — until the atlas is in the bundle with every frame.

import type { Vec2 } from '../../engine/core/math'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import type * as SkyFrame from '../clouds/skyFrame'
import { notPorted } from '../notPorted'
import type * as ThingColor from './thingColor'
import type * as ThingShape from './thingShape'

/** The atlas (`sprites/meadow-things/meadow-things.json` + its texture). */
export const atlas = 'meadow-things'
export const folder = 'sprites/meadow-things'

/** The chick's two frames (the Swift tuple `(SkyFrame, SkyFrame)`, `.0` and `.1`). */
export type ChickFrames = { sitting: SkyFrame.SkyFrame; cheeping: SkyFrame.SkyFrame }

export type MeadowArt = {
  readonly texture: Texture.Texture
  /** The happy face (its `mark`: the top middle of the open mouth), a tooth (anchored at its top
   *  middle), a little mouth with a tooth, one spot, the top hat (anchored at its brim's bottom). */
  readonly face: SkyFrame.SkyFrame
  readonly tooth: SkyFrame.SkyFrame
  readonly mouthTooth: SkyFrame.SkyFrame
  readonly dot: SkyFrame.SkyFrame
  readonly hat: SkyFrame.SkyFrame
  /** The chick sitting (anchored at its bottom) and cheeping, one crop. */
  readonly chick: ChickFrames
  /** The dish cut along its rim: the back half (behind the toy) and the front (over its bottom),
   *  both anchored at the middle of the cut. */
  readonly dishBack: SkyFrame.SkyFrame
  readonly dishFront: SkyFrame.SkyFrame
  /** The bench, anchored at its feet; its `mark` is the top middle of the seat. */
  readonly bench: SkyFrame.SkyFrame
  /** The floating islands, each anchored at the middle of its walking line. */
  readonly islands: readonly SkyFrame.SkyFrame[]
  // + private state (`bodies`, shape-major: shape index × 7 + colour index)
}

/** Decodes the atlas; null when it is missing (`atlas` null), doesn't parse, or lacks a toy body
 *  (`toy-<shape>-<colour>`), an add-on or every island. Load time. */
export function create(_atlas: Assets.Atlas | null): MeadowArt | null {
  return notPorted('MeadowArt.create')
}

/** The toy body of one shape and colour. */
export function body(_art: MeadowArt, _shape: ThingShape.ThingShape, _color: ThingColor.ThingColor): SkyFrame.SkyFrame {
  return notPorted('MeadowArt.body')
}

/** The island for a seed (the course's gap index), so each one looks different. */
export function island(_art: MeadowArt, _seed: number): SkyFrame.SkyFrame {
  return notPorted('MeadowArt.island')
}

/** Where `f`'s `mark` lands when the frame is drawn with `CloudsArt.atlasPart` at (x, y), `width`
 *  across (`height` tall; null: in proportion), turned `rotation`; the anchor (x, y) when it has no
 *  mark. Into `out`. The Swift `extension SkyFrame { func markPoint }` in this file. (Swift's
 *  `height: nil, rotation: 0` defaults sit before `out`, so they are spelt out.) Frame path. */
export function markPoint(
  _f: SkyFrame.SkyFrame, _x: number, _y: number, _width: number, _height: number | null, _rotation: number, _out: Vec2,
): Vec2 {
  return notPorted('SkyFrame.markPoint')
}
