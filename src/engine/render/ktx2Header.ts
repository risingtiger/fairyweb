// The sizes the asset pipeline records in a KTX2 file's key/value data. No Swift counterpart: iOS
// loaded PNGs at their own size. Layout: KTX 2.0 specification §3 (header at byte 0, key/value
// data offset and length at bytes 56 and 60); the pipeline's writer is scripts/assets/ktx2.ts.
//
// Block-compressed textures must be a multiple of 4 texels each way, so the pipeline grows other
// images. It records `fairyweb.size` = "WxH", the image's original size (what the game reasons
// in), and, when the image was resampled rather than padded, `fairyweb.content` = "WxH", the
// texels from the top-left that hold the image. Without it the image sits at its original size in
// the top-left and the rest repeats its last row and column.

/** A file's own size, the image's original size, and the texel rectangle holding the image. */
export type Sizes = {
  fileWidth: number
  fileHeight: number
  width: number
  height: number
  contentWidth: number
  contentHeight: number
}

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]
export const SIZE_KEY = 'fairyweb.size'
export const CONTENT_KEY = 'fairyweb.content'

/** Reads the sizes from a KTX2 file's bytes (before they are handed to a transcoder). Load time. */
export function readSizes(bytes: ArrayBuffer, name: string): Sizes {
  const data = new Uint8Array(bytes)
  if (data.length < 80 || !IDENTIFIER.every((b, i) => data[i] === b)) throw new Error(`${name}: not a KTX2 file`)
  const view = new DataView(bytes)
  const fileWidth = view.getUint32(20, true)
  const fileHeight = view.getUint32(24, true)
  const pairs = readKeyValues(data, view, view.getUint32(56, true), view.getUint32(60, true))
  const size = parseSize(pairs.get(SIZE_KEY)) ?? { width: fileWidth, height: fileHeight }
  const content = parseSize(pairs.get(CONTENT_KEY)) ?? size
  return { fileWidth, fileHeight, width: size.width, height: size.height, contentWidth: content.width, contentHeight: content.height }
}

function readKeyValues(data: Uint8Array, view: DataView, offset: number, length: number): Map<string, string> {
  const pairs = new Map<string, string>()
  const decoder = new TextDecoder()
  for (let at = offset; at + 4 <= offset + length; ) {
    const size = view.getUint32(at, true)
    const pair = data.subarray(at + 4, at + 4 + size)
    const nul = pair.indexOf(0)
    const value = pair.subarray(nul + 1)
    pairs.set(decoder.decode(pair.subarray(0, nul)), decoder.decode(value[value.length - 1] === 0 ? value.subarray(0, -1) : value))
    at += 4 + Math.ceil(size / 4) * 4
  }
  return pairs
}

/** "WxH" → sizes; null when absent or malformed. */
function parseSize(value: string | undefined): { width: number; height: number } | null {
  const match = /^(\d+)x(\d+)$/.exec(value ?? '')
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null
}
