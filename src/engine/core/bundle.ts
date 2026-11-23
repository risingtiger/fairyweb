// The web's `Bundle.main`: turns an asset's name into the URL it downloads from.
// No Swift counterpart. See docs/ENGINE-API.md Part 1.

type Entry = { bytes: number; hash: string }
type Index = { files: Record<string, Entry> }

/** Audio containers the pipeline may emit, in the order they are looked for. */
const AUDIO_EXTENSIONS = ['.m4a', '.ogg', '.opus', '.mp3', '.flac', '.wav']

let base = './assets/'
let files: Record<string, Entry> = {}
const audioPaths = new Map<string, string>()

/** Fetches the index once at boot. `indexUrl` is relative to the page. */
export async function init(indexUrl = './assets/index.json'): Promise<void> {
  const response = await fetch(indexUrl, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`Asset index missing: ${indexUrl} (${response.status})`)
  const index = (await response.json()) as Index
  use(indexUrl.slice(0, indexUrl.lastIndexOf('/') + 1), index.files)
}

/** Installs an index directly (tests, and `init`). */
export function use(baseUrl: string, indexFiles: Record<string, Entry>): void {
  base = baseUrl
  files = indexFiles
  audioPaths.clear()
  for (const path of Object.keys(files)) rememberAudio(path)
}

function rememberAudio(path: string): void {
  const dot = path.lastIndexOf('.')
  const extension = path.slice(dot)
  if (!AUDIO_EXTENSIONS.includes(extension)) return
  const stem = path.slice(0, dot)
  const known = audioPaths.get(stem)
  if (known && AUDIO_EXTENSIONS.indexOf(known.slice(known.lastIndexOf('.'))) < AUDIO_EXTENSIONS.indexOf(extension)) return
  audioPaths.set(stem, path)
}

/** True when the file is in the index (optional assets). */
export function has(path: string): boolean {
  return path in files
}

/** The URL of an indexed file, with its content hash so caches never serve a stale copy. */
export function url(path: string): string {
  const entry = files[path]
  if (!entry) throw new Error(`Asset not in the index: ${path}`)
  return `${base}${path}?v=${entry.hash}`
}

/** True when the pipeline made an audio file for this stem (path without extension). */
export function hasAudio(stem: string): boolean {
  return audioPaths.has(stem)
}

/** The URL of whichever audio file the pipeline made for this stem. */
export function audioUrl(stem: string): string {
  const path = audioPaths.get(stem)
  if (!path) throw new Error(`No audio file in the index for: ${stem}`)
  return url(path)
}

export async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(url(path))
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`)
  return (await response.json()) as T
}

export async function fetchBytes(path: string): Promise<ArrayBuffer> {
  const response = await fetch(url(path))
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`)
  return response.arrayBuffer()
}
