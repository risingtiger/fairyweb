// Every master has its outputs, every reference resolves, and nothing shipped is stale.

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import * as Bundle from '../../src/engine/core/bundle'
import { outputsFor } from '../../scripts/assets/plan'
import { ruleFor } from '../../scripts/assets/settings'
import { ASSETS, list, master, masters as listMasters, MASTERS_REAL, NEEDS_MASTERS, NEEDS_OUTPUTS, OUTPUTS_REAL, readIndex, sha256, SOURCE } from './files'

const masters = listMasters()

test('every PNG master in scenes/ and sprites/ but the HUD pictures has a .ktx2; the HUD pictures ship as PNG', async () => {
  const { files } = await readIndex()
  const pngs = masters.filter((p) => /^(scenes|sprites)\/.*\.png$/.test(p))
  const hud = pngs.filter((p) => p.startsWith('sprites/hud/'))
  const missing = pngs.filter((p) => !hud.includes(p)).map((p) => p.replace(/\.png$/, '.ktx2')).filter((p) => !(p in files))
  expect(missing).toEqual([])
  expect(hud.length).toBe(6)
  expect(hud.filter((p) => !(p in files) || p.replace(/\.png$/, '.ktx2') in files)).toEqual([])
})

test('every master is covered by a rule and every output its rule names was made', async () => {
  const { files } = await readIndex()
  for (const path of masters) {
    const rule = ruleFor(path)
    expect({ path, covered: rule !== null }).toEqual({ path, covered: true })
    for (const output of rule!.actions.flatMap((action) => outputsFor(path, action))) {
      const made = output.startsWith('assets/') ? output.slice('assets/'.length) in files : Bun.file(join(ASSETS, '..', output)).size > 0
      expect({ output, made }).toEqual({ output, made: true })
    }
  }
})

test('every sprite sheet or atlas JSON has its texture (its "image", as .ktx2)', async () => {
  const { files } = await readIndex()
  const sheets = Object.keys(files).filter((p) => p.startsWith('sprites/') && p.endsWith('.json'))
  expect(sheets.length).toBeGreaterThan(30)
  for (const path of sheets) {
    const { image } = (await Bun.file(join(ASSETS, path)).json()) as { image: string }
    const texture = `${path.slice(0, path.lastIndexOf('/') + 1)}${image.replace(/\.png$/, '.ktx2')}`
    expect({ path, texture, present: texture in files }).toEqual({ path, texture, present: true })
  }
})

test('every sound in sounds.json is shipped, and Bundle finds it by stem', async () => {
  const { files } = await readIndex()
  Bundle.use('./assets/', files)
  const manifest = (await Bun.file(join(ASSETS, 'sounds/sounds.json')).json()) as { [name: string]: string[] }
  const names = Object.values(manifest).flat()
  expect(names.length).toBe(list(SOURCE, 'sounds/*.wav').length)
  for (const name of names) {
    expect(`sounds/${name}` in files).toBe(true)
    expect(Bundle.audioUrl(`sounds/${name.replace(/\.[a-z0-9]+$/, '')}`)).toBe(`./assets/sounds/${name}?v=${files[`sounds/${name}`]!.hash}`)
  }
})

test('every track in tracks.json is shipped, and Bundle finds it by stem', async () => {
  const { files } = await readIndex()
  Bundle.use('./assets/', files)
  const { tracks } = (await Bun.file(join(ASSETS, 'music/tracks.json')).json()) as { tracks: { file: string }[] }
  expect(tracks.length).toBe(list(SOURCE, 'music/*.mp3').length)
  for (const { file } of tracks) {
    expect(`music/${file}` in files).toBe(true)
    expect(Bundle.hasAudio(`music/${file.replace(/\.[a-z0-9]+$/, '')}`)).toBe(true)
  }
})

test('the manifests and credits differ from their masters only in the shipped file names', async () => {
  const shipped = await Bun.file(join(ASSETS, 'sounds/sounds.json')).text()
  const original = await Bun.file(join(SOURCE, 'sounds/sounds.json')).text()
  expect(shipped.replaceAll('.flac"', '.wav"')).toBe(JSON.stringify(JSON.parse(original), null, 2) + '\n')
  const credits = await Bun.file(join(ASSETS, 'sounds/CREDITS.md')).text()
  const originalCredits = await Bun.file(join(SOURCE, 'sounds/CREDITS.md')).text()
  const shippedNames = list(SOURCE, 'sounds/*.wav').map((p) => p.slice('sounds/'.length))
  expect(shippedNames.filter((name) => credits.includes(`→ ${name}`))).toEqual([])
  expect(shippedNames.filter((name) => !credits.includes(`→ ${name.replace(/\.wav$/, '.flac')}`))).toEqual([])
  expect(credits.replace(/([\w-]+-\d+)\.flac/g, '$1.wav')).toBe(originalCredits)
})

type Record = { [output: string]: { source: string; sourceHash: string; hash: string } }
const readRecord = async (): Promise<Record> => (await Bun.file(join(import.meta.dir, '../../scripts/assets/record.json')).json()) as Record

test('the build record lists exactly the indexed files', async () => {
  const { files } = await readIndex()
  const recorded = Object.keys(await readRecord()).filter((p) => p.startsWith('assets/')).map((p) => p.slice('assets/'.length)).sort()
  expect(recorded).toEqual(Object.keys(files).sort())
})

test.skipIf(!MASTERS_REAL)(`the build record matches the masters: no master changed since the last build${NEEDS_MASTERS}`, async () => {
  for (const [output, entry] of Object.entries(await readRecord())) {
    expect({ output, source: sha256(await master(entry.source)) }).toEqual({ output, source: entry.sourceHash })
  }
})

test.skipIf(!OUTPUTS_REAL)(`the build record matches the outputs: no output changed by hand${NEEDS_OUTPUTS}`, async () => {
  for (const [output, entry] of Object.entries(await readRecord())) {
    expect({ output, hash: sha256(await Bun.file(join(ASSETS, '..', output)).bytes()) }).toEqual({ output, hash: entry.hash })
  }
})
