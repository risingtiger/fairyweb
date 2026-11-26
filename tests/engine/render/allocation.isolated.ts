// Run in its own process by allocation.test.ts (other test files' timers and garbage would land in
// the windows). Measures what a headless frame allocates; `--control` adds one small object per
// frame, which the measurement must catch.
//
// How: after a full collection, JSC's `heapCapacity` grows with every block the allocator takes for
// new objects and only shrinks at the next collection, so it counts what a window of frames
// allocated (`heapSize` does not: it only moves when JSC collects). A single small object per frame
// can hide in the free cells a collection left unless the window is long, so the everyday frame is
// measured over 20 000 frames; the frame that also fills the quad cap and drops a quad (12× the
// work) over 2 000. The median of five windows must be 0.
import { heapStats } from 'bun:jsc'
import type * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import * as ParallaxLayer from '../../../src/engine/render/parallaxLayer'
import * as Quads from '../../../src/engine/render/quads'
import { Blend, Shape } from '../../../src/engine/render/shape'
import * as Texture from '../../../src/engine/render/texture'


const PINK = Color.rgba(255, 150, 210, 0.8)
const scratch = Color.rgb(0, 0, 0)

const control = process.argv.includes('--control')
let leak: { i: number } | null = null

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!
}

function measure(frame: (i: number, fill: boolean) => void, fill: boolean, frames: number): number {
  const windows: number[] = []
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < frames; i++) frame(i, fill)
    windows.push(heapStats().heapCapacity - before)
  }
  console.log(`${fill ? 'full' : 'everyday'} frame × ${frames}: ${windows.join(', ')}`)
  return median(windows)
}

function run(): void {

  const r = Quads.create(null)
  const atlas = Texture.create(null, 'atlas', 512, 512)
  const strip = Texture.create(null, 'strip', 2172, 724, true)
  const sheet: SpriteSheet.SpriteSheet = {
    texture: atlas, cellW: 64, cellH: 64, pivotX: 32, pivotY: 60, pivotFractionX: 0.5, pivotFractionY: 60 / 64,
    frames: [{ name: 'a', x: 0, y: 0, w: 64, h: 64, u0: 0, v0: 0, u1: 0.125, v1: 0.125, headX: 0, headY: 0, sockets: [] }],
    clips: new Map(), frameIndex: new Map(), socketNames: new Map(),
  }
  const bg = ParallaxBackground.create([
    ParallaxLayer.create(strip, 1.15, -705, 0.22, 0.2, 0.82, PINK, 0.26),
    ParallaxLayer.create(strip, 1.474, -540, 1, 1, 1, Color.WHITE, 0, 0, true),
  ])
  const holes = [{ left: 100, right: 300 }, { left: 900, right: 1500 }]
  const camera = Camera.create()
  const target: Camera.CameraTarget = { x: 0, y: 0, vx: 200, facing: 1, frozen: false, flying: false, ceremonyY: null }
  const view: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
  Quads.setSkin(r, Shape.heart, { texture: atlas, u0: 0, v0: 0, u1: 0.5, v1: 0.5, w: 1, h: 1 })
  const beneath = (q: Quads.Quads): void => Quads.shape(q, Shape.fade, 0, 0, 100, 100, Color.WHITE)

  const frame = (i: number, fill: boolean): void => {
    target.x += 1
    Camera.update(camera, 1 / 120, target)
    Quads.beginFrame(r)
    ParallaxBackground.draw(bg, r, Camera.frame(camera, 0.5, 4 / 3, view), holes, beneath)
    for (let k = 0; k < 200; k++) {
      Quads.spriteScaled(r, sheet, 0, k, 0, 1, 1, Color.WHITE, 1, Blend.alpha, k * 0.01, 0.1, 0, k & 1 ? 0.3 : 0)
      Quads.shape(r, (k % 20) + 1 as Shape, k, k, 20, 20, Color.lerpInto(scratch, PINK, Color.WHITE, k / 200), 0.5, Blend.additive, 0.2, k)
    }
    for (let k = 0; k < 200; k++) Quads.image(r, strip, k, 0, 10, 10, 0, 0, 2, 1, Color.WHITE, 1, Blend.alpha, 0, 0, true)
    Quads.orb(r, 0, 0, 100, PINK, 1, Color.WHITE, 1)
    Quads.imagePaint(r, atlas, 0, 0, 10, 10, 0, 0, 1, 1, PINK, 1, 0.5)
    Quads.beginGlowLayer(r)
    Quads.shape(r, Shape.glow, view.x + (i % 300), view.y, 900, 900, Color.WHITE, 1, Blend.additive)
    Quads.endGlowLayer(r)
    Quads.setViewCamera(r, view)
    Quads.shape(r, Shape.heart, 0, 0, 30, 30, PINK)
    for (let v = 0; v < 50; v++) Quads.setView(r, v, 0, 1440, 1080) // past the view limit
    if (fill) {
      while (r.quadCount < Quads.Tuning.maxQuads) Quads.shape(r, Shape.glow, 0, 0, 1, 1, Color.WHITE)
      Quads.shape(r, Shape.glow, 0, 0, 1, 1, Color.WHITE) // dropped
    }
    if (control) leak = { i }
    Quads.endFrame(r)
  }
  for (let i = 0; i < 300; i++) frame(i, true) // warm up: JIT, lazily grown arrays, the one-time warnings
  for (let i = 0; i < 300; i++) frame(i, false)
  const everyday = measure(frame, false, 20_000)
  const full = measure(frame, true, 2_000)
  if (leak === null && control) throw new Error('the control did not run')
  const counts = r.quadCount === Quads.Tuning.maxQuads && r.droppedQuads === 1 && r.viewCount === Quads.Tuning.maxViews
  if (!counts) {
    console.log(`counts wrong: quads ${r.quadCount}, dropped ${r.droppedQuads}, views ${r.viewCount}`)
    process.exit(2)
  }
  process.exit(everyday === 0 && full === 0 ? 0 : 1)
}

run()
