// Decodes a few shipped textures back to pixels and holds them against their masters: the
// headers can be right while the pixels are wrong (mirrored, channels swapped, mips built before
// premultiplying). Local only: needs `ktx` on PATH and the real bytes of both trees.

import { afterAll, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as Pixels from '../../scripts/assets/pixels'
import * as Png from '../../scripts/assets/png'
import { ASSETS, master, MASTERS_REAL, OUTPUTS_REAL } from './files'

const HAS_KTX = Bun.which('ktx') !== null
const READY = HAS_KTX && MASTERS_REAL && OUTPUTS_REAL
const WHY = READY ? '' : HAS_KTX ? ' [skipped: Git LFS pointers in assets-src/ or public/]' : ' [skipped: ktx is not on PATH]'

/** Small sheets: two block-aligned, one padded (363 × 493 → 364 × 496). */
const SAMPLES = ['sprites/wings/wings', 'sprites/wings-purple/wings-purple', 'sprites/twinkle-wings/twinkle-wings']
const MIN_PSNR = 30
/**
 * UASTC leaves a few edge texels with rgb above alpha: on these three, 1–3 texels reach 21–22
 * at every UASTC quality level (measured q2–q4, with and without RDO). The renderer clamps
 * `rgb = min(rgb, a)`. A texture that was never premultiplied has rgb far above alpha on every soft edge.
 */
const SOFT_RGB_OVER_ALPHA = 20
const MAX_SHARE_OVER_SOFT = 1e-4
const MAX_RGB_OVER_ALPHA = 32

const scratch = READY ? mkdtempSync(join(tmpdir(), 'fairyweb-decode-')) : ''
afterAll(() => {
  if (scratch !== '') rmSync(scratch, { recursive: true, force: true })
})

/** Level `level` of a shipped texture, transcoded to RGBA8 by ktx (what ASTC hardware samples). */
async function decoded(stem: string, level: number, width: number, height: number): Promise<Png.Image> {
  const out = join(scratch, `${stem.replaceAll('/', '_')}-${level}.raw`)
  const child = Bun.spawn(['ktx', 'extract', '--transcode', 'rgba8', '--raw', '--level', String(level), join(ASSETS, `${stem}.ktx2`), out],
    { stdout: 'ignore', stderr: 'pipe' })
  if ((await child.exited) !== 0) throw new Error(await new Response(child.stderr).text())
  return { width, height, rgba: await Bun.file(out).bytes() }
}

/** PSNR over the master's covered texels (alpha > 0), all four channels, inside the master's own area. */
function coveredPsnr(reference: Png.Image, image: Png.Image, width: number, height: number): number {
  let squared = 0
  let count = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * reference.width + x) * 4
      if (reference.rgba[at + 3] === 0) continue
      for (let c = 0; c < 4; c++) squared += (reference.rgba[at + c]! - image.rgba[at + c]!) ** 2
      count += 4
    }
  }
  return 10 * Math.log10((255 * 255) / (squared / count))
}

function rgbOverAlpha(image: Png.Image): { worst: number; shareOverSoft: number } {
  let worst = 0
  let over = 0
  for (let i = 0; i < image.rgba.length; i += 4) {
    const excess = Math.max(image.rgba[i]!, image.rgba[i + 1]!, image.rgba[i + 2]!) - image.rgba[i + 3]!
    worst = Math.max(worst, excess)
    if (excess > SOFT_RGB_OVER_ALPHA) over++
  }
  return { worst, shareOverSoft: over / (image.rgba.length / 4) }
}

/** Mean squared error between two images over the texels where `a` and `b` disagree by more than 2. */
function errorWhereTheyDiffer(image: Png.Image, a: Png.Image, b: Png.Image): { toA: number; toB: number; texels: number } {
  let toA = 0
  let toB = 0
  let texels = 0
  for (let i = 0; i < image.rgba.length; i += 4) {
    let differ = false
    for (let c = 0; c < 4; c++) differ ||= Math.abs(a.rgba[i + c]! - b.rgba[i + c]!) > 2
    if (!differ) continue
    for (let c = 0; c < 4; c++) {
      toA += (image.rgba[i + c]! - a.rgba[i + c]!) ** 2
      toB += (image.rgba[i + c]! - b.rgba[i + c]!) ** 2
    }
    texels++
  }
  return { toA: toA / texels, toB: toB / texels, texels }
}

test.skipIf(!READY).each(SAMPLES)(`%s decodes to its premultiplied master, premultiplied before its mips${WHY}`, async (stem) => {
  const straight = Png.decode(await master(`${stem}.png`), stem)
  const padded = Pixels.padToBlocks(straight)
  const reference = Pixels.mipChain(Pixels.padToBlocks(Pixels.premultiply(straight)), 2)
  const level0 = await decoded(stem, 0, padded.width, padded.height)
  expect(coveredPsnr(reference[0]!, level0, straight.width, straight.height)).toBeGreaterThanOrEqual(MIN_PSNR)
  const excess = rgbOverAlpha(level0)
  expect(excess.worst).toBeLessThanOrEqual(MAX_RGB_OVER_ALPHA)
  expect(excess.shareOverSoft).toBeLessThan(MAX_SHARE_OVER_SOFT)
  // The other order: mips of the straight pixels, premultiplied afterwards. Darker at soft edges.
  const reversed = Pixels.premultiply(Pixels.mipChain(padded, 2)[1]!)
  const level1 = await decoded(stem, 1, reference[1]!.width, reference[1]!.height)
  const { toA, toB, texels } = errorWhereTheyDiffer(level1, reference[1]!, reversed)
  expect(texels).toBeGreaterThan(100)
  expect(toA).toBeLessThan(toB)
})
