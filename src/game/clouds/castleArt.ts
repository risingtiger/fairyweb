// Port of FairyWings/Game/Clouds/CastleArt.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import { notPorted } from '../notPorted'
import type * as Assets from '../assets'
import * as AssetRef from '../world/assetRef'

// The castle scene's art (docs/level3/DESIGN.md §10; the brief is docs/level3/prompt-castle.md):
// where each file lives and the names the story looks them up by. All of it is optional (the
// Swift draws stand-ins without it; the port does not: the art exists).

/**
 * The stage's layers, back to front (`scenes/castle`), and its manifest (`castle.json`: each
 * layer's canvas and where it sits in it, the balcony's floor, the sockets).
 */
export const sceneFolder = 'scenes/castle'
export const sky = 'castle-sky'
export const landFar = 'castle-land-far'
export const cloudBank = 'castle-cloudbank'
export const towersBack = 'castle-towers-back'
export const tower = 'castle-tower'
export const layers: readonly string[] = [sky, landFar, cloudBank, towersBack, tower]
export const manifest = 'castle'
/**
 * Sheets (the engine's format): Twinkle, her wings (one frame, pivot at the root), the dragon,
 * and Pip's hover loop (drawn like his own sheets; docs/level3/prompt-hover.md).
 */
export const twinkle = 'twinkle'
export const twinkleWings = 'twinkle-wings'
export const dragon = 'dragon'
export const pipHover = 'pip-hover'

// `folder`, `textures`, `sheets` and `dataFiles` are ported: the level data calls them.

/** `sprites/<name>`. */
export function folder(name: string): string {
  return `sprites/${name}`
}

/** Every layer texture, as the level loads them (all optional). Load time. */
export function textures(): AssetRef.AssetRef[] {
  return layers.map((name) => AssetRef.optional(name, sceneFolder))
}

/** Every sheet (Twinkle, her wings, the dragon, Pip's hover), all optional. Load time. */
export function sheets(): AssetRef.AssetRef[] {
  return [twinkle, twinkleWings, dragon, pipHover].map((name) => AssetRef.optional(name, folder(name)))
}

/** The manifest, optional. Load time. */
export function dataFiles(): AssetRef.AssetRef[] {
  return [AssetRef.optional(manifest, sceneFolder)]
}

/** A layer's cut (Swift's `CastleManifest.Cut`): its canvas (pixels) and the trimmed picture's rectangle in it (pixels). */
export type Cut = {
  canvas: Vec2
  x: number
  y: number
  w: number
  h: number
}

/**
 * `castle.json`: where each layer's picture sits in its delivered canvas (the script trims the
 * empty parts away) and where the balcony's floor is in the tower's canvas. Fractions of the
 * canvas unless noted; the defaults are the brief's layout.
 */
export type CastleManifest = {
  /** The far land's horizon, a fraction down its canvas. Default 0.40. */
  horizon: number
  /** The balcony's floor in the tower's canvas: the line they stand on (y) and its ends (x). Defaults 0.64, 0.40, 0.92. */
  deckY: number
  deckLeft: number
  deckRight: number
  /** The tower's canvas (default 1024×1536), and the back towers' (landscape, default 1536×1024). */
  towerCanvas: Vec2
  backCanvas: Vec2
  /** Each layer's cut, by layer name. */
  cuts: Map<string, Cut>
}

/**
 * `castle.json`'s shape (Swift's private Decodable `CastleManifest.File`): each layer's delivered
 * canvas `[w, h]` and its trimmed picture's rectangle in it, pixels; the far land's horizon and the
 * balcony's floor when the script measured them (optional keys).
 */
export type CastleManifestFile = {
  readonly canvases: { readonly [name: string]: readonly number[] }
  readonly layers: { readonly [name: string]: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }
  readonly horizon?: number
  readonly deck?: { readonly y: number; readonly left: number; readonly right: number }
}

/**
 * Reads the manifest: `data` is `castle.json` as `Assets.data` gives it (checked against
 * `CastleManifestFile`). Null data or a file without that shape: the brief's layout. (Swift's
 * `init()` and `init(_ data:)` in one.) Load time.
 */
export function createCastleManifest(_data: Assets.Json | null = null): CastleManifest {
  return notPorted('CastleArt.createCastleManifest')
}
