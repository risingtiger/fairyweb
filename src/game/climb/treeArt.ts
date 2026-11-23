// Port of FairyWings/Game/Climb/TreeArt.swift
// SKELETON: signatures only

// Where Level 2's art lives in the bundle (DESIGN §9.2) and the names it goes by
// (docs/level2/ART-SLOT-IN.md).
// NOTE: on iOS every file is optional with a stand-in; on the web the tree's art is required.

/** The backdrop's segments and its manifest (`tree.json`). */
export const sceneFolder = 'scenes/tree'
export const segments: readonly string[] = ['tree-base', 'tree-middle-1', 'tree-middle-2', 'tree-middle-3', 'tree-top']
export const manifest = 'tree'
/** The perch and extras atlases (`perches.json` + `perches.png`, `extras.json` + `extras.png`). */
export const spriteFolder = 'sprites/climb'
export const perches = 'perches'
export const extras = 'extras'
/** Pip's wings (the wings sheet format: one frame, `w01`, pivot at the wing roots). */
export const pipWingsFolder = 'sprites/pip-wings'
export const pipWings = 'pip-wings'
export const pipWingsFrame = 'w01'
