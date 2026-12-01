// `Assets.load` with a stand-in loader (no GPU): a file at a time in at most four slots in launch
// order, layers repeating in U and everything else clamped, progress, reuse from the previous level
// by name for every transition of the seven levels (and the GPU memory each transition peaks at),
// and failures that free every texture the load made and read nothing after the loader has ended.
//
// The texture loader and the index's JSON reads are replaced by recording stand-ins (the real index
// and the real JSON files are used), and the climb's layout generator by a stub so the tall tree's
// level can be built. Module mocks are process-wide, so this file runs in its own process
// (assets.test.ts spawns `bun test ./tests/game/core/assets.stubbed.ts`).
import { beforeEach, expect, mock, test } from 'bun:test'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'

const ROOT = join(import.meta.dir, '../../..')
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** What the stand-in loader saw. */
const seen = {
  inFlight: 0, most: 0, starts: [] as string[], made: [] as { name: string; repeatU: boolean; disposed: boolean }[],
  loaderEnded: false, afterEnd: [] as string[],
}
/** Files that fail (by path), and files that take longer (path → ms). */
const failing = new Set<string>()
const slow = new Map<string, number>()

beforeEach(() => {
  Object.assign(seen, { inFlight: 0, most: 0, starts: [], made: [], loaderEnded: false, afterEnd: [] })
  failing.clear()
  slow.clear()
})

async function file<T>(path: string, make: () => T): Promise<T> {
  if (seen.loaderEnded) seen.afterEnd.push(path)
  seen.starts.push(path)
  seen.inFlight += 1
  seen.most = Math.max(seen.most, seen.inFlight)
  await sleep(slow.get(path) ?? 1)
  seen.inFlight -= 1
  if (failing.has(path)) throw new Error(`stand-in failure: ${path}`)
  return make()
}

const TextureReal = await import('../../../src/engine/render/texture')
type Texture = import('../../../src/engine/render/texture').Texture
const stubTexture = (stem: string, repeat: boolean): Promise<Texture> => file(`${stem}.ktx2`, () => {
  const t = TextureReal.create(null, stem, 4, 4, repeat)
  seen.made.push(t as never)
  return t
})
mock.module('../../../src/engine/render/texture', () => ({
  ...TextureReal,
  load: (_loader: unknown, stem: string) => stubTexture(stem, false),
  loadRepeatingU: (_loader: unknown, stem: string) => stubTexture(stem, true),
  disposeLoader: () => {
    seen.loaderEnded = true
  },
}))
const BundleReal = await import('../../../src/engine/core/bundle')
mock.module('../../../src/engine/core/bundle', () => ({
  ...BundleReal,
  fetchJson: (path: string) => file(path, () => JSON.parse(readFileSync(join(ROOT, 'public/assets', path), 'utf8'))),
}))
// The tall tree's level needs the climb's layout for its camera limit (not ported yet): a stub.
const ClimbLayoutReal = await import('../../../src/game/climb/climbLayout')
mock.module('../../../src/game/climb/climbLayout', () => ({ ...ClimbLayoutReal, generate: () => ({}), cameraTopLimit: () => -5000 }))
const ClimbSentencesReal = await import('../../../src/game/climbReading/climbSentences')
mock.module('../../../src/game/climbReading/climbSentences', () => ({ ...ClimbSentencesReal, forkLooks: () => [] }))

const Bundle = await import('../../../src/engine/core/bundle')
const Assets = await import('../../../src/game/assets')
const LevelRegistry = await import('../../../src/game/world/levelRegistry')
const Meadow = await import('../../../src/game/world/meadow')
type AssetsT = import('../../../src/game/assets').Assets
type Level = import('../../../src/game/world/level').Level
Bundle.use('./assets/', (JSON.parse(readFileSync(join(ROOT, 'public/assets/index.json'), 'utf8')) as { files: never }).files)
const loader = {} as never

/** Every texture a set of assets holds, by identity (as `Assets.dispose` counts them). */
function texturesOf(a: AssetsT): Set<Texture> {
  const set = new Set<Texture>()
  for (const l of a.background.layers) set.add(l.texture)
  for (const s of [a.fairy, a.elfIdle, a.elfMoves, a.star]) if (s !== null) set.add(s.texture)
  for (const w of a.wingArts) if (w !== null) set.add(w.sheet.texture)
  if (a.objects !== null) set.add(a.objects.texture)
  for (const t of a.textures.values()) set.add(t)
  for (const s of a.sheets.values()) set.add(s.texture)
  for (const x of a.atlases.values()) set.add(x.texture)
  return set
}

/** The GPU memory of each texture (ASTC 4×4 with mips), from docs/ASSETS.md "Every texture". */
const gpuMB = new Map<string, number>()
for (const m of readFileSync(join(ROOT, 'docs/ASSETS.md'), 'utf8').matchAll(/^\| ((?:sprites|scenes)\/[^ ]+)\.ktx2 \|.*\| ([0-9.]+) \|$/gm)) {
  gpuMB.set(m[1]!, Number(m[2]))
}
const mb = (ts: Iterable<Texture>): number => [...ts].reduce((sum, t) => sum + gpuMB.get(t.name)!, 0)

/** The images a level asks for, by what the loader requests ("folder/stem|repeat" or "|clamp"), from its lists. */
function wantedImages(level: Level): Set<string> {
  const json = (folder: string, name: string): string | null => {
    const path = `${folder}/${name}.json`
    if (!Bundle.has(path)) return null
    const image = (JSON.parse(readFileSync(join(ROOT, 'public/assets', path), 'utf8')) as { image?: string }).image
    return image === undefined ? null : `${folder}/${image.replace(/\.[^.]*$/, '')}`
  }
  const out = new Set(level.layers.map((d) => `${d.subdirectory}/${d.image}|repeat`))
  for (const s of Assets.sharedSheets) out.add(`${json(s.folder, s.name)}|clamp`)
  out.add('sprites/objects/objects|clamp')
  const has = (r: { folder: string; name: string }, ext: string): boolean => Bundle.has(`${r.folder}/${r.name}.${ext}`)
  for (const t of level.textures) if (!t.isOptional || has(t, 'ktx2')) out.add(`${t.folder}/${t.name}|clamp`)
  for (const r of [...level.sheets, ...level.atlases]) {
    if (r.isOptional && !(has(r, 'json') && has(r, 'ktx2'))) continue
    out.add(`${json(r.folder, r.name) ?? `${r.folder}/${r.name}`}|clamp`)
  }
  return out
}

function keyOf(t: Texture): string {
  return `${t.name}|${t.repeatU ? 'repeat' : 'clamp'}`
}

test('a cold load: a file per slot, at most four at once, in launch order; layers repeat, the rest are clamped', async () => {
  const progress: [number, number][] = []
  const assets = await Assets.load(Meadow.meadow(), loader, null, null, (done, total) => progress.push([done, total]))
  expect(seen.most).toBe(4)
  // Launch order: the four layers, then the shared sheets' JSONs, the wings' JSONs, the objects' JSON.
  expect(seen.starts.slice(0, 4)).toEqual(['scenes/meadow/sky.ktx2', 'scenes/meadow/hills.ktx2', 'scenes/meadow/forest.ktx2',
    'scenes/meadow/ground.ktx2'])
  expect(seen.starts.slice(4, 11)).toEqual(['sprites/fairy/fairy.json', 'sprites/elf/elf.json', 'sprites/elf/elf-moves.json',
    'sprites/star/star.json', 'sprites/wings-purple/wings-purple.json', 'sprites/wings/wings.json', 'sprites/objects/objects.json'])
  for (const t of seen.made) expect([t.name, t.repeatU]).toEqual([t.name, t.name.startsWith('scenes/meadow/')])
  expect(assets.background.layers.map((l) => l.texture.repeatU)).toEqual([true, true, true, true])
  expect(seen.loaderEnded).toBe(true)
  // Progress: never past the total, ends with every file done; one call per file started and finished.
  expect(progress.every(([d, t]) => d <= t)).toBe(true)
  expect(progress[progress.length - 1]).toEqual([seen.starts.length, seen.starts.length])
  expect(new Set(seen.starts).size).toBe(seen.starts.length)
})

test('every transition of the seven levels reuses exactly the files both levels ask for, and frees the rest', async () => {
  const all = [...LevelRegistry.all(), ...LevelRegistry.shortcuts()]
  const order: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]
  const peaks: string[] = []
  let previous: AssetsT | null = null
  let previousLevel: Level | null = null
  const loaded: AssetsT[] = []
  for (const level of all) {
    seen.starts.length = 0
    const progress: [number, number][] = []
    const next: AssetsT = await Assets.load(level, loader, null, previous, (d, t) => progress.push([d, t]))
    const mine = texturesOf(next)
    expect(new Set([...mine].map(keyOf))).toEqual(wantedImages(level))
    if (previous !== null && previousLevel !== null) {
      const before = texturesOf(previous)
      const reused = [...mine].filter((t) => before.has(t))
      // Reused: exactly the images both levels ask for, same repeat mode (the key carries it).
      const both = [...wantedImages(level)].filter((k) => wantedImages(previousLevel!).has(k)).sort()
      expect(reused.map(keyOf).sort()).toEqual(both)
      expect(seen.starts.filter((p) => p.endsWith('.ktx2')).map((p) => p.slice(0, -5)).filter((s) => reused.some((t) => t.name === s)))
        .toEqual([])
      peaks.push(`| ${previousLevel.id} → ${level.id} | ${mb(before).toFixed(1)} | ${mb(mine).toFixed(1)} | ${mb(new Set([...before, ...mine])).toFixed(1)} | ${reused.length} (${mb(reused).toFixed(1)}) |`)
      Assets.dispose(previous, next)
      for (const t of mine) expect({ t: t.name, disposed: t.disposed }).toEqual({ t: t.name, disposed: false })
      for (const t of before) if (!mine.has(t)) expect({ t: t.name, disposed: t.disposed }).toEqual({ t: t.name, disposed: true })
    }
    expect(progress[progress.length - 1]![0]).toBe(progress[progress.length - 1]![1])
    loaded.push(next)
    previous = next
    previousLevel = level
  }
  expect(order.length).toBe(6)
  console.log(['| transition | old (MB) | new (MB) | peak (MB) | reused textures (MB) |', '|---|---:|---:|---:|---:|', ...peaks].join('\n'))
  const peak = (row: number): number => Number(peaks[row]!.split('|')[4])
  expect(Math.abs(peak(0) - 94.2)).toBeLessThan(1) // meadow → tree (includes sky-sights-2)
  expect(Math.abs(peak(3) - 117.4)).toBeLessThan(1) // clouds → castle
  expect(Math.abs(peak(4) - 231.7)).toBeLessThan(1) // castle → dragons
  expect(Math.abs(peak(5) - 212.2)).toBeLessThan(1) // dragons → garden
})

/** Loads the meadow with one file failing (or slow) and checks nothing it made is left alive or read after the loader ended. */
async function failingLoad(): Promise<void> {
  let caught: unknown = null
  try {
    await Assets.load(Meadow.meadow(), loader, null, null)
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(Error)
  expect(((caught as Error).cause as { kind: string }).kind).toBe('unreadable')
  await sleep(40)
  expect(seen.made.filter((t) => !t.disposed).map((t) => t.name)).toEqual([])
  expect(seen.loaderEnded).toBe(true)
  expect(seen.afterEnd).toEqual([])
}

test('a failing layer: the other layers (and everything else made) are freed', async () => {
  failing.add('scenes/meadow/hills.ktx2')
  slow.set('scenes/meadow/hills.ktx2', 5)
  await failingLoad()
  expect(seen.made.length).toBeGreaterThan(0)
})

test('a failing wing sheet: the other wings and everything else are freed', async () => {
  failing.add('sprites/wings/wings.ktx2')
  await failingLoad()
})

test('a failing shared sheet while the objects\' JSON is still on its way: nothing is read after the loader ends', async () => {
  failing.add('sprites/fairy/fairy.json')
  slow.set('sprites/fairy/fairy.json', 10)
  slow.set('sprites/objects/objects.json', 30)
  await failingLoad()
  expect(seen.starts).toContain('sprites/objects/objects.json')
})

test('a failing data file of a level after the loader has been used: everything is freed', async () => {
  const clouds = LevelRegistry.level('clouds')!
  failing.add('scenes/clouds/clouds.json')
  let caught: unknown = null
  try {
    await Assets.load(clouds, loader, null, null)
  } catch (error) {
    caught = error
  }
  expect((caught as Error).message).toBe("A file the game needs can't be read: scenes/clouds/clouds.json.")
  await sleep(40)
  expect(seen.made.filter((t) => !t.disposed).map((t) => t.name)).toEqual([])
  expect(seen.afterEnd).toEqual([])
})
