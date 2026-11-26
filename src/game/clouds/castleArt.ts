// Port of FairyWings/Game/Clouds/CastleArt.swift
import type { Vec2 } from '../../engine/core/math'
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
export function createCastleManifest(data: Assets.Json | null = null): CastleManifest {
  const m: CastleManifest = {
    horizon: 0.40, deckY: 0.64, deckLeft: 0.40, deckRight: 0.92,
    towerCanvas: { x: 1024, y: 1536 }, backCanvas: { x: 1536, y: 1024 }, cuts: new Map(),
  }
  if (data === null || !isFile(data)) return m
  const horizon = data.horizon ?? null
  if (horizon !== null) m.horizon = horizon
  const d = data.deck ?? null
  if (d !== null) {
    m.deckY = d.y
    m.deckLeft = d.left
    m.deckRight = d.right
  }
  for (const [name, l] of Object.entries(data.layers)) {
    const c = data.canvases[name] ?? [1536, 1024]
    m.cuts.set(name, { canvas: { x: c.length > 0 ? c[0] : 1536, y: c.length > 1 ? c[1] : 1024 }, x: l.x, y: l.y, w: l.w, h: l.h })
  }
  const t = m.cuts.get(tower) ?? null
  if (t !== null) m.towerCanvas = { x: t.canvas.x, y: t.canvas.y }
  const b = m.cuts.get(towersBack) ?? null
  if (b !== null) m.backCanvas = { x: b.canvas.x, y: b.canvas.y }
  return m
}

// MARK: - The JSON's shape (Swift's `JSONDecoder` fails the whole file on any entry that misfits)

type JsonObject = { readonly [key: string]: Assets.Json }

function isObject(j: Assets.Json | null): j is JsonObject {
  return typeof j === 'object' && j !== null && !Array.isArray(j)
}

function isNumber(j: Assets.Json | null): j is number {
  return typeof j === 'number'
}

function isFile(j: Assets.Json): j is CastleManifestFile {
  if (!isObject(j)) return false
  const canvases = j.canvases ?? null
  const layers = j.layers ?? null
  if (!isObject(canvases) || !isObject(layers)) return false
  if (!Object.values(canvases).every((c) => Array.isArray(c) && c.every((v) => typeof v === 'number'))) return false
  if (!Object.values(layers).every((l) => isObject(l) && isNumber(l.x ?? null) && isNumber(l.y ?? null) && isNumber(l.w ?? null) && isNumber(l.h ?? null))) {
    return false
  }
  const horizon = j.horizon ?? null
  if (horizon !== null && !isNumber(horizon)) return false
  const deck = j.deck ?? null
  return deck === null || (isObject(deck) && isNumber(deck.y ?? null) && isNumber(deck.left ?? null) && isNumber(deck.right ?? null))
}
