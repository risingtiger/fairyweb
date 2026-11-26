// The shipped art of a level without a GPU: each texture a `Texture.create(null, …)` of its image's
// real size (the PNG master's IHDR), each sheet and atlas decoded from its shipped JSON, each data
// file read. With it the clouds' and the castle's drawing runs as in the app (headless quads count
// what would be drawn), where `Assets.headless()` would skip every picture.
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import * as Texture from '../../../src/engine/render/texture'
import * as Assets from '../../../src/game/assets'
import type * as AssetRef from '../../../src/game/world/assetRef'
import type * as Level from '../../../src/game/world/level'

const root = `${import.meta.dir}/../../..`

async function texture(folder: string, name: string): Promise<Texture.Texture> {
  const png = new DataView(await Bun.file(`${root}/assets-src/${folder}/${name}.png`).arrayBuffer())
  return Texture.create(null, name, png.getUint32(16), png.getUint32(20))
}

async function json(folder: string, name: string): Promise<Assets.Json> {
  return (await Bun.file(`${root}/public/assets/${folder}/${name}.json`).json()) as Assets.Json
}

async function sheet(folder: string, name: string): Promise<SpriteSheet.SpriteSheet> {
  const file = (await json(folder, name)) as unknown as SpriteSheet.SheetFile
  const image = file.image.replace(/\.[a-z0-9]+$/, '')
  return SpriteSheet.decode(file, await texture(folder, image))
}

async function each<T>(refs: readonly AssetRef.AssetRef[], load: (r: AssetRef.AssetRef) => Promise<T>): Promise<Map<string, T>> {
  const out = new Map<string, T>()
  for (const r of refs) out.set(r.name, await load(r))
  return out
}

/** The level's own textures, sheets, atlases and data files (and the shared fairy, elf and star sheets). */
export async function levelArt(level: Level.Level): Promise<Assets.Assets> {
  const textures = await each(level.textures, (r) => texture(r.folder, r.name))
  const sheets = await each(level.sheets, (r) => sheet(r.folder, r.name))
  const atlases = await each(level.atlases, async (r) => ({ texture: await texture(r.folder, r.name), json: await json(r.folder, r.name) }))
  const data = await each(level.dataFiles, (r) => json(r.folder, r.name))
  return Assets.create(ParallaxBackground.create([]), await sheet('sprites/fairy', 'fairy'), await sheet('sprites/elf', 'elf'),
    await sheet('sprites/elf', 'elf-moves'), await sheet('sprites/star', 'star'), [], null, null, textures, sheets, atlases, data)
}
