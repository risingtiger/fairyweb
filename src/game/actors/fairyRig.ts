// Port of FairyWings/Game/Actors/Player.swift (FairyRig)
// (the spec's table is data, ported in full)
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'

/**
 * Which frame of the fairy sheet is which, and where its back, wand and head points are
 * (spec 3.2). `spec` is the spec's table (frames in the sheet's reading order); `createSheet`
 * reads the same from the loaded sheet, falling back to the spec's defaults for missing sockets.
 * Rigs are made at load and never edited.
 */
export type FairyRig = {
  readonly idle: number
  readonly blink: number
  readonly crouch: number
  readonly walk: readonly number[]
  readonly run: readonly number[]
  readonly jumpStart: number
  readonly jumpUp: number
  readonly fall: number
  readonly attack: number
  readonly cast: number
  readonly hurt: number
  /** Per sheet frame, relative to the pivot, sheet pixels (y down). */
  readonly back: readonly Readonly<Vec2>[]
  readonly wand: readonly Readonly<Vec2>[]
  readonly head: readonly Readonly<Vec2>[]
}

/** Socket fallbacks for frames without one (spec 3.2). */
export const backFallback: Readonly<Vec2> = { x: 0, y: -130 }
export const wandFallback: Readonly<Vec2> = { x: 0, y: -150 }

/** Swift's memberwise `FairyRig(idle:blink:…)`. Load time. */
export function create(
  idle: number, blink: number, crouch: number, walk: readonly number[], run: readonly number[], jumpStart: number,
  jumpUp: number, fall: number, attack: number, cast: number, hurt: number, back: readonly Readonly<Vec2>[],
  wand: readonly Readonly<Vec2>[], head: readonly Readonly<Vec2>[],
): FairyRig {
  return { idle, blink, crouch, walk, run, jumpStart, jumpUp, fall, attack, cast, hurt, back, wand, head }
}

/**
 * The spec's table: 17 frames in reading order (idle, blink, crouch, walk1–4, run1–4,
 * jumpStart, jumpUp, fall, attack, cast, hurt).
 */
export const spec: FairyRig = (() => {
  const backY = [-157, -157, -113.7, -152.6, -161, -157.9, -160.9, -153.7, -149.3, -140.3, -148.3,
    -89.8, -167, -157, -138, -147, -137]
  const headY = [-183, -183, -125.7, -178.6, -187, -183.9, -186.9, -179.7, -175.3, -166.3, -174.3,
    -115.8, -193, -183, -164, -173, -163]
  const back = backY.map((y) => ({ x: -23, y }))
  back[13].x = -51 // fall
  back[16].x = -31 // hurt
  const wand = Array.from({ length: 17 }, () => ({ x: wandFallback.x, y: wandFallback.y }))
  wand[14] = { x: 160, y: -182 } // attack
  wand[15] = { x: 142, y: -242 } // cast
  return create(0, 1, 2, [3, 4, 5, 6], [7, 8, 9, 10], 11, 12, 13, 14, 15, 16, back, wand,
    headY.map((y) => ({ x: 15, y })))
})()

/** Reads the rig from the loaded sheet (load time). Swift `FairyRig(sheet:)`. */
export function createSheet(sheet: SpriteSheet.SpriteSheet): FairyRig {
  const s = spec
  const f = (name: string, fallback: number): number => SpriteSheet.frame(sheet, name) ?? fallback
  const walk = [1, 2, 3, 4].map((i) => f(`walk${i}`, s.walk[i - 1]))
  const run = [1, 2, 3, 4].map((i) => f(`run${i}`, s.run[i - 1]))
  const n = sheet.frames.length
  const backID = SpriteSheet.socketID(sheet, 'back')
  const wandID = SpriteSheet.socketID(sheet, 'wand')
  const back: Vec2[] = []
  const wand: Vec2[] = []
  for (let i = 0; i < n; i++) {
    back.push(socketOr(sheet, backID, i, backFallback))
    wand.push(socketOr(sheet, wandID, i, wandFallback))
  }
  const head = sheet.frames.map((fr) => ({ x: fr.headX, y: fr.headY }))
  return create(f('idle', s.idle), f('blink', s.blink), f('crouch', s.crouch), walk, run, f('jumpStart', s.jumpStart),
    f('jumpUp', s.jumpUp), f('fall', s.fall), f('attack', s.attack), f('cast', s.cast), f('hurt', s.hurt), back, wand, head)
}

/** Frame `i`'s socket `id` (a new record), or a copy of `fallback` when the sheet lacks it. Load time. */
function socketOr(sheet: SpriteSheet.SpriteSheet, id: number | null, i: number, fallback: Readonly<Vec2>): Vec2 {
  const out = { x: fallback.x, y: fallback.y }
  if (id !== null) SpriteSheet.socket(sheet, id, i, out) // leaves `out` alone when the frame lacks it
  return out
}
