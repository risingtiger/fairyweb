// What each shipped binary says about itself: the KTX2 headers (docs/ENGINE-API.md `Texture`) and
// the FLAC stream info of the sound effects. Needs the real bytes of public/ (and, for the
// comparisons with the masters, of assets-src/); skipped with a note when they are LFS pointers.

import { expect, test } from 'bun:test'
import { join } from 'node:path'
import * as Ktx2 from '../../scripts/assets/ktx2'
import * as Png from '../../scripts/assets/png'
import { ruleFor, type TextureSettings } from '../../scripts/assets/settings'
import * as Texture from '../../scripts/assets/texture'
import { ASSETS, list, master, MASTERS_REAL, NEEDS_BOTH, NEEDS_OUTPUTS, OUTPUTS_REAL } from './files'

const VK_FORMAT_UNDEFINED = 0 // Basis Universal files carry no Vulkan format

const textures = list(ASSETS, '**/*.ktx2')

function settingsFor(path: string): TextureSettings {
  const masterPath = path.replace(/\.ktx2$/, '.png')
  const action = ruleFor(masterPath)?.actions.find((a) => a.kind === 'texture')
  if (action?.kind !== 'texture') throw new Error(`${masterPath} has no texture rule`)
  return action.settings
}

test('there is one texture per PNG master in scenes/ and sprites/ outside the HUD', () => {
  expect(textures.length).toBe(67)
})

test.skipIf(!OUTPUTS_REAL).each(textures)(`%s: UASTC, zstd, linear, premultiplied, top-left, block-aligned, its settings${NEEDS_OUTPUTS}`, async (path) => {
  const bytes = await Bun.file(join(ASSETS, path)).bytes()
  const header = Ktx2.readHeader(bytes, path)
  const settings = settingsFor(path)
  const size = Ktx2.parseSize(header.keyValues.get(Ktx2.SIZE_KEY))
  if (size === null) throw new Error(`${path} has no ${Ktx2.SIZE_KEY}`)
  expect(header.vkFormat).toBe(VK_FORMAT_UNDEFINED)
  expect(header.colorModel).toBe(Ktx2.MODEL_UASTC)
  expect(header.supercompression).toBe(Ktx2.SUPERCOMPRESSION_ZSTD)
  expect(header.transfer).toBe(Ktx2.TRANSFER_LINEAR)
  expect(header.primaries).toBe(Ktx2.PRIMARIES_UNSPECIFIED)
  expect(header.flags & Ktx2.FLAG_ALPHA_PREMULTIPLIED).toBe(Ktx2.FLAG_ALPHA_PREMULTIPLIED)
  expect(header.keyValues.get('KTXorientation')).toBe('rd')
  expect(header.width).toBe(Math.ceil(size.width / 4) * 4)
  expect(header.height).toBe(Math.ceil(size.height / 4) * 4)
  if (settings.wrapU) expect(header.width).toBe(size.width)
  expect(header.levelCount).toBe(Texture.levelCount(size.width, size.height, settings))
  expect(header.levelCount).toBe(settings.mips === 'full' ? Math.floor(Math.log2(Math.max(header.width, header.height))) + 1 : 4)
  const params = header.keyValues.get('KTXwriterScParams') ?? ''
  expect(params).toContain(`--uastc-quality ${settings.quality}`)
  expect(params).toContain(`--zstd ${settings.zstd}`)
  expect(params.includes('--uastc-rdo-l')).toBe(settings.rdoLambda !== null)
  if (settings.rdoLambda !== null) expect(params).toContain(`--uastc-rdo-l ${settings.rdoLambda}`)
  expectLevelsInsideFile(bytes, header.levelCount)
})

test.skipIf(!(OUTPUTS_REAL && MASTERS_REAL)).each(textures)(`%s: fairyweb.size is its master's size${NEEDS_BOTH}`, async (path) => {
  const header = Ktx2.readHeader(await Bun.file(join(ASSETS, path)).bytes(), path)
  const masterPath = path.replace(/\.ktx2$/, '.png')
  expect(Ktx2.parseSize(header.keyValues.get(Ktx2.SIZE_KEY))).toEqual(Png.size(await master(masterPath), masterPath))
})

function expectLevelsInsideFile(bytes: Uint8Array, levels: number): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let level = 0; level < levels; level++) {
    const offset = Number(view.getBigUint64(80 + level * 24, true))
    const length = Number(view.getBigUint64(88 + level * 24, true))
    expect(length).toBeGreaterThan(0)
    expect(offset + length).toBeLessThanOrEqual(bytes.length)
  }
}

type StreamInfo = { rate: number; channels: number; bits: number; frames: number }

/** The STREAMINFO block of a FLAC file (it always comes first). */
function streamInfo(bytes: Uint8Array): StreamInfo {
  expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('fLaC')
  const at = 8 // "fLaC", then the block header
  const rate = (bytes[at + 10]! << 12) | (bytes[at + 11]! << 4) | (bytes[at + 12]! >> 4)
  const channels = ((bytes[at + 12]! >> 1) & 7) + 1
  const bits = (((bytes[at + 12]! & 1) << 4) | (bytes[at + 13]! >> 4)) + 1
  const frames = (bytes[at + 13]! & 15) * 2 ** 32 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(at + 14)
  return { rate, channels, bits, frames }
}

/** Format and sample frames of a PCM WAV master. */
function wavInfo(bytes: Uint8Array): StreamInfo {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let format = { rate: 0, channels: 0, bits: 0 }
  for (let at = 12; at < bytes.length; at += 8 + view.getUint32(at + 4, true)) {
    const id = new TextDecoder().decode(bytes.subarray(at, at + 4))
    if (id === 'fmt ') format = { channels: view.getUint16(at + 10, true), rate: view.getUint32(at + 12, true), bits: view.getUint16(at + 22, true) }
    if (id === 'data') return { ...format, frames: view.getUint32(at + 4, true) / (format.channels * format.bits / 8) }
  }
  throw new Error('no data chunk')
}

const flacs = list(ASSETS, 'sounds/*.flac')

test.skipIf(!OUTPUTS_REAL).each(flacs)(`%s: FLAC, 44.1 kHz mono 16-bit${NEEDS_OUTPUTS}`, async (path) => {
  const info = streamInfo(await Bun.file(join(ASSETS, path)).bytes())
  expect({ rate: info.rate, channels: info.channels, bits: info.bits }).toEqual({ rate: 44100, channels: 1, bits: 16 })
  expect(info.frames).toBeGreaterThan(0)
})

test.skipIf(!(OUTPUTS_REAL && MASTERS_REAL)).each(flacs)(`%s: the master WAV's rate, channels, depth and length${NEEDS_BOTH}`, async (path) => {
  const shipped = streamInfo(await Bun.file(join(ASSETS, path)).bytes())
  expect(shipped).toEqual(wavInfo(await master(path.replace(/\.flac$/, '.wav'))))
})
