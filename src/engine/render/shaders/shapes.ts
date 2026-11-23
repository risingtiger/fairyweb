// Port of FairyWings/Engine/Render/Shaders.metal (the procedural shapes of `quadFragment`)
//
// `shapeColor` is the switch on the shape id: one real branch per shape, so a fragment runs only
// its own shape's maths. Everything it needs from derivatives arrives precomputed (`Derivatives`),
// because WGSL allows `fwidth`/`dFdx` only in uniform control flow, before this branch.
import { If, abs, clamp, float, length, max, min, mix, pow, smoothstep, vec2, vec3, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'
import { Shape } from '../shape'
import { islandColor } from './island'
import {
  arrowDistance, boxDistance, fishDistance, heartDistance, moonDistance, sdButterfly, sdHand, sdTwinkles, sdWand,
  starDistance,
} from './sdf'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V4 = Node<'vec4'>

/** What the shapes need from the derivatives, taken before the branch. `dpx`/`dpy`: p at the next
 *  pixel in x / in y (the one above: three negates dFdy) minus p. `fwR`: fwidth(r). `px`: max(fwidth(p.x), fwidth(p.y)). */
export type Derivatives = { dpx: V2; dpy: V2; fwR: F; px: F }

/** The per-quad inputs of a shape: local p (−1…1, y down), r = |p|, premultiplied tint, k (param),
 *  and the extra floats (the uv rectangle's slot: orb core colour and ratio, island aspect and seed). */
export type ShapeInputs = { p: V2; r: F; tint: V4; k: F; extra: V4 }

function sat(x: F): F {
  return clamp(x, 0, 1)
}

/** Anti-aliasing width for a distance field: at least `soft`, never less than ~1.5 pixels. */
function aaWidth(fwd: F, soft: number): F {
  return max(float(soft), fwd.mul(1.5))
}

/** fwidth(d) of a distance function of p as a per-pixel forward difference (see sdf.ts). */
function fwidthOf(d: F, right: F, down: F): F {
  return abs(right.sub(d)).add(abs(down.sub(d)))
}

/** Coverage of an icon distance: a pixel-wide anti-aliased edge at any size. */
function iconCover(d: F, px: F): F {
  return sat(float(0.5).sub(d.div(px.mul(1.5))))
}

/** Coverage 1 − smoothstep(−aaWidth, 0, d) of a shape whose edge width follows fwidth(d). */
function solidCover(d: F, fwd: F, soft: number): F {
  return float(1).sub(smoothstep(aaWidth(fwd, soft).negate(), 0, d))
}

/** Writes the colour of procedural shape `shape` into `out` (premultiplied; alpha 0 = additive). */
export function shapeColor(shape: Node<'uint'>, q: ShapeInputs, dv: Derivatives, out: V4): void {
  const { p, r, tint, k } = q
  const cover = (a: F): void => {
    out.assign(tint.mul(a))
  }
  If(shape.equal(Shape.glow), () => {
    cover(pow(sat(float(1).sub(r)), max(k.add(2), 0.05)))
  }).ElseIf(shape.equal(Shape.sparkle), () => {
    const rays = sat(float(1).sub(abs(p.x.mul(p.y)).mul(14))).mul(pow(sat(float(1).sub(r)), 1.2))
    cover(max(rays.mul(rays), pow(sat(float(1).sub(r.mul(1.8))), 1.5)))
  }).ElseIf(shape.equal(Shape.ring), () => {
    const t = max(k, dv.fwR.mul(1.5))
    const v = sat(float(1).sub(abs(r.sub(float(1).sub(t))).div(t)))
    cover(v.mul(v))
  }).ElseIf(shape.equal(Shape.crescent), () => {
    const outer = sat(float(1).sub(r).mul(10))
    const inner = sat(length(p.sub(vec2(-0.42, 0))).sub(0.8).mul(9))
    const lead = sat(p.x.mul(0.9).add(0.55))
    cover(outer.mul(inner).mul(lead))
  }).ElseIf(shape.equal(Shape.orb), () => {
    out.assign(orbColor(q))
  }).ElseIf(shape.equal(Shape.disc), () => {
    const e0 = min(sat(k).mul(0.6).add(0.2), float(1).sub(dv.fwR.mul(1.5)))
    cover(float(1).sub(smoothstep(e0, 1, r)))
  }).ElseIf(shape.equal(Shape.beam), () => {
    const along = p.x.mul(0.5).add(0.5)
    const w = mix(0.15, 1, along)
    cover(pow(sat(float(1).sub(abs(p.y).div(w))), max(k.add(2), 0.05))
      .mul(pow(sat(float(1).sub(along)), 1.3)).mul(sat(along.mul(8))))
  }).ElseIf(shape.equal(Shape.heart), () => {
    const d = heartDistance(p).toVar('heartD')
    const e = max(fwidthOf(d, heartDistance(p.add(dv.dpx)), heartDistance(p.add(dv.dpy))), 0.02)
    cover(float(1).sub(smoothstep(e.negate().sub(k.mul(0.25)), e, d)))
  }).ElseIf(shape.equal(Shape.box), () => {
    const rad = clamp(k, 0, 1).toVar('boxRad')
    const d = boxDistance(p, rad).toVar('boxD')
    cover(solidCover(d, fwidthOf(d, boxDistance(p.add(dv.dpx), rad), boxDistance(p.add(dv.dpy), rad)), 0.03))
  }).ElseIf(shape.equal(Shape.star), () => {
    const inner = clamp(k.lessThanEqual(0).select(float(0.38), k), 0.05, 0.95).toVar('starInner')
    const d = starDistance(p, inner).toVar('starD')
    cover(solidCover(d, fwidthOf(d, starDistance(p.add(dv.dpx), inner), starDistance(p.add(dv.dpy), inner)), 0.03))
  }).ElseIf(shape.equal(Shape.island), () => {
    const ic = islandColor(p, max(q.extra.x, 0.1), q.extra.y).toVar('ic')
    out.assign(vec4(ic.rgb.mul(tint.rgb).mul(ic.a), tint.a.mul(ic.a)))
  }).ElseIf(shape.equal(Shape.fade), () => {
    cover(smoothstep(-1, max(k, 0.001).mul(2).sub(1), p.y))
  }).ElseIf(shape.equal(Shape.cloud), () => {
    out.assign(cloudColor(q))
  }).ElseIf(shape.equal(Shape.arrow), () => {
    // A chunky rounded up-arrow (touch-pad icon).
    const d = arrowDistance(p).toVar('arrowD')
    cover(solidCover(d, fwidthOf(d, arrowDistance(p.add(dv.dpx)), arrowDistance(p.add(dv.dpy))), 0.02))
  }).ElseIf(shape.equal(Shape.hand), () => {
    cover(iconCover(sdHand(p), dv.px))
  }).ElseIf(shape.equal(Shape.wand), () => {
    cover(iconCover(sdWand(p), dv.px))
  }).ElseIf(shape.equal(Shape.twinkles), () => {
    cover(iconCover(sdTwinkles(p), dv.px))
  }).ElseIf(shape.equal(Shape.butterfly), () => {
    cover(iconCover(sdButterfly(p), dv.px))
  }).ElseIf(shape.equal(Shape.moon), () => {
    // A disc with a smaller one taken out of its right side; k grows it (an outline).
    const d = moonDistance(p, k).toVar('moonD')
    cover(solidCover(d, fwidthOf(d, moonDistance(p.add(dv.dpx), k), moonDistance(p.add(dv.dpy), k)), 0.03))
  }).ElseIf(shape.equal(Shape.fish), () => {
    // An oval body on the right, a forked tail on the left; k grows it (an outline).
    const d = fishDistance(p, k).toVar('fishD')
    cover(solidCover(d, fwidthOf(d, fishDistance(p.add(dv.dpx), k), fishDistance(p.add(dv.dpy), k)), 0.03))
  }).Else(() => {
    out.assign(vec4(0, 0, 0, 0))
  })
}

/** A whole orb in one quad: a soft halo (alpha-blended, tint colour) plus a hot core (additive, core
 *  colour from extra.rgb), core radius = extra.w of the quad radius. */
function orbColor(q: ShapeInputs): V4 {
  const coreR = clamp(q.extra.w, 0.05, 1)
  const halo = pow(sat(float(1).sub(q.r)), max(q.k.add(2), 0.05)).toVar('halo')
  const rr = q.r.div(coreR).toVar('rr')
  const core = pow(sat(float(1).sub(rr)), 3).mul(0.55).add(pow(sat(float(1).sub(rr.mul(2.2))), 1.5))
  return vec4(q.tint.rgb.mul(halo).add(q.extra.rgb.mul(core)), q.tint.a.mul(halo))
}

/** A cumulus puff: three soft lobes on a flat-ish base, lighter at the upper left. */
function cloudColor(q: ShapeInputs): V4 {
  const { p, tint } = q
  const soft = mix(0.35, 0.9, sat(q.k)).toVar('cloudSoft')
  const lobe = (cx: number, cy: number, rx: number, ry: number): F =>
    float(1).sub(smoothstep(soft, 1, length(p.sub(vec2(cx, cy)).div(vec2(rx, ry)))))
  const a = max(max(lobe(-0.48, 0.18, 0.52, 0.55), lobe(0.02, -0.12, 0.62, 0.78)),
    max(lobe(0.48, 0.2, 0.5, 0.52), lobe(0, 0.35, 0.98, 0.5))).toVar('cloudA')
  const shine = float(1).sub(smoothstep(0, 1, length(p.sub(vec2(-0.2, -0.32)).div(vec2(0.55, 0.4))))).mul(0.75)
  const shade = float(1).sub(smoothstep(0, 0.8, p.y).mul(0.12))
  const top = max(tint.a, max(tint.r, max(tint.g, tint.b))).toVar('cloudTop')
  const rgb = tint.rgb.mul(shade).add(vec3(top, top, top).mul(shine.mul(0.6)).mul(vec3(1, 1, 1).sub(tint.rgb.div(max(top, 0.001)))))
  return vec4(rgb.mul(a), tint.a.mul(a))
}
