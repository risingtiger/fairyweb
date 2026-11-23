// The pipeline's own pieces: PNG in/out, premultiplying, padding, mips, KTX2 patching, manifests.

import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as Ktx2 from '../../scripts/assets/ktx2'
import * as Manifest from '../../scripts/assets/manifest'
import * as Pixels from '../../scripts/assets/pixels'
import * as Png from '../../scripts/assets/png'
import * as Plan from '../../scripts/assets/plan'
import { ruleFor } from '../../scripts/assets/settings'
import * as Texture from '../../scripts/assets/texture'
import { ASSETS, NEEDS_OUTPUTS, OUTPUTS_REAL } from './files'

const image = (width: number, height: number, texels: number[]): Png.Image => ({ width, height, rgba: new Uint8Array(texels) })

test('PNG encode then decode gives the same RGBA', () => {
  const rgba = Array.from({ length: 5 * 3 * 4 }, (_, i) => (i * 37) % 256)
  expect(Png.decode(Png.encode(image(5, 3, rgba)), 'test')).toEqual(image(5, 3, rgba))
})

test('premultiplying rounds to nearest and clears fully transparent texels', () => {
  const out = Pixels.premultiply(image(3, 1, [255, 128, 1, 128, 200, 100, 50, 0, 255, 255, 255, 255]))
  expect([...out.rgba]).toEqual([128, 64, 1, 128, 0, 0, 0, 0, 255, 255, 255, 255])
  for (let c = 0; c < 256; c += 5) {
    for (let a = 0; a < 256; a += 3) {
      expect(Pixels.premultiply(image(1, 1, [c, c, c, a])).rgba[0]).toBe(Math.round((c * a) / 255))
    }
  }
})

test('padding to whole blocks repeats the last column and row', () => {
  const src = image(1, 2, [1, 2, 3, 4, 5, 6, 7, 8])
  const out = Pixels.padToBlocks(src)
  expect([out.width, out.height]).toEqual([4, 4])
  expect([...out.rgba.subarray(0, 16)]).toEqual([1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4])
  expect([...out.rgba.subarray(48, 64)]).toEqual([5, 6, 7, 8, 5, 6, 7, 8, 5, 6, 7, 8, 5, 6, 7, 8])
  expect(Pixels.padToBlocks(image(4, 4, new Array(64).fill(9)))).toEqual(image(4, 4, new Array(64).fill(9)))
})

test('mips are averaged from exact values, not from the previous level’s rounded bytes', () => {
  const dark = Pixels.mipChain(image(4, 1, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]), 3)
  // Exact: level 1 = (0, 0.5), level 2 = 0.25 → 0. Rounding level 1 to bytes (0, 1) would give 0.5 → 1.
  expect([...dark[2]!.rgba]).toEqual([0, 0, 0, 0])
})

test('mips halve rounding down, average areas, and keep premultiplied texels valid', () => {
  const src = Pixels.premultiply(image(5, 3, Array.from({ length: 60 }, (_, i) => (i * 97 + 13) % 256)))
  const chain = Pixels.mipChain(src, Pixels.fullChainLength(5, 3))
  expect(chain.map((level) => [level.width, level.height])).toEqual([[5, 3], [2, 1], [1, 1]])
  for (const level of chain) {
    for (let i = 0; i < level.rgba.length; i += 4) {
      expect(Math.max(level.rgba[i]!, level.rgba[i + 1]!, level.rgba[i + 2]!)).toBeLessThanOrEqual(level.rgba[i + 3]!)
    }
  }
  const even = Pixels.downsample(image(2, 2, [0, 0, 0, 0, 100, 100, 100, 100, 200, 0, 0, 200, 40, 40, 40, 40]), 1, 1)
  expect([...even.rgba]).toEqual([85, 35, 35, 85])
})

test.skipIf(!OUTPUTS_REAL)(`the size key is appended as the last key/value pair without moving any level’s data${NEEDS_OUTPUTS}`, async () => {
  const path = join(ASSETS, 'sprites/wings/wings.ktx2')
  const before = await Bun.file(path).bytes()
  const after = Ktx2.appendKeyValue(before, 'zz.test', 'hello')
  const header = Ktx2.readHeader(after, 'test')
  expect([...header.keyValues.keys()].at(-1)).toBe('zz.test')
  expect(header.keyValues.get('zz.test')).toBe('hello')
  const a = new DataView(before.buffer, before.byteOffset)
  const b = new DataView(after.buffer, after.byteOffset)
  for (let level = 0; level < header.levelCount; level++) {
    const length = Number(a.getBigUint64(88 + level * 24, true))
    const from = Number(a.getBigUint64(80 + level * 24, true))
    const to = Number(b.getBigUint64(80 + level * 24, true))
    expect(after.subarray(to, to + length)).toEqual(before.subarray(from, from + length))
  }
  expect(() => Ktx2.appendKeyValue(before, 'A.sorts.first', 'x')).toThrow()
})

test('manifests get the encoded names and refuse a name with no master', () => {
  const text = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value))
  const out = Manifest.rewrite(text({ jump: ['jump-1.wav'], title: 'x.y' }), 'sounds.json', { 'jump-1.wav': 'jump-1.flac' })
  expect(JSON.parse(new TextDecoder().decode(out))).toEqual({ jump: ['jump-1.flac'], title: 'x.y' })
  expect(() => Manifest.rewrite(text(['gone.wav']), 'sounds.json', {})).toThrow('gone.wav')
})

test('the settings table sends each kind of master where docs/ASSETS.md says', () => {
  const kinds = (path: string): string[] => ruleFor(path)?.actions.map((a) => a.kind) ?? []
  expect(kinds('sprites/fairy/fairy.png')).toEqual(['texture'])
  expect(kinds('sprites/hud/star.png')).toEqual(['copy'])
  expect(kinds('sounds/CREDITS.md')).toEqual(['credits'])
  const wraps = (path: string): boolean => ruleFor(path)?.actions.some((a) => a.kind === 'texture' && a.settings.wrapU) ?? false
  expect(['sky', 'hills', 'forest', 'ground'].every((name) => wraps(`scenes/meadow/${name}.png`))).toBe(true)
  expect(wraps('scenes/castle/castle-sky.png') || wraps('sprites/fairy/fairy.png')).toBe(false)
  expect(kinds('scenes/meadow/sky.png')).toEqual(['texture'])
  expect(kinds('sounds/jump-1.wav')).toEqual(['audio'])
  expect(kinds('music/rejoicing.mp3')).toEqual(['copy'])
  expect(kinds('sounds/sounds.json')).toEqual(['manifest'])
  expect(kinds('voice/README.md')).toEqual(['skip'])
  expect(ruleFor('sprites/new/new.tga')).toBeNull()
})

test('the build stops when a sheet JSON names an image that is not a texture master beside it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'fairyweb-plan-'))
  try {
    await Bun.write(join(root, 'sprites/wings/wings.json'), JSON.stringify({ image: 'wings.png', frames: {} }))
    await Bun.write(join(root, 'scenes/tree/tree.json'), JSON.stringify({ segments: [] }))
    await expect(Plan.plan(root, await Plan.listMasters(root))).rejects.toThrow('sprites/wings/wings.json names the image "wings.png"')
    await Bun.write(join(root, 'sprites/wings/wings.png'), Png.encode(image(4, 4, new Array(64).fill(0))))
    expect((await Plan.plan(root, await Plan.listMasters(root))).length).toBe(3)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a texture drawn wrapping in U must not need padding in width', async () => {
  const settings = { quality: 2, rdoLambda: 1, zstd: 19, mips: 'full' as const, wrapU: true }
  const png = Png.encode(image(6, 4, new Array(96).fill(255)))
  await expect(Texture.encode(png, 'scenes/meadow/sky.png', settings, tmpdir())).rejects.toThrow('wrapping in U')
})
