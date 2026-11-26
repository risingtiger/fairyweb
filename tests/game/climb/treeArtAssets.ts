// The tall tree's real art files (public/assets: the perch and extras atlases, Pip's wings sheet, the
// stacked tree's manifest) over GPU-less stand-in textures of the images' real sizes (read from
// each KTX2's `fairyweb.size` key), so tests draw the climb through its real painters headlessly.
import { readFileSync } from 'node:fs'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import * as Texture from '../../../src/engine/render/texture'
import * as Assets from '../../../src/game/assets'
import * as TreeArt from '../../../src/game/climb/treeArt'

const root = new URL('../../../public/assets/', import.meta.url)

/** A stand-in texture the size of `stem`'s image. */
export function texture(stem: string): Texture.Texture {
  const bytes = readFileSync(new URL(`${stem}.ktx2`, root)).subarray(0, 8192)
  const m = /fairyweb\.size\0(\d+)x(\d+)/.exec(Buffer.from(bytes).toString('latin1'))
  if (m === null) throw new Error(`no fairyweb.size in ${stem}.ktx2 (a Git LFS pointer?)`)
  return Texture.create(null, stem, Number(m[1]), Number(m[2]))
}

export function json(stem: string): Assets.Json {
  return JSON.parse(readFileSync(new URL(`${stem}.json`, root), 'utf8')) as Assets.Json
}

export function atlas(folder: string, name: string): Assets.Atlas {
  return { texture: texture(`${folder}/${name}`), json: json(`${folder}/${name}`) }
}

/** Assets for the tree (or its foot) with the tree's own art and nothing else. */
export function treeArtAssets(): Assets.Assets {
  const textures = new Map<string, Texture.Texture>()
  for (const s of TreeArt.segments) textures.set(s, texture(`${TreeArt.sceneFolder}/${s}`))
  const wingsStem = `${TreeArt.pipWingsFolder}/${TreeArt.pipWings}`
  const sheet = SpriteSheet.decode(json(wingsStem) as unknown as SpriteSheet.SheetFile, texture(wingsStem))
  const atlases = new Map<string, Assets.Atlas>([
    [TreeArt.perches, atlas(TreeArt.spriteFolder, TreeArt.perches)],
    [TreeArt.extras, atlas(TreeArt.spriteFolder, TreeArt.extras)],
  ])
  const data = new Map<string, Assets.Json>([[TreeArt.manifest, json(`${TreeArt.sceneFolder}/${TreeArt.manifest}`)]])
  return Assets.create(ParallaxBackground.create([]), null, null, null, null, [], null, null, textures,
    new Map([[TreeArt.pipWings, sheet]]), atlases, data)
}
