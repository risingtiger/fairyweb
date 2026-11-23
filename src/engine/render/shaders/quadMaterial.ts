// Port of FairyWings/Engine/Render/Shaders.metal (quadVertex, quadFragment, gapKeep) and of the
// pipeline state in MetalContext.swift
//
// The one and only material. Every quad goes through it: sprites, parallax layers, procedural
// shapes, particles, the touch pad and the glow-layer composite. Blending is premultiplied alpha
// (src + dst × (1 − srcAlpha)); a fragment that comes out with alpha 0 but colour kept adds light,
// which is how additive drawing works without a second pipeline. All colour maths is in gamma
// space on the byte values as they are.
//
// Web specifics:
// - The quads, views and gaps come from ONE read-only storage buffer (shaderTypes.ts). There are no
//   vertex attributes: the vertex stage finds its quad from `vertex_index` (four vertices per quad,
//   a shared index buffer), so a batch is just an index range of one buffer.
// - One texture binding (`map`) whose value `quadPasses.ts` points at each batch's texture.
// - The fragment stage takes the texture sample and every derivative first, in uniform control
//   flow (WGSL requires it), then branches on the shape id.
import {
  CustomBlending, DoubleSide, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, AddEquation,
} from 'three/webgpu'
import type { Node, StorageBufferAttribute, StorageBufferNode, Texture as ThreeTexture, TextureNode } from 'three/webgpu'
import {
  Break, Fn, If, Loop, abs, cos, cross, dFdx, dFdy, dot, float, fwidth, length, max, min, mix, select, sin, smoothstep,
  storage, texture, uint, varying, vec2, vec3, vec4, vertexIndex,
} from 'three/tsl'
import {
  BUFFER_VEC4S, FLAGS_SHIFT, GAPS_BASE, QUAD_VEC4S, QUADS_BASE, VIEW_SHIFT, VIEW_VEC4S, VIEWS_BASE,
} from '../shaderTypes'
import { QuadFlags, Shape } from '../shape'
import { fbm2 } from './noise'
import { shapeColor } from './shapes'

type F = Node<'float'>
type U = Node<'uint'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>

/** The material and the texture node whose value selects a batch's texture. */
export type QuadMaterial = { material: NodeMaterial; map: TextureNode }

/** The luma weights the saturation and paint maths use. */
const LUMA = vec3(0.299, 0.587, 0.114)

type Buffer = StorageBufferNode<'vec4'>

/** Builds the material over `data` (the frame's storage buffer). `pbo`: read the buffer through a
 *  texture (the WebGL2 fallback has no storage buffers in render shaders). */
export function create(data: StorageBufferAttribute, placeholder: ThreeTexture, pbo: boolean): QuadMaterial {
  const buffer = storage(data, 'vec4', BUFFER_VEC4S).toReadOnly().setPBO(pbo)
  const map = texture(placeholder)
  const material = new NodeMaterial()
  const v = vertexStage(buffer)
  material.vertexNode = v.position
  material.fragmentNode = fragmentStage(buffer, map, v)
  material.blending = CustomBlending
  material.blendEquation = AddEquation
  material.blendEquationAlpha = AddEquation
  material.blendSrc = OneFactor
  material.blendDst = OneMinusSrcAlphaFactor
  material.blendSrcAlpha = OneFactor
  material.blendDstAlpha = OneMinusSrcAlphaFactor
  // Opaque in three's eyes (every quad material must agree, THREE-NOTES 6) and single pass.
  material.transparent = false
  material.forceSinglePass = true
  material.depthTest = false
  material.depthWrite = false
  material.side = DoubleSide
  material.fog = false
  material.name = 'Quad'
  return { material, map }
}

// MARK: - Vertex stage

/** What the vertex stage hands the fragment stage. */
type Varyings = { position: V4; uv: V2; local: V2; viewPos: V2; color: V4; extra: V4; param: F; packed: U }

function vertexStage(buffer: Buffer): Varyings {
  // Four vertices per quad (index buffer: 0 1 2, 2 1 3): corners (0,0) (1,0) (0,1) (1,1).
  const corner = vertexIndex.bitAnd(uint(3))
  const c = vec2(float(corner.bitAnd(uint(1))), float(corner.shiftRight(uint(1))))
  const base = vertexIndex.shiftRight(uint(2)).mul(uint(QUAD_VEC4S)).add(uint(QUADS_BASE))
  const uvRect: V4 = buffer.element(base)
  const geometry: V4 = buffer.element(base.add(uint(1)))
  const color: V4 = buffer.element(base.add(uint(2)))
  const misc: V4 = buffer.element(base.add(uint(3)))
  const packed = uint(misc.w)
  const view = packed.shiftRight(uint(VIEW_SHIFT)).bitAnd(uint(255))
  const fullScreen = packed.shiftRight(uint(FLAGS_SHIFT)).bitAnd(uint(QuadFlags.fullScreen)).notEqual(uint(0))
  const isTexture = packed.bitAnd(uint(255)).equal(uint(Shape.texture))
  const size = geometry.zw
  const centre = geometry.xy

  const offset = c.sub(0.5).mul(size)
  const sheared = vec2(offset.x.add(offset.y.mul(misc.y)), offset.y)
  const s = sin(misc.x)
  const k = cos(misc.x)
  // Clockwise on screen, because y is down.
  const rel = centre.add(vec2(sheared.x.mul(k).sub(sheared.y.mul(s)), sheared.x.mul(s).add(sheared.y.mul(k))))
  const viewScale: V2 = buffer.element(view.mul(uint(VIEW_VEC4S)).add(uint(VIEWS_BASE))).xy

  // A glow-layer composite: `centre` and `size` are a rectangle in clip space, and the layer is
  // sampled at the same spot, so only the part of the screen the layer drew on is composited.
  const clipFull = centre.add(c.sub(0.5).mul(size).mul(vec2(1, -1)))
  const clip = select(fullScreen, clipFull, rel.mul(viewScale))
  const uvFull = vec2(clipFull.x.mul(0.5).add(0.5), float(0.5).sub(clipFull.y.mul(0.5)))
  // Shapes sample texel (0, 0) at mip 0: the one sample every fragment takes stays in the cache.
  const uv = select(isTexture, select(fullScreen, uvFull, mix(uvRect.xy, uvRect.zw, c)), vec2(0, 0))

  return {
    position: vec4(clip, 0, 1),
    uv: varying(uv, 'vQuadUv'),
    local: varying(c.mul(2).sub(1), 'vQuadLocal'),
    viewPos: varying(rel, 'vQuadViewPos'),
    color: flat(varying(color, 'vQuadColor')),
    extra: flat(varying(uvRect, 'vQuadExtra')),
    param: flat(varying(misc.z, 'vQuadParam')),
    packed: varying(packed, 'vQuadPacked'),
  }
}

/** Constant across the quad: no interpolation. */
function flat<T extends Node>(node: T): T {
  ;(node as unknown as { setInterpolation(type: string, sampling: string): void }).setInterpolation('flat', 'either')
  return node
}

// MARK: - Fragment stage

function fragmentStage(buffer: Buffer, map: TextureNode, v: Varyings): V4 {
  return Fn(() => {
    const p = v.local
    // Uniform control flow: the one texture sample and every derivative, before any branch.
    // No texture matrix (three adds a per-object mat3 uniform and a multiply per fragment
    // otherwise): the uv rectangle already says where to sample.
    const sampled = map.sample(v.uv)
    sampled.updateMatrix = false
    const texel = sampled.toVar('texel')
    const r = length(p).toVar('r')
    const dpx = dFdx(p).toVar('dpx')
    const dpy = dFdy(p).toVar('dpy')
    const fwR = fwidth(r).toVar('fwR')
    const px = max(abs(dpx.x).add(abs(dpy.x)), abs(dpx.y).add(abs(dpy.y))).toVar('px')

    const shape = v.packed.bitAnd(uint(255)).toVar('shape')
    const flags = v.packed.shiftRight(uint(FLAGS_SHIFT)).toVar('flags')
    const out = vec4(0, 0, 0, 0).toVar('quadOut')
    If(shape.equal(uint(Shape.texture)), () => {
      out.assign(texturedColor(buffer, texel, v, flags))
    }).Else(() => {
      shapeColor(shape, { p, r, tint: v.color, k: v.param, extra: v.extra }, { dpx, dpy, fwR, px }, out)
    })
    return out
  })()
}

function hasFlag(flags: U, flag: number): Node<'bool'> {
  return flags.bitAnd(uint(flag)).notEqual(uint(0))
}

/** The texture path: view style (unless a composite), then paint, hue or flash, then the tint. */
function texturedColor(buffer: Buffer, texel: V4, v: Varyings, flags: U): V4 {
  const c = texel.toVar('tc')
  If(hasFlag(flags, QuadFlags.fullScreen).not(), () => {
    // Block compression leaves rgb a little above alpha on some texels (and small values where
    // alpha is 0), which would show as faint halos under premultiplied blending: clamp to valid
    // premultiplied colour first. Not for a glow-layer composite: additive light in the layer is
    // rgb above alpha on purpose.
    c.assign(vec4(min(c.rgb, c.a), c.a))
    If(hasFlag(flags, QuadFlags.styled), () => {
      applyViewStyle(buffer, c, v)
    })
  })
  const result = vec4(0, 0, 0, 0).toVar('texOut')
  If(hasFlag(flags, QuadFlags.paint), () => {
    result.assign(painted(c, v.color, v.param))
  }).Else(() => {
    If(hasFlag(flags, QuadFlags.hue), () => {
      c.assign(vec4(hueTurn(c.rgb, v.param), c.a))
    }).ElseIf(v.param.greaterThan(0), () => {
      c.assign(vec4(mix(c.rgb, vec3(c.a, c.a, c.a), v.param), c.a)) // flash toward premultiplied white
    })
    result.assign(c.mul(v.color))
  })
  return result
}

/** Top fade, gap cut-outs, saturation and haze of the quad's view (parallax layers). */
function applyViewStyle(buffer: Buffer, c: V4, v: Varyings): void {
  const vb = v.packed.shiftRight(uint(VIEW_SHIFT)).bitAnd(uint(255)).mul(uint(VIEW_VEC4S)).add(uint(VIEWS_BASE)).toVar('vb')
  const v0: V4 = buffer.element(vb).toVar('view0') // scale.xy, imageHeight, topFade
  const v1: V4 = buffer.element(vb.add(uint(1))).toVar('view1') // haze rgb, amount
  const v2: V4 = buffer.element(vb.add(uint(2))).toVar('view2') // saturation, gapStart, gapCount, raggedWidth
  const v3: V4 = buffer.element(vb.add(uint(3))).toVar('view3') // raggedOverhang
  const ty = v.local.y.mul(0.5).add(0.5).toVar('ty')
  If(v0.w.greaterThan(0), () => {
    c.mulAssign(smoothstep(0, v0.w, ty))
  })
  If(v2.z.greaterThan(0), () => {
    c.mulAssign(gapKeep(buffer, v.viewPos, ty, uint(v2.y), uint(v2.z), v2.w, v3.x, v0.z))
  })
  If(v2.x.notEqual(1), () => {
    const grey = dot(c.rgb, LUMA)
    c.assign(vec4(mix(vec3(grey, grey, grey), c.rgb, v2.x), c.a))
  })
  If(v1.w.greaterThan(0), () => {
    c.assign(vec4(mix(c.rgb, v1.rgb.mul(c.a), v1.w), c.a))
  })
}

/** Ground gap cut-outs with ragged, hedge-like edges (spec 11.4): 0 inside a gap, 1 on solid
 *  ground, noise-shaped in between. */
function gapKeep(buffer: Buffer, viewPos: V2, ty: F, gapStart: U, gapCount: U, raggedWidth: F, overhang: F, imageHeight: F): F {
  const keep = float(1).toVar('keep')
  const w = max(raggedWidth, 0.001).toVar('raggedW')
  const h = max(imageHeight, 1).toVar('imageH')
  const x = viewPos.x
  Loop({ start: uint(0), end: gapCount, type: 'uint', condition: '<' }, ({ i }: { i: U }) => {
    const g: V4 = buffer.element(uint(GAPS_BASE).add(gapStart).add(i)).toVar('gap')
    const leftEnd = g.x.add(overhang).toVar('leftEnd') // where the ground left of the gap ends
    const rightEnd = g.y.sub(overhang).toVar('rightEnd') // where the ground right of the gap starts
    If(x.greaterThan(leftEnd).and(x.lessThan(rightEnd)), () => {
      keep.assign(0)
      Break()
    })
    // Distance into the ground from the nearer stretch end.
    const d = float(0).toVar('gapD')
    const seed = float(0).toVar('gapSeed')
    If(x.lessThanEqual(leftEnd), () => {
      d.assign(leftEnd.sub(x))
      seed.assign(g.z.mul(7.13))
    }).Else(() => {
      d.assign(x.sub(rightEnd))
      seed.assign(g.z.mul(7.13).add(31.7))
    })
    If(d.lessThan(w), () => {
      // Noise anchored to the cut edge, isotropic in image-height units, ~24 bumps per height.
      const n = fbm2(vec2(d.div(h), ty).mul(24).add(vec2(seed, 0)))
      const t = ty.mul(0.38).add(smoothstep(0.2, 0.8, n).mul(0.56)).toVar('gapT')
      keep.mulAssign(smoothstep(t, t.add(0.05), d.div(w)))
    })
  })
  return keep
}

/** Painted the tint's colour by its lightness: `k` light is the colour itself, darker texels
 *  darker, lighter ones toward white. The tint's alpha still fades it. */
function painted(c: V4, tint: V4, k: F): V4 {
  const a = c.a
  const rgb = select(a.greaterThan(0), c.rgb.div(a), vec3(0, 0, 0))
  const l = dot(rgb, LUMA).toVar('paintL')
  const ta = max(tint.a, 1e-3)
  const col = tint.rgb.div(ta).toVar('paintCol')
  const ref = k.clamp(0.05, 0.99).toVar('paintRef')
  const out = select(l.lessThanEqual(ref), col.mul(l.div(ref)), mix(col, vec3(1, 1, 1), l.sub(ref).div(float(1).sub(ref))))
  return vec4(out.mul(a).mul(ta), a.mul(ta))
}

/** `c` turned `turns` of the way round the colour wheel: a rotation about the grey axis
 *  (Rodrigues), which keeps brightness and works on premultiplied colour. */
function hueTurn(c: V3, turns: F): V3 {
  const a = turns.mul(6.2831853)
  const cs = cos(a)
  const sn = sin(a)
  const k = vec3(0.57735027, 0.57735027, 0.57735027)
  return max(c.mul(cs).add(cross(k, c).mul(sn)).add(k.mul(dot(k, c)).mul(float(1).sub(cs))), 0)
}
