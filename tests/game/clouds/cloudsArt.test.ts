// CloudsArt.swift's SkyFrame, SkyAtlas and drawing helpers: the shipped atlases decode and look
// frames up as the Swift does; the JSON rules (`try? JSONDecoder().decode`: a misfit entry fails
// the whole file; missing anchor values are the frame's middle; a missing span is the whole frame);
// the name order of `frames(prefix:)`; mirroring and copying; `framePair`. What `atlasPart` and
// `skyFrame` draw (anchor, span, rotation, mirroring, paint) is compared with the real Swift in
// tests/game/reading/clueGolden.isolated.ts.
import { expect, test } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import * as Texture from '../../../src/engine/render/texture'
import type * as Assets from '../../../src/game/assets'
import * as CloudsArt from '../../../src/game/clouds/cloudsArt'
import * as SkyAtlas from '../../../src/game/clouds/skyAtlas'
import * as SkyFrame from '../../../src/game/clouds/skyFrame'

const root = `${import.meta.dir}/../../..`

/** The shipped atlas `name` with its image's original size (the PNG master's IHDR). */
async function shipped(name: string): Promise<{ atlas: Assets.Atlas; json: SkyAtlas.AtlasFile }> {
  const png = new DataView(await Bun.file(`${root}/assets-src/sprites/${name}/${name}.png`).arrayBuffer())
  const json = (await Bun.file(`${root}/public/assets/sprites/${name}/${name}.json`).json()) as SkyAtlas.AtlasFile
  const texture = Texture.create(null, name, png.getUint32(16), png.getUint32(20))
  return { atlas: { texture, json: json as unknown as Assets.Json }, json }
}

function atlasOf(frames: Record<string, unknown>, w = 100, h = 50): Assets.Atlas {
  return { texture: Texture.create(null, 'test', w, h), json: { frames } as Assets.Json }
}

test('the shipped atlases decode, every frame where its file says, in 0…1 of the original image', async () => {
  const counts: Record<string, number> = { 'sky-sights': 89, objects: 9, 'meadow-things': 48 }
  for (const name of Object.keys(counts)) {
    const { atlas, json } = await shipped(name)
    const sky = SkyAtlas.create(atlas)
    if (sky === null) throw new Error(`${name} does not decode`)
    const names = Object.keys(json.frames)
    expect(names.length).toBe(counts[name])
    for (const n of names) {
      const e = json.frames[n]
      const f = SkyAtlas.frame(sky, n)
      if (f === null) throw new Error(`${name}: no ${n}`)
      const tw = atlas.texture.width
      const th = atlas.texture.height
      expect([f.u0, f.v0, f.u1, f.v1]).toEqual([e.x / tw, e.y / th, (e.x + e.w) / tw, (e.y + e.h) / th])
      expect(f.u1).toBeLessThanOrEqual(1)
      expect(f.v1).toBeLessThanOrEqual(1)
      expect([f.w, f.h, f.anchor.x, f.anchor.y]).toEqual([e.w, e.h, e.anchor[0], e.anchor[1]])
      expect([f.span.x, f.span.y]).toEqual(e.span !== undefined ? [e.span[0], e.span[1]] : [e.w, e.h])
      expect(f.hasMark).toBe(e.mark !== undefined)
      if (e.mark !== undefined) expect([f.mark.x, f.mark.y]).toEqual([e.mark[0], e.mark[1]])
    }
    expect(SkyAtlas.frame(sky, 'no-such-frame')).toBeNull()
  }
})

test('meadow-things has every toy body, add-on and its three islands in order', async () => {
  const sky = SkyAtlas.create((await shipped('meadow-things')).atlas)
  if (sky === null) throw new Error('no atlas')
  for (const n of ['toy-ball-pink', 'toy-fish-orange', 'toy-face', 'top-hat', 'chick-2', 'dish-front', 'bench']) {
    expect(SkyAtlas.frame(sky, n)).not.toBeNull()
  }
  const islands = ['island-1', 'island-2', 'island-3'].map((n) => SkyAtlas.frame(sky, n))
  expect(SkyAtlas.frames(sky, 'island-') as (SkyFrame.SkyFrame | null)[]).toEqual(islands)
  const bench = SkyAtlas.frame(sky, 'bench')
  expect(bench?.hasMark).toBe(true) // the top of the seat, above its feet
  expect((bench?.anchor.y ?? 0) > (bench?.mark.y ?? 0)).toBe(true)
})

test('frames(prefix:) sorts shorter names first, then alphabetically', () => {
  const e = { x: 0, y: 0, w: 10, h: 10, anchor: [5, 5] }
  const sky = SkyAtlas.create(atlasOf({ 'a-10': { ...e, x: 10 }, 'a-9': { ...e, x: 9 }, 'a-2': { ...e, x: 2 }, 'b-1': e }))
  if (sky === null) throw new Error('no atlas')
  expect(SkyAtlas.frames(sky, 'a-').map((f) => f.u0 * 100)).toEqual([2, 9, 10])
  expect(SkyAtlas.frames(sky, 'c')).toEqual([])
})

test('the JSON rules: middle for missing anchor values, the whole frame for a missing span, a misfit fails', () => {
  const sky = SkyAtlas.create(atlasOf({
    bare: { x: 10, y: 5, w: 40, h: 20, anchor: [] },
    half: { x: 0, y: 0, w: 40, h: 20, anchor: [7], span: [30], mark: [1] },
    full: { x: 0, y: 0, w: 40, h: 20, anchor: [7, 8], span: [30, 12], mark: [2, 3], surface: { left: 4, right: 36, y: 9 },
      extra: 'ignored' },
    nulls: { x: 0, y: 0, w: 4, h: 2, anchor: [1, 1], span: null, mark: null, surface: null },
  }))
  if (sky === null) throw new Error('no atlas')
  const bare = SkyAtlas.frame(sky, 'bare')
  expect([bare?.anchor.x, bare?.anchor.y, bare?.span.x, bare?.span.y, bare?.hasMark]).toEqual([20, 10, 40, 20, false])
  expect([bare?.u0, bare?.v0, bare?.u1, bare?.v1]).toEqual([0.1, 0.1, 0.5, 0.5])
  const half = SkyAtlas.frame(sky, 'half')
  expect([half?.anchor.x, half?.anchor.y, half?.span.x, half?.span.y, half?.hasMark]).toEqual([7, 10, 40, 20, false])
  const full = SkyAtlas.frame(sky, 'full')
  expect([full?.span.x, full?.span.y, full?.mark.x, full?.mark.y, full?.hasMark]).toEqual([30, 12, 2, 3, true])
  expect([full?.surfaceLeft, full?.surfaceRight, full?.surfaceY]).toEqual([4, 36, 9])
  expect(SkyAtlas.frame(sky, 'nulls')?.hasMark).toBe(false)
  const e = { x: 0, y: 0, w: 4, h: 2, anchor: [1, 1] }
  expect(SkyAtlas.create(null)).toBeNull()
  expect(SkyAtlas.create(atlasOf({ ok: e, bad: { ...e, anchor: ['1'] } }))).toBeNull()
  expect(SkyAtlas.create(atlasOf({ ok: e, bad: { ...e, w: '4' } }))).toBeNull()
  expect(SkyAtlas.create(atlasOf({ bad: { x: 0, y: 0, w: 4, h: 2 } }))).toBeNull() // anchor is required
  expect(SkyAtlas.create(atlasOf({ bad: { ...e, surface: { left: 1, right: 2 } } }))).toBeNull()
  expect(SkyAtlas.create({ texture: Texture.create(null, 't', 1, 1), json: [1, 2] })).toBeNull()
})

test('mirrored swaps the uv and mirrors the anchor and the mark; copy copies every field', () => {
  const f = SkyFrame.create(0.1, 0.2, 0.3, 0.4, 50, 40, 10, 30, 44, 36, { x: 12, y: 5 }, 1, 2, 3)
  const m = SkyFrame.mirrored(f, SkyFrame.create(0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
  expect([m.u0, m.v0, m.u1, m.v1, m.anchor.x, m.anchor.y, m.mark.x, m.mark.y, m.hasMark]).toEqual(
    [0.3, 0.2, 0.1, 0.4, 40, 30, 38, 5, true])
  expect([m.w, m.h, m.span.x, m.span.y, m.surfaceLeft, m.surfaceRight, m.surfaceY]).toEqual([50, 40, 44, 36, 1, 2, 3])
  expect([f.u0, f.anchor.x, f.mark.x]).toEqual([0.1, 10, 12]) // the original is untouched
  const plain = SkyFrame.mirrored(SkyFrame.create(0, 0, 1, 1, 8, 8, 2, 2, 8, 8), m)
  expect(plain.hasMark).toBe(false)
  const c = SkyFrame.copy(f, SkyFrame.create(0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
  expect(c).toEqual(f)
  expect(c.anchor).not.toBe(f.anchor) // field by field, never shared
})

test('atlasPart and skyFrame draw one quad each (none for a frame cut away entirely)', () => {
  const r = Quads.create(null)
  const t = Texture.create(null, 't', 100, 100)
  const f = SkyFrame.create(0, 0, 0.5, 0.5, 50, 50, 25, 40, 40, 40)
  Quads.beginFrame(r)
  CloudsArt.atlasPart(r, t, f, 0, 0, 80)
  CloudsArt.atlasPart(r, t, f, 0, 0, 80, 20, 0.4, Color.WHITE, 0.5, 0, Color.rgb(200, 0, 0), 0.5)
  CloudsArt.skyFrame(r, t, f, 0, 0, 2)
  CloudsArt.skyFrame(r, t, f, 0, 0, 2, Color.WHITE, 1, 50)
  expect(r.quadCount).toBe(3)
})

test('framePair: <name>-1 and <name>-2, the second falling back to the first, null without the first', () => {
  const frame = (name: string): SpriteSheet.Frame => ({
    name, x: 0, y: 0, w: 1, h: 1, u0: 0, v0: 0, u1: 1, v1: 1, headX: 0, headY: 0, sockets: [],
  })
  const sheet: SpriteSheet.SpriteSheet = {
    texture: Texture.create(null, 's', 4, 4), cellW: 1, cellH: 1, pivotX: 0, pivotY: 0, pivotFractionX: 0,
    pivotFractionY: 0, frames: [frame('a-1'), frame('b-1'), frame('a-2')], clips: new Map(),
    frameIndex: new Map([['a-1', 0], ['b-1', 1], ['a-2', 2]]), socketNames: new Map(),
  }
  expect(CloudsArt.framePair(sheet, 'a')).toEqual({ first: 0, second: 2 })
  expect(CloudsArt.framePair(sheet, 'b')).toEqual({ first: 1, second: 1 })
  expect(CloudsArt.framePair(sheet, 'c')).toBeNull()
})
