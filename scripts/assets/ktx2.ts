// Reads (and patches one flag of) a KTX2 container's header and data format descriptor.
// Layout: KTX 2.0 specification §3 (header, index) and the Khronos Data Format spec (DFD basic block).

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]

export const SUPERCOMPRESSION_ZSTD = 2
export const MODEL_UASTC = 166
export const MODEL_ETC1S = 163
export const TRANSFER_LINEAR = 1
export const TRANSFER_SRGB = 2
export const PRIMARIES_UNSPECIFIED = 0
export const FLAG_ALPHA_PREMULTIPLIED = 1

export type Header = {
  vkFormat: number
  width: number
  height: number
  levelCount: number
  supercompression: number
  colorModel: number
  primaries: number
  transfer: number
  flags: number
  /** The key/value pairs, values as text without their trailing NUL. */
  keyValues: Map<string, string>
}

/** Byte offset of the DFD basic block's colour model byte (after dfdTotalSize and two descriptor words). */
function dfdOffset(view: DataView): number {
  return view.getUint32(48, true) + 4 + 8
}

export function readHeader(bytes: Uint8Array, name: string): Header {
  if (!IDENTIFIER.every((b, i) => bytes[i] === b)) throw new Error(`${name}: not a KTX2 file`)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const dfd = dfdOffset(view)
  return {
    vkFormat: view.getUint32(12, true),
    width: view.getUint32(20, true),
    height: view.getUint32(24, true),
    levelCount: view.getUint32(40, true),
    supercompression: view.getUint32(44, true),
    colorModel: bytes[dfd]!,
    primaries: bytes[dfd + 1]!,
    transfer: bytes[dfd + 2]!,
    flags: bytes[dfd + 3]!,
    keyValues: readKeyValues(bytes, view.getUint32(56, true), view.getUint32(60, true)),
  }
}

function readKeyValues(bytes: Uint8Array, offset: number, length: number): Map<string, string> {
  const out = new Map<string, string>()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder()
  for (let at = offset; at < offset + length; ) {
    const size = view.getUint32(at, true)
    const pair = bytes.subarray(at + 4, at + 4 + size)
    const nul = pair.indexOf(0)
    const value = pair.subarray(nul + 1)
    out.set(decoder.decode(pair.subarray(0, nul)), decoder.decode(value.at(-1) === 0 ? value.subarray(0, -1) : value))
    at += 4 + Math.ceil(size / 4) * 4
  }
  return out
}

/**
 * Sets the DFD's "alpha premultiplied" flag in place (`ktx create` has no option for it). The
 * flag is metadata only: three's KTX2Loader copies it to `texture.premultiplyAlpha`.
 */
export function markPremultiplied(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const at = dfdOffset(view) + 3
  bytes[at] = bytes[at]! | FLAG_ALPHA_PREMULTIPLIED
}

/** The key under which the pipeline records a texture's own size before block padding. */
export const SIZE_KEY = 'fairyweb.size'

/** `SIZE_KEY`'s value: the master's size, "<width>x<height>" (e.g. "1536x507"). */
export function sizeValue(width: number, height: number): string {
  return `${width}x${height}`
}

/** Parses `SIZE_KEY`'s value; null when absent or malformed. */
export function parseSize(value: string | undefined): { width: number; height: number } | null {
  const match = /^(\d+)x(\d+)$/.exec(value ?? '')
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null
}

/**
 * Returns a copy with one key/value pair appended to the key/value data (`ktx create` cannot add
 * custom keys). Every byte after the key/value data moves down, so the level offsets move with it;
 * that is only legal without supercompression global data and with supercompressed levels (which
 * need no alignment). The key must sort after every existing key (the spec keeps them sorted).
 */
export function appendKeyValue(bytes: Uint8Array, key: string, value: string): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const levelCount = Math.max(1, view.getUint32(40, true))
  if (view.getUint32(44, true) === 0) throw new Error('appendKeyValue needs a supercompressed file')
  if (view.getBigUint64(72, true) !== 0n) throw new Error('appendKeyValue cannot move supercompression global data')
  const header = readHeader(bytes, key)
  if ([...header.keyValues.keys()].some((existing) => existing >= key)) throw new Error(`key ${key} would not sort last`)
  const entry = keyValueEntry(key, value)
  const kvdEnd = view.getUint32(56, true) + view.getUint32(60, true)
  const out = new Uint8Array(bytes.length + entry.length)
  out.set(bytes.subarray(0, kvdEnd))
  out.set(entry, kvdEnd)
  out.set(bytes.subarray(kvdEnd), kvdEnd + entry.length)
  const outView = new DataView(out.buffer)
  outView.setUint32(60, view.getUint32(60, true) + entry.length, true)
  for (let level = 0; level < levelCount; level++) {
    const at = 80 + level * 24
    outView.setBigUint64(at, view.getBigUint64(at, true) + BigInt(entry.length), true)
  }
  return out
}

/** keyAndValueByteLength, key, NUL, value, NUL, padded to 4 bytes. */
function keyValueEntry(key: string, value: string): Uint8Array {
  const text = new TextEncoder().encode(`${key}\0${value}\0`)
  const out = new Uint8Array(4 + Math.ceil(text.length / 4) * 4)
  new DataView(out.buffer).setUint32(0, text.length, true)
  out.set(text, 4)
  return out
}
