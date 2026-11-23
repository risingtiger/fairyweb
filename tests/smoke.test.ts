import { afterAll, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../scripts/build'

// A private out dir, so the test never races the dev server over dist/.
const out = join(await mkdtemp(join(tmpdir(), 'fairyweb-')), 'dist')
const outputs = await build({ outdir: out })
const html = await Bun.file(join(out, 'index.html')).text()

afterAll(() => rm(join(out, '..'), { recursive: true, force: true }))

test('the built page uses no root-absolute URLs', () => {
  expect(html).not.toContain('href="/')
  expect(html).not.toContain('src="/')
})

test('every file the built page references exists', () => {
  const references = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]!)
  expect(references.length).toBeGreaterThan(0)
  for (const reference of references) expect(existsSync(join(out, reference))).toBe(true)
})

test('every script ends with a relative sourceMappingURL', async () => {
  const scripts = outputs.filter((path) => path.endsWith('.js'))
  expect(scripts.length).toBeGreaterThan(0)
  for (const script of scripts) {
    expect(await Bun.file(script).text()).toMatch(/\n\/\/# sourceMappingURL=[\w.-]+\.js\.map\n?$/)
  }
})

test('the Basis transcoder is copied', () => {
  expect(existsSync(join(out, 'vendor/basis/basis_transcoder.js'))).toBe(true)
  expect(existsSync(join(out, 'vendor/basis/basis_transcoder.wasm'))).toBe(true)
})
