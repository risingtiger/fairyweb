// PNG in and out, just enough for the asset pipeline: 8-bit RGB or RGBA, not interlaced (every
// master is one of those). Decoding hands back straight-alpha RGBA bytes exactly as stored: no
// gamma, no colour profile, which is what the iOS loader (`.SRGB: false`) does too.

import { deflateSync, inflateSync } from 'node:zlib'

export type Image = { width: number; height: number; rgba: Uint8Array }

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const COLOR_RGB = 2
const COLOR_RGBA = 6

type Header = { width: number; height: number; channels: number }

/** Decodes a PNG file's bytes to RGBA. Throws on anything but 8-bit RGB/RGBA, non-interlaced. */
export function decode(bytes: Uint8Array, name: string): Image {
  if (!SIGNATURE.every((b, i) => bytes[i] === b)) throw new Error(`${name}: not a PNG`)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let header: Header | null = null
  const idat: Uint8Array[] = []
  for (let at = 8; at < bytes.length; ) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(bytes[at + 4]!, bytes[at + 5]!, bytes[at + 6]!, bytes[at + 7]!)
    const data = bytes.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') header = readHeader(data, name)
    if (type === 'IDAT') idat.push(data)
    if (type === 'IEND') break
    at += 12 + length
  }
  if (header === null || idat.length === 0) throw new Error(`${name}: PNG has no IHDR or IDAT`)
  const filtered = new Uint8Array(inflateSync(Buffer.concat(idat)))
  return { width: header.width, height: header.height, rgba: unfilter(filtered, header, name) }
}

function readHeader(data: Uint8Array, name: string): Header {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const depth = data[8]
  const color = data[9]
  const interlace = data[12]
  if (depth !== 8) throw new Error(`${name}: PNG bit depth ${depth} (only 8 is supported)`)
  if (interlace !== 0) throw new Error(`${name}: interlaced PNG (not supported)`)
  if (color !== COLOR_RGB && color !== COLOR_RGBA) throw new Error(`${name}: PNG colour type ${color} (only RGB/RGBA)`)
  return { width: view.getUint32(0), height: view.getUint32(4), channels: color === COLOR_RGB ? 3 : 4 }
}

/** Reverses the per-row filters and widens RGB to RGBA (alpha 255). */
function unfilter(data: Uint8Array, header: Header, name: string): Uint8Array {
  const { width, height, channels } = header
  const stride = width * channels
  if (data.length !== height * (stride + 1)) throw new Error(`${name}: PNG image data has the wrong length`)
  const rows = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = data[y * (stride + 1)]!
    const line = data.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    unfilterRow(rows, y * stride, line, filter, stride, channels, y > 0, name)
  }
  return channels === 4 ? rows : widen(rows, width * height)
}

function unfilterRow(out: Uint8Array, at: number, line: Uint8Array, filter: number, stride: number,
                     bpp: number, hasUp: boolean, name: string): void {
  const up = at - stride
  for (let i = 0; i < stride; i++) {
    const a = i >= bpp ? out[at + i - bpp]! : 0
    const b = hasUp ? out[up + i]! : 0
    const c = hasUp && i >= bpp ? out[up + i - bpp]! : 0
    out[at + i] = (line[i]! + predict(filter, a, b, c, name)) & 255
  }
}

function predict(filter: number, a: number, b: number, c: number, name: string): number {
  if (filter === 0) return 0
  if (filter === 1) return a
  if (filter === 2) return b
  if (filter === 3) return (a + b) >> 1
  if (filter === 4) return paeth(a, b, c)
  throw new Error(`${name}: unknown PNG filter ${filter}`)
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  return pb <= pc ? b : c
}

function widen(rgb: Uint8Array, pixels: number): Uint8Array {
  const rgba = new Uint8Array(pixels * 4)
  for (let i = 0; i < pixels; i++) {
    rgba[i * 4] = rgb[i * 3]!
    rgba[i * 4 + 1] = rgb[i * 3 + 1]!
    rgba[i * 4 + 2] = rgb[i * 3 + 2]!
    rgba[i * 4 + 3] = 255
  }
  return rgba
}

/** Reads only the size from a PNG's header (the first 24 bytes are enough). */
export function size(bytes: Uint8Array, name: string): { width: number; height: number } {
  if (!SIGNATURE.every((b, i) => bytes[i] === b)) throw new Error(`${name}: not a PNG`)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

/** Encodes RGBA as an 8-bit RGBA PNG (filter 0 on every row). Used for the page icons. */
export function encode(image: Image): Uint8Array {
  const { width, height, rgba } = image
  const stride = width * 4
  const raw = new Uint8Array(height * (stride + 1))
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1)
  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  ihdr.set([8, COLOR_RGBA, 0, 0, 0], 8)
  const idat = new Uint8Array(deflateSync(raw, { level: 9 }))
  return Buffer.concat([new Uint8Array(SIGNATURE), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))])
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

const CRC_TABLE = makeCrcTable()

function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 255]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
