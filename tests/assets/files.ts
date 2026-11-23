// Shared helpers for the asset tests: where things are, reading them, and knowing whether Git LFS
// gave us the real bytes. CI checks out pointer files: the Pages job pulls only public/**, the
// branch check pulls nothing. Tests that need real bytes of a tree skip (and say so) when that
// tree holds pointers; tests that need only names and JSON always run.

import { openSync, readSync, closeSync } from 'node:fs'
import { join } from 'node:path'

export const ROOT = join(import.meta.dir, '../..')
export const SOURCE = join(ROOT, 'assets-src')
export const ASSETS = join(ROOT, 'public/assets')

export type Index = { files: { [path: string]: { bytes: number; hash: string } } }

export async function readIndex(): Promise<Index> {
  return (await Bun.file(join(ASSETS, 'index.json')).json()) as Index
}

/** Paths under `root` matching `glob`, sorted, '/'-separated, hidden files included. */
export function list(root: string, glob: string): string[] {
  return [...new Bun.Glob(glob).scanSync({ cwd: root, onlyFiles: true, dot: true })].map((p) => p.split('\\').join('/')).sort()
}

/** The masters the pipeline sees (it skips hidden files). */
export function masters(): string[] {
  return list(SOURCE, '**/*').filter((p) => !p.split('/').some((part) => part.startsWith('.')))
}

const POINTER = new TextEncoder().encode('version https://git-lfs.github.com/spec/v1')
const LFS_TYPES = /\.(png|ktx2|wav|flac|mp3)$/i

export function isPointer(bytes: Uint8Array): boolean {
  return bytes.length >= POINTER.length && POINTER.every((b, i) => bytes[i] === b)
}

function head(path: string): Uint8Array {
  const out = new Uint8Array(POINTER.length)
  const fd = openSync(path, 'r')
  const read = readSync(fd, out, 0, out.length, 0)
  closeSync(fd)
  return out.subarray(0, read)
}

/** True when every LFS-tracked file under `root` holds its real bytes rather than a pointer. */
function realTree(root: string): boolean {
  return list(root, '**/*').filter((p) => LFS_TYPES.test(p)).every((p) => !isPointer(head(join(root, p))))
}

export const MASTERS_REAL = realTree(SOURCE)
export const OUTPUTS_REAL = realTree(join(ROOT, 'public'))
// bun test does not list skipped tests by default: say once why some are skipped.
if (!MASTERS_REAL) console.warn('[assets tests] assets-src/ holds Git LFS pointers: checks against the masters\' bytes are skipped')
if (!OUTPUTS_REAL) console.warn('[assets tests] public/ holds Git LFS pointers: checks of the shipped files\' bytes are skipped')

/** Appended to a test's name when it is skipped, so the run says why. */
export const NEEDS_MASTERS = MASTERS_REAL ? '' : ' [skipped: assets-src/ holds Git LFS pointers]'
export const NEEDS_OUTPUTS = OUTPUTS_REAL ? '' : ' [skipped: public/ holds Git LFS pointers]'
export const NEEDS_BOTH = MASTERS_REAL && OUTPUTS_REAL ? '' : ' [skipped: Git LFS pointers in assets-src/ or public/]'

/** A master's bytes (call only from a test that is skipped when the masters are pointers). */
export async function master(path: string): Promise<Uint8Array> {
  return Bun.file(join(SOURCE, path)).bytes()
}

export function sha256(bytes: Uint8Array): string {
  return new Bun.CryptoHasher('sha256').update(bytes).digest('hex')
}
