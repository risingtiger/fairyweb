// Level 5 (The Castle Gardens): asset references and optional atlas/texture lookups.
// Every new Level 5 asset is optional so the level renders cleanly with procedural fallbacks
// until painted assets are added under `assets-src/scenes/garden/` and `assets-src/sprites/garden-things/`.
import type * as Texture from '../../engine/render/texture'
import * as Assets from '../assets'
import * as SkyAtlas from '../clouds/skyAtlas'
import type * as SkyFrame from '../clouds/skyFrame'
import * as AssetRef from '../world/assetRef'

export const sceneFolder = 'scenes/garden'
export const atlasName = 'garden-things'
export const atlasFolder = 'sprites/garden-things'
export const rhonoaEat = 'rhonoa-eat'
export const rhonoaEatFolder = 'sprites/rhonoa-eat'

/** Parallax backdrop layer names, back to front (`scenes/garden/<name>`). */
export const sky = 'garden-sky'
export const spires = 'garden-spires'
export const castle = 'garden-castle'
export const hedges = 'garden-hedges'
export const ground = 'garden-ground'
export const backdropLayers: readonly string[] = [sky, spires, castle, hedges, ground]

/** Optional texture refs for the Castle Gardens parallax layers. Load time. */
export function textures(): AssetRef.AssetRef[] {
  return backdropLayers.map((name) => AssetRef.optional(name, sceneFolder))
}

/** Optional atlas ref for Level 5 props (platforms, carrots, picnic basket, rainbow, flowers, butterflies). */
export function atlases(): AssetRef.AssetRef[] {
  return [AssetRef.optional(atlasName, atlasFolder)]
}

/** Loaded parallax textures (each null until painted). */
export type GardenScenes = {
  readonly sky: Texture.Texture | null
  readonly spires: Texture.Texture | null
  readonly castle: Texture.Texture | null
  readonly hedges: Texture.Texture | null
  readonly ground: Texture.Texture | null
}

/** Loaded prop frames from `garden-things` (each null until painted). */
export type GardenThings = {
  readonly texture: Texture.Texture
  readonly platformStone: SkyFrame.SkyFrame | null
  readonly platformFlowerbox: SkyFrame.SkyFrame | null
  readonly platformBannerLedge: SkyFrame.SkyFrame | null
  readonly carrotSprout: SkyFrame.SkyFrame | null
  readonly carrotSproutGolden: SkyFrame.SkyFrame | null
  readonly carrotSingle: SkyFrame.SkyFrame | null
  readonly carrotBunch: SkyFrame.SkyFrame | null
  readonly carrotGolden: SkyFrame.SkyFrame | null
  readonly picnicBasket: SkyFrame.SkyFrame | null
  readonly rainbowArch: SkyFrame.SkyFrame | null
  readonly flowerPink: SkyFrame.SkyFrame | null
  readonly flowerGold: SkyFrame.SkyFrame | null
  readonly flowerPurple: SkyFrame.SkyFrame | null
  readonly butterfly1: SkyFrame.SkyFrame | null
  readonly butterfly2: SkyFrame.SkyFrame | null
}

/** Everything Level 5 draws with, optional field by field. */
export type GardenArt = {
  readonly scenes: GardenScenes
  readonly things: GardenThings | null
}

/** Resolves all optional Level 5 art from `assets`. Load time. */
export function create(assets: Assets.Assets): GardenArt {
  const scenes: GardenScenes = {
    sky: Assets.texture(assets, sky),
    spires: Assets.texture(assets, spires),
    castle: Assets.texture(assets, castle),
    hedges: Assets.texture(assets, hedges),
    ground: Assets.texture(assets, ground),
  }
  const atlas = SkyAtlas.create(Assets.atlas(assets, atlasName))
  const things: GardenThings | null = atlas === null ? null : {
    texture: atlas.texture,
    platformStone: SkyAtlas.frame(atlas, 'platform-stone'),
    platformFlowerbox: SkyAtlas.frame(atlas, 'platform-flowerbox'),
    platformBannerLedge: SkyAtlas.frame(atlas, 'platform-banner-ledge'),
    carrotSprout: SkyAtlas.frame(atlas, 'carrot-sprout'),
    carrotSproutGolden: SkyAtlas.frame(atlas, 'carrot-sprout-golden'),
    carrotSingle: SkyAtlas.frame(atlas, 'carrot-single'),
    carrotBunch: SkyAtlas.frame(atlas, 'carrot-bunch'),
    carrotGolden: SkyAtlas.frame(atlas, 'carrot-golden'),
    picnicBasket: SkyAtlas.frame(atlas, 'picnic-basket'),
    rainbowArch: SkyAtlas.frame(atlas, 'rainbow-arch'),
    flowerPink: SkyAtlas.frame(atlas, 'garden-flower-pink'),
    flowerGold: SkyAtlas.frame(atlas, 'garden-flower-gold'),
    flowerPurple: SkyAtlas.frame(atlas, 'garden-flower-purple'),
    butterfly1: SkyAtlas.frame(atlas, 'butterfly-1'),
    butterfly2: SkyAtlas.frame(atlas, 'butterfly-2'),
  }
  return { scenes, things }
}
