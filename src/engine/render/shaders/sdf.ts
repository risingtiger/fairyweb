// Port of FairyWings/Engine/Render/Shaders.metal (distance helpers, the touch-pad icons, and the
// distances of the shapes whose edge width depends on their own derivative)
//
// Metal computed `fwidth(d)` of a shape's distance inside the shape switch. WGSL allows
// derivatives only in uniform control flow, so the fragment stage takes dFdx(p) and dFdy(p) once,
// before branching, and the shapes below that need fwidth(d) evaluate their distance at the
// neighbouring pixel in x and in y as well (three emits dFdy negated, so that neighbour is the one
// above): |d(p + dFdx p) − d| + |d(p + dFdy p) − d|. p is affine across a quad, so its derivatives
// are exact; the result is a per-pixel forward difference, where the hardware takes one difference
// per 2 × 2 pixel quad, so values agree to within the change of d's slope across one pixel. Those
// distances are layout functions taking p, so the three calls share one body.
import { Fn, If, abs, clamp, cos, dot, float, length, max, min, sign, sin, sqrt, vec2 } from 'three/tsl'
import type { Node } from 'three/webgpu'

type F = Node<'float'>
type V2 = Node<'vec2'>

function sat(x: F): F {
  return clamp(x, 0, 1)
}

/** Signed distance to a triangle (for the arrow icon and the fish's tail). */
export const sdTriangle = Fn(([p, p0, p1, p2]: [V2, V2, V2, V2]) => {
  const e0 = p1.sub(p0)
  const e1 = p2.sub(p1)
  const e2 = p0.sub(p2)
  const v0 = p.sub(p0)
  const v1 = p.sub(p1)
  const v2 = p.sub(p2)
  const pq0 = v0.sub(e0.mul(sat(dot(v0, e0).div(dot(e0, e0)))))
  const pq1 = v1.sub(e1.mul(sat(dot(v1, e1).div(dot(e1, e1)))))
  const pq2 = v2.sub(e2.mul(sat(dot(v2, e2).div(dot(e2, e2)))))
  const s = sign(e0.x.mul(e2.y).sub(e0.y.mul(e2.x)))
  const d = min(
    min(vec2(dot(pq0, pq0), s.mul(v0.x.mul(e0.y).sub(v0.y.mul(e0.x)))),
      vec2(dot(pq1, pq1), s.mul(v1.x.mul(e1.y).sub(v1.y.mul(e1.x))))),
    vec2(dot(pq2, pq2), s.mul(v2.x.mul(e2.y).sub(v2.y.mul(e2.x)))),
  )
  return sqrt(d.x).negate().mul(sign(d.y))
}).setLayout({
  name: 'fwSdTriangle', type: 'float',
  inputs: [{ name: 'p', type: 'vec2' }, { name: 'p0', type: 'vec2' }, { name: 'p1', type: 'vec2' }, { name: 'p2', type: 'vec2' }],
})

export const sdBox = Fn(([p, b]: [V2, V2]) => {
  const d = abs(p).sub(b)
  return length(max(d, 0)).add(min(max(d.x, d.y), 0))
}).setLayout({ name: 'fwSdBox', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'b', type: 'vec2' }] })

/** Signed distance to a capsule (a line from a to b, r thick). */
export const sdCapsule = Fn(([p, a, b, r]: [V2, V2, V2, F]) => {
  const pa = p.sub(a)
  const ba = b.sub(a)
  const h = sat(dot(pa, ba).div(dot(ba, ba)))
  return length(pa.sub(ba.mul(h))).sub(r)
}).setLayout({
  name: 'fwSdCapsule', type: 'float',
  inputs: [{ name: 'p', type: 'vec2' }, { name: 'a', type: 'vec2' }, { name: 'b', type: 'vec2' }, { name: 'r', type: 'float' }],
})

/** Approximate signed distance to an ellipse with radii r, turned by `angle` (clockwise on screen). */
export const sdEllipse = Fn(([p, c, r, angle]: [V2, V2, V2, F]) => {
  const s = sin(angle)
  const k = cos(angle)
  const q = p.sub(c)
  const turned = vec2(q.x.mul(k).add(q.y.mul(s)), q.x.negate().mul(s).add(q.y.mul(k)))
  return length(turned.div(r)).sub(1).mul(min(r.x, r.y))
}).setLayout({
  name: 'fwSdEllipse', type: 'float',
  inputs: [{ name: 'p', type: 'vec2' }, { name: 'c', type: 'vec2' }, { name: 'r', type: 'vec2' }, { name: 'angle', type: 'float' }],
})

/** A four-point twinkle of radius R centred on c: the curve √|x| + √|y| = √R (concave sides, sharp
 *  points). A distance-like value (about distance units near the edge). */
export const sdTwinkle = Fn(([p, c, R]: [V2, V2, F]) => {
  const q = abs(p.sub(c))
  return sqrt(q.x).add(sqrt(q.y)).sub(sqrt(R)).mul(sqrt(R)).mul(1.2)
}).setLayout({
  name: 'fwSdTwinkle', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'c', type: 'vec2' }, { name: 'R', type: 'float' }],
})

/** An open hand, palm towards us: a rounded palm, four finger capsules and a thumb. */
export const sdHand = Fn(([p]: [V2]) => {
  const palm = p.sub(vec2(0.08, 0.3))
  let d: F = sdBox(palm, vec2(0.45 - 0.22, 0.36 - 0.22)).sub(0.22)
  d = min(d, sdCapsule(p, vec2(-0.27, 0.1), vec2(-0.27, -0.58), float(0.1)))
  d = min(d, sdCapsule(p, vec2(-0.03, 0.1), vec2(-0.03, -0.74), float(0.1)))
  d = min(d, sdCapsule(p, vec2(0.21, 0.1), vec2(0.21, -0.66), float(0.1)))
  d = min(d, sdCapsule(p, vec2(0.43, 0.1), vec2(0.43, -0.4), float(0.1)))
  return min(d, sdCapsule(p, vec2(-0.28, 0.42), vec2(-0.7, 0.02), float(0.115)))
}).setLayout({ name: 'fwSdHand', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** A wand slanting up to the right with a big twinkle at its tip and two little ones beside. */
export const sdWand = Fn(([p]: [V2]) => {
  let d: F = sdCapsule(p, vec2(-0.66, 0.66), vec2(0.12, -0.12), float(0.09))
  d = min(d, sdTwinkle(p, vec2(0.36, -0.36), float(0.52)))
  d = min(d, sdTwinkle(p, vec2(0.7, 0.22), float(0.2)))
  return min(d, sdTwinkle(p, vec2(-0.22, -0.72), float(0.16)))
}).setLayout({ name: 'fwSdWand', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** Three twinkles of different sizes: magic. */
export const sdTwinkles = Fn(([p]: [V2]) => {
  let d: F = sdTwinkle(p, vec2(-0.2, 0.14), float(0.66))
  d = min(d, sdTwinkle(p, vec2(0.52, -0.46), float(0.38)))
  return min(d, sdTwinkle(p, vec2(0.56, 0.58), float(0.26)))
}).setLayout({ name: 'fwSdTwinkles', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** A pair of butterfly wings: a big upper lobe and a smaller lower one each side, mirrored, with a
 *  thin gap down the middle. */
export const sdButterfly = Fn(([p]: [V2]) => {
  const q = vec2(abs(p.x), p.y)
  const upper = sdEllipse(q, vec2(0.46, -0.22), vec2(0.44, 0.56), float(0.62))
  const lower = sdEllipse(q, vec2(0.36, 0.42), vec2(0.3, 0.34), float(-0.5))
  return max(min(upper, lower), float(0.08).sub(q.x))
}).setLayout({ name: 'fwSdButterfly', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

// MARK: - Distances of the shapes that anti-alias with fwidth(d)

/** The heart's distance (point down), in the Metal shader's heart space. */
export const heartDistance = Fn(([p]: [V2]) => {
  const h = vec2(abs(p.x), p.y.negate()).mul(0.62).add(vec2(0, 0.55)).toVar('hh')
  const d = float(0).toVar('hd')
  If(h.x.add(h.y).greaterThan(1), () => {
    d.assign(length(h.sub(vec2(0.25, 0.75))).sub(0.35355))
  }).Else(() => {
    const m = max(h.x.add(h.y), 0).mul(0.5)
    const a1 = h.sub(vec2(0, 1))
    const a2 = h.sub(vec2(m, m))
    d.assign(sqrt(min(dot(a1, a1), dot(a2, a2))).mul(sign(h.x.sub(h.y))))
  })
  return d
}).setLayout({ name: 'fwHeartDistance', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** The rounded box filling the quad; `rad` = corner radius 0…1. */
export const boxDistance = Fn(([p, rad]: [V2, F]) => {
  const q = abs(p).sub(float(1).sub(rad))
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(rad)
}).setLayout({ name: 'fwBoxDistance', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'rad', type: 'float' }] })

/** The five-point star, point up, tips on the quad edges; `inner` = inner radius. */
export const starDistance = Fn(([p, inner]: [V2, F]) => {
  const k1 = vec2(0.809016994, -0.587785252)
  const k2 = vec2(-0.809016994, -0.587785252)
  const s = vec2(abs(p.x), p.y.negate()).toVar('ss')
  s.assign(s.sub(k1.mul(max(dot(k1, s), 0).mul(2))))
  s.assign(s.sub(k2.mul(max(dot(k2, s), 0).mul(2))))
  const t = vec2(abs(s.x), s.y.sub(1))
  const ba = vec2(0.587785252, 0.809016994).mul(inner).sub(vec2(0, 1))
  const hh = clamp(dot(t, ba).div(dot(ba, ba)), 0, 1)
  return length(t.sub(ba.mul(hh))).mul(sign(t.y.mul(ba.x).sub(t.x.mul(ba.y))))
}).setLayout({ name: 'fwStarDistance', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'inner', type: 'float' }] })

/** The chunky rounded up-arrow. */
export const arrowDistance = Fn(([p]: [V2]) => {
  const tri = sdTriangle(p, vec2(0, -0.82), vec2(-0.72, -0.02), vec2(0.72, -0.02))
  const stem = sdBox(p.sub(vec2(0, 0.36)), vec2(0.24, 0.42))
  return min(tri, stem).sub(0.06)
}).setLayout({ name: 'fwArrowDistance', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] })

/** The crescent moon (a disc with a smaller one taken out of its right side), grown by k. */
export const moonDistance = Fn(([p, k]: [V2, F]) => {
  return max(length(p).sub(0.86), length(p.sub(vec2(0.42, -0.14))).sub(0.66).negate()).sub(k)
}).setLayout({ name: 'fwMoonDistance', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'k', type: 'float' }] })

/** The fish (oval body on the right, forked tail on the left), grown by k. */
export const fishDistance = Fn(([p, k]: [V2, F]) => {
  const q = p.sub(vec2(0.16, 0)).div(vec2(0.7, 0.54))
  const body = length(q).sub(1).mul(0.54)
  const tail = sdTriangle(p, vec2(-0.4, 0), vec2(-0.88, -0.48), vec2(-0.88, 0.48))
  const notch = length(p.sub(vec2(-1.02, 0))).sub(0.22)
  return min(body, max(tail, notch.negate())).sub(k)
}).setLayout({ name: 'fwFishDistance', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'k', type: 'float' }] })
