// Port of FairyWings/Engine/Render/QuadRenderer.swift (the GPU half: endFrame's encoding, prepare,
// encode, ensureGlowTextures, and the drawable size the iOS host kept current)
//
// How a frame reaches the GPU:
// - `quads.ts` writes views, gaps and quads into one Float32Array; `submit` uploads the used part
//   of it with ONE buffer write (a persistent update range on one StorageBufferAttribute).
// - A batch is an index range of that buffer drawn with the one quad material. Each batch is a
//   pooled Mesh whose geometry shares the index buffer and whose drawRange selects the batch's
//   quads. Meshes are pooled per texture, so a mesh always shows the same texture and its bind
//   group never changes; its `onBeforeRender` points the material's texture node at it.
// - Each pass (glow layer 0, glow layer 1, main) fills the one Scene's children with its batches in
//   submission order and renders; `sortObjects` is off, so scene order is draw order.
import {
  BufferAttribute, BufferGeometry, Color as ThreeColor, DataTexture, LinearFilter, Mesh, NoColorSpace, Object3D,
  OrthographicCamera, RGBAFormat, RenderTarget, Scene, StorageBufferAttribute, UnsignedByteType,
} from 'three/webgpu'
import type { NodeMaterial, Texture as ThreeTexture, TextureNode, WebGPURenderer } from 'three/webgpu'
import type * as Quads from './quads'
import { MAX_QUADS, QUAD_VEC4S, QUADS_BASE } from './shaderTypes'
import * as QuadMaterial from './shaders/quadMaterial'
import * as Texture from './texture'

/** Tunables. */
export const Tuning = {
  /** The canvas is backed by at most this many pixels per CSS pixel (before the render scale). */
  maxPixelRatio: 2,
} as const

/** The meshes that have drawn one texture, and how many the current pass has used. */
type Pool = { meshes: Mesh[]; used: number; pass: number }

/** The three.js objects behind a `Quads`. */
export type Passes = {
  readonly renderer: WebGPURenderer
  /** The WebGL2 fallback reads the buffer through a texture ("PBO") that must be re-sent whole. */
  readonly isWebGL: boolean
  /** The frame's storage buffer (its array is `Quads.data`) and the one range uploaded per frame. */
  readonly storage: StorageBufferAttribute
  readonly uploadRange: { start: number; count: number }
  readonly material: NodeMaterial
  readonly map: TextureNode
  /** Every batch mesh's `onBeforeRender`: three calls it right before it updates the mesh's
   *  bindings, and it points the texture node at the mesh's texture. */
  readonly bindTexture: (renderer: unknown, scene: unknown, camera: unknown, geometry: BufferGeometry) => void
  /** 0 1 2, 2 1 3 per quad, shared by every batch geometry. */
  readonly index: BufferAttribute
  readonly scene: Scene
  /** `scene.children`, filled per pass; unused slots hold `placeholder` (invisible). */
  readonly slots: Object3D[]
  slotsUsed: number
  readonly placeholder: Object3D
  /** Required by three's `render`; the material ignores it (positions are computed in clip space). */
  readonly camera: OrthographicCamera
  readonly pools: Map<Texture.Texture, Pool>
  /** Meshes of disposed textures, handed to the next new texture (their geometries are never
   *  disposed: three would free the index buffer they all share). */
  readonly spare: Mesh[]
  pass: number
  /** Bound for batches that only hold shapes (iOS bound its white texture to empty slots). */
  readonly white: Texture.Texture
  readonly glowTargets: RenderTarget[]
  readonly glowTextures: Texture.Texture[]
  readonly clear: ThreeColor
  readonly transparent: ThreeColor
  /** The canvas's CSS size, kept by a ResizeObserver. */
  cssWidth: number
  cssHeight: number
}

/** Builds the GPU objects over `data` and compiles the pipelines (main and glow-layer formats) now,
 *  so the first frame that uses a glow layer does not stall. Load time. */
export function create(renderer: WebGPURenderer, data: Float32Array, glowLayers: number): Passes {
  const isWebGL = !('isWebGPUBackend' in renderer.backend)
  const storage = new StorageBufferAttribute(data, 4)
  const uploadRange = { start: 0, count: 0 }
  // One persistent range, never cleared: each frame only its count changes and `needsUpdate` sends
  // it (three would otherwise drop the range after each upload and a new one would be allocated).
  storage.updateRanges.push(uploadRange)
  storage.clearUpdateRanges = keepUpdateRanges
  const white = Texture.create(makeWhite(), 'White', 1, 1)
  const quadMaterial = QuadMaterial.create(storage, white.gpu!, isWebGL)
  const scene = new Scene()
  scene.matrixWorldAutoUpdate = false
  const camera = new OrthographicCamera(-1, 1, 1, -1, -1, 1)
  camera.matrixWorldAutoUpdate = false
  const canvas = renderer.domElement
  const map = quadMaterial.map
  const bindTexture = (_renderer: unknown, _scene: unknown, _camera: unknown, geometry: BufferGeometry): void => {
    map.value = geometry.userData['texture'] as ThreeTexture
  }
  const p: Passes = {
    renderer, isWebGL, storage, uploadRange, material: quadMaterial.material, map, bindTexture, index: makeIndex(isWebGL), scene,
    slots: scene.children, slotsUsed: 0, placeholder: makePlaceholder(), camera, pools: new Map(), spare: [], pass: 0, white,
    glowTargets: [], glowTextures: [], clear: new ThreeColor(0, 0, 0), transparent: new ThreeColor(0, 0, 0),
    cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight,
  }
  for (let i = 0; i < glowLayers; i++) addGlowTarget(p, i)
  watchCanvas(p, canvas)
  warmUp(p)
  return p
}

/** Replaces three's `clearUpdateRanges` on the storage attribute: the one range stays. */
function keepUpdateRanges(): void {}

function makeWhite(): ThreeTexture {
  const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat, UnsignedByteType)
  white.colorSpace = NoColorSpace
  white.magFilter = LinearFilter
  white.minFilter = LinearFilter
  white.generateMipmaps = false
  white.needsUpdate = true
  return white
}

/** 16-bit indices on WebGPU (the largest, 65 535, fits; list topology has no primitive restart).
 *  WebGL2 always restarts primitives at 0xFFFF, which would drop the 16 384th quad: 32-bit there. */
function makeIndex(isWebGL: boolean): BufferAttribute {
  const indices = isWebGL ? new Uint32Array(MAX_QUADS * 6) : new Uint16Array(MAX_QUADS * 6)
  for (let q = 0; q < MAX_QUADS; q++) {
    const v = q * 4
    const o = q * 6
    indices[o] = v
    indices[o + 1] = v + 1
    indices[o + 2] = v + 2
    indices[o + 3] = v + 2
    indices[o + 4] = v + 1
    indices[o + 5] = v + 3
  }
  return new BufferAttribute(indices, 1)
}

function makePlaceholder(): Object3D {
  const placeholder = new Object3D()
  placeholder.visible = false
  return placeholder
}

/** A half-resolution, premultiplied, linear-filtered target (sized at the first `beginFrame`). */
function addGlowTarget(p: Passes, i: number): void {
  const target = new RenderTarget(1, 1, {
    type: UnsignedByteType, format: RGBAFormat, colorSpace: NoColorSpace, depthBuffer: false, stencilBuffer: false,
    generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter,
  })
  target.texture.name = `Glow layer ${i}`
  p.glowTargets.push(target)
  // NOTE: the record keeps the size it was made with; nothing reads a glow texture's width/height.
  p.glowTextures.push(Texture.create(target.texture, target.texture.name, 1, 1))
}

function watchCanvas(p: Passes, canvas: HTMLCanvasElement): void {
  const observer = new ResizeObserver((entries) => {
    const box = entries[entries.length - 1]!.contentRect
    p.cssWidth = box.width
    p.cssHeight = box.height
  })
  observer.observe(canvas)
}

/** Draws one quad of the still-zero buffer (no area, nothing shows) into a glow target and into the
 *  canvas, so both pipelines exist. */
function warmUp(p: Passes): void {
  const mesh = meshFor(p, p.white)
  mesh.geometry.drawRange.count = 6
  p.slots.push(mesh)
  p.slotsUsed = 1
  p.renderer.setRenderTarget(p.glowTargets[0]!)
  p.renderer.render(p.scene, p.camera)
  p.renderer.setRenderTarget(null)
  p.renderer.render(p.scene, p.camera)
}

// MARK: - Per frame

/** Backs the canvas by CSS size × min(devicePixelRatio, 2) × `scale` pixels, when that changed.
 *  Never resizes to zero (a hidden or collapsed canvas keeps its last size). The canvas's width and
 *  height are then the drawable size. */
export function fitCanvas(p: Passes, scale: number): void {
  if (p.cssWidth <= 0 || p.cssHeight <= 0) return
  const ratio = Math.min(window.devicePixelRatio, Tuning.maxPixelRatio) * scale
  const w = Math.max(1, Math.round(p.cssWidth * ratio))
  const h = Math.max(1, Math.round(p.cssHeight * ratio))
  const canvas = p.renderer.domElement
  if (w === canvas.width && h === canvas.height) return
  p.renderer.setSize(w, h, false)
}

/** Resizes the glow-layer targets (event time: the drawable changed size). */
export function sizeGlowTargets(p: Passes, w: number, h: number): void {
  for (const target of p.glowTargets) target.setSize(w, h)
}

/** Uploads the frame and renders the used glow layers, then the main pass to the canvas. */
export function submit(p: Passes, r: Quads.Quads): void {
  p.uploadRange.count = (QUADS_BASE + r.quadCount * QUAD_VEC4S) * 4
  p.storage.needsUpdate = true
  if (p.isWebGL) sendPbo(p.storage, r.data)
  const renderer = p.renderer
  for (let layer = 0; layer < r.glowLayersUsed; layer++) {
    fillScene(p, r, layer + 1)
    renderer.setRenderTarget(p.glowTargets[layer]!)
    renderer.setClearColor(p.transparent, 0)
    renderer.render(p.scene, p.camera)
  }
  fillScene(p, r, 0)
  renderer.setRenderTarget(null)
  p.clear.setRGB(r.clearColor.r, r.clearColor.g, r.clearColor.b)
  renderer.setClearColor(p.clear, 1)
  renderer.render(p.scene, p.camera)
}

/** three's WebGL2 backend reads a storage attribute through a DataTexture ("PBO") that it builds
 *  once, over a new array padded to the texture's size, and never refreshes on its own: copy the
 *  frame into that array and flag the texture. Fallback only (a whole-buffer copy and upload). */
function sendPbo(storage: StorageBufferAttribute, data: Float32Array): void {
  const pbo = (storage as unknown as { pbo?: ThreeTexture }).pbo
  if (pbo === undefined) return
  const array = storage.array as Float32Array
  if (array !== data) array.set(data)
  pbo.needsUpdate = true
}

/** Puts the pass's non-empty batches into the scene, in order, each on a mesh of its texture. */
function fillScene(p: Passes, r: Quads.Quads, target: number): void {
  p.pass += 1
  let n = 0
  for (let b = 0; b < r.batchesUsed; b++) {
    const count = r.batchCount[b]!
    if (r.batchTarget[b] !== target || count === 0) continue
    const mesh = meshFor(p, r.batchTexture[b] ?? p.white)
    mesh.geometry.drawRange.start = r.batchStart[b]! * 6
    mesh.geometry.drawRange.count = count * 6
    if (n === p.slots.length) p.slots.push(mesh) // grows to the most batches a pass has had
    else p.slots[n] = mesh
    n += 1
  }
  for (let i = n; i < p.slotsUsed; i++) p.slots[i] = p.placeholder
  p.slotsUsed = n
}

/** The next unused mesh of `texture`'s pool in this pass (made the first time it is needed). */
function meshFor(p: Passes, texture: Texture.Texture): Mesh {
  let pool = p.pools.get(texture)
  if (pool === undefined) pool = addPool(p, texture)
  if (pool.pass !== p.pass) {
    pool.pass = p.pass
    pool.used = 0
  }
  if (pool.used === pool.meshes.length) pool.meshes.push(makeMesh(p, texture))
  const mesh = pool.meshes[pool.used]!
  pool.used += 1
  return mesh
}

/** A pool for a texture's first use; when the texture is disposed its meshes become spares. */
function addPool(p: Passes, texture: Texture.Texture): Pool {
  const pool: Pool = { meshes: [], used: 0, pass: p.pass }
  p.pools.set(texture, pool)
  const gpu = texture.gpu
  if (gpu === null) return pool
  const recycle = (): void => {
    p.pools.delete(texture)
    for (const mesh of pool.meshes) p.spare.push(mesh)
    gpu.removeEventListener('dispose', recycle)
  }
  gpu.addEventListener('dispose', recycle)
  return pool
}

function makeMesh(p: Passes, texture: Texture.Texture): Mesh {
  const spare = p.spare.pop()
  if (spare !== undefined) {
    spare.geometry.userData['texture'] = texture.gpu ?? p.white.gpu
    spare.name = `Quads ${texture.name}`
    return spare
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(p.index)
  geometry.userData['texture'] = texture.gpu ?? p.white.gpu
  const mesh = new Mesh(geometry, p.material)
  mesh.name = `Quads ${texture.name}`
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.matrixWorldAutoUpdate = false
  mesh.onBeforeRender = p.bindTexture
  return mesh
}
