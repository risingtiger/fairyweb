// PNG master → KTX2 texture (docs/ENGINE-API.md `Texture`): premultiplied before anything else,
// grown to whole 4 × 4 blocks (edge repeated; the master's own size is kept under `fairyweb.size`),
// mips built from those pixels, Basis UASTC + zstd, linear transfer, unspecified primaries (three's
// KTX2Loader then gives NoColorSpace), top-left origin, premultiplied flag set.

import { join } from 'node:path'
import * as Ktx2 from './ktx2'
import * as Pixels from './pixels'
import * as Png from './png'
import { run } from './run'
import type { TextureSettings } from './settings'

export const KTX = 'ktx'

/** Level count of the texture made from a master of this size under `settings.mips`. */
export function levelCount(width: number, height: number, settings: TextureSettings): number {
  const full = Pixels.fullChainLength(Pixels.blockAligned(width), Pixels.blockAligned(height))
  return settings.mips === 'full' ? full : Math.min(settings.mips, full)
}

/** Encodes `source` (PNG bytes) to KTX2 bytes. `scratch` is an empty folder this call may fill. */
export async function encode(source: Uint8Array, name: string, settings: TextureSettings, scratch: string): Promise<Uint8Array> {
  const master = Pixels.premultiply(Png.decode(source, name))
  if (settings.wrapU && master.width % Pixels.BLOCK !== 0) {
    throw new Error(`${name} is drawn wrapping in U (wrapU in scripts/assets/settings.ts) but is ${master.width} px wide: ` +
      `padding it to whole ${Pixels.BLOCK}-texel blocks would put repeated texels inside the wrap. Make the master's width a multiple of ${Pixels.BLOCK}.`)
  }
  const image = Pixels.padToBlocks(master)
  const levels = Pixels.mipChain(image, levelCount(master.width, master.height, settings))
  const inputs = await writeLevels(levels, scratch)
  const output = join(scratch, 'out.ktx2')
  await run([KTX, 'create', ...createArgs(image.width, image.height, levels.length, settings), ...inputs, output])
  const encoded = await Bun.file(output).bytes()
  Ktx2.markPremultiplied(encoded)
  const bytes = Ktx2.appendKeyValue(encoded, Ktx2.SIZE_KEY, Ktx2.sizeValue(master.width, master.height))
  await Bun.write(output, bytes)
  await run([KTX, 'validate', output])
  return bytes
}

async function writeLevels(levels: Png.Image[], scratch: string): Promise<string[]> {
  const paths = levels.map((_, i) => join(scratch, `level${i}.rgba`))
  await Promise.all(levels.map((level, i) => Bun.write(paths[i]!, level.rgba)))
  return paths
}

/** The `ktx create` options; the level files and the output follow them. */
export function createArgs(width: number, height: number, levels: number, settings: TextureSettings): string[] {
  return [
    '--format', 'R8G8B8A8_UNORM', '--raw', '--width', String(width), '--height', String(height),
    '--levels', String(levels),
    '--assign-tf', 'linear', '--assign-primaries', 'none', '--assign-texcoord-origin', 'top-left',
    '--encode', 'uastc', '--uastc-quality', String(settings.quality), ...rdoArgs(settings.rdoLambda),
    '--zstd', String(settings.zstd),
    // One thread per encoder: the build runs one encoder per core, and output stays deterministic.
    '--threads', '1',
  ]
}

function rdoArgs(lambda: number | null): string[] {
  if (lambda === null) return []
  // --uastc-rdo-m: single-threaded RDO, which makes the output deterministic.
  return ['--uastc-rdo', '--uastc-rdo-l', String(lambda), '--uastc-rdo-m']
}
