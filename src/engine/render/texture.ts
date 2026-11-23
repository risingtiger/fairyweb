// Port of FairyWings/Engine/Render/TextureLoader.swift
// PROVISIONAL STUB of the shared contract (docs/ENGINE-API.md Part 1). The render package
// implements this file.
import type * as Quads from './quads'

/** A loaded GPU texture. Compare with `===`. */
export type Texture = { readonly name: string; readonly width: number; readonly height: number }

/** Made once from the renderer; loads KTX2 files through `Bundle`. */
export type Loader = { readonly quads: Quads.Quads }

export function createLoader(r: Quads.Quads): Loader {
  return { quads: r }
}

/** Loads `stem + '.ktx2'` (e.g. 'scenes/meadow/sky'). Missing file = an Error naming it. */
export function load(_loader: Loader, stem: string): Promise<Texture> {
  throw new Error(`Texture.load is not implemented yet (${stem})`)
}
