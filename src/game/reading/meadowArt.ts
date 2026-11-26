// Port of FairyWings/Game/Reading/MeadowArt.swift

// Level 1's painted things (docs/objects/prompt.md; `scripts/assets/process_objects.py` makes the
// atlas): the toy bodies in every shape and colour, the add-ons the game lays over them (face,
// tooth, spots, top hat, chick, dish, bench) and the floating islands. Null until the atlas is in
// the bundle with every frame; then a clue toy draws only its shadow and halo (Swift's shader
// stand-ins are not ported: the atlas ships with every frame).

import type { Vec2 } from '../../engine/core/math'
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'
import * as ThingColor from './thingColor'
import * as ThingShape from './thingShape'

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
  /** Private: the toy bodies, shape-major (shape index × 7 + colour index). */
  readonly bodies: readonly SkyFrame.SkyFrame[]
}

/** Each shape's and colour's index (Swift's raw values), for `body` on the frame path. */
const SHAPE_INDEX: Readonly<Record<ThingShape.ThingShape, number>> = { ball: 0, box: 1, star: 2, moon: 3, fish: 4 }
const COLOR_INDEX: Readonly<Record<ThingColor.ThingColor, number>> = {
  red: 0, blue: 1, green: 2, yellow: 3, purple: 4, orange: 5, pink: 6,
}

/** Decodes the atlas; null when it is missing (`atlas` null), doesn't parse, or lacks a toy body
 *  (`toy-<shape>-<colour>`), an add-on or every island. Load time. */
export function create(atlas: Assets.Atlas | null): MeadowArt | null {
  const sky = SkyAtlas.create(atlas)
  if (sky === null) return null
  const bodies: SkyFrame.SkyFrame[] = []
  for (const shape of ThingShape.allThingShapes) {
    for (const color of ThingColor.allThingColors) {
      const f = SkyAtlas.frame(sky, `toy-${ThingShape.word(shape)}-${ThingColor.word(color)}`)
      if (f === null) return null
      bodies.push(f)
    }
  }
  const face = SkyAtlas.frame(sky, 'toy-face')
  const tooth = SkyAtlas.frame(sky, 'toy-tooth')
  const mouthTooth = SkyAtlas.frame(sky, 'toy-mouth-tooth')
  const dot = SkyAtlas.frame(sky, 'toy-dot')
  const hat = SkyAtlas.frame(sky, 'top-hat')
  const chick1 = SkyAtlas.frame(sky, 'chick-1')
  const chick2 = SkyAtlas.frame(sky, 'chick-2')
  const dishBack = SkyAtlas.frame(sky, 'dish-back')
  const dishFront = SkyAtlas.frame(sky, 'dish-front')
  const bench = SkyAtlas.frame(sky, 'bench')
  if (face === null || tooth === null || mouthTooth === null || dot === null || hat === null || chick1 === null ||
    chick2 === null || dishBack === null || dishFront === null || bench === null) return null
  const islands = SkyAtlas.frames(sky, 'island-')
  if (islands.length === 0) return null
  return {
    texture: sky.texture, face, tooth, mouthTooth, dot, hat, chick: { sitting: chick1, cheeping: chick2 }, dishBack,
    dishFront, bench, islands, bodies,
  }
}

/** The toy body of one shape and colour. */
export function body(art: MeadowArt, shape: ThingShape.ThingShape, color: ThingColor.ThingColor): SkyFrame.SkyFrame {
  return art.bodies[SHAPE_INDEX[shape] * ThingColor.allThingColors.length + COLOR_INDEX[color]]
}

/** The island for a seed (the course's gap index), so each one looks different. */
export function island(art: MeadowArt, seed: number): SkyFrame.SkyFrame {
  const n = art.islands.length
  return art.islands[((seed % n) + n) % n]
}

/** Where `f`'s `mark` lands when the frame is drawn with `CloudsArt.atlasPart` at (x, y), `width`
 *  across (`height` tall; null: in proportion), turned `rotation`; the anchor (x, y) when it has no
 *  mark. Into `out`. The Swift `extension SkyFrame { func markPoint }` in this file. (Swift's
 *  `height: nil, rotation: 0` defaults sit before `out`, so they are spelt out.) Frame path. */
export function markPoint(
  f: SkyFrame.SkyFrame, x: number, y: number, width: number, height: number | null, rotation: number, out: Vec2,
): Vec2 {
  if (!f.hasMark) {
    out.x = x
    out.y = y
    return out
  }
  const sx = width / f.span.x
  const sy = height !== null ? height / f.span.y : sx
  const ox = (f.mark.x - f.anchor.x) * sx
  const oy = (f.mark.y - f.anchor.y) * sy
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  out.x = x + ox * c - oy * s
  out.y = y + ox * s + oy * c
  return out
}
