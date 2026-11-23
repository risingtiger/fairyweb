// Port of FairyWings/Engine/Render/ParallaxBackground.swift (ParallaxLayer)
import * as Color from './color'
import type { Texture } from './texture'

/** One background layer as data (spec 2.3). The image wraps horizontally for ever, so its texture
 *  must repeat in U (`Texture.loadRepeatingU`). */
export type ParallaxLayer = {
  readonly texture: Texture
  /** World units per texel. */
  scale: number
  /** World y of the image's top edge when the camera is at its rest height. */
  top: number
  /** How much of the camera's motion the layer follows (1 = moves with the world). */
  factorX: number
  factorY: number
  /** 1 = full colour, lower = toward grey. */
  saturation: number
  /** Haze colour and amount (0 = none). */
  fogColor: Color.Color
  fogAmount: number
  /** Soft fade from transparent at the image's top edge to opaque this many texels down (0 = none). */
  fadeTop: number
  /** The ground layer: gaps are cut out of it. */
  isGround: boolean
}

export function create(
  texture: Texture, scale: number, top: number, factorX: number, factorY: number, saturation = 1,
  fogColor: Color.Color = Color.WHITE, fogAmount = 0, fadeTop = 0, isGround = false,
): ParallaxLayer {
  if (!texture.repeatU) throw new Error(`A parallax layer needs a texture loaded with Texture.loadRepeatingU: ${texture.name}`)
  return { texture, scale, top, factorX, factorY, saturation, fogColor, fogAmount, fadeTop, isGround }
}

/** Drawn width of one tile, world units. */
export function tileWidth(layer: ParallaxLayer): number {
  return layer.texture.width * layer.scale
}

/** Drawn height, world units. */
export function height(layer: ParallaxLayer): number {
  return layer.texture.height * layer.scale
}
