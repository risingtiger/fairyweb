// The sizes the asset pipeline records in a KTX2 file's key/value data. No Swift counterpart: iOS
// loaded PNGs at their own size. Layout: KTX 2.0 specification §3 (header at byte 0, key/value
// data offset and length at bytes 56 and 60); the pipeline's writer is scripts/assets/ktx2.ts.
//
// Block-compressed textures must be a multiple of 4 texels each way, so the pipeline grows other
// images: the image stays at its original size in the top-left and the extra columns and rows
// repeat its last ones. It records `fairyweb.size` = "WxH", the image's original size (what the
// game reasons in), on every file.

/** A file's own size and the image's original size inside it (from the top-left). A missing key or
 *  a malformed key/value block is an Error. */
export type Sizes = { fileWidth: number; fileHeight: number; width: number; height: number }

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]
export const SIZE_KEY = 'fairyweb.size'

/** Reads the sizes from a KTX2 file's bytes (before they are handed to a transcoder). Load time. */
export function readSizes(bytes: ArrayBuffer, name: string): Sizes {
  const data = new Uint8Array(bytes)
  if (data.length < 80 || !IDENTIFIER.every((b, i) => data[i] === b)) throw new Error(`${name}: not a KTX2 file`)
  const view = new DataView(bytes)
  const fileWidth = view.getUint32(20, true)
  const fileHeight = view.getUint32(24, true)
  const pairs = readKeyValues(data, view, view.getUint32(56, true), view.getUint32(60, true), name)
  const size = parseSize(pairs.get(SIZE_KEY))
  if (size === null) throw new Error(`${name}: no valid ${SIZE_KEY} key (every pipeline file carries one)`)
  if (size.width > fileWidth || size.height > fileHeight) throw new Error(`${name}: ${SIZE_KEY} is larger than the file`)
  return { fileWidth, fileHeight, width: size.width, height: size.height }
}

function readKeyValues(data: Uint8Array, view: DataView, offset: number, length: number, name: string): Map<string, string> {
  const pairs = new Map<string, string>()
  const decoder = new TextDecoder()
  const end = offset + length
  if (end > data.length) throw new Error(`${name}: key/value data runs past the end of the file`)
  for (let at = offset; at + 4 <= end; ) {
    const size = view.getUint32(at, true)
    if (at + 4 + size > end) throw new Error(`${name}: malformed key/value data`)
    const pair = data.subarray(at + 4, at + 4 + size)
    const nul = pair.indexOf(0)
    if (nul <= 0) throw new Error(`${name}: malformed key/value data`)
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
