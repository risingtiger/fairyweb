// Port of FairyWingsTests/WorldTests.swift, the game's half: its sprite-sheet case read the app bundle's
// own fairy.json (the engine's half, tests/engine/anim/spriteSheet.test.ts, decodes a copy kept beside
// it): the sheet the game ships decodes as on iOS. Every other WorldTests case is the engine's
// (terrain, reach, the animator, particles, the swarm: tests/engine/).
import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Texture from '../../../src/engine/render/texture'

describe('WorldTests (game half)', () => {
  test('the fairy sheet the game ships decodes', async () => {
    const file = (await Bun.file(join(import.meta.dir, '../../../public/assets/sprites/fairy/fairy.json')).json()) as SpriteSheet.SheetFile
    const sheet = SpriteSheet.decode(file, Texture.create(null, 'fairy', 1408, 1540))
    expect(sheet.frames.length).toBe(17)
    expect([sheet.cellW, sheet.cellH]).toEqual([352, 308])
    expect([sheet.pivotX, sheet.pivotY]).toEqual([178, 299])
    expect(SpriteSheet.frame(sheet, 'idle')).toBe(0)
    const walk3 = SpriteSheet.frame(sheet, 'walk3')!
    expect(sheet.frames[walk3]!.x).toBe(704)
    expect(sheet.frames[walk3]!.u0).toBeCloseTo(704 / 1408, 6)
    expect([sheet.frames[walk3]!.headX, sheet.frames[walk3]!.headY]).toEqual([15, -183.9])
    const out = { x: 0, y: 0 }
    expect(SpriteSheet.socket(sheet, SpriteSheet.socketID(sheet, 'back')!, 0, out)).toBe(true)
    expect(out).toEqual({ x: -23, y: -157 })
    expect(SpriteSheet.socket(sheet, SpriteSheet.socketID(sheet, 'wand')!, 0, out)).toBe(false)
    expect(SpriteSheet.socketNamed(sheet, 'wand', SpriteSheet.frame(sheet, 'cast')!, out)).toBe(true)
    expect(out).toEqual({ x: 142, y: -242 })
    const walk = SpriteSheet.clip(sheet, 'walk')!
    expect([walk.frames.length, walk.fps, walk.loop]).toEqual([4, 8, true])
  })
})
