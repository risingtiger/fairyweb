// Port of FairyWings/Engine/Render/ShaderTypes.h
//
// The data the CPU hands the GPU, laid out once here so `quads.ts` (writer) and
// `shaders/quadMaterial.ts` (reader) agree float for float. On iOS this was a 48-byte struct per
// quad plus `setVertexBytes` uniforms; on the web it is ONE storage buffer of vec4<f32>, uploaded
// with one `writeBuffer` per frame:
//
//   vec4 [0, 192)        48 views × 4 vec4 (VIEW_*)
//   vec4 [192, 208)      16 gaps: (left, right, seed, 0), relative to the centre of their view
//   vec4 [208, …)        16 384 quads × 4 vec4 (QUAD_*)
//
// All f32 (no halves): 64 bytes per quad instead of 48, but no conversions on the CPU and the
// full precision of the doubles the game computes with.

/** Views per frame (FW_MAX_VIEWS). */
export const MAX_VIEWS = 48
/** Gap spans per frame across all views (FW_MAX_GAPS). */
export const MAX_GAPS = 16
/** Quads per frame (QuadRenderer.Tuning.maxQuads). */
export const MAX_QUADS = 16_384

/** vec4s per view record:
 *  0: scale.x (2 / width), scale.y (−2 / height), imageHeight, topFade
 *  1: haze r, g, b, hazeAmount
 *  2: saturation, gapStart, gapCount, raggedWidth
 *  3: raggedOverhang, 0, 0, 0 */
export const VIEW_VEC4S = 4
/** vec4s per quad record:
 *  0: uvRect u0, v0, u1, v1 (a shape's extra floats)
 *  1: centre.x, centre.y (relative to the view centre), size.x, size.y (negative width mirrors)
 *  2: premultiplied colour r, g, b, a (alpha 0 = additive)
 *  3: rotation, skew, param, packed (shape | view << 8 | flags << 16, an exact integer in f32) */
export const QUAD_VEC4S = 4

export const VIEWS_BASE = 0
export const GAPS_BASE = VIEWS_BASE + MAX_VIEWS * VIEW_VEC4S
export const QUADS_BASE = GAPS_BASE + MAX_GAPS
/** vec4s in the whole buffer. */
export const BUFFER_VEC4S = QUADS_BASE + MAX_QUADS * QUAD_VEC4S

/** Shift of the view index and of the flags inside the packed word. */
export const VIEW_SHIFT = 8
export const FLAGS_SHIFT = 16
