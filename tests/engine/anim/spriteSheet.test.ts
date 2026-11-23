// Port of FairyWingsTests/WorldTests.swift (testFairySheetDecodes) and SmokeTests.swift
// (testFairySheetDecodesWithFrames), on a copy of the iOS fairy.json, plus every frame, socket and
// clip of that sheet as the Swift SpriteSheet decodes it (golden.json), and `load`'s file names.
import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test'
import * as Bundle from '../../../src/engine/core/bundle'
import type { Vec2 } from '../../../src/engine/core/math'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Quads from '../../../src/engine/render/quads'
import * as Texture from '../../../src/engine/render/texture'
import { near, nearAll } from '../core/near'
import golden from './golden.json'

const fairyJson = (await Bun.file(new URL('./fairy.json', import.meta.url)).json()) as SpriteSheet.SheetFile
const texture: Texture.Texture = Texture.create(null, 'fairy', 1408, 1540)

function fairySheet(): SpriteSheet.SpriteSheet {
  return SpriteSheet.decode(fairyJson, texture)
}

describe('WorldTests / SmokeTests', () => {
  test('fairy.json has a top-level "frames" key', () => {
    expect(fairyJson.frames).toBeDefined()
  })

  test('fairy sheet decodes', () => {
    const sheet = fairySheet()
    expect(sheet.frames.length).toBe(17)
    expect([sheet.cellW, sheet.cellH]).toEqual([352, 308])
    expect([sheet.pivotX, sheet.pivotY]).toEqual([178, 299])
    expect(SpriteSheet.frame(sheet, 'idle')).toBe(0) // reading order: idle is the top-left cell
    const walk3 = SpriteSheet.frame(sheet, 'walk3')
    expect(walk3).not.toBeNull()
    const f = sheet.frames[walk3 ?? -1]
    expect(f.x).toBe(704)
    near(f.u0, 704 / 1408, 1e-6)
    expect([f.headX, f.headY]).toEqual([15, -183.9])
    const out: Vec2 = { x: 0, y: 0 }
    const back = SpriteSheet.socketID(sheet, 'back')
    expect(back).not.toBeNull()
    expect(SpriteSheet.socket(sheet, back ?? -1, 0, out)).toBe(true)
    expect(out).toEqual({ x: -23, y: -157 })
    const wand = SpriteSheet.socketID(sheet, 'wand')
    expect(wand).not.toBeNull()
    out.x = 7
    expect(SpriteSheet.socket(sheet, wand ?? -1, 0, out)).toBe(false)
    expect(out.x).toBe(7) // untouched when the frame lacks it
    const cast = SpriteSheet.frame(sheet, 'cast') ?? -1
    expect(SpriteSheet.socketNamed(sheet, 'wand', cast, out)).toBe(true)
    expect(out).toEqual({ x: 142, y: -242 })
    const walk = SpriteSheet.clip(sheet, 'walk')
    expect(walk?.frames.length).toBe(4)
    expect(walk?.fps).toBe(8)
    expect(walk?.loop).toBe(true)
  })
})

describe('SpriteSheet against the Swift engine', () => {
  test('every frame: order, rectangle, uv, head, sockets by name', () => {
    const sheet = fairySheet()
    const g = golden.spriteSheet
    expect([sheet.cellW, sheet.cellH]).toEqual(g.cell)
    expect([sheet.pivotX, sheet.pivotY]).toEqual(g.pivot)
    nearAll([sheet.pivotFractionX, sheet.pivotFractionY], g.pivotFraction, 1e-7)
    expect(sheet.frames.map((f) => f.name)).toEqual(g.frames.map((f) => f.name))
    const out: Vec2 = { x: 0, y: 0 }
    sheet.frames.forEach((f, i) => {
      const e = g.frames[i]
      expect([f.x, f.y, f.w, f.h]).toEqual([e.x, e.y, e.w, e.h])
      nearAll([f.u0, f.v0, f.u1, f.v1], e.uv, 1e-7, `${f.name} uv`)
      nearAll([f.headX, f.headY], e.head, 1e-6, `${f.name} head`)
      for (const [name, value] of Object.entries(e.sockets)) {
        const found = SpriteSheet.socketNamed(sheet, name, i, out)
        expect(found).toBe(value !== null)
        if (value !== null) nearAll([out.x, out.y], value, 1e-6, `${f.name} ${name}`)
      }
      expect(SpriteSheet.frame(sheet, f.name)).toBe(i)
    })
  })

  test('every clip', () => {
    const sheet = fairySheet()
    const clips = golden.spriteSheet.clips as Record<string, SpriteSheet.Clip>
    expect([...sheet.clips.keys()].sort()).toEqual(Object.keys(clips).sort())
    for (const [name, c] of Object.entries(clips)) expect(SpriteSheet.clip(sheet, name)).toEqual(c)
  })

  test('out-of-range frames, unknown names', () => {
    const sheet = fairySheet()
    const out: Vec2 = { x: 0, y: 0 }
    expect(golden.spriteSheet.outOfRange).toEqual([null, null])
    expect(SpriteSheet.socketNamed(sheet, 'back', -1, out)).toBe(false)
    expect(SpriteSheet.socketNamed(sheet, 'back', 99, out)).toBe(false)
    expect(SpriteSheet.socketID(sheet, 'nope')).toBeNull()
    expect(SpriteSheet.frame(sheet, 'nope')).toBeNull()
    expect(SpriteSheet.clip(sheet, 'nope')).toBeNull()
  })

  test('JSON rules: missing head is (0, 0), short socket arrays and unknown clip frames are dropped, defaults', () => {
    const sheet = SpriteSheet.decode(
      {
        image: 'x.png', cell: { w: 10, h: 20 }, pivot: { x: 5, y: 18 },
        frames: {
          b: { x: 10, y: 0, w: 10, h: 20, head: [1], sockets: { hand: [1, 2], foot: [3] } },
          c: { x: 0, y: 20, w: 10, h: 20, sockets: { tail: [4, 5, 6], hand: [7, 8] } },
          a: { x: 0, y: 0, w: 10, h: 20, head: [2, 3] },
        },
        animations: { go: { frames: ['a', 'zzz', 'c'] }, spin: { frames: ['b'], fps: 6, loop: true } },
      },
      Texture.create(null, 'x', 20, 40),
    )
    expect(sheet.frames.map((f) => f.name)).toEqual(['a', 'b', 'c'])
    expect([sheet.frames[1].headX, sheet.frames[1].headY]).toEqual([0, 0])
    expect([sheet.frames[0].headX, sheet.frames[0].headY]).toEqual([2, 3])
    expect(sheet.frames[2].v0).toBe(0.5)
    expect([...sheet.socketNames.keys()].sort()).toEqual(['foot', 'hand', 'tail'])
    const out: Vec2 = { x: 0, y: 0 }
    expect(SpriteSheet.socketNamed(sheet, 'foot', 1, out)).toBe(false)
    expect(SpriteSheet.socketNamed(sheet, 'tail', 2, out)).toBe(true)
    expect(out).toEqual({ x: 4, y: 5 })
    for (const f of sheet.frames) expect(f.sockets.length).toBe(3)
    expect(SpriteSheet.clip(sheet, 'go')).toEqual({ name: 'go', frames: [0, 2], fps: 1, loop: false })
    expect(SpriteSheet.clip(sheet, 'spin')).toEqual({ name: 'spin', frames: [1], fps: 6, loop: true })
    expect(() => SpriteSheet.decode({ image: 'x.png' } as SpriteSheet.SheetFile, texture)).toThrow('Sprite sheet JSON has no "cell"')
  })

  test('makeClip defaults', () => {
    expect(SpriteSheet.makeClip('idle', [3])).toEqual({ name: 'idle', frames: [3], fps: 1, loop: false })
  })
})

describe('SpriteSheet.load', () => {
  const texturePath = '../../../src/engine/render/texture'
  const realTexture = { ...Texture }
  const realFetch = globalThis.fetch
  const loaded: string[] = []
  beforeAll(() => {
    Bundle.use('./assets/', { 'sprites/fairy/fairy.json': { bytes: 1, hash: 'h1' } })
    globalThis.fetch = (async (input: string | URL | Request) => {
      if (String(input) === './assets/sprites/fairy/fairy.json?v=h1') return Response.json(fairyJson)
      return new Response('', { status: 404 })
    }) as typeof fetch
    // Texture.load belongs to the renderer package; stand in for it with the contract's signature.
    mock.module(texturePath, () => ({
      createLoader: (_r: Quads.Quads): Texture.Loader => ({ renderer: null, ktx2: null, disposed: false }),
      load: async (_loader: Texture.Loader, stem: string): Promise<Texture.Texture> => {
        loaded.push(stem)
        return realTexture.create(null, stem, 1408, 1540)
      },
    }))
  })
  afterAll(() => {
    globalThis.fetch = realFetch
    // Module mocks outlive the file in Bun's single test process: put the real module back.
    mock.module(texturePath, () => realTexture)
  })

  test('fetches stem.json through Bundle and the image beside it as a KTX2 stem', async () => {
    const sheet = await SpriteSheet.load(Texture.createLoader(Quads.create()), 'sprites/fairy/fairy')
    expect(loaded).toEqual(['sprites/fairy/fairy'])
    expect(sheet.texture.name).toBe('sprites/fairy/fairy')
    expect(sheet.frames.length).toBe(17)
  })

  test('a missing sheet is an error naming it', async () => {
    expect(SpriteSheet.load(Texture.createLoader(Quads.create()), 'sprites/elf/elf')).rejects.toThrow('sprites/elf/elf.json')
  })

  test('the texture stem: the sheet folder plus the image name without its extension', () => {
    expect(SpriteSheet.textureStem('sprites/fairy/fairy', 'fairy.png')).toBe('sprites/fairy/fairy')
    expect(SpriteSheet.textureStem('sprites/tree/pip', 'pip-wings.v2.png')).toBe('sprites/tree/pip-wings.v2')
    expect(SpriteSheet.textureStem('sheet', 'atlas.png')).toBe('atlas')
  })
})
