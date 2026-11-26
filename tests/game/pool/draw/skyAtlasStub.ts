// Stands in for game/clouds/skyAtlas in drawCalls.ts: Swift's `SkyAtlas.init?` decoding, line for
// line (main.swift's run uses the real one, cut from CloudsArt.swift).
import type * as Texture from '../../../../src/engine/render/texture'
import type * as Assets from '../../../../src/game/assets'
import type * as SkyFrame from '../../../../src/game/clouds/skyFrame'

export type SkyAtlas = { readonly texture: Texture.Texture; readonly frames: Map<string, SkyFrame.SkyFrame> }

type Entry = { x: number; y: number; w: number; h: number; anchor: number[]; span?: number[]; mark?: number[] }

export function create(atlas: Assets.Atlas | null): SkyAtlas | null {
  if (atlas === null) return null
  const tw = atlas.texture.width
  const th = atlas.texture.height
  const frames = new Map<string, SkyFrame.SkyFrame>()
  const f32 = Math.fround
  for (const [name, e] of Object.entries((atlas.json as unknown as { frames: Record<string, Entry> }).frames)) {
    const span = e.span !== undefined && e.span.length > 1 ? { x: f32(e.span[0]), y: f32(e.span[1]) } : { x: e.w, y: e.h }
    const hasMark = e.mark !== undefined && e.mark.length > 1
    frames.set(name, {
      u0: f32(e.x / tw), v0: f32(e.y / th), u1: f32((e.x + e.w) / tw), v1: f32((e.y + e.h) / th), w: e.w, h: e.h,
      anchor: { x: f32(e.anchor[0] ?? e.w / 2), y: f32(e.anchor.length > 1 ? e.anchor[1] : e.h / 2) },
      span, mark: hasMark ? { x: f32(e.mark![0]), y: f32(e.mark![1]) } : { x: 0, y: 0 }, hasMark,
      surfaceLeft: 0, surfaceRight: 0, surfaceY: 0,
    })
  }
  return { texture: atlas.texture, frames }
}

export function frame(atlas: SkyAtlas, name: string): SkyFrame.SkyFrame | null {
  return atlas.frames.get(name) ?? null
}
