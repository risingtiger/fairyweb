// Pixel work done before a texture is encoded: premultiplying alpha and building the mip chain
// from the premultiplied pixels (docs/ASSETS.md "Textures"). Mirrors the iOS loader, which
// premultiplies and then lets Metal build the mips (`TextureLoader.premultiplyAndMip`).

import type { Image } from './png'

/** rgb × alpha / 255, rounded to nearest; a fully transparent texel becomes (0, 0, 0, 0). */
export function premultiply(image: Image): Image {
  const src = image.rgba
  const out = new Uint8Array(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]!
    out[i] = scale(src[i]!, a)
    out[i + 1] = scale(src[i + 1]!, a)
    out[i + 2] = scale(src[i + 2]!, a)
    out[i + 3] = a
  }
  return { width: image.width, height: image.height, rgba: out }
}

/** Exact round(c × a / 255) in integers. */
function scale(c: number, a: number): number {
  const t = c * a + 128
  return ((t >> 8) + t) >> 8
}

/** Side lengths of a compressed texture's base level must be multiples of this (WebGPU, ASTC 4×4, BC7). */
export const BLOCK = 4

/** Rounds a side length up to whole blocks. */
export function blockAligned(size: number): number {
  return Math.ceil(size / BLOCK) * BLOCK
}

/**
 * Grows the image to whole 4 × 4 blocks by repeating its last column and row: WebGPU rejects a
 * block-compressed texture whose size is not a multiple of the block size. Repeating the edge
 * keeps clamp-to-edge filtering at the image's own border as it was.
 */
export function padToBlocks(image: Image): Image {
  const width = blockAligned(image.width)
  const height = blockAligned(image.height)
  if (width === image.width && height === image.height) return image
  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const from = Math.min(y, image.height - 1) * image.width * 4
    out.set(image.rgba.subarray(from, from + image.width * 4), y * width * 4)
    const last = from + (image.width - 1) * 4
    for (let x = image.width; x < width; x++) out.set(image.rgba.subarray(last, last + 4), (y * width + x) * 4)
  }
  return { width, height, rgba: out }
}

/** Levels in a full chain down to 1 × 1, as Metal and WebGPU count them. */
export function fullChainLength(width: number, height: number): number {
  return Math.floor(Math.log2(Math.max(width, height))) + 1
}

/** Size of mip `level`: each side halves, rounding down, never below 1. */
export function levelSize(width: number, height: number, level: number): { width: number; height: number } {
  return { width: Math.max(1, width >> level), height: Math.max(1, height >> level) }
}

/** RGBA as floats, 0–255: the mip chain is carried at full precision and rounded once per level. */
type Exact = { width: number; height: number; rgba: Float32Array }

/**
 * The image and `count - 1` successively halved copies (box filter, area-weighted for odd sizes).
 * Each level is averaged from the previous level's exact values, not its rounded bytes, so
 * rounding never accumulates down the chain.
 */
export function mipChain(base: Image, count: number): Image[] {
  const levels = [base]
  let exact: Exact = { width: base.width, height: base.height, rgba: Float32Array.from(base.rgba) }
  for (let level = 1; level < count; level++) {
    const { width, height } = levelSize(base.width, base.height, level)
    exact = average(exact, width, height)
    levels.push(toBytes(exact))
  }
  return levels
}

type Tap = { index: number; weight: number }

/**
 * Area-average resample to a smaller size: every output texel is the mean of the source area it
 * covers. On premultiplied input the result stays premultiplied (rgb never exceeds alpha) and
 * fully transparent areas stay (0, 0, 0, 0).
 */
export function downsample(src: Image, width: number, height: number): Image {
  return toBytes(average({ width: src.width, height: src.height, rgba: Float32Array.from(src.rgba) }, width, height))
}

function average(src: Exact, width: number, height: number): Exact {
  const across = taps(src.width, width)
  const down = taps(src.height, height)
  const rows = new Float32Array(width * src.height * 4)
  for (let y = 0; y < src.height; y++) filterRow(src.rgba, rows, y, src.width, width, across)
  const out = new Float32Array(width * height * 4)
  for (let y = 0; y < height; y++) filterColumn(rows, out, y, width, down[y]!)
  return { width, height, rgba: out }
}

function filterRow(src: Float32Array, rows: Float32Array, y: number, srcWidth: number, width: number, across: Tap[][]): void {
  for (let x = 0; x < width; x++) {
    let r = 0, g = 0, b = 0, a = 0
    for (const tap of across[x]!) {
      const at = (y * srcWidth + tap.index) * 4
      r += src[at]! * tap.weight
      g += src[at + 1]! * tap.weight
      b += src[at + 2]! * tap.weight
      a += src[at + 3]! * tap.weight
    }
    const to = (y * width + x) * 4
    rows[to] = r
    rows[to + 1] = g
    rows[to + 2] = b
    rows[to + 3] = a
  }
}

function filterColumn(rows: Float32Array, out: Float32Array, y: number, width: number, column: Tap[]): void {
  for (let x = 0; x < width; x++) {
    let r = 0, g = 0, b = 0, a = 0
    for (const tap of column) {
      const at = (tap.index * width + x) * 4
      r += rows[at]! * tap.weight
      g += rows[at + 1]! * tap.weight
      b += rows[at + 2]! * tap.weight
      a += rows[at + 3]! * tap.weight
    }
    const to = (y * width + x) * 4
    out[to] = r
    out[to + 1] = g
    out[to + 2] = b
    out[to + 3] = a
  }
}

/** Rounds to bytes. Rounding is monotonic, so rgb ≤ a survives it. */
function toBytes(exact: Exact): Image {
  const out = new Uint8Array(exact.rgba.length)
  for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.max(0, Math.round(exact.rgba[i]!)))
  return { width: exact.width, height: exact.height, rgba: out }
}

/** For each output index, the source indices it covers and their share of its area. */
function taps(srcSize: number, size: number): Tap[][] {
  const span = srcSize / size
  const out: Tap[][] = []
  for (let i = 0; i < size; i++) {
    const start = i * span
    const end = start + span
    const list: Tap[] = []
    for (let j = Math.floor(start); j < Math.ceil(end); j++) {
      const overlap = Math.min(end, j + 1) - Math.max(start, j)
      if (overlap > 1e-9) list.push({ index: j, weight: overlap / span })
    }
    out.push(list)
  }
  return out
}
