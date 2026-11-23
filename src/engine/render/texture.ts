// Port of FairyWings/Engine/Render/TextureLoader.swift
//
// iOS decoded PNGs with MTKTextureLoader and premultiplied them on the GPU at load. On the web the
// asset pipeline does that work at build time: every texture is a KTX2 file (Basis UASTC or ETC1S,
// zstd), already premultiplied, flagged linear (never sRGB-decoded), top-left origin, mips inside.
// three's KTX2Loader transcodes it to ASTC (iPad), BC7 (desktop) or whatever the GPU takes.
import {
  ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping,
  UnsignedByteType,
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
} as const

/**
 * A loaded GPU texture plus the facts the renderer needs. Compare with `===`.
 *
 * `width`/`height` are the image's original size (what iOS reports, what game code reasons in);
 * the file may be larger (block compression wants multiples of 4, see `ktx2Header.ts`). Game code
 * passes texture coordinates in 0…1 of the original image; `Quads` multiplies them by
 * `uMax`/`vMax`, the share of the file the image fills (both 1 for most files), when it writes a
 * quad. `gpu` is null only for textures made headless (tests). `repeatU`: sampled with repeat in U
 * (`loadRepeatingU`), the only kind a `wrapU` quad may use (its `uMax` is always 1).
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
  disposed: boolean
}

/** Made once from the renderer; loads KTX2 files through `Bundle`. */
export type Loader = { readonly renderer: WebGPURenderer | null; readonly ktx2: KTX2Loader | null }

/** Wraps a three texture (or nothing, headless) as a `Texture` (Swift `Texture.init(_:name:)`). */
export function create(
  gpu: ThreeTexture | null, name: string, width: number, height: number, repeatU = false, uMax = 1, vMax = 1,
): Texture {
  return { name, width, height, uMax, vMax, gpu, repeatU, disposed: false }
}

/** The renderer comes from `Quads` (headless quads make a loader that cannot load). */
export function createLoader(r: Quads.Quads): Loader {
  if (r.renderer === null) return { renderer: null, ktx2: null }
  const ktx2 = new KTX2Loader().setTranscoderPath(Tuning.transcoderPath).detectSupport(r.renderer)
  return { renderer: r.renderer, ktx2 }
}

/** Loads `stem + '.ktx2'` (e.g. 'scenes/meadow/sky') and uploads it to the GPU now, so the first
 *  frame that draws it does not pay for the upload. Clamp to edge in U and V. */
export function load(loader: Loader, stem: string): Promise<Texture> {
  return loadWith(loader, stem, false)
}

/** Like `load`, but the texture repeats in U (clamp in V): parallax layers, drawn with `wrapU`.
 *  iOS chose a repeat sampler per quad; on the web the sampler belongs to the texture (one sample
 *  per fragment, one binding per batch), so a looping strip is loaded as one. The pipeline builds
 *  such files a whole multiple of 4 wide (resampled, so `uMax` is 1) with mips made with wrapping
 *  edges, so they tile as seamlessly as level 0. */
export function loadRepeatingU(loader: Loader, stem: string): Promise<Texture> {
  return loadWith(loader, stem, true)
}

/** Frees the GPU texture (a level's textures go when the next level takes over; iOS relied on ARC).
 *  Drawing it afterwards is an Error. Event time. */
export function dispose(texture: Texture): void {
  if (texture.disposed) return
  texture.disposed = true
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
  const path = `${stem}.ktx2`
  const bytes = await Bundle.fetchBytes(path)
  // The sizes first: parsing hands the bytes to a worker.
  const sizes = Ktx2Header.readSizes(bytes, path)
  const uMax = sizes.contentWidth / sizes.fileWidth
  const vMax = sizes.contentHeight / sizes.fileHeight
  if (repeatU && uMax !== 1) throw new Error(`${path} repeats in U but its image does not fill the file's width`)
  const gpu = await new Promise<ThreeTexture>((resolve, reject) => {
    ktx2.parse(bytes, resolve, (error: unknown) => reject(new Error(`Could not decode ${path}: ${String(error)}`)))
  })
  configure(gpu, repeatU)
  loader.renderer.initTexture(gpu)
  return create(gpu, stem, sizes.width, sizes.height, repeatU, uMax, vMax)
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
