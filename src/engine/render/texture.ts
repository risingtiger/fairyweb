// Port of FairyWings/Engine/Render/TextureLoader.swift
//
// iOS decoded PNGs with MTKTextureLoader and premultiplied them on the GPU at load. On the web the
// asset pipeline does that work at build time: every texture is a KTX2 file (Basis UASTC or ETC1S,
// zstd), already premultiplied, flagged linear (never sRGB-decoded), top-left origin, mips inside.
// three's KTX2Loader transcodes it to ASTC (iPad), BC7 (desktop) or whatever the GPU takes.
import {
  ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RGBA_ASTC_4x4_Format,
  RGBA_BPTC_Format, RGBA_ETC2_EAC_Format, RepeatWrapping, UnsignedByteType,
} from 'three/webgpu'
import type { Texture as ThreeTexture, WebGPURenderer } from 'three/webgpu'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import * as Bundle from '../core/bundle'
import * as Ktx2Header from './ktx2Header'
import type * as Quads from './quads'

/** Tunables. */
export const Tuning = {
  /** Where three's Basis transcoder lives, relative to the page (scripts/build.ts copies it). */
  transcoderPath: './vendor/basis/',
  /** Transcoder workers. Each keeps a WASM heap as large as its largest job (atlases up to
   *  4928 × 3072) for as long as the loader lives; three's default is 4. */
  workerLimit: 2,
} as const

/**
 * A loaded GPU texture plus the facts the renderer needs. Compare with `===`.
 *
 * `width`/`height` are the image's original size (what iOS reports, what game code reasons in);
 * the file may be larger (block compression wants multiples of 4, see `ktx2Header.ts`). Game code
 * passes texture coordinates in 0…1 of the original image; `Quads` multiplies them by
 * `uMax`/`vMax`, the share of the file the image fills (both 1 for most files), when it writes a
 * quad. `gpu` is null only for textures made headless (tests). `repeatU`: sampled with repeat in U
 * (`loadRepeatingU`), the only kind a `wrapU` quad may use (its `uMax` is 1, checked at load).
 * Every field is read-only to game code; `disposed` is written by `dispose` alone.
 */
export type Texture = {
  readonly name: string
  /** The image's original size, pixels. */
  readonly width: number
  readonly height: number
  readonly uMax: number
  readonly vMax: number
  readonly gpu: ThreeTexture | null
  readonly repeatU: boolean
  /** Set by `dispose`; drawing it afterwards is an Error. */
  readonly disposed: boolean
}

/** Made once from the renderer; loads KTX2 files through `Bundle`. `disposed`: its transcoder
 *  workers are gone (`disposeLoader`); loading with it is an Error. */
export type Loader = {
  readonly renderer: WebGPURenderer | null
  readonly ktx2: KTX2Loader | null
  readonly disposed: boolean
}

/** The fields this module writes. */
type MutableTexture = { -readonly [K in keyof Texture]: Texture[K] }
type MutableLoader = { -readonly [K in keyof Loader]: Loader[K] }

/** The GPU formats transcoding has picked, logged once each per session. */
const loggedFormats = new Set<number>()

/** Wraps a three texture (or nothing, headless) as a `Texture` (Swift `Texture.init(_:name:)`). */
export function create(
  gpu: ThreeTexture | null, name: string, width: number, height: number, repeatU = false, uMax = 1, vMax = 1,
): Texture {
  return { name, width, height, uMax, vMax, gpu, repeatU, disposed: false }
}

/** The renderer comes from `Quads` (headless quads make a loader that cannot load). */
export function createLoader(r: Quads.Quads): Loader {
  if (r.renderer === null) return { renderer: null, ktx2: null, disposed: false }
  const ktx2 = new KTX2Loader().setTranscoderPath(Tuning.transcoderPath).setWorkerLimit(Tuning.workerLimit)
    .detectSupport(r.renderer)
  return { renderer: r.renderer, ktx2, disposed: false }
}

/** Ends the loader's transcoder workers and their WASM heaps (call once a level has loaded; make a
 *  new loader for the next one). Textures already loaded are unaffected. Event time. */
export function disposeLoader(loader: Loader): void {
  if (loader.disposed) return
  const writable: MutableLoader = loader
  writable.disposed = true
  if (loader.ktx2 !== null) loader.ktx2.dispose()
}

/** Loads `stem + '.ktx2'` (e.g. 'scenes/meadow/sky') and uploads it to the GPU now, so the first
 *  frame that draws it does not pay for the upload. Clamp to edge in U and V. */
export function load(loader: Loader, stem: string): Promise<Texture> {
  return loadWith(loader, stem, false)
}

/** Like `load`, but the texture repeats in U (clamp in V): parallax layers, drawn with `wrapU`.
 *  iOS chose a repeat sampler per quad; on the web the sampler belongs to the texture (one sample
 *  per fragment, one binding per batch), so a looping strip is loaded as one. Its width must need no
 *  padding (`uMax` 1; the pipeline refuses otherwise) and its mips are made with wrapping edges, so
 *  it tiles as seamlessly as level 0. */
export function loadRepeatingU(loader: Loader, stem: string): Promise<Texture> {
  return loadWith(loader, stem, true)
}

/** Frees the GPU texture (a level's textures go when the next level takes over; iOS relied on ARC).
 *  Drawing it afterwards is an Error. Event time. */
export function dispose(texture: Texture): void {
  if (texture.disposed) return
  const writable: MutableTexture = texture
  writable.disposed = true
  if (texture.gpu !== null) texture.gpu.dispose()
}

/** A texture made from premultiplied RGBA bytes, top row first (pictures made at run time, and the
 *  byte-exact readback checks). No mips. Headless loaders make one with no GPU texture. */
export function fromBytes(loader: Loader, name: string, width: number, height: number, bytes: Uint8Array, repeatU = false): Texture {
  if (loader.renderer === null) return create(null, name, width, height, repeatU)
  const gpu = new DataTexture(bytes, width, height, RGBAFormat, UnsignedByteType)
  configure(gpu, repeatU)
  gpu.needsUpdate = true
  loader.renderer.initTexture(gpu)
  return create(gpu, name, width, height, repeatU)
}

async function loadWith(loader: Loader, stem: string, repeatU: boolean): Promise<Texture> {
  const ktx2 = loader.ktx2
  if (ktx2 === null || loader.renderer === null) throw new Error(`Texture.load needs a renderer (${stem})`)
  if (loader.disposed) throw new Error(`Texture.load with a disposed loader (${stem}); make a new one`)
  const path = `${stem}.ktx2`
  const bytes = await Bundle.fetchBytes(path)
  // The sizes first: parsing hands the bytes to a worker.
  const sizes = Ktx2Header.readSizes(bytes, path)
  const uMax = sizes.width / sizes.fileWidth
  const vMax = sizes.height / sizes.fileHeight
  if (repeatU && uMax !== 1) throw new Error(`${path} repeats in U but was padded in width (the pipeline must not do that)`)
  const gpu = await new Promise<ThreeTexture>((resolve, reject) => {
    ktx2.parse(bytes, resolve, (error: unknown) => reject(new Error(`Could not decode ${path}: ${String(error)}`)))
  })
  configure(gpu, repeatU)
  logFormatOnce(gpu)
  loader.renderer.initTexture(gpu)
  releaseCpuCopy(loader.renderer, gpu)
  return create(gpu, stem, sizes.width, sizes.height, repeatU, uMax, vMax)
}

/** Says which GPU format transcoding chose, once per format: an uncompressed RGBA result (no
 *  ASTC/BC/ETC2 on this GPU) takes 4× the memory and should not pass unnoticed. */
function logFormatOnce(gpu: ThreeTexture): void {
  if (loggedFormats.has(gpu.format)) return
  loggedFormats.add(gpu.format)
  const name = gpu.format === RGBA_ASTC_4x4_Format ? 'ASTC 4×4' : gpu.format === RGBA_BPTC_Format ? 'BC7'
    : gpu.format === RGBA_ETC2_EAC_Format ? 'ETC2' : gpu.format === RGBAFormat ? 'uncompressed RGBA (4× the memory)'
    : `three format ${gpu.format}`
  console.log(`[texture] KTX2 files transcode to ${name}`)
}

/**
 * Drops the transcoded mip data from the JS heap once WebGPU has it (`initTexture` wrote it with
 * `queue.writeTexture`, which copies). three r187 reads `mipmaps[i].data` only to upload, and
 * uploads again only when the texture's version changes, which never happens after load; its
 * memory stats fall back to width × height without the data. The entries keep their width and
 * height. The WebGL2 fallback keeps the data (its context can be lost and restored).
 */
function releaseCpuCopy(renderer: WebGPURenderer, gpu: ThreeTexture): void {
  if (!('isWebGPUBackend' in renderer.backend)) return
  const mipmaps = gpu.mipmaps as { data: unknown }[]
  for (const mipmap of mipmaps) mipmap.data = null
}

/** Bytes reach the shader untouched (no colour space), linear filtering with linear mip blending,
 *  mips from the file (never generated here). */
function configure(gpu: ThreeTexture, repeatU: boolean): void {
  gpu.colorSpace = NoColorSpace
  gpu.wrapS = repeatU ? RepeatWrapping : ClampToEdgeWrapping
  gpu.wrapT = ClampToEdgeWrapping
  gpu.magFilter = LinearFilter
  gpu.minFilter = gpu.mipmaps.length > 1 ? LinearMipmapLinearFilter : LinearFilter
  gpu.generateMipmaps = false
  gpu.flipY = false
  gpu.anisotropy = 1
}
