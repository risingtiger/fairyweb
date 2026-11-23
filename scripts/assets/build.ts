// The asset pipeline: assets-src/ → public/assets/ (+ the page icons in public/). `bun run assets`.
// See docs/ASSETS.md. Incremental (a task whose master bytes and recipe are unchanged is skipped),
// parallel (one encoder per core, biggest first), deterministic, and loud: any encoder error, a
// master no rule covers, or a manifest naming a missing file stops the build with exit code 1.

import { mkdtemp, readdir, rename, rm, rmdir, unlink } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import * as Audio from './audio'
import * as Icons from './icons'
import * as Manifest from './manifest'
import * as Plan from './plan'
import * as Record from './record'
import { versionLine } from './run'
import type { Action } from './settings'
import * as Texture from './texture'

const ROOT = join(import.meta.dir, '../..')
const SOURCE = join(ROOT, 'assets-src')
const PUBLIC = join(ROOT, 'public')
const RECORD = join(import.meta.dir, 'record.json')
export const INDEX = 'index.json'
/** Hex digits of the SHA-256 kept as an index entry's `hash` (the `?v=` cache buster). */
export const HASH_DIGITS = 16

type Kind = Action['kind']

/** The pipeline modules that shape each kind's bytes: editing one re-encodes that kind. */
const CODE: { [kind in Kind]: string[] } = {
  texture: ['png.ts', 'pixels.ts', 'ktx2.ts', 'texture.ts'],
  audio: ['audio.ts'],
  copy: [],
  manifest: ['manifest.ts'],
  credits: ['manifest.ts'],
  icons: ['png.ts', 'pixels.ts', 'icons.ts'],
  skip: [],
}

/** The encoder whose version is part of each kind's recipe. */
const TOOLS: { [kind in Kind]: string[] | null } = {
  texture: [Texture.KTX, '--version'],
  audio: [Audio.FFMPEG, '-version'],
  copy: null,
  manifest: null,
  credits: null,
  icons: null,
  skip: null,
}

type Context = {
  record: Record.BuildRecord
  renames: Map<string, string>
  recipeBase: Map<Kind, string>
}

type Result = { task: Plan.Task; built: boolean; entries: Record.BuildRecord; seconds: number; bytes: number }

async function main(): Promise<void> {
  const started = performance.now()
  const tasks = await Plan.plan(SOURCE, await Plan.listMasters(SOURCE))
  const context: Context = { record: await Record.load(RECORD), renames: Plan.audioRenames(tasks), recipeBase: await recipeBases() }
  const settled = await pool(tasks, availableParallelism(), (task) => runTask(task, context))
  const results = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []))
  const failures = settled.flatMap((s, i) => (s.status === 'rejected' ? [{ task: tasks[i]!, error: s.reason }] : []))
  await saveRecord(results, failures.length > 0 ? context.record : {})
  const removed = failures.length > 0 ? [] : await removeStale(tasks)
  const indexChanged = await writeIndex()
  summarize(results, removed, indexChanged, (performance.now() - started) / 1000)
  if (failures.length === 0) return
  for (const { task, error } of failures) console.error(`[assets] FAILED ${task.source}:\n${String(error)}\n`)
  process.exit(1)
}

/** Per kind: the hash of its tool version and pipeline code, shared by every task of that kind. */
async function recipeBases(): Promise<Map<Kind, string>> {
  const out = new Map<Kind, string>()
  for (const kind of Object.keys(CODE) as Kind[]) {
    const command = TOOLS[kind]
    const tool = command === null ? '' : await toolVersion(command)
    const code = await Promise.all(CODE[kind].map((name) => Bun.file(join(import.meta.dir, name)).text()))
    out.set(kind, Record.sha256(JSON.stringify({ tool, code })))
  }
  return out
}

async function toolVersion(command: string[]): Promise<string> {
  if (Bun.which(command[0]!) === null) throw new Error(`[assets] ${command[0]} is not on PATH (docs/ASSETS.md "Tools")`)
  return versionLine(command)
}

function recipeFor(task: Plan.Task, context: Context): string {
  const kind = task.action.kind
  const renames = kind === 'manifest' || kind === 'credits' ? Plan.renamesFor(task.source, context.renames) : null
  return Record.sha256(JSON.stringify({ base: context.recipeBase.get(task.action.kind), action: task.action, renames }))
}

async function runTask(task: Plan.Task, context: Context): Promise<Result> {
  const started = performance.now()
  const source = await Bun.file(join(SOURCE, task.source)).bytes()
  const sourceHash = Record.sha256(source)
  const recipe = recipeFor(task, context)
  const current = await Promise.all(task.outputs.map((output) =>
    Record.isCurrent(context.record, output, join(PUBLIC, output), sourceHash, recipe)))
  if (current.every(Boolean)) return keep(task, context, started)
  const entries: Record.BuildRecord = {}
  let bytes = 0
  for (const [output, data] of await produce(task, source, context)) {
    await writeAtomically(join(PUBLIC, output), data)
    entries[output] = { source: task.source, sourceHash, recipe, hash: Record.sha256(data) }
    bytes += data.length
  }
  const seconds = (performance.now() - started) / 1000
  if (task.outputs.length > 0) {
    console.log(`[assets] ${task.source} → ${task.outputs.join(', ')} (${kb(source.length)} → ${kb(bytes)}, ${seconds.toFixed(1)} s)`)
  }
  return { task, built: true, entries, seconds, bytes }
}

function keep(task: Plan.Task, context: Context, started: number): Result {
  const entries: Record.BuildRecord = {}
  for (const output of task.outputs) entries[output] = context.record[output]!
  return { task, built: false, entries, seconds: (performance.now() - started) / 1000, bytes: 0 }
}

/** Makes the task's output files, paired with their paths from `task.outputs`. */
async function produce(task: Plan.Task, source: Uint8Array, context: Context): Promise<[string, Uint8Array][]> {
  const action = task.action
  const output = task.outputs[0]!
  if (action.kind === 'skip') return []
  if (action.kind === 'copy') return [[output, source]]
  if (action.kind === 'manifest') return [[output, Manifest.rewrite(source, task.source, Plan.renamesFor(task.source, context.renames))]]
  if (action.kind === 'credits') return [[output, Manifest.rewriteCredits(source, Plan.renamesFor(task.source, context.renames))]]
  if (action.kind === 'icons') return action.sizes.map((size, i) => [task.outputs[i]!, Icons.resize(source, task.source, size.size)])
  if (action.kind === 'texture') return [[output, await withScratch((dir) => Texture.encode(source, task.source, action.settings, dir))]]
  return [[output, await withScratch((dir) =>
    Audio.encode(join(SOURCE, task.source), action.extension, action.codecArgs, action.lossless, dir))]]
}

async function withScratch<T>(work: (scratch: string) => Promise<T>): Promise<T> {
  const scratch = await mkdtemp(join(tmpdir(), 'fairyweb-assets-'))
  try {
    return await work(scratch)
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

/** Writes beside the target and renames, so an interrupted build never leaves half a file. */
async function writeAtomically(path: string, data: Uint8Array): Promise<void> {
  const partial = `${path}.partial`
  await Bun.write(partial, data)
  await rename(partial, path)
}

/** Runs `work` over `items`, at most `limit` at a time, starting them in list order. */
async function pool<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++
      try {
        results[i] = { status: 'fulfilled', value: await work(items[i]!) }
      } catch (reason) {
        results[i] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/** `previous` keeps the entries of failed tasks: their old outputs are still on disk and still valid. */
async function saveRecord(results: Result[], previous: Record.BuildRecord): Promise<void> {
  const record: Record.BuildRecord = { ...previous }
  for (const result of results) Object.assign(record, result.entries)
  const text = Record.serialize(record)
  const file = Bun.file(RECORD)
  if ((await file.exists()) && (await file.text()) === text) return
  await Bun.write(RECORD, text)
}

/** Deletes files in public/assets/ that no task makes any more (a renamed or removed master). */
async function removeStale(tasks: Plan.Task[]): Promise<string[]> {
  const expected = new Set(tasks.flatMap((task) => task.outputs))
  const assets = join(PUBLIC, Plan.ASSETS_DIR)
  const removed: string[] = []
  for (const path of await filesUnder(assets)) {
    const output = `${Plan.ASSETS_DIR}/${path}`
    if (path === INDEX || expected.has(output)) continue
    await unlink(join(assets, path))
    removed.push(output)
  }
  await removeEmptyFolders(assets)
  // NOTE: the page icons outside public/assets/ are not cleaned up when the icon rule changes.
  return removed
}

async function filesUnder(folder: string): Promise<string[]> {
  const paths = await Array.fromAsync(new Bun.Glob('**/*').scan({ cwd: folder, onlyFiles: true, dot: true }))
  return paths.map((path) => path.split('\\').join('/')).sort()
}

async function removeEmptyFolders(folder: string): Promise<void> {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) await removeEmptyFolders(join(folder, entry.name))
  }
  if ((await readdir(folder)).length === 0) await rmdir(folder)
}

/** public/assets/index.json: every file under public/assets/ but itself, with bytes and content hash. */
async function writeIndex(): Promise<boolean> {
  const assets = join(PUBLIC, Plan.ASSETS_DIR)
  const files: { [path: string]: { bytes: number; hash: string } } = {}
  for (const path of await filesUnder(assets)) {
    if (path === INDEX) continue
    const bytes = await Bun.file(join(assets, path)).bytes()
    files[path] = { bytes: bytes.length, hash: Record.sha256(bytes).slice(0, HASH_DIGITS) }
  }
  const text = JSON.stringify({ files }, null, 2) + '\n'
  const file = Bun.file(join(assets, INDEX))
  if ((await file.exists()) && (await file.text()) === text) return false
  await Bun.write(file, text)
  return true
}

function summarize(results: Result[], removed: string[], indexChanged: boolean, seconds: number): void {
  const built = results.filter((r) => r.built && r.task.outputs.length > 0)
  for (const path of removed) console.log(`[assets] removed public/${path} (no master makes it any more)`)
  if (built.length === 0 && removed.length === 0 && !indexChanged) {
    console.log(`[assets] nothing to do: ${results.length} tasks up to date (${seconds.toFixed(1)} s)`)
    return
  }
  const work = built.reduce((sum, r) => sum + r.seconds, 0)
  console.log(`[assets] ${built.length} built, ${results.length - built.length} up to date, ${removed.length} removed, ` +
    `index ${indexChanged ? 'rewritten' : 'unchanged'}: ${seconds.toFixed(1)} s (${work.toFixed(0)} s of task time)`)
}

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(0)} kB`
}

if (import.meta.main) await main()
