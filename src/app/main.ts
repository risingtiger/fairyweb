// TEMPORARY proof scene, to be replaced by the real boot code. It proves the toolchain the renderer
// will use: Bun bundling three/webgpu + TSL, per-instance attributes read in TSL, one custom
// premultiplied blend (alpha 0 = additive), and gamma-space passthrough output (no sRGB
// conversion, no tone mapping). The real boot code must not import three (docs/PORTING.md §7).
// `?webgl` forces the WebGL2 fallback.

import {
  BufferAttribute,
  ColorManagement,
  CustomBlending,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  NodeMaterial,
  NoToneMapping,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  REVISION,
  Scene,
  WebGPURenderer,
} from 'three/webgpu'
import { attribute, float, fwidth, length, mix, positionGeometry, smoothstep, texture, vec3 } from 'three/tsl'

const VIEW_HEIGHT = 1080 // world units per view height, as on iOS
const MAX_PIXEL_RATIO = 2
const QUADS = 200
const STRIDE = 9 // floats per instance: centre.xy, size.xy, premultiplied rgba, shape
const SHAPE_DISC = 0
const SHAPE_TEXTURE = 1
const DISC_SOFTNESS = 0.35 // fraction of the radius that fades out
const TEXTURE_SIZE = 16 // texels per side of the generated checker
const FPS_SMOOTHING = 0.05 // weight of the newest frame in the moving average
const LABEL_EVERY = 30 // frames between label updates
const CLEAR_COLOR = 0x140c24

// Colours are the spec's gamma-space values: stop three converting hex colours to linear.
ColorManagement.enabled = false

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const hud = document.querySelector<HTMLDivElement>('#hud')!
const forceWebGL = new URLSearchParams(location.search).has('webgl')

const renderer = new WebGPURenderer({ canvas, antialias: false, alpha: false, depth: false, forceWebGL })
renderer.outputColorSpace = LinearSRGBColorSpace // equal to the working space: no output pass
renderer.toneMapping = NoToneMapping
renderer.setClearColor(CLEAR_COLOR)

const camera = new OrthographicCamera(-1, 1, -1, 1, -1, 1) // top < bottom: y points down
const scene = new Scene()
const instances = new Float32Array(QUADS * STRIDE)
const homes = new Float32Array(QUADS * 2)
const instanceBuffer = new InstancedInterleavedBuffer(instances, STRIDE).setUsage(DynamicDrawUsage)
const label = document.createElement('div')

let averageMs = 1000 / 60
let lastTime = performance.now()
let frameCount = 0
let backendName = ''

function makeGeometry(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry()
  // Three components: three reads position.z to compute the bounds used for depth sorting.
  const corners = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0])
  geometry.setAttribute('position', new BufferAttribute(corners, 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.setAttribute('quadCenter', new InterleavedBufferAttribute(instanceBuffer, 2, 0))
  geometry.setAttribute('quadSize', new InterleavedBufferAttribute(instanceBuffer, 2, 2))
  geometry.setAttribute('quadColor', new InterleavedBufferAttribute(instanceBuffer, 4, 4))
  geometry.setAttribute('quadShape', new InterleavedBufferAttribute(instanceBuffer, 1, 8))
  geometry.instanceCount = QUADS
  return geometry
}

/** A premultiplied two-colour checker: opaque cream and half-transparent teal. */
function makeTexture(): DataTexture {
  const texels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4)
  for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) {
    const cream = (((i % TEXTURE_SIZE) >> 2) + ((i / TEXTURE_SIZE) >> 2)) % 2 === 0
    texels.set(cream ? [255, 240, 200, 255] : [20, 100, 100, 128], i * 4)
  }
  const map = new DataTexture(texels, TEXTURE_SIZE, TEXTURE_SIZE)
  map.needsUpdate = true
  return map
}

function makeMaterial(map: DataTexture): NodeMaterial {
  const center = attribute('quadCenter', 'vec2')
  const size = attribute('quadSize', 'vec2')
  const color = attribute('quadColor', 'vec4')
  const shape = attribute('quadShape', 'float')
  const corner = positionGeometry.xy

  // Derivative and sample first, in uniform control flow; the shape only picks between them.
  const distance = length(corner).mul(2)
  const edge = float(1).sub(DISC_SOFTNESS).sub(fwidth(distance))
  const disc = color.mul(float(1).sub(smoothstep(edge, 1, distance)))
  const textured = texture(map, corner.add(0.5)).mul(color)

  const material = new NodeMaterial()
  material.positionNode = vec3(center.add(corner.mul(size)), 0)
  material.fragmentNode = mix(disc, textured, shape)
  material.blending = CustomBlending
  material.blendSrc = OneFactor
  material.blendDst = OneMinusSrcAlphaFactor
  material.blendSrcAlpha = OneFactor
  material.blendDstAlpha = OneMinusSrcAlphaFactor
  material.depthTest = false
  material.depthWrite = false
  material.side = DoubleSide // the y-down camera flips the winding
  return material
}

/** Odd quads are textured; every fourth disc is additive (premultiplied colour, alpha 0). */
function fillInstances(): void {
  for (let i = 0; i < QUADS; i++) {
    const o = i * STRIDE
    const textured = i % 2 === 1
    const additive = !textured && i % 8 === 0
    const alpha = additive ? 0 : textured ? 0.9 : 1
    const brightness = additive ? 0.5 : alpha
    const extent = textured ? 60 + Math.random() * 60 : 40 + Math.random() * 140
    homes[i * 2] = (Math.random() - 0.5) * 1800
    homes[i * 2 + 1] = (Math.random() - 0.5) * 900
    instances[o + 2] = extent
    instances[o + 3] = extent
    instances[o + 4] = (textured ? 1 : 0.3 + Math.random() * 0.7) * brightness
    instances[o + 5] = (textured ? 1 : 0.3 + Math.random() * 0.7) * brightness
    instances[o + 6] = (textured ? 1 : 0.3 + Math.random() * 0.7) * brightness
    instances[o + 7] = alpha
    instances[o + 8] = textured ? SHAPE_TEXTURE : SHAPE_DISC
  }
}

function moveInstances(seconds: number): void {
  for (let i = 0; i < QUADS; i++) {
    const o = i * STRIDE
    instances[o] = homes[i * 2] + Math.sin(seconds * 0.7 + i) * 60
    instances[o + 1] = homes[i * 2 + 1] + Math.cos(seconds * 0.9 + i * 1.3) * 40
  }
  instanceBuffer.needsUpdate = true
}

function resize(): void {
  // A hidden canvas measures 0×0, and a 0×0 WebGPU swapchain fails validation every frame.
  if (canvas.clientWidth === 0 || canvas.clientHeight === 0) return
  const halfWidth = (VIEW_HEIGHT / 2) * (canvas.clientWidth / canvas.clientHeight)
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO))
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  camera.left = -halfWidth
  camera.right = halfWidth
  camera.top = -VIEW_HEIGHT / 2
  camera.bottom = VIEW_HEIGHT / 2
  camera.updateProjectionMatrix()
}

function updateLabel(now: number): void {
  averageMs += (now - lastTime - averageMs) * FPS_SMOOTHING
  lastTime = now
  frameCount += 1
  if (frameCount % LABEL_EVERY !== 0) return
  // NOTE: builds a string twice a second; acceptable in this throwaway scene only.
  label.textContent = `${backendName} · three r${REVISION} · ${(1000 / averageMs).toFixed(0)} fps`
}

function frame(now: number): void {
  moveInstances(now / 1000)
  updateLabel(now)
  renderer.render(scene, camera)
}

async function boot(): Promise<void> {
  await renderer.init()
  backendName = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2 fallback'
  label.style.cssText = 'font: 14px/1.4 ui-monospace, monospace; padding: 8px 12px'
  label.textContent = `${backendName} · three r${REVISION}`
  hud.append(label)

  fillInstances()
  const mesh = new Mesh(makeGeometry(), makeMaterial(makeTexture()))
  mesh.frustumCulled = false // the bounds are the unit quad's, not the instances'
  scene.add(mesh)

  resize()
  addEventListener('resize', resize)
  renderer.setAnimationLoop(frame)
}

await boot()
