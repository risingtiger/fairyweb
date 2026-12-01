// Port of FairyWings/Game/Pool/SkySights.swift (SkySightArt)

import type * as Texture from '../../engine/render/texture'
import * as Assets from '../assets'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'
import * as MeadowArt from '../reading/meadowArt'
import * as AssetRef from '../world/assetRef'
import type * as SkySight from './skySight'

/** The atlas (`sprites/sky-sights/sky-sights.json` + its texture), and the 2nd-grade expansion atlas. */
export const atlas = 'sky-sights'
export const atlasExtra = 'sky-sights-2'

/** What a level loads to draw any of the reading pool's pictures: both sky-sights atlases and Level 1's toys
 *  (all optional: shapes stand in). (Ported: level data.) */
export const pictureAtlases: readonly AssetRef.AssetRef[] = [
  AssetRef.optional(atlas, CloudsArt.folder(atlas)),
  AssetRef.optional(atlasExtra, CloudsArt.folder(atlasExtra)),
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
  'rainbow', 'castle', 'carrot', 'butterfly', 'butterfly-paint', 'mushroom', 'penguin', 'iceberg', 'crown',
  'pillow', 'pillow-paint', 'dolphin', 'wave', 'squirrel', 'acorn', 'zebra', 'bridge', 'campfire', 'tent',
  'lantern',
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

/** The record with its private state: the reading pool's newer things (docs/objects/prompt-pool.md,
 *  painted 2026-11-02; a missing one is left out), by name ("rabbit", "truck", "truck-paint", …). */
type WithMore = SkySightArt & {
  readonly more: Map<string, SkyFrame.SkyFrame>
  extraTexture: Texture.Texture | null
  readonly extraFrames: Set<SkyFrame.SkyFrame>
}

/** Decodes the atlas; null when it is missing (`atlas` null), doesn't parse or lacks one of the
 *  required frames (the batch-3 and newer ones are optional). Load time. */
export function create(atlas: Assets.Atlas | null): SkySightArt | null {
  const sky = SkyAtlas.create(atlas)
  if (sky === null) return null
  const owl = SkyAtlas.frame(sky, 'owl')
  const owlBlink = SkyAtlas.frame(sky, 'owl-blink')
  const sheep = SkyAtlas.frame(sky, 'sheep')
  const shipGold = SkyAtlas.frame(sky, 'ship-gold')
  const shipRed = SkyAtlas.frame(sky, 'ship-red')
  const dotPink = SkyAtlas.frame(sky, 'dot-pink')
  const dotBlue = SkyAtlas.frame(sky, 'dot-blue')
  const hat = SkyAtlas.frame(sky, 'top-hat')
  const flowerRed = SkyAtlas.frame(sky, 'flower-red')
  const flowerBlue = SkyAtlas.frame(sky, 'flower-blue')
  const leaf = SkyAtlas.frame(sky, 'leaf')
  const ladybug = SkyAtlas.frame(sky, 'ladybug')
  const ladybugYellow = SkyAtlas.frame(sky, 'ladybug-yellow-dots')
  const ladybugPlain = SkyAtlas.frame(sky, 'ladybug-no-dots')
  if (owl === null || owlBlink === null || sheep === null || shipGold === null || shipRed === null || dotPink === null
    || dotBlue === null || hat === null || flowerRed === null || flowerBlue === null || leaf === null || ladybug === null
    || ladybugYellow === null || ladybugPlain === null) return null
  const more = new Map<string, SkyFrame.SkyFrame>()
  for (const name of moreFrames) {
    const f = SkyAtlas.frame(sky, name)
    if (f !== null) more.set(name, f)
  }
  const art: WithMore = {
    texture: sky.texture,
    owl, owlBlink, sheep, shipGold, shipRed, dotPink, dotBlue, hat, flowerRed, flowerBlue, leaf,
    ladybug, ladybugYellow, ladybugPlain,
    frog: SkyAtlas.frame(sky, 'frog'),
    duck: SkyAtlas.frame(sky, 'duck'),
    fox: SkyAtlas.frame(sky, 'fox'),
    pig: SkyAtlas.frame(sky, 'pig'),
    log: SkyAtlas.frame(sky, 'log'),
    tub: SkyAtlas.frame(sky, 'tub'),
    box: SkyAtlas.frame(sky, 'wood-box'),
    toys: null,
    more,
    extraTexture: null,
    extraFrames: new Set(),
  }
  return art
}

/** The pictures' art from a level's assets, with the 2nd-grade expansion atlas and Level 1's toys (null without the main atlas). Load time. */
export function load(assets: Assets.Assets): SkySightArt | null {
  const art = create(Assets.atlas(assets, atlas))
  if (art === null) return null
  art.toys = MeadowArt.create(Assets.atlas(assets, MeadowArt.atlas))
  const extra = SkyAtlas.create(Assets.atlas(assets, atlasExtra))
  if (extra !== null) {
    const w = art as WithMore
    w.extraTexture = extra.texture
    for (const name of moreFrames) {
      if (w.more.has(name)) continue
      const f = SkyAtlas.frame(extra, name)
      if (f !== null) {
        w.more.set(name, f)
        w.extraFrames.add(f)
      }
    }
  }
  return art
}

/** The texture holding `frame` (the main `sky-sights` texture or the `sky-sights-2` expansion). Frame path. */
export function textureOf(art: SkySightArt, f: SkyFrame.SkyFrame): Texture.Texture {
  const w = art as WithMore
  if (w.extraTexture !== null && w.extraFrames.has(f)) return w.extraTexture
  return art.texture
}

/** One of the newer frames (`moreFrames`), if it's painted. */
export function frame(art: SkySightArt, name: string): SkyFrame.SkyFrame | null {
  return (art as WithMore).more.get(name) ?? null
}

export function critter(art: SkySightArt, c: SkySight.Critter): SkyFrame.SkyFrame | null {
  switch (c) {
    case 'frog':
      return art.frog
    case 'duck':
      return art.duck
    case 'fox':
      return art.fox
  }
}

export function seat(art: SkySightArt, s: SkySight.Seat): SkyFrame.SkyFrame | null {
  switch (s) {
    case 'log':
      return art.log
    case 'tub':
      return art.tub
    case 'box':
      return art.box
  }
}

/** Every frame `sight` needs is painted (Level 3's cartoons; the pool's figures and the toys are
 *  painted thing by thing, so false for them). */
export function paints(art: SkySightArt, sight: SkySight.SkySight): boolean {
  const kind = sight.kind
  switch (kind.kind) {
    case 'pigInHat':
      return art.pig !== null
    case 'seated':
      return seat(art, kind.seat) !== null && (!sight.partner || critter(art, kind.critter) !== null)
    case 'toy':
    case 'one':
    case 'two':
      return false
    default:
      return true
  }
}
