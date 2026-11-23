// Port of AssetRef in FairyWings/Game/World/Level.swift
// SKELETON: signatures only (the two makers are ported: the level constants are built with them)

/**
 * A file a level loads for its story besides its parallax layers: a name without its extension
 * in a bundle folder (for example `tree-base` in `scenes/tree`). Names must be unique within one
 * kind of file in a level: the story looks them up by name (`Assets.texture` and friends).
 *
 * A required file that's missing stops the load with its name. An **optional** one
 * (`AssetRef.optional(name, folder)`) is loaded when it's in the bundle and simply left out
 * otherwise (its lookup is null), so a story can draw a stand-in until the art arrives (Level 2's
 * tree, perches and Pip's wings; docs/level2/ART-SLOT-IN.md).
 */
export type AssetRef = {
  name: string
  folder: string
  /** Loaded if it's there, skipped (null lookup) if it isn't. */
  isOptional: boolean
}

/** A required file. Swift `AssetRef(_ name:, in folder:)`. Load time. */
export function create(name: string, folder: string): AssetRef {
  return { name, folder, isOptional: false }
}

/** A file the level uses when it's in the bundle and does without when it isn't. Load time. */
export function optional(name: string, folder: string): AssetRef {
  return { name, folder, isOptional: true }
}
