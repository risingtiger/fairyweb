// Browser load check of the pipeline's outputs (docs/ASSETS.md "Verification"). Dev tool, not part
// of the build. Start the site (`PORT=3105 bun server.ts`), then `bun scripts/assets/loadcheck.ts`
// and open http://localhost:3106/ in a WebGPU browser. The page loads every KTX2 in the index with
// three's KTX2Loader, checks what the transcoder made, draws a crop of level 0 on the GPU and
// compares the read-back texels with the premultiplied master; it decodes every audio file with
// Web Audio and compares the FLAC sound effects sample by sample with their WAV masters. Results
// are shown on the page and POSTed back here (printed, and written to $REPORT if set).
//
// It proxies the site from $ORIGIN (default http://localhost:3105), so what loads is exactly what
// server.ts serves from dist/.

import { join } from 'node:path'
import * as Ktx2 from './ktx2'
import * as Pixels from './pixels'
import * as Png from './png'
import { ruleFor } from './settings'
import * as Texture from './texture'

const PORT = Number(process.env.PORT ?? 3106)
const ORIGIN = process.env.ORIGIN ?? 'http://localhost:3105'
const SOURCE = join(import.meta.dir, '../../assets-src')
const CROP = 256

/** `width`/`height`: the KTX2's (block-aligned); `size`: the master's, as recorded under `fairyweb.size`. */
export type TextureExpectation = { path: string; width: number; height: number; size: string; levels: number; crop: Crop }
export type Crop = { x: number; y: number; size: number }
export type SoundExpectation = { path: string; master: string }
export type Expectations = { textures: TextureExpectation[]; sounds: SoundExpectation[]; music: string[] }

const HTML = `<!doctype html><meta charset="utf-8"><title>Asset load check</title>
<style>body{font:13px ui-monospace,monospace;background:#111;color:#ddd;margin:16px}canvas{display:block;margin:8px 0}
.bad{color:#f66}.good{color:#6f6}td{padding:0 8px}</style>
<h1>Asset load check</h1><div id="status">starting…</div><canvas id="grid" width="1280" height="640"></canvas><div id="out"></div>
<script type="module" src="./check.js"></script>`

const decoded = new Map<string, Png.Image>()

async function premultipliedMaster(path: string): Promise<Png.Image> {
  const known = decoded.get(path)
  if (known) return known
  const image = Pixels.premultiply(Png.decode(await Bun.file(join(SOURCE, path)).bytes(), path))
  decoded.set(path, image)
  return image
}

/** The square window with the most covered (alpha > 0) texels: where alpha edges and colour live. */
function busiestCrop(image: Png.Image): Crop {
  const size = Math.min(CROP, image.width, image.height)
  let best = { x: 0, y: 0, size }
  let bestCount = -1
  const step = 64
  for (let y = 0; y + size <= image.height; y += step) {
    for (let x = 0; x + size <= image.width; x += step) {
      const count = coveredTexels(image, x, y, size)
      if (count > bestCount) [best, bestCount] = [{ x, y, size }, count]
    }
  }
  return best
}

function coveredTexels(image: Png.Image, x0: number, y0: number, size: number): number {
  let count = 0
  for (let y = y0; y < y0 + size; y += 4) {
    for (let x = x0; x < x0 + size; x += 4) {
      const a = image.rgba[(y * image.width + x) * 4 + 3]!
      if (a > 0 && a < 255) count += 4
      else if (a === 255) count += 1
    }
  }
  return count
}

async function expectations(): Promise<Expectations> {
  const masters = await Array.fromAsync(new Bun.Glob('{scenes,sprites}/**/*.png').scan({ cwd: SOURCE }))
  const textures: TextureExpectation[] = []
  for (const path of masters.sort()) {
    const action = ruleFor(path)?.actions.find((a) => a.kind === 'texture')
    if (action?.kind !== 'texture') continue
    const image = await premultipliedMaster(path)
    textures.push({ path: path.replace(/\.png$/, '.ktx2'), width: Pixels.blockAligned(image.width),
      height: Pixels.blockAligned(image.height), size: Ktx2.sizeValue(image.width, image.height), levels: Texture.levelCount(image.width, image.height, action.settings), crop: busiestCrop(image) })
  }
  const wavs = await Array.fromAsync(new Bun.Glob('sounds/*.wav').scan({ cwd: SOURCE }))
  const sounds = wavs.sort().map((master) => ({ path: master.replace(/\.wav$/, '.flac'), master }))
  const music = (await Array.fromAsync(new Bun.Glob('{music,voice}/*.mp3').scan({ cwd: SOURCE }))).sort()
  return { textures, sounds, music }
}

async function masterCrop(url: URL): Promise<Response> {
  const path = url.searchParams.get('path')!.replace(/\.ktx2$/, '.png')
  const [x, y, size] = ['x', 'y', 'size'].map((key) => Number(url.searchParams.get(key)))
  const image = await premultipliedMaster(path)
  const out = new Uint8Array(size! * size! * 4)
  for (let row = 0; row < size!; row++) {
    const at = ((y! + row) * image.width + x!) * 4
    out.set(image.rgba.subarray(at, at + size! * 4), row * size! * 4)
  }
  return new Response(out)
}

/** A 16-bit PCM WAV master's samples as 32-bit floats (s / 32768, what decoders produce). */
async function masterSamples(url: URL): Promise<Response> {
  const bytes = await Bun.file(join(SOURCE, url.searchParams.get('path')!)).bytes()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let at = 12; at < bytes.length; at += 8 + view.getUint32(at + 4, true)) {
    if (String.fromCharCode(...bytes.subarray(at, at + 4)) !== 'data') continue
    const count = view.getUint32(at + 4, true) / 2
    const out = new Float32Array(count)
    for (let i = 0; i < count; i++) out[i] = view.getInt16(at + 8 + i * 2, true) / 32768
    return new Response(out)
  }
  throw new Error('no data chunk')
}

async function client(): Promise<Response> {
  const result = await Bun.build({ entrypoints: [join(import.meta.dir, 'loadcheckClient.ts')], target: 'browser' })
  if (!result.success) throw new AggregateError(result.logs, 'loadcheck client failed to build')
  return new Response(await result.outputs[0]!.text(), { headers: { 'Content-Type': 'text/javascript' } })
}

async function report(request: Request): Promise<Response> {
  const text = await request.text()
  console.log(text)
  if (process.env.REPORT) await Bun.write(process.env.REPORT, text)
  return new Response('ok')
}

async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url)
  if (url.pathname === '/') return new Response(HTML, { headers: { 'Content-Type': 'text/html' } })
  if (url.pathname === '/check.js') return client()
  if (url.pathname === '/expect.json') return Response.json(await expectations())
  if (url.pathname === '/master-crop') return masterCrop(url)
  if (url.pathname === '/master-samples') return masterSamples(url)
  if (url.pathname === '/report') return report(request)
  if (url.pathname.startsWith('/site/')) return fetch(`${ORIGIN}/${url.pathname.slice(6)}${url.search}`)
  return new Response('Not found', { status: 404 })
}

Bun.serve({ port: PORT, hostname: 'localhost', fetch: handle })
console.log(`[loadcheck] http://localhost:${PORT}/ (site proxied from ${ORIGIN})`)
