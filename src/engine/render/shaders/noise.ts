// Port of FairyWings/Engine/Render/Shaders.metal (helpers: hash21, noise2, fbm2, cells2)
//
// TSL functions with a layout, so each becomes one WGSL function however often it is called.
import { Fn, float, floor, length, mix, uint, uvec2, ivec2, vec2, vec4, If } from 'three/tsl'
import type { Node } from 'three/webgpu'

type F = Node<'float'>
type V2 = Node<'vec2'>

/** Integer hash (spec 11.4): sin-based hashes lose precision on mobile GPUs. 0…1. */
export const hash21 = Fn(([p]: [V2]) => {
  const q = uvec2(ivec2(floor(p)).add(65536))
  const h = q.x.mul(uint(1597334673)).bitXor(q.y.mul(uint(3812015801))).toVar('h')
  h.assign(h.bitXor(h.shiftRight(uint(16))).mul(uint(2246822519)))
  return float(h.bitXor(h.shiftRight(uint(13)))).div(4294967295.0)
}).setLayout({ name: 'fwHash21', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** Value noise: bilinear blend of the four corner hashes with the smooth weight f²(3 − 2f). */
export const noise2 = Fn(([p]: [V2]) => {
  const i = floor(p)
  const f = p.sub(i)
  const w = f.mul(f).mul(f.mul(-2).add(3))
  const a = hash21(i)
  const b = hash21(i.add(vec2(1, 0)))
  const c = hash21(i.add(vec2(0, 1)))
  const d = hash21(i.add(vec2(1, 1)))
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y)
}).setLayout({ name: 'fwNoise2', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

export const fbm2 = Fn(([p]: [V2]) => {
  return noise2(p).mul(0.65).add(noise2(p.mul(2.7).add(17)).mul(0.35))
}).setLayout({ name: 'fwFbm2', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** Worley noise: (offset from p to the nearest feature point .xy, its distance .z, that cell's id
 *  hash .w). Metal's `CellHit` struct packed into a vec4. The 3 × 3 cells are unrolled here. */
export const cells2 = Fn(([p]: [V2]) => {
  const i = floor(p).toVar('ci')
  const f = p.sub(i).toVar('cf')
  const best = vec4(0, 0, 1e9, 0).toVar('best')
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) visitCell(i, f, vec2(x, y), best)
  }
  return best
}).setLayout({ name: 'fwCells2', type: 'vec4', inputs: [{ name: 'p', type: 'vec2' }] })

function visitCell(i: V2, f: V2, g: V2, best: Node<'vec4'>): void {
  const cell = i.add(g)
  const feature = g.add(vec2(hash21(cell), hash21(cell.add(41))).mul(0.7)).add(0.15)
  const o = feature.sub(f)
  const d: F = length(o)
  If(d.lessThan(best.z), () => {
    best.assign(vec4(o, d, hash21(cell.add(83))))
  })
}
