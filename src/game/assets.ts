// Port of FairyWings/Game/Assets.swift
// SKELETON: signatures only
// `GameAudio`, declared in Assets.swift, has members of its own: game/gameAudio.ts.
import type * as SpriteSheet from '../engine/anim/spriteSheet'
import type * as ParallaxBackground from '../engine/render/parallaxBackground'
import type * as Texture from '../engine/render/texture'
import type * as GameAudio from './gameAudio'
import { notPorted } from './notPorted'
import type * as Wings from './prizes/wings'
import * as WingStyle from './prizes/wingStyle'
import type * as Level from './world/level'

/**
 * A JSON file's parsed value (what `JSON.parse` gives): the web's stand-in for the raw `Data`
 * Swift keeps. Its reader decodes it into the file's shape and gets null when it hasn't that
 * shape, as Swift's `try? JSONDecoder().decode(…)` does (`SkyAtlas.create`, `PerchAtlasFile.decode`,
 * `TreeManifest.decode`, `CastleArt.createCastleManifest`, `SkyScenery.create`).
 */
export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }

/**
 * An atlas a level's story draws from: one texture plus the JSON that says where each frame is,
 * which the story decodes itself (Level 2's perch atlas, docs/level2/DESIGN.md §9.2).
 */
export type Atlas = {
  readonly texture: Texture.Texture
  /**
   * The atlas file, already parsed (Swift kept the raw `Data` and each story ran a
   * `JSONDecoder`; here the loader parses it once and its reader decodes it to its own shape:
   * `SkyAtlas.AtlasFile` or `PerchAtlasFile`).
   */
  readonly json: Json
}

/**
 * Why loading failed.
 * - missing: a file the game can't do without isn't in the asset index (its path).
 * - unreadable: a file is there but can't be read (its path).
 */
export type LoadError = { kind: 'missing'; path: string } | { kind: 'unreadable'; path: string }

/**
 * What the "can't start" card says (Swift `errorDescription`): "A file the game needs is missing:
 * <path>." / "A file the game needs can't be read: <path>."
 */
export function errorDescription(error: LoadError): string {
  void error
  return notPorted('Assets.LoadError.errorDescription')
}

/**
 * Everything a level needs that comes from disk: the parallax layers, the sprite sheets every
 * level shares (fairy, the elf's two sheets, Twinkle, both pairs of wings), the level's own extra
 * files (`Level.textures`, `.sheets`, `.atlases`, `.dataFiles`) and the audio.
 *
 * `load` fetches it all for the app (asynchronously; the "Loading…" card — or her float between
 * worlds — keeps animating meanwhile). `headless` gives an empty set for tests: nothing draws,
 * nothing sounds, everything else works. A story looks its extra files up by name at load time
 * (`texture`, `sheet`, `atlas`, `data`); each is null when headless, and an optional file
 * (`AssetRef.optional`) is null when it isn't in the asset index, so the story draws a stand-in.
 */
export type Assets = {
  readonly background: ParallaxBackground.ParallaxBackground
  readonly fairy: SpriteSheet.SpriteSheet | null
  readonly elfIdle: SpriteSheet.SpriteSheet | null
  readonly elfMoves: SpriteSheet.SpriteSheet | null
  readonly star: SpriteSheet.SpriteSheet | null
  /** Aligned with `WingStyle.all` (empty when headless). */
  readonly wingArts: readonly (Wings.Art | null)[]
  /** The painted objects every level shares (`ObjectArt`): null when headless or not in the index. */
  readonly objects: Atlas | null
  /** Null when headless (silent). */
  readonly audio: GameAudio.GameAudio | null
  // + private state (the extra files by name)
}

/** Swift's memberwise `Assets(…)`. Load time. */
export function create(
  background: ParallaxBackground.ParallaxBackground, fairy: SpriteSheet.SpriteSheet | null,
  elfIdle: SpriteSheet.SpriteSheet | null, elfMoves: SpriteSheet.SpriteSheet | null, star: SpriteSheet.SpriteSheet | null,
  wingArts: readonly (Wings.Art | null)[], audio: GameAudio.GameAudio | null, objects: Atlas | null = null,
  textures: ReadonlyMap<string, Texture.Texture> = new Map(), sheets: ReadonlyMap<string, SpriteSheet.SpriteSheet> = new Map(),
  atlases: ReadonlyMap<string, Atlas> = new Map(), data: ReadonlyMap<string, Json> = new Map(),
): Assets {
  void [background, fairy, elfIdle, elfMoves, star, wingArts, audio, objects, textures, sheets, atlases, data]
  return notPorted('Assets.init')
}

/**
 * No art, no sound (unit tests drive the whole story with these). `data` stands in for the
 * level's data files, already parsed (tests of a story that reads one).
 */
export function headless(data: ReadonlyMap<string, Json> = new Map()): Assets {
  void data
  return notPorted('Assets.headless')
}

// The level's extra files (look up at load time)

/** One of the level's `textures`, by name (null when headless or an absent optional). */
export function texture(assets: Assets, name: string): Texture.Texture | null {
  void [assets, name]
  return notPorted('Assets.texture')
}

/** One of the level's `sheets`, by name (null when headless or an absent optional). */
export function sheet(assets: Assets, name: string): SpriteSheet.SpriteSheet | null {
  void [assets, name]
  return notPorted('Assets.sheet')
}

/** One of the level's `atlases`, by name (null when headless or an absent optional). */
export function atlas(assets: Assets, name: string): Atlas | null {
  void [assets, name]
  return notPorted('Assets.atlas')
}

/** One of the level's `dataFiles`, parsed, by name (null when headless unless a test supplied it,
 *  or an absent optional). */
export function data(assets: Assets, name: string): Json | null {
  void [assets, name]
  return notPorted('Assets.data')
}

// Loading

/** The sprite sheets every level uses: (name, folder). */
export const sharedSheets: readonly { readonly name: string; readonly folder: string }[] = [
  { name: 'fairy', folder: 'sprites/fairy' }, { name: 'elf', folder: 'sprites/elf' },
  { name: 'elf-moves', folder: 'sprites/elf' }, { name: 'star', folder: 'sprites/star' },
  ...WingStyle.all.map((s) => ({ name: s.sheet, folder: s.subdirectory })),
]

/**
 * One file in the asset index: its name, extension and folder (Swift's `(name:ext:folder:)`
 * tuple). On the web an image's extension is the pipeline's `ktx2` (iOS: `png`); a sheet, an
 * atlas or a data file is `json`. `folder/name.ext` is the `Bundle.has` key.
 */
export type BundleFile = { readonly name: string; readonly ext: string; readonly folder: string }

/**
 * Every file `load` needs, as index paths (for the up-front check and the tests): the
 * level's layers, the shared sheets, then the level's required extra files (optional ones are
 * in `optionalFiles`). A sheet or an atlas is its JSON plus the image of the same name.
 */
export function requiredFiles(level: Level.Level): BundleFile[] {
  void level
  return notPorted('Assets.requiredFiles')
}

/**
 * The level's optional extra files (`AssetRef.optional`), as index paths: loaded when
 * they're there, left out (null lookups) when they aren't.
 */
export function optionalFiles(level: Level.Level): BundleFile[] {
  void level
  return notPorted('Assets.optionalFiles')
}

/**
 * The index paths ("folder/name.ext") of required files that aren't in the asset index. (Swift
 * took a `bundle: Bundle = .main`; the web's `Bundle` is the one module-level index.)
 */
export function missingFiles(level: Level.Level): string[] {
  void level
  return notPorted('Assets.missingFiles')
}

/** The level's optional extras that are in the asset index (each by name, for the load log and the tests). */
export function presentOptionals(level: Level.Level): string[] {
  void level
  return notPorted('Assets.presentOptionals')
}

/**
 * Loads the level's art (and the audio's sound effects, the first time) in launch order
 * (spec 15.4), through `loader`. `shared` is the previous level's assets: its fairy, elf,
 * Twinkle, wings and objects are kept instead of loaded again. Rejects with an `Error` whose
 * message is `errorDescription(e)` and whose `cause` is the `LoadError` `e` when a required file
 * is missing or unreadable (checked up front with `missingFiles`). Logs
 * "[assets] <id>: optional art found: …" for a level with optional files.
 */
export function load(
  level: Level.Level, loader: Texture.Loader, audio: GameAudio.GameAudio | null, shared: Assets | null = null,
): Promise<Assets> {
  void [level, loader, audio, shared]
  return notPorted('Assets.load')
}
