// public/assets/index.json is exactly what is on disk (docs/ENGINE-API.md `Bundle`).

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { ASSETS, list, NEEDS_OUTPUTS, OUTPUTS_REAL, readIndex, sha256 } from './files'

test('the index lists every file under public/assets/ but itself, and nothing else', async () => {
  const { files } = await readIndex()
  const onDisk = list(ASSETS, '**/*').filter((p) => p !== 'index.json')
  expect(Object.keys(files).sort()).toEqual(onDisk)
})

test.skipIf(!OUTPUTS_REAL)(`every index entry has the file’s byte count and a hash that is a prefix of its SHA-256${NEEDS_OUTPUTS}`, async () => {
  const { files } = await readIndex()
  for (const [path, entry] of Object.entries(files)) {
    const bytes = await Bun.file(join(ASSETS, path)).bytes()
    expect({ path, bytes: bytes.length }).toEqual({ path, bytes: entry.bytes })
    expect(entry.hash).toMatch(/^[0-9a-f]{8,}$/)
    expect(sha256(bytes).startsWith(entry.hash)).toBe(true)
  }
})

test('no partial or hidden files were left behind', () => {
  const stray = list(ASSETS, '**/*').filter((p) => p.endsWith('.partial') || p.split('/').some((part) => part.startsWith('.')))
  expect(stray).toEqual([])
})
