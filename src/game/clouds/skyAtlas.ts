// Port of FairyWings/Game/Clouds/CloudsArt.swift (SkyAtlas)
import type * as Texture from '../../engine/render/texture'
import type * as Assets from '../assets'
import * as SkyFrame from './skyFrame'

/** An atlas decoded once: its texture and its frames by name (looked up at load time only). */
export type SkyAtlas = {
  readonly texture: Texture.Texture
  /** Private: the frames by name (Swift's `frames` dictionary). */
  readonly byName: ReadonlyMap<string, SkyFrame.SkyFrame>
}

/**
 * The atlas JSON's shape (Swift's private Decodable `File`): each frame's rectangle in the image,
 * pixels; its anchor `[x, y]` (missing values: the frame's middle); its visible span `[w, h]` and a
 * second point `[x, y]` when the packer measured them; a stepping cloud's walking line. Keys the
 * file may leave out are optional.
 */
export type AtlasFile = {
  readonly frames: {
    readonly [name: string]: {
      readonly x: number
      readonly y: number
      readonly w: number
      readonly h: number
      readonly anchor: readonly number[]
      readonly span?: readonly number[]
      readonly mark?: readonly number[]
      readonly surface?: { readonly left: number; readonly right: number; readonly y: number }
    }
  }
}

/**
 * Decodes `atlas` (`atlas.json` checked against `AtlasFile`). Null: the art isn't there (`atlas`
 * null), or its JSON hasn't that shape.
 */
export function create(atlas: Assets.Atlas | null): SkyAtlas | null {
  if (atlas === null || !isAtlasFile(atlas.json)) return null
  const tw = atlas.texture.width
  const th = atlas.texture.height
  const frames = new Map<string, SkyFrame.SkyFrame>()
  for (const [name, e] of Object.entries(atlas.json.frames)) {
    const spanAt = e.span ?? null
    const markAt = e.mark ?? null
    const span = spanAt !== null && spanAt.length > 1 ? spanAt : null
    const mark = markAt !== null && markAt.length > 1 ? { x: markAt[0], y: markAt[1] } : null
    frames.set(name, SkyFrame.create(e.x / tw, e.y / th, (e.x + e.w) / tw, (e.y + e.h) / th, e.w, e.h,
      e.anchor.length > 0 ? e.anchor[0] : e.w / 2, e.anchor.length > 1 ? e.anchor[1] : e.h / 2,
      span !== null ? span[0] : e.w, span !== null ? span[1] : e.h, mark,
      e.surface?.left ?? 0, e.surface?.right ?? 0, e.surface?.y ?? 0))
  }
  return { texture: atlas.texture, byName: frames }
}

/** A frame by name (load time). The record is shared: copy it before changing it. */
export function frame(atlas: SkyAtlas, name: string): SkyFrame.SkyFrame | null {
  return atlas.byName.get(name) ?? null
}

/**
 * Every frame whose name starts with `prefix`, in name order (shorter names first, then
 * alphabetical) (load time). A new array of the shared records.
 */
export function frames(atlas: SkyAtlas, prefix: string): SkyFrame.SkyFrame[] {
  const names = [...atlas.byName.keys()].filter((n) => n.startsWith(prefix))
  names.sort((a, b) => (a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0))
  return names.map((n) => atlas.byName.get(n) as SkyFrame.SkyFrame)
}

// MARK: - The JSON's shape (Swift's `JSONDecoder` fails the whole file on any entry that misfits)

type Entry = AtlasFile['frames'][string]

function isAtlasFile(json: Assets.Json): json is AtlasFile {
  if (!isObject(json)) return false
  const frames = json.frames ?? null
  return isObject(frames) && Object.values(frames).every(isEntry)
}

function isEntry(e: Assets.Json): e is Entry {
  if (!isObject(e)) return false
  if (!isNumber(e.x ?? null) || !isNumber(e.y ?? null) || !isNumber(e.w ?? null) || !isNumber(e.h ?? null)) return false
  if (!isNumbers(e.anchor ?? null)) return false
  // An optional key may be missing or null (Swift decodes both as nil).
  const span = e.span ?? null
  const mark = e.mark ?? null
  const s = e.surface ?? null
  if (span !== null && !isNumbers(span)) return false
  if (mark !== null && !isNumbers(mark)) return false
  return s === null || (isObject(s) && isNumber(s.left) && isNumber(s.right) && isNumber(s.y))
}

function isObject(j: Assets.Json | null): j is { readonly [key: string]: Assets.Json } {
  return typeof j === 'object' && j !== null && !Array.isArray(j)
}

function isNumber(j: Assets.Json | null): j is number {
  return typeof j === 'number'
}

function isNumbers(j: Assets.Json | null): j is readonly number[] {
  return Array.isArray(j) && j.every((v) => typeof v === 'number')
}
