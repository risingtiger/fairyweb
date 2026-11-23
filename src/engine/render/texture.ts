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
import type * as Quads from './quads'

/** Tunables. */
export const Tuning = {
  /** Where three's Basis transcoder lives, relative to the page (scripts/build.ts copies it). */
  transcoderPath: './vendor/basis/',
} as const

/**
 * A loaded GPU texture plus the facts the renderer needs. Compare with `===`.
 * `gpu` is null only for textures made headless (tests). `repeatU`: sampled with repeat in U
 * (`loadRepeatingU`), the only kind a `wrapU` quad may use.
 */
export type Texture = {
  readonly name: string
  /** Size of mip level 0, pixels. */
  readonly width: number
  readonly height: number
  readonly gpu: ThreeTexture | null
  readonly repeatU: boolean
}

/** Made once from the renderer; loads KTX2 files through `Bundle`. */
export type Loader = { readonly renderer: WebGPURenderer | null; readonly ktx2: KTX2Loader | null }

/** Wraps a three texture (or nothing, headless) as a `Texture` (Swift `Texture.init(_:name:)`). */
export function create(gpu: ThreeTexture | null, name: string, width: number, height: number, repeatU = false): Texture {
  return { name, width, height, gpu, repeatU }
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
 *  per fragment, one binding per batch), so a looping strip is loaded as one. Its mips must have
 *  been built with wrapping edges (`toktx --wmode wrap`) so they tile as seamlessly as level 0. */
export function loadRepeatingU(loader: Loader, stem: string): Promise<Texture> {
  return loadWith(loader, stem, true)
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
  if (loader.ktx2 === null || loader.renderer === null) throw new Error(`Texture.load needs a renderer (${stem})`)
  const url = Bundle.url(`${stem}.ktx2`)
  const gpu = await loader.ktx2.loadAsync(url).catch((error: unknown) => {
    throw new Error(`Could not load texture ${stem}.ktx2: ${String(error)}`)
  })
  configure(gpu, repeatU)
  loader.renderer.initTexture(gpu)
  return create(gpu, stem, gpu.image.width as number, gpu.image.height as number, repeatU)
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
