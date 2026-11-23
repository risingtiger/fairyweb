// Port of FairyWings/Engine/Anim/SpriteSheet.swift
import * as Bundle from '../core/bundle'
import type { Vec2 } from '../core/math'
import * as Texture from '../render/texture'

/** One cell of a sheet. */
export type Frame = {
  name: string
  /** Rectangle in the sheet, pixels. */
  x: number
  y: number
  w: number
  h: number
  /** The same rectangle as texture coordinates (Swift's `uv`). */
  u0: number
  v0: number
  u1: number
  v1: number
  /** Head centre relative to the pivot, sheet pixels (y down). */
  headX: number
  headY: number
  /** Socket offsets relative to the pivot, indexed by socket id (null = this frame has none). */
  sockets: (Vec2 | null)[]
}

/** One named animation: which frames, how fast, and whether it loops (spec 3.1). */
export type Clip = {
  /** Its name in the sheet ("walk"), for debugging. */
  name: string
  /** Frame indices into the sheet, in playback order. */
  frames: number[]
  /** Frames per second (default 1). */
  fps: number
  /** Loops for ever (true) or plays once and holds its last frame (false). */
  loop: boolean
}

/**
 * A sprite sheet: one texture cut into equal cells, plus each cell's head point and named sockets,
 * decoded from the sheet JSON (spec 3.1).
 *
 * Frame indices are stable: frames are numbered in reading order of their cells (top row first,
 * left to right). Look names up once at load time with `frame`, `clip` and `socketID`, and use the
 * numbers every frame.
 */
export type SpriteSheet = {
  texture: Texture.Texture
  /** Cell size, pixels. */
  cellW: number
  cellH: number
  /** Pivot within a cell, pixels (usually between the feet). */
  pivotX: number
  pivotY: number
  /** Pivot as a fraction of the cell (the quad's anchor). */
  pivotFractionX: number
  pivotFractionY: number
  /** In reading order of the cells: top row first, left to right. */
  frames: Frame[]
  clips: Map<string, Clip>
  /** Private: frame name → index. */
  frameIndex: Map<string, number>
  /** Private: socket name → socket id. */
  socketNames: Map<string, number>
}

/** The sheet JSON as the Swift decoder reads it (other keys, such as `source`, are ignored). */
export type SheetFile = {
  image: string
  cell: { w: number; h: number }
  pivot: { x: number; y: number }
  frames: Record<string, SheetFrame>
  animations?: Record<string, SheetAnimation>
}

export type SheetFrame = { x: number; y: number; w: number; h: number; head?: number[]; sockets?: Record<string, number[]> }

export type SheetAnimation = { frames: string[]; fps?: number; loop?: boolean }

/** Swift's `Clip(name:frames:fps:loop:)`. `name` is required here because it comes first. Load time only. */
export function makeClip(name: string, frames: number[], fps = 1, loop = false): Clip {
  return { name, frames, fps, loop }
}

/**
 * Builds a sheet from its decoded JSON and the already loaded texture (Swift's `init(json:texture:)`).
 * Socket ids are numbered in the order the frames appear in the JSON, each frame's socket names
 * sorted (Swift walks its dictionary in hash order, so its numbers are arbitrary; only the
 * name → id mapping matters). Throws on a file missing a required key, as the Swift decoder does.
 */
export function decode(file: SheetFile, texture: Texture.Texture): SpriteSheet {
  requireKeys(file)
  const names = socketIDs(file)
  const tw = texture.width
  const th = texture.height
  const ordered = Object.entries(file.frames).sort(readingOrder)
  const frames: Frame[] = []
  const frameIndex = new Map<string, number>()
  for (const [name, f] of ordered) {
    frameIndex.set(name, frames.length)
    frames.push(decodeFrame(name, f, names, tw, th))
  }
  const clips = new Map<string, Clip>()
  for (const [name, a] of Object.entries(file.animations ?? {})) {
    clips.set(name, makeClip(name, clipFrames(a.frames, frameIndex), a.fps ?? 1, a.loop ?? false))
  }
  return {
    texture, cellW: file.cell.w, cellH: file.cell.h, pivotX: file.pivot.x, pivotY: file.pivot.y,
    pivotFractionX: file.pivot.x / file.cell.w, pivotFractionY: file.pivot.y / file.cell.h,
    frames, clips, frameIndex, socketNames: names,
  }
}

function requireKeys(file: SheetFile): void {
  for (const key of ['image', 'cell', 'pivot', 'frames'] as const) {
    if (file[key] === undefined || file[key] === null) throw new Error(`Sprite sheet JSON has no "${key}"`)
  }
}

function socketIDs(file: SheetFile): Map<string, number> {
  const names = new Map<string, number>()
  for (const f of Object.values(file.frames)) {
    for (const key of Object.keys(f.sockets ?? {}).sort()) {
      if (!names.has(key)) names.set(key, names.size)
    }
  }
  return names
}

function readingOrder(a: [string, SheetFrame], b: [string, SheetFrame]): number {
  if (a[1].y !== b[1].y) return a[1].y < b[1].y ? -1 : 1
  if (a[1].x !== b[1].x) return a[1].x < b[1].x ? -1 : 1
  return 0
}

function decodeFrame(name: string, f: SheetFrame, names: Map<string, number>, tw: number, th: number): Frame {
  const sockets = new Array<Vec2 | null>(names.size).fill(null)
  for (const [key, value] of Object.entries(f.sockets ?? {})) {
    if (value.length < 2) continue
    const i = names.get(key)
    if (i !== undefined) sockets[i] = { x: value[0], y: value[1] }
  }
  const head = f.head !== undefined && f.head.length >= 2 ? f.head : null
  return {
    name, x: f.x, y: f.y, w: f.w, h: f.h,
    u0: f.x / tw, v0: f.y / th, u1: (f.x + f.w) / tw, v1: (f.y + f.h) / th,
    headX: head === null ? 0 : head[0], headY: head === null ? 0 : head[1],
    sockets,
  }
}

/** The clip's frame names as indices; unknown names are dropped (Swift's `compactMap`). */
function clipFrames(frameNames: string[], frameIndex: Map<string, number>): number[] {
  const out: number[] = []
  for (const name of frameNames) {
    const i = frameIndex.get(name)
    if (i !== undefined) out.push(i)
  }
  return out
}

/**
 * Loads `stem + '.json'` and the texture it names from the same folder, e.g.
 * `SpriteSheet.load(loader, 'sprites/fairy/fairy')`: the JSON's `image` ("fairy.png") is loaded as
 * `sprites/fairy/fairy` through `Texture.load` (the KTX2 file, mips inside it). A missing or broken
 * file is an Error naming it.
 */
export async function load(loader: Texture.Loader, stem: string): Promise<SpriteSheet> {
  const path = `${stem}.json`
  const file = await Bundle.fetchJson<SheetFile>(path)
  if (typeof file.image !== 'string') throw new Error(`Sprite sheet ${path} has no image name`)
  const texture = await Texture.load(loader, textureStem(stem, file.image))
  try {
    return decode(file, texture)
  } catch (error) {
    throw new Error(`Couldn't decode sprite sheet ${path}: ${String(error)}`)
  }
}

/** `('sprites/fairy/fairy', 'fairy.png')` → `'sprites/fairy/fairy'`: the image sits in the sheet's folder. */
export function textureStem(stem: string, image: string): string {
  const slash = stem.lastIndexOf('/')
  const folder = slash < 0 ? '' : stem.slice(0, slash + 1)
  const dot = image.lastIndexOf('.')
  return folder + (dot < 0 ? image : image.slice(0, dot))
}

/** The frame index for a name, or null. Load time only (it looks up a string). */
export function frame(sheet: SpriteSheet, name: string): number | null {
  return sheet.frameIndex.get(name) ?? null
}

/** The clip with that name, or null. Load time only. */
export function clip(sheet: SpriteSheet, name: string): Clip | null {
  return sheet.clips.get(name) ?? null
}

/** Turns a socket name into a socket id, or null if no frame has it. Load time only. */
export function socketID(sheet: SpriteSheet, name: string): number | null {
  return sheet.socketNames.get(name) ?? null
}

/**
 * The socket's offset from the pivot in `frame`, sheet pixels, written into `out`; false (and
 * `out` untouched) if that frame lacks it. Frame path.
 */
export function socket(sheet: SpriteSheet, id: number, frame: number, out: Vec2): boolean {
  if (!(frame >= 0 && frame < sheet.frames.length)) return false
  const sockets = sheet.frames[frame].sockets
  if (!(id < sockets.length)) return false
  const s = sockets[id]
  if (s === null) return false
  out.x = s.x
  out.y = s.y
  return true
}

/** String form of `socket` (Swift's `socket(_ name: String, in:)`). Looks up a string: load time only. */
export function socketNamed(sheet: SpriteSheet, name: string, frame: number, out: Vec2): boolean {
  const id = socketID(sheet, name)
  if (id === null) return false
  return socket(sheet, id, frame, out)
}
