// Port of FairyWings/Engine/Render/Shape.swift
// PROVISIONAL: the shared-contract part (docs/ENGINE-API.md Part 1); the render package owns this
// file and adds what the shader needs (flags, the per-shape doc comments).

/** What a quad shows. `texture` samples the batch's texture; the rest are procedural shapes. */
export const Shape = {
  texture: 0, glow: 1, sparkle: 2, ring: 3, crescent: 4, orb: 5, disc: 6, beam: 7, heart: 8, box: 9,
  star: 10, island: 11, fade: 12, cloud: 13, arrow: 14, hand: 15, wand: 16, twinkles: 17,
  butterfly: 18, moon: 19, fish: 20,
} as const
export type Shape = (typeof Shape)[keyof typeof Shape]

/** Normal painting, or adding light. Same pipeline: additive is premultiplied colour with alpha 0. */
export const Blend = { alpha: 0, additive: 1 } as const
export type Blend = (typeof Blend)[keyof typeof Blend]
