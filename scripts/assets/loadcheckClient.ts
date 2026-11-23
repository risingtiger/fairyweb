// The page side of scripts/assets/loadcheck.ts (see there). Dev tool: it imports three directly,
// which game code outside src/engine/ must not do.

import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import {
  type CompressedTexture,
  ColorManagement,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NearestFilter,
  NodeMaterial,
  NoToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  RenderTarget,
  Scene,
  UnsignedByteType,
  WebGPURenderer,
} from 'three/webgpu'
import * as Ktx2 from './ktx2'
import type { Expectations, TextureExpectation } from './loadcheck'

const FORMATS: { [format: number]: string } = {
  37808: 'ASTC 4x4', 36492: 'BC7', 37496: 'ETC2 RGBA', 37492: 'ETC2 RGB', 33779: 'BC3', 33776: 'BC1', 1023: 'RGBA8',
}
const CELL = 80
const GRID_COLUMNS = 16
const BACKGROUND = vec3(0.47, 0.71, 0.94)

type TextureResult = {
  path: string; ok: boolean; problems: string[]; format: string; width: number; height: number; levels: number
  colorSpace: string; premultiplyAlpha: boolean; psnr: number; maxDiff: number; rowsTopFirst: boolean; ms: number
}
type SoundResult = { path: string; ok: boolean; frames: number; expectedFrames: number | null; maxDiff: number | null
  onset: number; expectedOnset: number | null; ms: number }
/** Decoders scale 16-bit samples by 1/32768 or 1/32767; anything beyond one step is a real difference. */
const ONE_STEP = 1 / 32767 + 1e-7
/** First sample louder than −50 dBFS: where the sound starts. */
const ONSET = 0.00316

function onsetOf(samples: Float32Array): number {
  return samples.findIndex((s) => Math.abs(s) > ONSET)
}

ColorManagement.enabled = false
const status = document.querySelector<HTMLDivElement>('#status')!
const out = document.querySelector<HTMLDivElement>('#out')!
const canvas = document.querySelector<HTMLCanvasElement>('#grid')!
const renderer = new WebGPURenderer({ canvas, antialias: false })
renderer.outputColorSpace = LinearSRGBColorSpace
renderer.toneMapping = NoToneMapping
const camera = new OrthographicCamera(-1, 1, 1, -1, -1, 1)
const quad = new Mesh(new PlaneGeometry(2, 2))
const scene = new Scene().add(quad)
const errors: string[] = []

/** Draws `map` with its top-left texel at the top-left of the target: uv = offset + (u, 1 − v) × scale. */
function material(map: CompressedTexture, offset: { x: number; y: number }, scale: { x: number; y: number },
                  over: boolean): NodeMaterial {
  const m = new NodeMaterial()
  const sample = texture(map, vec2(uv().x, uv().y.oneMinus()).mul(uniform(vec2(scale.x, scale.y))).add(uniform(vec2(offset.x, offset.y))))
  m.fragmentNode = over ? vec4(sample.rgb.add(BACKGROUND.mul(sample.a.oneMinus())), 1) : sample
  return m
}

async function checkTexture(loader: KTX2Loader, e: TextureExpectation, hash: string, grid: RenderTarget | null,
                            cell: number): Promise<TextureResult> {
  const started = performance.now()
  const bytes = await (await fetch(`./site/assets/${e.path}?v=${hash}`)).arrayBuffer()
  const size = Ktx2.readHeader(new Uint8Array(bytes), e.path).keyValues.get(Ktx2.SIZE_KEY)
  const map = await new Promise<CompressedTexture>((resolve, reject) => loader.parse(bytes, resolve, reject))
  const problems: string[] = []
  if (size !== e.size) problems.push(`${Ktx2.SIZE_KEY} is ${size}, expected ${e.size}`)
  const levels = map.mipmaps?.length ?? 0
  if (map.image.width !== e.width || map.image.height !== e.height) problems.push(`size ${map.image.width}×${map.image.height}`)
  if (levels !== e.levels) problems.push(`${levels} levels, expected ${e.levels}`)
  map.mipmaps?.forEach((level, i) => {
    if (level.width !== Math.max(1, e.width >> i) || level.height !== Math.max(1, e.height >> i)) problems.push(`level ${i} is ${level.width}×${level.height}`)
  })
  if (map.colorSpace !== '' && map.colorSpace !== LinearSRGBColorSpace) problems.push(`colour space ${map.colorSpace}`)
  if (!map.premultiplyAlpha) problems.push('not flagged premultiplied')
  const compare = await compareCrop(map, e)
  if (compare.psnr < 30) problems.push(`crop PSNR ${compare.psnr.toFixed(1)} dB`)
  if (grid !== null) drawThumbnail(map, e, grid, cell)
  map.dispose()
  return { path: e.path, ok: problems.length === 0, problems, format: FORMATS[map.format] ?? String(map.format),
    width: map.image.width, height: map.image.height, levels, colorSpace: map.colorSpace || 'NoColorSpace',
    premultiplyAlpha: map.premultiplyAlpha, ...compare, ms: performance.now() - started }
}

/** Renders level 0's crop 1:1 with nearest sampling, reads it back, compares with the master's crop. */
async function compareCrop(map: CompressedTexture, e: TextureExpectation): Promise<{ psnr: number; maxDiff: number; rowsTopFirst: boolean }> {
  const { x, y, size } = e.crop
  map.minFilter = NearestFilter
  map.magFilter = NearestFilter
  map.needsUpdate = true
  const target = new RenderTarget(size, size, { type: UnsignedByteType, depthBuffer: false })
  quad.material = material(map, { x: x / e.width, y: y / e.height }, { x: size / e.width, y: size / e.height }, false)
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  const read = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size)) as Uint8Array
  renderer.setRenderTarget(null)
  target.dispose()
  const master = new Uint8Array(await (await fetch(`./master-crop?path=${e.path}&x=${x}&y=${y}&size=${size}`)).arrayBuffer())
  const topFirst = difference(read, master, size, false)
  const bottomFirst = difference(read, master, size, true)
  const best = topFirst.se <= bottomFirst.se ? topFirst : bottomFirst
  return { psnr: 10 * Math.log10((255 * 255) / Math.max(1e-9, best.se / read.length)), maxDiff: best.max, rowsTopFirst: best === topFirst }
}

function difference(read: Uint8Array, master: Uint8Array, size: number, flip: boolean): { se: number; max: number } {
  let se = 0
  let max = 0
  for (let row = 0; row < size; row++) {
    const from = (flip ? size - 1 - row : row) * size * 4
    for (let i = 0; i < size * 4; i++) {
      const d = read[from + i]! - master[row * size * 4 + i]!
      se += d * d
      max = Math.max(max, Math.abs(d))
    }
  }
  return { se, max }
}

/** A minified copy (default trilinear filtering: it samples the mip chain) on a sky-blue cell. */
function drawThumbnail(map: CompressedTexture, e: TextureExpectation, grid: RenderTarget, cell: number): void {
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  const fit = Math.min(CELL / e.width, CELL / e.height)
  const w = Math.max(1, Math.round(e.width * fit))
  const h = Math.max(1, Math.round(e.height * fit))
  quad.material = material(map, { x: 0, y: 0 }, { x: 1, y: 1 }, true)
  renderer.setRenderTarget(grid)
  grid.viewport.set((cell % GRID_COLUMNS) * CELL, Math.floor(cell / GRID_COLUMNS) * CELL, w, h)
  renderer.autoClear = false
  renderer.render(scene, camera)
  renderer.autoClear = true
  renderer.setRenderTarget(null)
}

function present(grid: RenderTarget): void {
  const m = new NodeMaterial()
  m.fragmentNode = texture(grid.texture, vec2(uv().x, uv().y.oneMinus()))
  quad.material = m
  renderer.render(scene, camera)
}

async function checkSound(path: string, master: string | null, hash: string): Promise<SoundResult> {
  const started = performance.now()
  const bytes = await (await fetch(`./site/assets/${path}?v=${hash}`)).arrayBuffer()
  const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes)
  const samples = buffer.getChannelData(0)
  if (master === null) {
    return { path, ok: buffer.length > 0, frames: buffer.length, expectedFrames: null, maxDiff: null, onset: onsetOf(samples),
      expectedOnset: null, ms: performance.now() - started }
  }
  const expected = new Float32Array(await (await fetch(`./master-samples?path=${master}`)).arrayBuffer())
  let maxDiff = 0
  for (let i = 0; i < Math.min(expected.length, samples.length); i++) maxDiff = Math.max(maxDiff, Math.abs(samples[i]! - expected[i]!))
  const onset = onsetOf(samples)
  const expectedOnset = onsetOf(expected)
  return { path, ok: samples.length === expected.length && onset === expectedOnset && maxDiff <= ONE_STEP, frames: samples.length,
    expectedFrames: expected.length, maxDiff, onset, expectedOnset, ms: performance.now() - started }
}

/** Music streams through <audio>: the element must read its metadata. */
function checkStreaming(path: string, hash: string): Promise<{ path: string; ok: boolean; duration: number }> {
  return new Promise((resolve) => {
    const element = new Audio()
    element.preload = 'metadata'
    element.onloadedmetadata = () => resolve({ path, ok: element.duration > 0, duration: element.duration })
    element.onerror = () => resolve({ path, ok: false, duration: 0 })
    element.src = `./site/assets/${path}?v=${hash}`
  })
}

async function texturePass(name: string, loader: KTX2Loader, expect: Expectations, files: Index, grid: RenderTarget | null) {
  const results: TextureResult[] = []
  for (const [i, e] of expect.textures.entries()) {
    status.textContent = `${name}: ${e.path}`
    results.push(await checkTexture(loader, e, files[e.path]!.hash, grid, i))
  }
  return { name, config: { ...loader.workerConfig }, results }
}

type Index = { [path: string]: { bytes: number; hash: string } }

async function main(): Promise<void> {
  await renderer.init()
  const device = (renderer.backend as unknown as { device?: GPUDevice }).device
  device?.addEventListener('uncapturederror', (event) => errors.push((event as GPUUncapturedErrorEvent).error.message))
  const expect = (await (await fetch('./expect.json')).json()) as Expectations
  const files = ((await (await fetch('./site/assets/index.json')).json()) as { files: Index }).files
  const native = new KTX2Loader().setTranscoderPath('./site/vendor/basis/').detectSupport(renderer)
  const grid = new RenderTarget(CELL * GRID_COLUMNS, CELL * Math.ceil(expect.textures.length / GRID_COLUMNS), { type: UnsignedByteType, depthBuffer: false })
  const passes = [await texturePass('native', native, expect, files, grid)]
  if (native.workerConfig.astcSupported && native.workerConfig.bptcSupported) {
    const bc7 = new KTX2Loader().setTranscoderPath('./site/vendor/basis/').detectSupport(renderer)
    bc7.workerConfig = { ...bc7.workerConfig, astcSupported: false }
    passes.push(await texturePass('forced BC7', bc7, expect, files, null))
  }
  present(grid)
  status.textContent = 'audio…'
  const sounds = await Promise.all(expect.sounds.map((s) => checkSound(s.path, s.master, files[s.path]!.hash)))
  const mp3s = await Promise.all(expect.music.map((path) => checkSound(path, null, files[path]!.hash)))
  const streaming = await Promise.all(expect.music.filter((p) => p.startsWith('music/')).map((path) => checkStreaming(path, files[path]!.hash)))
  const report = { userAgent: navigator.userAgent, backend: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2',
    features: [...(device?.features ?? [])].filter((f) => f.startsWith('texture-compression')), passes, sounds, mp3s, streaming, errors }
  await fetch('./report', { method: 'POST', body: JSON.stringify(report) })
  show(report.passes, sounds, mp3s, streaming)
}

function show(passes: { name: string; results: TextureResult[] }[], sounds: SoundResult[], mp3s: SoundResult[],
              streaming: { ok: boolean }[]): void {
  const lines = passes.map((p) => {
    const bad = p.results.filter((r) => !r.ok)
    const formats = [...new Set(p.results.map((r) => r.format))].join(', ')
    const worst = Math.min(...p.results.map((r) => r.psnr)).toFixed(1)
    return `<p class="${bad.length ? 'bad' : 'good'}">${p.name}: ${p.results.length - bad.length}/${p.results.length} textures ok as ${formats}; worst crop PSNR ${worst} dB${bad.map((r) => `<br>${r.path}: ${r.problems.join('; ')}`).join('')}</p>`
  })
  const audio = [sounds, mp3s, streaming].map((list, i) => `<p class="${list.every((r) => r.ok) ? 'good' : 'bad'}">${['FLAC sfx sample-exact', 'MP3 decoded', 'music streams'][i]}: ${list.filter((r) => r.ok).length}/${list.length}</p>`)
  out.innerHTML = lines.join('') + audio.join('') + `<p class="${errors.length ? 'bad' : 'good'}">WebGPU errors: ${errors.length}</p>`
  status.textContent = 'done'
}

main().catch((error: unknown) => {
  status.textContent = `FAILED: ${String(error)}`
  void fetch('./report', { method: 'POST', body: JSON.stringify({ failed: String(error), errors }) })
})
