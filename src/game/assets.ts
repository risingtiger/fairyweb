// Port of FairyWings/Game/Assets.swift
// `GameAudio`, declared in Assets.swift, has members of its own: game/gameAudio.ts.
import * as SpriteSheet from '../engine/anim/spriteSheet'
import * as Bundle from '../engine/core/bundle'
import * as ParallaxBackground from '../engine/render/parallaxBackground'
import * as Texture from '../engine/render/texture'
import * as ObjectArt from './fx/objectArt'
import * as GameAudio from './gameAudio'
import * as Wings from './prizes/wings'
import * as WingStyle from './prizes/wingStyle'
import * as AssetRef from './world/assetRef'
import * as Level from './world/level'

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
  switch (error.kind) {
    case 'missing': return `A file the game needs is missing: ${error.path}.`
    case 'unreadable': return `A file the game needs can't be read: ${error.path}.`
  }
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
 *
 * A level's textures stay on the GPU until `dispose` frees them, once the next level has taken
 * over (iOS let ARC free them).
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
  // Private state: the level's extra files by name (look them up with `texture`, `sheet`, `atlas`, `data`).
  readonly textures: ReadonlyMap<string, Texture.Texture>
  readonly sheets: ReadonlyMap<string, SpriteSheet.SpriteSheet>
  readonly atlases: ReadonlyMap<string, Atlas>
  readonly dataFiles: ReadonlyMap<string, Json>
}

/** Swift's memberwise `Assets(…)`. Load time. */
export function create(
  background: ParallaxBackground.ParallaxBackground, fairy: SpriteSheet.SpriteSheet | null,
  elfIdle: SpriteSheet.SpriteSheet | null, elfMoves: SpriteSheet.SpriteSheet | null, star: SpriteSheet.SpriteSheet | null,
  wingArts: readonly (Wings.Art | null)[], audio: GameAudio.GameAudio | null, objects: Atlas | null = null,
  textures: ReadonlyMap<string, Texture.Texture> = new Map(), sheets: ReadonlyMap<string, SpriteSheet.SpriteSheet> = new Map(),
  atlases: ReadonlyMap<string, Atlas> = new Map(), data: ReadonlyMap<string, Json> = new Map(),
): Assets {
  return { background, fairy, elfIdle, elfMoves, star, wingArts, objects, audio, textures, sheets, atlases, dataFiles: data }
}

/**
 * No art, no sound (unit tests drive the whole story with these). `data` stands in for the
 * level's data files, already parsed (tests of a story that reads one).
 */
export function headless(data: ReadonlyMap<string, Json> = new Map()): Assets {
  return create(ParallaxBackground.create([]), null, null, null, null, [], null, null, new Map(), new Map(), new Map(), data)
}

// The level's extra files (look up at load time)

/** One of the level's `textures`, by name (null when headless or an absent optional). */
export function texture(assets: Assets, name: string): Texture.Texture | null {
  return assets.textures.get(name) ?? null
}

/** One of the level's `sheets`, by name (null when headless or an absent optional). */
export function sheet(assets: Assets, name: string): SpriteSheet.SpriteSheet | null {
  return assets.sheets.get(name) ?? null
}

/** One of the level's `atlases`, by name (null when headless or an absent optional). */
export function atlas(assets: Assets, name: string): Atlas | null {
  return assets.atlases.get(name) ?? null
}

/** One of the level's `dataFiles`, parsed, by name (null when headless unless a test supplied it,
 *  or an absent optional). */
export function data(assets: Assets, name: string): Json | null {
  return assets.dataFiles.get(name) ?? null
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

/** The extension of every image the game loads (the asset pipeline turns each PNG into one). */
const IMAGE = 'ktx2'

/**
 * At most this many loads (a layer stack, a sheet, an atlas's image, a texture, the wings) run at
 * once, started in launch order: a level's files download and transcode in parallel without
 * holding every compressed file and its transcoded copy in memory together. Web only (iOS read
 * them one after another).
 */
const parallelLoads = 4

function bundleFile(name: string, ext: string, folder: string): BundleFile {
  return { name, ext, folder }
}

/** "folder/name.ext", the asset index's key. */
function indexPath(f: BundleFile): string {
  return `${f.folder}/${f.name}.${f.ext}`
}

/**
 * Every file `load` needs, as index paths (for the up-front check and the tests): the
 * level's layers, the shared sheets, then the level's required extra files (optional ones are
 * in `optionalFiles`). A sheet or an atlas is its JSON plus the image of the same name.
 */
export function requiredFiles(level: Level.Level): BundleFile[] {
  const files: BundleFile[] = level.layers.map((d) => bundleFile(d.image, IMAGE, d.subdirectory))
  for (const s of sharedSheets) {
    files.push(bundleFile(s.name, 'json', s.folder))
    files.push(bundleFile(s.name, IMAGE, s.folder))
  }
  files.push(...extraFiles(level, false))
  return files
}

/**
 * The level's optional extra files (`AssetRef.optional`), as index paths: loaded when
 * they're there, left out (null lookups) when they aren't.
 */
export function optionalFiles(level: Level.Level): BundleFile[] {
  return extraFiles(level, true)
}

/** What kind of extra file a reference names (which files in the index it stands for). */
type ExtraKind = 'texture' | 'sheet' | 'atlas' | 'data'

/** The level's extra files of one flavour (required or optional). */
function extraFiles(level: Level.Level, optional: boolean): BundleFile[] {
  const files: BundleFile[] = []
  for (const t of level.textures) if (t.isOptional === optional) files.push(...bundleFiles(t, 'texture'))
  for (const s of level.sheets) if (s.isOptional === optional) files.push(...bundleFiles(s, 'sheet'))
  for (const a of level.atlases) if (a.isOptional === optional) files.push(...bundleFiles(a, 'atlas'))
  for (const d of level.dataFiles) if (d.isOptional === optional) files.push(...bundleFiles(d, 'data'))
  return files
}

/**
 * The files in the index behind one reference: an image; a JSON (data); or a JSON plus its image
 * (a sheet or an atlas).
 */
function bundleFiles(ref: AssetRef.AssetRef, kind: ExtraKind): BundleFile[] {
  switch (kind) {
    case 'texture': return [bundleFile(ref.name, IMAGE, ref.folder)]
    case 'data': return [bundleFile(ref.name, 'json', ref.folder)]
    case 'sheet':
    case 'atlas': return [bundleFile(ref.name, 'json', ref.folder), bundleFile(ref.name, IMAGE, ref.folder)]
  }
}

/** True if every file behind `ref` is in the asset index. */
function present(ref: AssetRef.AssetRef, kind: ExtraKind): boolean {
  return bundleFiles(ref, kind).every((f) => Bundle.has(indexPath(f)))
}

/**
 * The index paths ("folder/name.ext") of required files that aren't in the asset index. (Swift
 * took a `bundle: Bundle = .main`; the web's `Bundle` is the one module-level index.)
 */
export function missingFiles(level: Level.Level): string[] {
  return requiredFiles(level).map(indexPath).filter((path) => !Bundle.has(path))
}

/** The level's optional extras that are in the asset index (each by name, for the load log and the tests). */
export function presentOptionals(level: Level.Level): string[] {
  const names: string[] = []
  for (const t of level.textures) if (t.isOptional && present(t, 'texture')) names.push(t.name)
  for (const s of level.sheets) if (s.isOptional && present(s, 'sheet')) names.push(s.name)
  for (const a of level.atlases) if (a.isOptional && present(a, 'atlas')) names.push(a.name)
  for (const d of level.dataFiles) if (d.isOptional && present(d, 'data')) names.push(d.name)
  return names
}

/**
 * Loads the level's art (and the audio's sound effects, the first time) in launch order
 * (spec 15.4), through `loader`. `shared` is the previous level's assets: its fairy, elf,
 * Twinkle, wings and objects are kept instead of loaded again. Rejects with an `Error` whose
 * message is `errorDescription(e)` and whose `cause` is the `LoadError` `e` when a required file
 * is missing or unreadable (checked up front with `missingFiles`). Logs
 * "[assets] <id>: optional art found: …" for a level with optional files.
 *
 * Pass a fresh `Texture.createLoader(r)` each time: once the level's files are in (or the load
 * has failed) `load` ends it with `Texture.disposeLoader`. The files download and transcode in
 * parallel, a few at a time; a load that fails frees the textures it had made (never the shared
 * ones it kept).
 */
export async function load(
  level: Level.Level, loader: Texture.Loader, audio: GameAudio.GameAudio | null, shared: Assets | null = null,
): Promise<Assets> {
  try {
    return await loadLevel(level, loader, audio, shared)
  } finally {
    Texture.disposeLoader(loader)
  }
}

/** One level's load: what it has started (to wait for on a failure) and the textures it made. */
type Run = {
  readonly loader: Texture.Loader
  readonly queue: Queue
  readonly started: Promise<unknown>[]
  readonly made: Texture.Texture[]
}

/** The sheets, wings and objects every level shares (Swift kept them from the previous level's assets). */
type Shared = Pick<Assets, 'fairy' | 'elfIdle' | 'elfMoves' | 'star' | 'wingArts' | 'objects'>

async function loadLevel(
  level: Level.Level, loader: Texture.Loader, audio: GameAudio.GameAudio | null, shared: Assets | null,
): Promise<Assets> {
  const missing = missingFiles(level)
  if (missing.length > 0) throw loadError({ kind: 'missing', path: missing[0]! })
  const run: Run = { loader, queue: makeQueue(parallelLoads), started: [], made: [] }
  try {
    // Launch order: the layers, the shared sheets, the wings, the objects, then the level's extras.
    const background = track(run, queueLoad(run, layerPaths(level), () => Level.loadBackground(level, loader)),
      (bg) => bg.layers.map((l) => l.texture))
    const kept = quiet(shared !== null && shared.fairy !== null ? Promise.resolve<Shared>(shared) : loadShared(run))
    const textures = quiet(loadNamed(run, level.textures, 'texture', (t) => loadTexture(run, t)))
    const sheets = quiet(loadNamed(run, level.sheets, 'sheet', (s) => loadSheet(run, s.name, s.folder)))
    const atlases = quiet(loadNamed(run, level.atlases, 'atlas', (a) => loadAtlas(run, a)))
    const data = quiet(loadNamed(run, level.dataFiles, 'data', (d) => readData(d)))
    const sounds = audio === null ? Promise.resolve() : GameAudio.loadSounds(audio)
    const keep = await kept
    const assets = create(await background, keep.fairy, keep.elfIdle, keep.elfMoves, keep.star, keep.wingArts, audio,
      keep.objects, await textures, await sheets, await atlases, await data)
    await sounds
    logOptionals(level)
    return assets
  } catch (error) {
    await freeMade(run)
    throw error
  }
}

/** A load failure as an `Error` (message: `errorDescription`; cause: the `LoadError`). */
function loadError(e: LoadError): Error {
  return new Error(errorDescription(e), { cause: e })
}

/**
 * Marks a load's failure as handled for now (it is awaited later, or waited out by `freeMade`), so
 * a file that fails while another is awaited isn't reported as an unhandled rejection. Returns `p`.
 */
function quiet<T>(p: Promise<T>): Promise<T> {
  p.catch(ignore)
  return p
}

function ignore(): void {}

/** Remembers a load (to wait for it if another fails) and the textures it makes (to free them then). */
function track<T>(run: Run, load: Promise<T>, textures: (value: T) => readonly Texture.Texture[]): Promise<T> {
  const tracked = load.then((value) => {
    run.made.push(...textures(value))
    return value
  })
  run.started.push(quiet(tracked))
  return tracked
}

/** After a failure: waits for every load still running, then frees every texture this load made. */
async function freeMade(run: Run): Promise<void> {
  await Promise.allSettled(run.started)
  for (const t of run.made) Texture.dispose(t)
}

/** The fairy, the elf's two sheets, Twinkle, both pairs of wings and the objects, loaded. */
async function loadShared(run: Run): Promise<Shared> {
  const fairy = loadSheet(run, 'fairy', 'sprites/fairy')
  const elfIdle = loadSheet(run, 'elf', 'sprites/elf')
  const elfMoves = loadSheet(run, 'elf-moves', 'sprites/elf')
  const star = loadSheet(run, 'star', 'sprites/star')
  const wingPaths = WingStyle.all.map((s) => `${s.subdirectory}/${s.sheet}.json`).join(', ')
  const wingArts = track(run, queueLoad(run, wingPaths, () => Wings.loadArts(run.loader)), wingTextures)
  const objects = loadObjects(run)
  return {
    fairy: await fairy, elfIdle: await elfIdle, elfMoves: await elfMoves, star: await star,
    wingArts: await wingArts, objects: await objects,
  }
}

function wingTextures(arts: readonly (Wings.Art | null)[]): Texture.Texture[] {
  const textures: Texture.Texture[] = []
  for (const art of arts) if (art !== null) textures.push(art.sheet.texture)
  return textures
}

/** One sprite sheet (`folder/name.json` and the image it names). */
function loadSheet(run: Run, name: string, folder: string): Promise<SpriteSheet.SpriteSheet> {
  const stem = `${folder}/${name}`
  return track(run, queueLoad(run, `${stem}.json`, () => SpriteSheet.load(run.loader, stem)), (s) => [s.texture])
}

/** One plain texture (`folder/name`). */
function loadTexture(run: Run, ref: AssetRef.AssetRef): Promise<Texture.Texture> {
  const stem = `${ref.folder}/${ref.name}`
  return track(run, queueLoad(run, `${stem}.${IMAGE}`, () => Texture.load(run.loader, stem)), (t) => [t])
}

/** The shared object atlas (`ObjectArt`), or null when it isn't in the index. */
function loadObjects(run: Run): Promise<Atlas | null> {
  const ref = AssetRef.optional(ObjectArt.atlas, ObjectArt.folder)
  if (!present(ref, 'atlas')) return Promise.resolve(null)
  return loadAtlas(run, ref)
}

/**
 * One atlas: its JSON, then the image its `"image"` key names (the reference's own name if it
 * names none) from the same folder.
 */
async function loadAtlas(run: Run, ref: AssetRef.AssetRef): Promise<Atlas> {
  const json = await readData(ref)
  const stem = `${ref.folder}/${atlasImage(json) ?? ref.name}`
  const texture = await track(run, queueLoad(run, `${stem}.${IMAGE}`, () => Texture.load(run.loader, stem)), (t) => [t])
  return { texture, json }
}

/** The `"image"` key of an atlas's JSON without its extension, or null (Swift's `AtlasImage`). */
function atlasImage(json: Json): string | null {
  if (json === null || typeof json !== 'object' || Array.isArray(json)) return null
  const image = (json as { readonly [key: string]: Json })['image']
  if (typeof image !== 'string') return null
  const dot = image.lastIndexOf('.')
  return dot < 0 ? image : image.slice(0, dot)
}

/** Reads `<name>.json` from the index (parsed); missing or unreadable is a `LoadError`. */
async function readData(ref: AssetRef.AssetRef): Promise<Json> {
  const path = `${ref.folder}/${ref.name}.json`
  if (!Bundle.has(path)) throw loadError({ kind: 'missing', path })
  try {
    return await Bundle.fetchJson<Json>(path)
  } catch {
    throw loadError({ kind: 'unreadable', path })
  }
}

/** Loads every reference of one kind into a map by name; optional ones not in the index are skipped (null lookups). */
async function loadNamed<T>(
  run: Run, refs: readonly AssetRef.AssetRef[], kind: ExtraKind, loadOne: (ref: AssetRef.AssetRef) => Promise<T>,
): Promise<Map<string, T>> {
  const chosen = refs.filter((ref) => !ref.isOptional || present(ref, kind))
  const pending = chosen.map((ref) => quiet(loadOne(ref)))
  run.started.push(...pending)
  const map = new Map<string, T>()
  for (let i = 0; i < chosen.length; i++) map.set(chosen[i]!.name, await pending[i]!)
  return map
}

/** The layers' images, for a load error. */
function layerPaths(level: Level.Level): string {
  return level.layers.map((d) => `${d.subdirectory}/${d.image}.${IMAGE}`).join(', ')
}

/** Logs which optional art the level found, when it has optional files. */
function logOptionals(level: Level.Level): void {
  const refs = [...level.textures, ...level.sheets, ...level.atlases, ...level.dataFiles]
  if (!refs.some((ref) => ref.isOptional)) return
  const found = presentOptionals(level)
  console.log(`[assets] ${level.id}: optional art found: ${found.length === 0 ? 'none (stand-ins drawn)' : found.join(', ')}`)
}

/** Runs one load in the level's queue; a failure becomes a `LoadError` naming `path` unless it already is one. */
async function queueLoad<T>(run: Run, path: string, task: () => Promise<T>): Promise<T> {
  await acquire(run.queue)
  try {
    return await task()
  } catch (error) {
    throw isLoadError(error) ? error : loadError({ kind: 'unreadable', path })
  } finally {
    release(run.queue)
  }
}

function isLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const cause: unknown = error.cause
  if (cause === null || typeof cause !== 'object') return false
  const kind = (cause as { kind?: unknown }).kind
  return kind === 'missing' || kind === 'unreadable'
}

// A small queue: at most `limit` loads at once, started in the order asked for.

type Queue = { readonly limit: number; running: number; readonly waiting: (() => void)[] }

function makeQueue(limit: number): Queue {
  return { limit, running: 0, waiting: [] }
}

function acquire(queue: Queue): Promise<void> {
  if (queue.running < queue.limit) {
    queue.running += 1
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => queue.waiting.push(resolve))
}

/** A load finished: its slot goes straight to the next one waiting, if any. */
function release(queue: Queue): void {
  if (queue.waiting.length > 0) {
    queue.waiting.shift()!()
    return
  }
  queue.running -= 1
}

// Freeing a level's textures

/**
 * Frees the GPU textures of `assets` (`Texture.dispose`) once `next` — the level that took over —
 * is drawing instead, except the ones `next` holds too: the shared sheets, wings and objects
 * `load` kept for it. With `next` null every texture goes. Safe to call twice. (No Swift
 * counterpart: iOS let ARC free a level's textures.) Load time.
 */
export function dispose(assets: Assets, next: Assets | null = null): void {
  const keep = next === null ? new Set<Texture.Texture>() : texturesOf(next)
  for (const t of texturesOf(assets)) if (!keep.has(t)) Texture.dispose(t)
}

/** Every texture a set of assets holds (layers, shared sheets, wings, objects, extras). */
function texturesOf(assets: Assets): Set<Texture.Texture> {
  const set = new Set<Texture.Texture>()
  for (const layer of assets.background.layers) set.add(layer.texture)
  for (const s of [assets.fairy, assets.elfIdle, assets.elfMoves, assets.star]) if (s !== null) set.add(s.texture)
  for (const t of wingTextures(assets.wingArts)) set.add(t)
  if (assets.objects !== null) set.add(assets.objects.texture)
  for (const t of assets.textures.values()) set.add(t)
  for (const s of assets.sheets.values()) set.add(s.texture)
  for (const a of assets.atlases.values()) set.add(a.texture)
  return set
}
