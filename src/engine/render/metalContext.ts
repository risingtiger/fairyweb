// Port of FairyWings/Engine/Render/MetalContext.swift
//
// Everything GPU that lives as long as the app. On iOS: the device, the queue, the shader library,
// the one pipeline, the samplers, the in-flight semaphore and a white texture. On the web three.js
// owns the device and the queue, the pipeline is the one quad material (`shaders/quadMaterial.ts`),
// samplers belong to textures (`texture.ts`), the white texture to `quadPasses.ts`, and WebGPU's
// queue paces the CPU itself. What is left is making the renderer, set up once so that bytes reach
// the canvas untouched.
import { ColorManagement, LinearSRGBColorSpace, NoToneMapping, WebGPURenderer } from 'three/webgpu'

/** The renderer, the backend `init` settled on, and what to do if the GPU goes away. */
export type MetalContext = {
  readonly renderer: WebGPURenderer
  readonly backend: 'WebGPU' | 'WebGL2'
  /**
   * Called once when the GPU device (WebGPU) or context (WebGL2) is lost — iPadOS Safari can drop a
   * backgrounded tab's GPU process — after which nothing draws again until the page reloads. The
   * boot code sets it (a "tap to reload" card). Null: the loss is logged once, clearly.
   */
  onDeviceLost: ((reason: string) => void) | null
}

/**
 * Makes and initialises the renderer for `canvas`: WebGPU (or the WebGL2 fallback, forced with
 * `forceWebGL`), opaque, no antialiasing, no depth or stencil, and gamma-space passthrough: no
 * colour management, no output conversion, no tone mapping, so the drawable is written straight,
 * with no intermediate target (THREE-NOTES 1, 2).
 */
export async function create(canvas: HTMLCanvasElement, forceWebGL = false): Promise<MetalContext> {
  ColorManagement.enabled = false
  const renderer = new WebGPURenderer({
    canvas, antialias: false, alpha: false, depth: false, stencil: false, forceWebGL, powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = LinearSRGBColorSpace
  renderer.toneMapping = NoToneMapping
  // Draw order is submission order: batches are placed in the scene in order, never sorted.
  renderer.sortObjects = false
  renderer.setPixelRatio(1)
  await renderer.init()
  const context: MetalContext = { renderer, backend: backendName(renderer), onDeviceLost: null }
  watchDeviceLoss(context)
  return context
}

/** Both backends report a loss through `renderer.onDeviceLost` (WebGPU's `device.lost`, WebGL2's
 *  `webglcontextlost`). three's own handler still runs: it logs and stops all later rendering. */
function watchDeviceLoss(context: MetalContext): void {
  const renderer = context.renderer
  const threeHandler = renderer.onDeviceLost.bind(renderer)
  renderer.onDeviceLost = (info) => {
    threeHandler(info)
    const reason = `${info.api}: ${info.message}${info.reason ? ` (${info.reason})` : ''}`
    if (context.onDeviceLost !== null) {
      context.onDeviceLost(reason)
      return
    }
    console.error(`[render] The GPU was lost (${reason}). Nothing more will draw; reload the page.`)
  }
}

/** Which backend `init` settled on (only meaningful after `init`). */
export function backendName(renderer: WebGPURenderer): 'WebGPU' | 'WebGL2' {
  return 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2'
}
