// Port of FairyWings/Engine/Render/MetalContext.swift
//
// Everything GPU that lives as long as the app. On iOS: the device, the queue, the shader library,
// the one pipeline, the samplers, the in-flight semaphore and a white texture. On the web three.js
// owns the device and the queue, the pipeline is the one quad material (`shaders/quadMaterial.ts`),
// samplers belong to textures (`texture.ts`), the white texture to `quadPasses.ts`, and WebGPU's
// queue paces the CPU itself. What is left is making the renderer, set up once so that bytes reach
// the canvas untouched.
import { ColorManagement, LinearSRGBColorSpace, NoToneMapping, WebGPURenderer } from 'three/webgpu'

/**
 * Makes and initialises the renderer for `canvas`: WebGPU (or the WebGL2 fallback, forced with
 * `forceWebGL`), opaque, no antialiasing, no depth or stencil, and gamma-space passthrough: no
 * colour management, no output conversion, no tone mapping, so the drawable is written straight,
 * with no intermediate target (THREE-NOTES 1, 2).
 */
export async function createRenderer(canvas: HTMLCanvasElement, forceWebGL = false): Promise<WebGPURenderer> {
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
  return renderer
}

/** Which backend `init` settled on (only meaningful after `createRenderer`). */
export function backendName(renderer: WebGPURenderer): 'WebGPU' | 'WebGL2' {
  return 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2'
}
