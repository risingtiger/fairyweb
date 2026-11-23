// Size and GPU-memory report of the pipeline's outputs, as Markdown for docs/ASSETS.md:
// `bun scripts/assets/report.ts`. Reads public/assets/index.json, the masters and the KTX2 headers.
//
// The per-level file lists mirror the iOS asset lists (`Assets.sharedSheets`, `Level.layers`,
// `.textures`, `.sheets`, `.atlases`, `.dataFiles` in FairyWings/Game/World/*.swift and the art
// enums they name). NOTE: they are copied by hand; when a level's assets change, change them here.

import { join } from 'node:path'
import * as Ktx2 from './ktx2'

const ROOT = join(import.meta.dir, '../..')
const SOURCE = join(ROOT, 'assets-src')
const ASSETS = join(ROOT, 'public/assets')

type Level = { id: string; title: string; textures: string[]; sheets: string[]; data: string[] }

const sprite = (name: string): string => `sprites/${name}/${name}`
const scene = (folder: string, names: string[]): string[] => names.map((name) => `scenes/${folder}/${name}`)

/** `Assets.sharedSheets` (fairy, the elf's two sheets, Twinkle the star, both wings) and `ObjectArt`'s atlas. */
const SHARED = ['sprites/fairy/fairy', 'sprites/elf/elf', 'sprites/elf/elf-moves', sprite('star'), sprite('wings-purple'),
  sprite('wings'), sprite('objects')]
const PICTURES = [sprite('sky-sights'), sprite('meadow-things')]
const TREE = scene('tree', ['tree-base', 'tree-middle-1', 'tree-middle-2', 'tree-middle-3', 'tree-top'])
const MEADOW_SKY_GROUND = scene('meadow', ['sky', 'ground'])
const CLOUDS: Omit<Level, 'id' | 'title'> = {
  textures: [...scene('clouds', ['sky', 'castles', 'cloudsea-far', 'cloudsea-mid', 'cloudsea-near']),
    ...scene('castle', ['castle-sky', 'castle-land-far', 'castle-cloudbank', 'castle-towers-back', 'castle-tower'])],
  sheets: [...['crystal-back', 'pip-back', 'pip-wings-emerald', 'pip-wings', 'twinkle', 'twinkle-wings', 'dragon', 'pip-hover'].map(sprite),
    ...['cloud-perches', 'sky-things', 'wings-open'].map(sprite), ...PICTURES],
  data: ['scenes/clouds/clouds', 'scenes/castle/castle'],
}
const DRAGONS: Omit<Level, 'id' | 'title'> = {
  textures: scene('fairyland', ['fairyland-sky', 'fairyland-peaks', 'fairyland-hills', 'fairyland-lands', 'fairyland-cloudbank', 'fairyland-clouds-near']),
  sheets: [...['pip-wings-emerald', 'twinkle', 'twinkle-wings', 'pip-hover', 'dragon-fight', 'fire', 'magic', 'magic-star', 'twinkle-fight',
    'pip-fight', 'crystal-fight', 'boss-dragon', 'rhonoa'].map(sprite), sprite('sky-things'), ...PICTURES,
    ...['battle-things', 'boss-things', 'finale-things'].map(sprite)],
  data: [],
}

/** In play order (`LevelRegistry.all`), then the shortcut. */
const LEVELS: Level[] = [
  { id: 'meadow', title: 'Level 1: the meadow', textures: scene('meadow', ['sky', 'hills', 'forest', 'ground']),
    sheets: [sprite('meadow-things'), sprite('sky-things'), sprite('sky-sights')], data: [] },
  { id: 'tree', title: 'Level 2: the tall tree', textures: [...MEADOW_SKY_GROUND, ...TREE],
    sheets: [sprite('pip-wings'), 'sprites/climb/perches', 'sprites/climb/extras', sprite('sky-things'), ...PICTURES], data: ['scenes/tree/tree'] },
  { id: 'treeFoot', title: 'Level 2: Pip gets his wings', textures: [...MEADOW_SKY_GROUND, ...TREE],
    sheets: [sprite('pip-wings'), sprite('sky-things')], data: ['scenes/tree/tree'] },
  { id: 'clouds', title: 'Level 3: across the clouds', ...CLOUDS },
  { id: 'castle', title: "Level 4: Twinkle's castle", ...CLOUDS },
  { id: 'dragons', title: 'Level 4: the dragon fights (and dragonBoss)', ...DRAGONS },
]

type Index = { files: { [path: string]: { bytes: number; hash: string } } }
const index = ((await Bun.file(join(ASSETS, 'index.json')).json()) as Index).files

function bytesOf(path: string): number {
  const entry = index[path]
  if (entry === undefined) throw new Error(`${path} is not in public/assets/index.json`)
  return entry.bytes
}

/** The downloadable files behind a level: every texture, and every sheet's JSON plus its texture. */
function filesOf(level: Level): string[] {
  const stems = [...new Set([...SHARED, ...level.textures, ...level.sheets])]
  const json = [...new Set([...SHARED, ...level.sheets, ...level.data])].map((stem) => `${stem}.json`)
  return [...stems.map((stem) => `${stem}.ktx2`), ...json]
}

function texturesOf(level: Level): string[] {
  return [...new Set([...SHARED, ...level.textures, ...level.sheets])].map((stem) => `${stem}.ktx2`)
}

/** ASTC 4 × 4 (and BC7): 16 bytes per 4 × 4 block, every level rounded up to whole blocks. */
async function gpuBytes(path: string): Promise<number> {
  const header = Ktx2.readHeader(await Bun.file(join(ASSETS, path)).bytes(), path)
  let total = 0
  for (let level = 0; level < header.levelCount; level++) {
    const w = Math.max(1, header.width >> level)
    const h = Math.max(1, header.height >> level)
    total += Math.ceil(w / 4) * Math.ceil(h / 4) * 16
  }
  return total
}

async function masterBytes(prefix: string, extension: RegExp): Promise<number> {
  const paths = await Array.fromAsync(new Bun.Glob(`${prefix}/**/*`).scan({ cwd: SOURCE }))
  return paths.filter((p) => extension.test(p)).reduce((sum, p) => sum + Bun.file(join(SOURCE, p)).size, 0)
}

function outputBytes(prefix: string, extension: RegExp): number {
  return Object.entries(index).filter(([p]) => p.startsWith(prefix) && extension.test(p)).reduce((sum, [, e]) => sum + e.bytes, 0)
}

const mb = (bytes: number): string => (bytes / 1e6).toFixed(1)

async function categories(): Promise<string[]> {
  const rows: [string, string, RegExp, RegExp][] = [
    ['Scenes (PNG → KTX2)', 'scenes', /\.png$/, /\.ktx2$/],
    ['Sprites (PNG → KTX2)', 'sprites', /^sprites\/(?!hud\/).*\.png$/, /\.ktx2$/],
    ['HUD pictures (PNG, for the DOM)', 'sprites/hud', /\.png$/, /\.png$/],
    ['Sound effects (WAV → FLAC)', 'sounds', /\.wav$/, /\.flac$/],
    ['Music (MP3, unchanged)', 'music', /\.mp3$/, /\.mp3$/],
    ['Voice (MP3, unchanged)', 'voice', /\.mp3$/, /\.mp3$/],
    ['Data (JSON, CREDITS.md)', '', /^(?!.*README).*\.(json|md)$/, /^(?!index\.json$).*\.(json|md)$/],
  ]
  const out = ['| Category | Masters (MB) | Shipped (MB) | Ratio |', '|---|---:|---:|---:|']
  let before = 0
  let after = 0
  for (const [name, prefix, from, to] of rows) {
    const a = await masterBytes(prefix || '.', from)
    const b = outputBytes(prefix, to)
    before += a
    after += b
    out.push(`| ${name} | ${mb(a)} | ${mb(b)} | ${(b / a).toFixed(2)} |`)
  }
  const indexBytes = Bun.file(join(ASSETS, 'index.json')).size
  out.push(`| index.json | – | ${mb(indexBytes)} | |`, `| **Total** | **${mb(before)}** | **${mb(after + indexBytes)}** | ${(after / before).toFixed(2)} |`)
  return out
}

async function levels(): Promise<string[]> {
  const sounds = outputBytes('sounds/', /\.(flac|json)$/)
  const voice = outputBytes('voice/', /\.mp3$/)
  const out = ['| Level | Art + data (MB) | New after the levels before (MB) | GPU textures (MB, ASTC 4×4 + mips) |', '|---|---:|---:|---:|']
  const seen = new Set<string>()
  for (const level of LEVELS) {
    const files = filesOf(level)
    const total = files.reduce((sum, p) => sum + bytesOf(p), 0)
    const fresh = files.filter((p) => !seen.has(p)).reduce((sum, p) => sum + bytesOf(p), 0)
    for (const p of files) seen.add(p)
    const gpu = (await Promise.all(texturesOf(level).map(gpuBytes))).reduce((a, b) => a + b, 0)
    out.push(`| ${level.title} | ${mb(total)} | ${mb(fresh)} | ${mb(gpu)} |`)
  }
  out.push('', `Once per visit, before the first level: every voice line (${mb(voice)} MB, \`GameAudio.loadVoice\` preloads them all) ` +
    `and every sound effect (${mb(sounds)} MB, \`loadSounds\`). Music streams while it plays (≈ 0.84 MB per minute at 112 kbit/s).`)
  return out
}

async function textures(): Promise<string[]> {
  const out = ['| Texture | Size (padded) | Levels | PNG (kB) | KTX2 (kB) | GPU (MB) |', '|---|---|---:|---:|---:|---:|']
  for (const path of Object.keys(index).filter((p) => p.endsWith('.ktx2')).sort()) {
    const header = Ktx2.readHeader(await Bun.file(join(ASSETS, path)).bytes(), path)
    const size = header.keyValues.get(Ktx2.SIZE_KEY)
    const padded = size === `${header.width}x${header.height}` ? size : `${size} (${header.width}x${header.height})`
    const png = Bun.file(join(SOURCE, path.replace(/\.ktx2$/, '.png'))).size
    out.push(`| ${path} | ${padded} | ${header.levelCount} | ${(png / 1024).toFixed(0)} | ${(bytesOf(path) / 1024).toFixed(0)} | ${mb(await gpuBytes(path))} |`)
  }
  return out
}

console.log(['### By category', '', ...(await categories()), '', '### By level', '', ...(await levels()), '',
  '### Every texture', '', ...(await textures())].join('\n'))
