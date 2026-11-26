// Every file every level asks for is in public/assets/index.json under the very name the loader
// requests it by — for all seven levels (the six in play order and the grown-ups' shortcut): the
// up-front check (`Assets.missingFiles`), then file by file what `Assets.load` fetches: the layers
// (repeating in U, so never padded in width), the shared sheets and the image each names, the wings,
// the object atlas, the level's textures, sheets (JSON + the image its "image" names), atlases (JSON +
// the image its "image" names) and data files, required and — when present — optional. Plus what
// `GameAudio` asks for: every voice line, every sound's takes, the music's manifest and tracks.
import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import * as Bundle from '../../../src/engine/core/bundle'
import * as Ktx2Header from '../../../src/engine/render/ktx2Header'
import * as BattleTalk from '../../../src/game/battle/battleTalk'
import * as CastleTalk from '../../../src/game/clouds/castleTalk'
import * as Assets from '../../../src/game/assets'
import * as AudioMix from '../../../src/game/config/audioMix'
import * as ObjectArt from '../../../src/game/fx/objectArt'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import type * as AssetRef from '../../../src/game/world/assetRef'
import * as Clouds from '../../../src/game/world/clouds'
import * as Dragons from '../../../src/game/world/dragons'
import type * as Level from '../../../src/game/world/level'
import * as Meadow from '../../../src/game/world/meadow'
import * as Tree from '../../../src/game/world/tree'
import * as TreeFoot from '../../../src/game/world/treeFoot'
import { isPointer, readIndex } from '../../assets/files'

const ASSETS = join(import.meta.dir, '../../../public/assets')
const index = await readIndex()
Bundle.use('./assets/', index.files)

async function json(path: string): Promise<{ image?: unknown }> {
  return (await Bun.file(join(ASSETS, path)).json()) as { image?: unknown }
}

/** The image a sheet or an atlas JSON names, as the loader requests it ("folder/stem.ktx2"), or null. */
async function namedImage(folder: string, name: string): Promise<string | null> {
  const file = await json(`${folder}/${name}.json`)
  if (typeof file.image !== 'string') return null
  const dot = file.image.lastIndexOf('.')
  return `${folder}/${dot < 0 ? file.image : file.image.slice(0, dot)}.ktx2`
}

/** Every path `Assets.load` fetches for `level` (with nothing shared from a level before), in its order. */
async function requested(level: Level.Level): Promise<string[]> {
  const paths = level.layers.map((d) => `${d.subdirectory}/${d.image}.ktx2`)
  for (const s of Assets.sharedSheets) paths.push(`${s.folder}/${s.name}.json`, (await namedImage(s.folder, s.name)) ?? 'no image')
  if (Bundle.has(`${ObjectArt.folder}/${ObjectArt.atlas}.json`)) {
    paths.push(`${ObjectArt.folder}/${ObjectArt.atlas}.json`,
      (await namedImage(ObjectArt.folder, ObjectArt.atlas)) ?? `${ObjectArt.folder}/${ObjectArt.atlas}.ktx2`)
  }
  for (const t of wanted(level.textures, ['ktx2'])) paths.push(`${t.folder}/${t.name}.ktx2`)
  for (const s of wanted(level.sheets, ['json', 'ktx2'])) {
    paths.push(`${s.folder}/${s.name}.json`, (await namedImage(s.folder, s.name)) ?? 'no image')
  }
  for (const a of wanted(level.atlases, ['json', 'ktx2'])) {
    paths.push(`${a.folder}/${a.name}.json`, (await namedImage(a.folder, a.name)) ?? `${a.folder}/${a.name}.ktx2`)
  }
  for (const d of wanted(level.dataFiles, ['json'])) paths.push(`${d.folder}/${d.name}.json`)
  return paths
}

/** The references `load` loads: the required ones, and the optional ones whose files are all there. */
function wanted(refs: readonly AssetRef.AssetRef[], exts: string[]): AssetRef.AssetRef[] {
  return refs.filter((r) => !r.isOptional || exts.every((e) => Bundle.has(`${r.folder}/${r.name}.${e}`)))
}

/** Builds a level, or says which unported body stops it (Tree's layout needs the climb package). */
function build(make: () => Level.Level): Level.Level | string {
  try {
    return make()
  } catch (error) {
    return String(error)
  }
}

const levels: [string, () => Level.Level][] = [
  ['meadow', Meadow.meadow], ['tree', Tree.tree], ['treeFoot', TreeFoot.treeFoot], ['clouds', Clouds.clouds],
  ['castle', Clouds.castle], ['dragons', Dragons.dragons], ['dragonBoss', Dragons.dragonBoss],
]

describe('every level\'s files are in the asset index under the names the loader asks for', () => {
  for (const [id, make] of levels) {
    const level = build(make)
    if (typeof level === 'string') {
      test.todo(`${id} (needs the level built: ${level.replace(/^Error: /, '')})`)
      continue
    }
    test(id, async () => {
      expect(level.id).toBe(id)
      expect(Assets.missingFiles(level)).toEqual([])
      const paths = await requested(level)
      expect(paths.filter((p) => !Bundle.has(p))).toEqual([])
      // Every optional file of this level ships (the stand-ins are never drawn in normal play).
      expect(Assets.optionalFiles(level).map((f) => `${f.folder}/${f.name}.${f.ext}`).filter((p) => !Bundle.has(p))).toEqual([])
      // The layers repeat in U: loadRepeatingU refuses a file padded in width.
      for (const d of level.layers) {
        const path = `${d.subdirectory}/${d.image}.ktx2`
        const bytes = await Bun.file(join(ASSETS, path)).arrayBuffer()
        if (isPointer(new Uint8Array(bytes))) continue // CI's LFS pointers: the name check above still ran
        const sizes = Ktx2Header.readSizes(bytes, path)
        expect({ path, width: sizes.width }).toEqual({ path, width: sizes.fileWidth })
      }
    })
  }

  // Until the climb's layout is ported (Tree's camera limit needs it), the tall tree's and its foot's
  // own files, by the same constants the level reads them from.
  test('the tall tree\'s and its foot\'s own files (TreeArt, Pip\'s wings, the pictures)', async () => {
    const TreeArt = await import('../../../src/game/climb/treeArt')
    const SkySightArt = await import('../../../src/game/pool/skySightArt')
    const paths = [
      'scenes/meadow/sky.ktx2', 'scenes/meadow/ground.ktx2',
      ...TreeArt.segments.map((s: string) => `${TreeArt.sceneFolder}/${s}.ktx2`),
      `${TreeArt.pipWingsFolder}/${TreeArt.pipWings}.json`, (await namedImage(TreeArt.pipWingsFolder, TreeArt.pipWings))!,
      `${TreeArt.spriteFolder}/${TreeArt.perches}.json`, (await namedImage(TreeArt.spriteFolder, TreeArt.perches))!,
      `${TreeArt.spriteFolder}/${TreeArt.extras}.json`, (await namedImage(TreeArt.spriteFolder, TreeArt.extras))!,
      ...SkySightArt.pictureAtlases.flatMap((a) => [`${a.folder}/${a.name}.json`, `${a.folder}/${a.name}.ktx2`]),
      `${TreeArt.sceneFolder}/${TreeArt.manifest}.json`,
    ]
    expect(paths.filter((p) => !Bundle.has(p))).toEqual([])
  })

  test('the up-front check names a missing file as Swift did', () => {
    const level = Meadow.meadow()
    const broken = { ...level, atlases: [{ name: 'no-such-atlas', folder: 'sprites/climb', isOptional: false }] }
    expect(Assets.missingFiles(broken)).toEqual(['sprites/climb/no-such-atlas.json', 'sprites/climb/no-such-atlas.ktx2'])
    expect(WingStyle.all.length).toBe(2)
  })
})

describe('what GameAudio asks for is in the asset index', () => {
  test('every voice line (the elf\'s and Crystal\'s, the castle\'s, the dragon fights\')', () => {
    const lines = [...AudioMix.Voice.all, ...CastleTalk.all, ...BattleTalk.all].map((l) => `${AudioMix.Voice.folder}/${l.file}`)
    expect(lines.length).toBeGreaterThan(40)
    // NOTE: the iOS game names `elf-collect-gems` (BattleTalk.gems) but its bundle has no such file
    // (FairyWings/Resources/voice): the line is skipped with a log there and here. Any other missing
    // line fails this test.
    expect(lines.filter((stem) => !Bundle.hasAudio(stem))).toEqual(['voice/elf-collect-gems'])
  })

  test('every sound\'s takes, from sounds/sounds.json (and the manifest lists every sound)', async () => {
    const manifest = (await json(`${AudioMix.soundsFolder}/${AudioMix.soundsManifest}.json`)) as unknown as Record<string, string[]>
    const specs = AudioMix.soundSpecs(new Map(Object.entries(manifest)))
    expect(AudioMix.allSoundNames.filter((n) => manifest[n] === undefined)).toEqual([])
    const stems = [...specs.values()].flatMap((s) => s.takes.map((t) => `${AudioMix.soundsFolder}/${t.slice(0, t.lastIndexOf('.'))}`))
    expect(stems.filter((stem) => !Bundle.hasAudio(stem))).toEqual([])
  })

  test('the music\'s manifest and every track it lists (the playlist and the dragon fights\' own)', async () => {
    const tracks = (await json(`${AudioMix.Music.folder}/${AudioMix.Music.manifest}.json`)) as unknown as { tracks: { file: string }[] }
    for (const file of AudioMix.Music.files) expect(tracks.tracks.map((t) => t.file)).toContain(file)
    const stems = tracks.tracks.map((t) => `${AudioMix.Music.folder}/${t.file.slice(0, t.file.lastIndexOf('.'))}`)
    expect(stems.filter((stem) => !Bundle.hasAudio(stem))).toEqual([])
  })
})
