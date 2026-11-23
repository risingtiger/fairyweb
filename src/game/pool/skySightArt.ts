// Port of FairyWings/Game/Pool/SkySights.swift (SkySightArt)
// SKELETON: signatures only

import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
import { notPorted } from '../notPorted'
import * as MeadowArt from '../reading/meadowArt'
import * as AssetRef from '../world/assetRef'
import type * as SkySight from './skySight'

/** The atlas (`sprites/sky-sights/sky-sights.json` + its texture). */
export const atlas = 'sky-sights'

/** What a level loads to draw any of the reading pool's pictures: this atlas and Level 1's toys
 *  (both optional: shapes stand in). (Ported: level data.) */
export const pictureAtlases: readonly AssetRef.AssetRef[] = [
  AssetRef.optional(atlas, CloudsArt.folder(atlas)),
  AssetRef.optional(MeadowArt.atlas, MeadowArt.folder),
]

/** The newer frames the pool's pictures use, painted or not. */
export const moreFrames: readonly string[] = [
  'rabbit', 'rabbit-jump', 'moon', 'fox-howl', 'truck', 'truck-paint', 'car', 'car-paint',
  'flower', 'flower-paint', 'glass', 'milk', 'cow', 'elephant', 'elephant-stomp', 'tiger',
  'tiger-cub', 'doll', 'doll-dance', 'doll-dress', 'doll-dance-dress', 'bird', 'nest', 'branch',
  'dragon', 'cat', 'puppy', 'puppy-cold', 'dogs', 'horse', 'robin', 'worms', 'girl', 'girl-run',
  'big-sister', 'boy', 'boy-run', 'big-brother', 'woman', 'daddy', 'food', 'ice-cream', 'igloo',
  'water', 'book', 'book-empty', 'goat', 'boat', 'boat-paint', 'snail', 'kite', 'kite-paint',
  'popcorn', 'pot', 'shark', 'starfish', 'whale', 'whale-spray', 'snowman', 'bee', 'king',
  'queen', 'cupcake', 'cupcake-paint', 'plate', 'hay', 'turtle', 'stone',
]

/** The painted things the sentences describe (docs/objects/prompt.md, unit D, plus Level 2's
 *  ladybug, flowers and leaf; `scripts/assets/process_objects.py` makes the atlas). Null — and
 *  `SkySights` draws its cartoons from shapes — until the atlas is there with every frame. */
export type SkySightArt = {
  readonly texture: Texture.Texture
  /** Standing things, anchored at the middle of their base (the owl's and the sheep's `mark`: where
   *  a hat sits); the dots and the leaf at their middle; the hat at its brim's bottom. */
  readonly owl: SkyFrame.SkyFrame
  readonly owlBlink: SkyFrame.SkyFrame
  readonly sheep: SkyFrame.SkyFrame
  readonly shipGold: SkyFrame.SkyFrame
  readonly shipRed: SkyFrame.SkyFrame
  readonly dotPink: SkyFrame.SkyFrame
  readonly dotBlue: SkyFrame.SkyFrame
  readonly hat: SkyFrame.SkyFrame
  readonly flowerRed: SkyFrame.SkyFrame
  readonly flowerBlue: SkyFrame.SkyFrame
  readonly leaf: SkyFrame.SkyFrame
  /** The ladybug with black dots (Level 2's), with yellow dots, with none; one crop. */
  readonly ladybug: SkyFrame.SkyFrame
  readonly ladybugYellow: SkyFrame.SkyFrame
  readonly ladybugPlain: SkyFrame.SkyFrame
  /** Batch 3's things, each null until painted (then its pictures draw from shapes): the animals
   *  anchored at the middle of their base (the pig's `mark`: where its hat sits); the log, the tub
   *  and the box at the middle of their base, their `mark` the top of their middle (the log's ledge
   *  an animal stands on, the tub's rim, the box's top edge). */
  readonly frog: SkyFrame.SkyFrame | null
  readonly duck: SkyFrame.SkyFrame | null
  readonly fox: SkyFrame.SkyFrame | null
  readonly pig: SkyFrame.SkyFrame | null
  readonly log: SkyFrame.SkyFrame | null
  readonly tub: SkyFrame.SkyFrame | null
  readonly box: SkyFrame.SkyFrame | null
  /** Level 1's painted toys, for pictures of them in any level (null: drawn from shapes). */
  toys: MeadowArt.MeadowArt | null
  // + private state (`more`: the painted newer frames by name, read with `frame`)
}

/** Decodes the atlas; null when it is missing (`atlas` null), doesn't parse or lacks one of the
 *  required frames (the batch-3 and newer ones are optional). Load time. */
export function create(_atlas: Assets.Atlas | null): SkySightArt | null {
  return notPorted('SkySightArt.create')
}

/** The pictures' art from a level's assets, with Level 1's toys (null without the atlas). Load time. */
export function load(_assets: Assets.Assets): SkySightArt | null {
  return notPorted('SkySightArt.load')
}

/** One of the newer frames (`moreFrames`), if it's painted. */
export function frame(_art: SkySightArt, _name: string): SkyFrame.SkyFrame | null {
  return notPorted('SkySightArt.frame')
}

export function critter(_art: SkySightArt, _c: SkySight.Critter): SkyFrame.SkyFrame | null {
  return notPorted('SkySightArt.critter')
}

export function seat(_art: SkySightArt, _s: SkySight.Seat): SkyFrame.SkyFrame | null {
  return notPorted('SkySightArt.seat')
}

/** Every frame `sight` needs is painted (Level 3's cartoons; the pool's figures and the toys are
 *  painted thing by thing, so false for them). */
export function paints(_art: SkySightArt, _sight: SkySight.SkySight): boolean {
  return notPorted('SkySightArt.paints')
}
