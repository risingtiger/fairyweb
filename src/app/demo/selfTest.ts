// The renderer's self-test (`window.__demo.selfTest()`, or `?demo=render&selftest` in the overlay).
// No Swift counterpart. It checks, by reading back the canvas and by inspecting what three.js built,
// the facts the renderer stands on — gamma passthrough, premultiplied blending, one texture per
// batch, the content scale, the alpha clamp, the glow layer — and the three three.js internals it
// relies on (docs/engine/render.md "three.js internals"). It is how Safari and the iPad get checked,
// so every failure says what it saw. Load/event time: it allocates freely.
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { QUAD_VEC4S, QUADS_BASE } from '../../engine/render/shaderTypes'
import { Blend, Shape } from '../../engine/render/shape'
import * as Texture from '../../engine/render/texture'

export type Result = { name: string; pass: boolean; detail: string }

/** What the self-test needs from the demo. */
export type Host = {
  r: Quads.Quads
  loader: Texture.Loader
  /** Renders one frame with `draw` (between `beginFrame` and `endFrame`) and reads the canvas back. */
  renderAndRead: (draw: (r: Quads.Quads) => void) => Pixels
  /** The demo's parallax + glow scene, drawn through the glow layer or inline. */
  readGlowScene: (glowLayer: boolean) => Pixels
}

export type Pixels = { width: number; height: number; data: Uint8ClampedArray }

type Rgba = [number, number, number, number]

const BLACK = Color.rgb(0, 0, 0)
const CLEAR_TEST = Color.rgb(28, 24, 60)
const RED = Color.rgb(255, 0, 0)
const HALF_BLUE = Color.rgba(0, 0, 255, 0.5)

/** Runs every check; never throws (a check that throws fails with the error). */
export async function run(host: Host): Promise<Result[]> {
  const checks: [string, () => Result | Promise<Result>][] = [
    ['clear colour passes through', () => clearColour(host)],
    ['texture bytes pass through', () => textureBytes(host)],
    ['premultiplied over and additive', () => blending(host)],
    ['interleaved textures A B C A B', () => interleaved(host)],
    ['a texture first used mid-frame', () => firstUseMidFrame(host)],
    ['padded texture UV mapping', () => paddedMapping(host)],
    ['rgb clamped to alpha after sampling', () => alphaClamp(host)],
    ['glow layer matches inline within 3/255', () => glowMatchesInline(host)],
    ['one persistent upload range', () => uploadRange(host)],
    ['shader: no uv matrix, sample before branches', () => shaderShape(host)],
  ]
  const clear = host.r.clearColor
  const results: Result[] = []
  for (const [name, check] of checks) {
    try {
      results.push(await check())
    } catch (error) {
      results.push({ name, pass: false, detail: `threw: ${String(error)}` })
    }
  }
  host.r.clearColor = clear
  return results
}

// MARK: - Helpers

function pixel(p: Pixels, x: number, y: number): Rgba {
  const o = (y * p.width + x) * 4
  return [p.data[o]!, p.data[o + 1]!, p.data[o + 2]!, p.data[o + 3]!]
}

function same(a: Rgba, b: Rgba, tolerance = 0): boolean {
  return a.every((v, i) => Math.abs(v - b[i]!) <= tolerance)
}

function show(c: Rgba): string {
  return `(${c.join(', ')})`
}

/** An image quad covering exactly the pixels left…left+w × top…top+h of the drawable, in the
 *  screen view (texel centres on pixel centres when the size matches the texture). */
function pixelImage(r: Quads.Quads, texture: Texture.Texture, left: number, top: number, w: number, h: number, alpha = 1): void {
  const upp = 1080 / r.drawableHeight
  const x = (left + w / 2 - r.drawableWidth / 2) * upp
  const y = (top + h / 2 - r.drawableHeight / 2) * upp
  Quads.image(r, texture, x, y, w * upp, h * upp, 0, 0, 1, 1, Color.WHITE, alpha)
}

function screenView(r: Quads.Quads): void {
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
}

function solid(host: Host, name: string, rgba: Rgba, size = 4): Texture.Texture {
  const bytes = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) bytes.set(rgba, i * 4)
  return Texture.fromBytes(host.loader, name, size, size, bytes)
}

// MARK: - Checks

function clearColour(host: Host): Result {
  host.r.clearColor = CLEAR_TEST
  const p = host.renderAndRead(() => {})
  const got = pixel(p, 3, 3)
  const pass = same(got, [28, 24, 60, 255])
  return { name: 'clear colour passes through', pass, detail: `expected (28, 24, 60, 255), read ${show(got)}` }
}

function textureBytes(host: Host): Result {
  const bytes = new Uint8Array(16 * 16 * 4)
  for (let i = 0; i < 256; i++) bytes.set([i, 255 - i, (i * 37) & 255, 255], i * 4)
  const t = Texture.fromBytes(host.loader, 'self-test bytes', 16, 16, bytes)
  host.r.clearColor = BLACK
  const left = 20
  const top = 20
  const p = host.renderAndRead((r) => {
    screenView(r)
    pixelImage(r, t, left, top, 16, 16)
  })
  Texture.dispose(t)
  let exact = 0
  let first = ''
  for (let i = 0; i < 256; i++) {
    const got = pixel(p, left + (i % 16), top + Math.floor(i / 16))
    const want: Rgba = [i, 255 - i, (i * 37) & 255, 255]
    if (same(got, want)) exact += 1
    else if (first === '') first = `; texel ${i}: expected ${show(want)}, read ${show(got)}`
  }
  return { name: 'texture bytes pass through', pass: exact === 256, detail: `${exact}/256 exact${first}` }
}

function blending(host: Host): Result {
  host.r.clearColor = BLACK
  const p = host.renderAndRead((r) => {
    const w = Quads.screenWidth(r)
    screenView(r)
    Quads.shape(r, Shape.box, 0, 0, w + 200, 1300, RED)
    Quads.shape(r, Shape.box, -w / 4, 0, w / 2, 600, HALF_BLUE)
    Quads.shape(r, Shape.box, w / 4, 0, w / 2, 600, HALF_BLUE, 1, Blend.additive)
  })
  const over = pixel(p, Math.floor(p.width / 4), Math.floor(p.height / 2))
  const add = pixel(p, Math.floor((3 * p.width) / 4), Math.floor(p.height / 2))
  const pass = same(over, [128, 0, 128, 255], 1) && same(add, [255, 0, 128, 255], 1)
  return {
    name: 'premultiplied over and additive', pass,
    detail: `over expected (128, 0, 128, 255) read ${show(over)}; additive expected (255, 0, 128, 255) read ${show(add)}`,
  }
}

function interleaved(host: Host): Result {
  const colours: Rgba[] = [[250, 20, 20, 255], [20, 250, 20, 255], [20, 20, 250, 255]]
  const textures = colours.map((c, i) => solid(host, `self-test ${'ABC'[i]}`, c))
  const order = [0, 1, 2, 0, 1]
  host.r.clearColor = BLACK
  const p = host.renderAndRead((r) => {
    screenView(r)
    order.forEach((t, i) => pixelImage(r, textures[t]!, 20 + i * 40, 20, 32, 32))
  })
  const draws = host.r.drawCount
  textures.forEach((t) => Texture.dispose(t))
  const wrong = order.flatMap((t, i) => {
    const got = pixel(p, 36 + i * 40, 36)
    return same(got, colours[t]!) ? [] : [`quad ${i} (${'ABC'[t]}) read ${show(got)}`]
  })
  const pass = wrong.length === 0 && draws === 5
  return { name: 'interleaved textures A B C A B', pass, detail: `${draws} draws (expected 5)${wrong.length ? '; ' + wrong.join('; ') : '; each shows its own texture'}` }
}

function firstUseMidFrame(host: Host): Result {
  const known = solid(host, 'self-test known', [200, 200, 200, 255])
  host.renderAndRead((r) => pixelImage(r, known, 0, 0, 4, 4)) // its mesh exists already
  const fresh = solid(host, 'self-test fresh', [10, 180, 240, 255])
  host.r.clearColor = BLACK
  const p = host.renderAndRead((r) => {
    screenView(r)
    pixelImage(r, known, 20, 20, 32, 32)
    pixelImage(r, fresh, 60, 20, 32, 32)
    pixelImage(r, known, 100, 20, 32, 32)
  })
  Texture.dispose(known)
  Texture.dispose(fresh)
  const got = [pixel(p, 36, 36), pixel(p, 76, 36), pixel(p, 116, 36)]
  const pass = same(got[0]!, [200, 200, 200, 255]) && same(got[1]!, [10, 180, 240, 255]) && same(got[2]!, [200, 200, 200, 255])
  return { name: 'a texture first used mid-frame', pass, detail: `read ${got.map(show).join(', ')} (expected grey, sky blue, grey)` }
}

/** An 8 × 8 file holding a 6 × 6 image (grey ramp); the padding is magenta. Drawn 6 × 6 pixels with
 *  UVs 0…1, every pixel must be its image texel and no magenta may show. */
function paddedMapping(host: Host): Result {
  const bytes = new Uint8Array(8 * 8 * 4)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const inside = x < 6 && y < 6
      bytes.set(inside ? [x * 40, y * 40, 100, 255] : [255, 0, 255, 255], (y * 8 + x) * 4)
    }
  }
  const file = Texture.fromBytes(host.loader, 'self-test padded', 8, 8, bytes)
  const padded = Texture.create(file.gpu, 'self-test padded', 6, 6, false, 6 / 8, 6 / 8)
  host.r.clearColor = BLACK
  const p = host.renderAndRead((r) => {
    screenView(r)
    pixelImage(r, padded, 20, 20, 6, 6)
  })
  Texture.dispose(file)
  const wrong: string[] = []
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 6; x++) {
      const got = pixel(p, 20 + x, 20 + y)
      if (!same(got, [x * 40, y * 40, 100, 255])) wrong.push(`(${x}, ${y}) read ${show(got)}`)
    }
  }
  return { name: 'padded texture UV mapping', pass: wrong.length === 0, detail: wrong.length ? wrong.slice(0, 3).join('; ') : '36/36 texels exact, no padding shows' }
}

/** Texels with rgb above alpha (as block compression leaves them) must come out clamped. */
function alphaClamp(host: Host): Result {
  const bytes = new Uint8Array(4 * 4 * 4)
  for (let i = 0; i < 16; i++) bytes.set(i < 8 ? [200, 100, 50, 100] : [70, 70, 70, 0], i * 4)
  const t = Texture.fromBytes(host.loader, 'self-test clamp', 4, 4, bytes)
  host.r.clearColor = BLACK
  const p = host.renderAndRead((r) => {
    screenView(r)
    pixelImage(r, t, 20, 20, 4, 4)
  })
  Texture.dispose(t)
  const over = pixel(p, 21, 20)
  const leak = pixel(p, 21, 23)
  const pass = same(over, [100, 100, 50, 255]) && same(leak, [0, 0, 0, 255])
  return {
    name: 'rgb clamped to alpha after sampling', pass,
    detail: `(200, 100, 50, a 100) over black read ${show(over)} (expected (100, 100, 50)); (70, 70, 70, a 0) read ${show(leak)} (expected black)`,
  }
}

function glowMatchesInline(host: Host): Result {
  host.readGlowScene(true) // settles the drawable and glow-target sizes
  const layered = host.readGlowScene(true)
  const layers = host.r.glowLayerCount
  const inline = host.readGlowScene(false)
  if (layered.width !== inline.width || layered.height !== inline.height) {
    return { name: 'glow layer matches inline within 3/255', pass: false, detail: 'the canvas changed size between the two frames' }
  }
  let max = 0
  let sum = 0
  for (let i = 0; i < layered.data.length; i += 4) {
    for (let k = 0; k < 3; k++) {
      const d = Math.abs(layered.data[i + k]! - inline.data[i + k]!)
      sum += d
      if (d > max) max = d
    }
  }
  const mean = sum / ((layered.data.length / 4) * 3)
  const pass = layers === 1 && max <= 3
  return { name: 'glow layer matches inline within 3/255', pass, detail: `${layers} glow layer(s); max difference ${max}, mean ${mean.toFixed(3)}` }
}

/** three r187 internal: the storage attribute keeps our one update range (its `clearUpdateRanges`
 *  is replaced) and the range covers exactly the header and this frame's quads. */
function uploadRange(host: Host): Result {
  const passes = host.r.passes!
  host.renderAndRead((r) => {
    screenView(r)
    for (let i = 0; i < 10; i++) Quads.shape(r, Shape.disc, i * 10, 0, 8, 8, Color.WHITE)
  })
  const ranges = passes.storage.updateRanges
  const expected = (QUADS_BASE + host.r.quadCount * QUAD_VEC4S) * 4
  const ours = ranges.length === 1 && ranges[0] === passes.uploadRange
  const pass = ours && passes.uploadRange.count === expected && passes.uploadRange.start === 0
  return {
    name: 'one persistent upload range', pass,
    detail: `${ranges.length} range(s), ${ours ? 'ours' : 'NOT ours (three cleared or replaced it)'}; ${passes.uploadRange.count * 4} bytes sent for ${host.r.quadCount} quads (expected ${expected * 4})`,
  }
}

/** three r187 internals: no texture-matrix uniform (`updateMatrix = false` on the sampled node), the
 *  sample and the derivatives ahead of the first branch, one texture binding. */
async function shaderShape(host: Host): Promise<Result> {
  const passes = host.r.passes!
  const mesh = passes.scene.children.find((c) => (c as { isMesh?: boolean }).isMesh === true)
  if (mesh === undefined) return { name: 'shader: no uv matrix, sample before branches', pass: false, detail: 'no batch mesh in the scene' }
  const debug = host.r.renderer!.debug as unknown as { getShaderAsync(s: unknown, c: unknown, o: unknown): Promise<{ fragmentShader: string }> }
  const fragment = (await debug.getShaderAsync(passes.scene, passes.camera, mesh)).fragmentShader
  const hasMatrix = /mat3/.test(fragment)
  const main = fragment.slice(fragment.search(/void main|fn main/))
  const firstBranch = main.search(/if\s*\(\s*\(\s*shape\s*==/) // the branch on the shape id
  const sample = main.search(/textureSample\(|texture\(\s*nodeUniform/)
  const derivative = main.search(/dpdx|dFdx/)
  const ordered = firstBranch > 0 && sample >= 0 && derivative >= 0 && sample < firstBranch && derivative < firstBranch
  const pass = !hasMatrix && ordered
  return {
    name: 'shader: no uv matrix, sample before branches', pass,
    detail: `${hasMatrix ? 'a mat3 (texture matrix) uniform is back' : 'no texture matrix'}; sample ${sample < firstBranch ? 'before' : 'AFTER'} the shape branch, derivatives ${derivative < firstBranch ? 'before' : 'AFTER'} it`,
  }
}
