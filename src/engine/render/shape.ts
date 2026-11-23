// Port of FairyWings/Engine/Render/Shape.swift (and the `Blend` enum of Color.swift)

/**
 * What a quad shows. `texture` samples the batch's texture; every other value is a procedural
 * shape drawn by the fragment shader from a signed-distance formula (spec 11.3), anti-aliased at
 * any size. Every shape works in the quad's local space p = −1…1 (y down), r = |p|, and reads one
 * number, `param` (written k below). The values are what the shader switches on
 * (`shaders/shapes.ts`); keep them in step.
 *
 * - texture (0): a textured quad (sprites, backgrounds); `param` = flash toward white (0…1).
 * - glow (1): soft radial glow (1 − r)^(2 + k). Bigger k sharpens; negative k (to about −1.4)
 *   gives a dense, edgeless cloud. Typical 0.2…1.
 * - sparkle (2): four-point twinkle, thin cross rays plus a small soft core. `param` unused.
 * - ring (3): soft ring touching the quad edge; k = thickness (0.05 fine … 0.15 bold).
 * - crescent (4): a slash bulging toward +x and fading toward −x (wand swings). `param` unused.
 * - orb (5): a whole glowing orb in one quad: soft halo (quad colour, alpha-blended) plus a hot
 *   core (additive). Through `Quads.shape`: k = core radius as a fraction of the quad radius
 *   (0 → 0.4), core = the colour 30 % toward white. `Quads.orb` gives full control.
 * - disc (6): soft ellipse; k = 0 very soft … 1 hard-edged.
 * - beam (7): a god ray from the −x end, widening and fading toward +x; k sharpens it sideways.
 * - heart (8): a heart, point down; k softens its edge (0 crisp).
 * - box (9): rounded rectangle filling the quad; k = corner radius (0 sharp … 1 full ellipse).
 * - star (10): five-point star, point up, tips touching the quad edges; k = inner radius
 *   (0.38 classic, 0.5 chubby; 0 means 0.38).
 * - island (11): a leafy floating meadow island; its own colours × the tint. `param` = whole-number
 *   seed; the aspect comes from the quad size. The walking surface is at local y = −0.38 (31 % of
 *   the quad height from its top).
 * - fade (12): vertical gradient, clear at the top edge, solid from k of the way down.
 * - cloud (13): a cumulus puff (three soft lobes, lighter at the upper left); k = softness
 *   (0 crisp … 1 soft, 0.55 typical).
 * - arrow (14): a chunky rounded up-arrow (touch-pad icon). `param` unused.
 * - hand (15): an open hand, palm towards us, thumb on the left (touch-pad icon: catch).
 * - wand (16): a wand slanting up to the right, a big twinkle at its tip (touch-pad icon).
 * - twinkles (17): three four-point twinkles of different sizes (touch-pad icon: magic).
 * - butterfly (18): a pair of butterfly wings, a thin gap down the middle (touch-pad icon: wings).
 * - moon (19): a crescent moon, horns to the right, filling 0.86 of the quad; k grows its edge
 *   outward by that much (an outline drawn behind it in the same quad).
 * - fish (20): a fish facing right (oval body, tail on the left), filling 0.9 of the quad; k grows
 *   its edge outward by that much.
 */
export const Shape = {
  texture: 0, glow: 1, sparkle: 2, ring: 3, crescent: 4, orb: 5, disc: 6, beam: 7, heart: 8, box: 9,
  star: 10, island: 11, fade: 12, cloud: 13, arrow: 14, hand: 15, wand: 16, twinkles: 17,
  butterfly: 18, moon: 19, fish: 20,
} as const
export type Shape = (typeof Shape)[keyof typeof Shape]

/**
 * How a quad's colour lands on what is already drawn. Both modes use the same pipeline: additive
 * packs the colour with alpha 0, so the premultiplied blend src + dst × (1 − srcAlpha) becomes
 * src + dst.
 */
export const Blend = { alpha: 0, additive: 1 } as const
export type Blend = (typeof Blend)[keyof typeof Blend]

/**
 * Bits of a quad's flags (they ride in the quad's packed word, see `shaderTypes.ts`).
 *
 * `wrapU` never reaches the GPU on the web: the U address mode belongs to the texture (a texture
 * loaded with `Texture.loadRepeatingU` repeats in U), so the shader has nothing to do for it.
 * `styled` is web-only: set on quads drawn through a view with a non-plain style, so plain quads
 * never read their view's style in the fragment stage.
 */
export const QuadFlags = {
  /** Repeat in U (looping parallax layers). Checked on the CPU only. */
  wrapU: 1,
  /** A rectangle in clip space (`centre`, `size`; centre 0 and size 2 × 2 cover the target) that
   *  ignores its view and samples its texture at the same screen spot (glow-layer composite). */
  fullScreen: 2,
  /** A textured quad's colours turn `param` (0…1) of the way round the colour wheel (no flash). */
  hue: 4,
  /** A textured quad is painted the tint's colour keeping its light and shade (`param` = the
   *  lightness that becomes the tint itself). No flash. */
  paint: 8,
  /** The quad's view has saturation, haze, a top fade or gaps (web only). */
  styled: 16,
} as const
