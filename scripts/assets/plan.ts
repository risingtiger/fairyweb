// Turns the masters in assets-src/ into tasks: one per (master, action), each naming the files it
// writes under public/. Reads file names, PNG headers (for scheduling) and the sheet JSONs (to
// check that each names a texture that will exist).

import { dirname, join, posix } from 'node:path'
import * as Png from './png'
import { ruleFor, type Action } from './settings'

export type Task = {
  /** Master path under assets-src/, '/'-separated. */
  source: string
  action: Action
  /** Output paths under public/ ('assets/…' for game files, plain names for the page icons). */
  outputs: string[]
  /** Rough work estimate; the biggest tasks start first. */
  cost: number
}

export const ASSETS_DIR = 'assets'

/** Lists every master under `sourceRoot` (sorted, '/'-separated, hidden files skipped). */
export async function listMasters(sourceRoot: string): Promise<string[]> {
  const paths = await Array.fromAsync(new Bun.Glob('**/*').scan({ cwd: sourceRoot, onlyFiles: true }))
  return paths.map((path) => path.split('\\').join('/')).sort()
}

/** Every task for these masters. Throws on a master no rule covers or on two tasks writing one file. */
export async function plan(sourceRoot: string, masters: string[]): Promise<Task[]> {
  const tasks: Task[] = []
  for (const source of masters) {
    const rule = ruleFor(source)
    if (rule === null) throw new Error(`No rule in scripts/assets/settings.ts covers assets-src/${source}`)
    for (const action of rule.actions) tasks.push(await task(sourceRoot, source, action))
  }
  expectDistinctOutputs(tasks)
  await expectSheetImages(sourceRoot, tasks)
  return tasks.sort((a, b) => b.cost - a.cost || a.source.localeCompare(b.source))
}

async function task(sourceRoot: string, source: string, action: Action): Promise<Task> {
  const outputs = outputsFor(source, action)
  const bytes = Bun.file(join(sourceRoot, source)).size
  if (action.kind !== 'texture') return { source, action, outputs, cost: bytes / 1000 }
  const head = await Bun.file(join(sourceRoot, source)).slice(0, 24).bytes()
  const { width, height } = Png.size(head, source)
  return { source, action, outputs, cost: width * height }
}

/** The files an action writes for a master. */
export function outputsFor(source: string, action: Action): string[] {
  if (action.kind === 'texture') return [assetPath(withExtension(source, '.ktx2'))]
  if (action.kind === 'audio') return [assetPath(withExtension(source, action.extension))]
  if (action.kind === 'copy' || action.kind === 'manifest' || action.kind === 'credits') return [assetPath(source)]
  if (action.kind === 'icons') return action.sizes.map((size) => size.name)
  return []
}

function assetPath(path: string): string {
  return posix.join(ASSETS_DIR, path)
}

export function withExtension(path: string, extension: string): string {
  const dot = path.lastIndexOf('.')
  return path.slice(0, dot) + extension
}

function expectDistinctOutputs(tasks: Task[]): void {
  const seen = new Map<string, string>()
  for (const task of tasks) {
    for (const output of task.outputs) {
      const other = seen.get(output)
      if (other !== undefined) throw new Error(`${task.source} and ${other} would both write public/${output}`)
      seen.set(output, task.source)
    }
  }
}

/**
 * A sheet or atlas JSON names its texture in `"image"` (`"wings.png"`): that PNG must be a master
 * beside it that becomes a texture, or the game would load a sheet whose texture does not exist.
 */
async function expectSheetImages(sourceRoot: string, tasks: Task[]): Promise<void> {
  const textures = new Set(tasks.filter((task) => task.action.kind === 'texture').map((task) => task.source))
  for (const task of tasks) {
    if (!task.source.endsWith('.json') || task.action.kind !== 'copy') continue
    const json = (await Bun.file(join(sourceRoot, task.source)).json()) as { image?: unknown }
    if (json.image === undefined) continue
    const image = posix.join(posix.dirname(task.source), String(json.image))
    if (!textures.has(image)) {
      throw new Error(`assets-src/${task.source} names the image "${String(json.image)}", but assets-src/${image} is not a texture master`)
    }
  }
}

/**
 * What each audio master is called once encoded, per folder: `sounds/jump-1.wav` → `jump-1.flac`.
 * Manifests name files relative to their own folder.
 */
export function audioRenames(tasks: Task[]): Map<string, string> {
  const renames = new Map<string, string>()
  for (const task of tasks) {
    if (task.action.kind !== 'audio' && !(task.action.kind === 'copy' && isAudio(task.source))) continue
    renames.set(task.source, posix.basename(task.outputs[0]!))
  }
  return renames
}

function isAudio(path: string): boolean {
  return /\.(wav|mp3|m4a|ogg|opus|flac)$/.test(path)
}

/** The renames that apply to names written inside the manifest at `source`. */
export function renamesFor(source: string, renames: Map<string, string>): Record<string, string> {
  const folder = dirname(source)
  const out: Record<string, string> = {}
  for (const [path, name] of renames) {
    if (dirname(path) === folder) out[posix.basename(path)] = name
  }
  return out
}
