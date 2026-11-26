// Port of FairyWings/Game/Battle/BattleArt.swift
import type * as Texture from '../../engine/render/texture'
import * as Npc from '../actors/npc'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'
import * as AssetRef from '../world/assetRef'
import * as RuneGlyphs from './runeGlyphs'
import * as WandTier from './wandTier'

// The dragon fights' art (Level 4 after the castle; the brief is docs/level4/prompt.md): where
// each file lives and the names the story looks them up by. Everything here is optional: what
// ChatGPT hasn't delivered yet (or a packing script hasn't made) is drawn from shapes instead.
// The dragon's fight frames, its fire, Twinkle's fight frames and her magic come from the
// Level 3 fight brief (docs/level3/prompt-fight.md) and are in the bundle already.

/** The fairyland backdrop, back to front (`scenes/fairyland`): the sky, the far snowy peaks,
 *  the woodland hills, the lands below, the bank of cloud over them and the near clouds. */
export const sceneFolder = 'scenes/fairyland'
export const sky = 'fairyland-sky'
export const peaks = 'fairyland-peaks'
export const hills = 'fairyland-hills'
export const lands = 'fairyland-lands'
export const cloudBank = 'fairyland-cloudbank'
export const cloudsNear = 'fairyland-clouds-near'
export const layers: readonly string[] = [sky, peaks, hills, lands, cloudBank, cloudsNear]

/** Sheets (the engine's format). `dragon-fight`: hover, charge, breath, hurt (and, once
 *  delivered, `defeat-1` … `defeat-4`); `fire`: the flame, its pivot the root in the mouth;
 *  `magic` and `magic-star`: Twinkle's star and its burst; `twinkle-fight`: her fight frames
 *  (and, once delivered, `hurt`, `tumble-1`, `tumble-2`); `pip-fight`: his (ready, throw-1 …
 *  throw-3, hurt, tumble-1, tumble-2, cheer). */
export const dragonFight = 'dragon-fight'
export const fire = 'fire'
export const magic = 'magic'
export const magicStar = 'magic-star'
export const twinkleFight = 'twinkle-fight'
export const pipFight = 'pip-fight'
/** Crystal's fight frames (fly-1/2, zap-1…3, hurt, tumble-1/2, cheer, receive): drawn at
 *  `crystalScale`, the pivot under her middle on her soles row; sockets back, spine (her wings
 *  lean with it), grip and aim (a point along her wand from the grip). */
export const crystalFight = 'crystal-fight'
/** World units per pixel of the Pip and Crystal fight sheets (drawn like Pip's own sheets). */
export const crystalScale: number = Npc.Tuning.scale

/** One atlas of the small things (the engine's sky-atlas format): `wand-1` … `wand-6` (grip
 *  as the anchor, pointing right), the gems, `potion-bottle` / `potion-liquid` /
 *  `potion-cork`, `dandypuff-1` / `-2` (the loop it carries things by as the anchor), the zap's
 *  `zap-bolt-*`, `zap-burst-*`, `zap-spark-*`, Pip's `pip-seed-*` and `pip-pop-*`, `ko-stars-*`
 *  and `defeat-burst-*`. */
export const things = 'battle-things'

/** The final dragon's art (brief docs/level4/prompt-boss.md, packed by
 *  scripts/assets/process_boss.py). `boss-dragon`: hover, charge, hurt and talk frames in
 *  `dragon-fight`'s form and cell size, and `beaten` (held after each spell). `rhonoa`: the unicorn
 *  (art-incoming/rhonoa, copied as it is): fly-1 … 4, fight-1 … 4, walk-1 … 4, run-1 … 4 and stand,
 *  facing right, the pivot her cell's middle, socket `horn`. `boss-things`: one atlas of
 *  `spell-orb-*`, `rune-1` … `rune-12`, `rune-circle`, `spell-bolt-*` and `spell-burst-*`. */
export const bossDragon = 'boss-dragon'
export const rhonoa = 'rhonoa'
export const bossThings = 'boss-things'
/** The finale's magic (brief docs/level4/prompt-finale.md, packed by process_boss.py): `shield`,
 *  `shield-shard-1` … 4, `count-star-off`, `count-star-1` … 3, `victory-sigil`, `miss-puff`,
 *  `kick-burst`, `rainbow-beam`. */
export const finaleThings = 'finale-things'

// `folder`, `textures`, `sheets` and `atlases` are ported: the level data calls them.

/** `sprites/<name>`. */
export function folder(name: string): string {
  return `sprites/${name}`
}

/** The backdrop layers, every one optional (Swift static computed `textures`). Load time. */
export function textures(): AssetRef.AssetRef[] {
  return layers.map((name) => AssetRef.optional(name, sceneFolder))
}

/** dragon-fight, fire, magic, magic-star, twinkle-fight, pip-fight, crystal-fight, boss-dragon,
 *  rhonoa, each optional in its own folder (Swift static computed `sheets`). Load time. */
export function sheets(): AssetRef.AssetRef[] {
  return [dragonFight, fire, magic, magicStar, twinkleFight, pipFight, crystalFight, bossDragon, rhonoa]
    .map((name) => AssetRef.optional(name, folder(name)))
}

/** battle-things, boss-things, finale-things, each optional (Swift static computed `atlases`). Load time. */
export function atlases(): AssetRef.AssetRef[] {
  return [things, bossThings, finaleThings].map((name) => AssetRef.optional(name, folder(name)))
}

// MARK: BossThings

/** The final dragon's magic, its frames looked up once (empty until they're painted). */
export type BossThings = {
  readonly texture: Texture.Texture
  readonly orbs: SkyFrame.SkyFrame[]
  readonly runes: SkyFrame.SkyFrame[]
  readonly circle: SkyFrame.SkyFrame | null
  readonly bolts: SkyFrame.SkyFrame[]
  readonly bursts: SkyFrame.SkyFrame[]
}

/** Swift `BossThings.init?(_:)`: null without the atlas. `spell-orb-1…2`, `rune-1…RuneGlyphs.count`,
 *  `rune-circle`, `spell-bolt-1…3`, `spell-burst-1…4` (missing frames left out). Load time. */
export function createBossThings(atlas: SkyAtlas.SkyAtlas | null): BossThings | null {
  if (atlas === null) return null
  return {
    texture: atlas.texture,
    orbs: numbered(atlas, 'spell-orb', 2),
    runes: numbered(atlas, 'rune', RuneGlyphs.count),
    circle: SkyAtlas.frame(atlas, 'rune-circle'),
    bolts: numbered(atlas, 'spell-bolt', 3),
    bursts: numbered(atlas, 'spell-burst', 4),
  }
}

/** Frames `<prefix>-1` … `<prefix>-n` that are there, in order (Swift's local `set`). Load time. */
function numbered(atlas: SkyAtlas.SkyAtlas, prefix: string, n: number): SkyFrame.SkyFrame[] {
  const out: SkyFrame.SkyFrame[] = []
  for (let i = 1; i <= n; i++) {
    const f = SkyAtlas.frame(atlas, `${prefix}-${i}`)
    if (f !== null) out.push(f)
  }
  return out
}

// MARK: FinaleThings

/** The finale's magic, its frames looked up once (each null, or empty, until it's painted). */
export type FinaleThings = {
  readonly texture: Texture.Texture
  readonly shield: SkyFrame.SkyFrame | null
  readonly shards: SkyFrame.SkyFrame[]
  readonly starOff: SkyFrame.SkyFrame | null
  readonly stars: SkyFrame.SkyFrame[]
  readonly sigil: SkyFrame.SkyFrame | null
  readonly puff: SkyFrame.SkyFrame | null
  readonly kick: SkyFrame.SkyFrame | null
  readonly beam: SkyFrame.SkyFrame | null
}

/** Swift `FinaleThings.init?(_:)`: null without the atlas. Load time. */
export function createFinaleThings(atlas: SkyAtlas.SkyAtlas | null): FinaleThings | null {
  if (atlas === null) return null
  return {
    texture: atlas.texture,
    shield: SkyAtlas.frame(atlas, 'shield'),
    shards: numbered(atlas, 'shield-shard', 4),
    starOff: SkyAtlas.frame(atlas, 'count-star-off'),
    stars: numbered(atlas, 'count-star', 3),
    sigil: SkyAtlas.frame(atlas, 'victory-sigil'),
    puff: SkyAtlas.frame(atlas, 'miss-puff'),
    kick: SkyAtlas.frame(atlas, 'kick-burst'),
    beam: SkyAtlas.frame(atlas, 'rainbow-beam'),
  }
}

// MARK: BattleThings

/** The battle things atlas, its frames looked up once (each null until it's painted). */
export type BattleThings = {
  readonly texture: Texture.Texture
  /** Indexed by wand tier (0 … `WandTier.count` − 1); tier 0, her own wand, is never painted. */
  readonly wands: (SkyFrame.SkyFrame | null)[]
  /** In `gemNames` order. */
  readonly gems: (SkyFrame.SkyFrame | null)[]
  readonly gemGlint: SkyFrame.SkyFrame | null
  readonly bottle: SkyFrame.SkyFrame | null
  readonly liquid: SkyFrame.SkyFrame | null
  readonly cork: SkyFrame.SkyFrame | null
  readonly puffs: SkyFrame.SkyFrame[]
  readonly bolts: SkyFrame.SkyFrame[]
  readonly bursts: SkyFrame.SkyFrame[]
  readonly sparks: SkyFrame.SkyFrame[]
  readonly seeds: SkyFrame.SkyFrame[]
  readonly pops: SkyFrame.SkyFrame[]
  readonly koStars: SkyFrame.SkyFrame[]
  readonly defeatBursts: SkyFrame.SkyFrame[]
}

/** `BattleThings.gemNames`: the gems' names, in the order the sky hands them out. */
export const gemNames: readonly string[] = ['gem-ruby', 'gem-sapphire', 'gem-emerald', 'gem-amethyst', 'gem-topaz', 'gem-diamond']

/** Swift `BattleThings.init?(_:)`: null without the atlas. Load time. */
export function createBattleThings(atlas: SkyAtlas.SkyAtlas | null): BattleThings | null {
  if (atlas === null) return null
  // Her own wand (tier 0) is never painted; the six she wins are.
  const wands: (SkyFrame.SkyFrame | null)[] = []
  for (let i = 0; i < WandTier.count; i++) wands.push(i === 0 ? null : SkyAtlas.frame(atlas, `wand-${i}`))
  return {
    texture: atlas.texture,
    wands,
    gems: gemNames.map((name) => SkyAtlas.frame(atlas, name)),
    gemGlint: SkyAtlas.frame(atlas, 'gem-glint'),
    bottle: SkyAtlas.frame(atlas, 'potion-bottle'),
    liquid: SkyAtlas.frame(atlas, 'potion-liquid'),
    cork: SkyAtlas.frame(atlas, 'potion-cork'),
    puffs: numbered(atlas, 'dandypuff', 2),
    bolts: numbered(atlas, 'zap-bolt', 3),
    bursts: numbered(atlas, 'zap-burst', 4),
    sparks: numbered(atlas, 'zap-spark', 2),
    seeds: numbered(atlas, 'pip-seed', 3),
    pops: numbered(atlas, 'pip-pop', 3),
    koStars: numbered(atlas, 'ko-stars', 2),
    defeatBursts: numbered(atlas, 'defeat-burst', 4),
  }
}
