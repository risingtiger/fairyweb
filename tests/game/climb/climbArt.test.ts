// Port of FairyWingsTests/ClimbArtTests.swift, the parts about the files' data and the climb using
// them (the pixel checks, which read the PNGs' alpha, belong to the asset pipeline's tests and are
// left out; the painter's geometry and drawing are compared with the Swift in artGolden.test.ts).
import { describe, expect, test } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as Quads from '../../../src/engine/render/quads'
import * as AtlasPerchPainter from '../../../src/game/climb/atlasPerchPainter'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchAtlasFile from '../../../src/game/climb/perchAtlasFile'
import * as PerchKind from '../../../src/game/climb/perchKind'
import * as PerchMetrics from '../../../src/game/climb/perchMetrics'
import * as TreeArt from '../../../src/game/climb/treeArt'
import * as TreeManifest from '../../../src/game/climb/treeManifest'
import * as Game from '../../../src/game/game'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'
import { climbHarness, skipIntro, step } from '../quest/climbHarness'
import { json, texture, treeArtAssets } from './treeArtAssets'

describe('ClimbArtTests', () => {
  test('the perch atlas has every look, its walking line on the art', () => {
    const atlas = PerchAtlasFile.decode(json(`${TreeArt.spriteFolder}/${TreeArt.perches}`))!
    expect(atlas.image).toBe('perches.png')
    const image = texture(`${TreeArt.spriteFolder}/${TreeArt.perches}`)
    expect(Math.max(image.width, image.height)).toBeLessThanOrEqual(2048) // within the atlas size limit
    const names = ['leaf-green', 'leaf-yellow', 'leaf-red', 'puff', 'flower-red', 'flower-pink', 'flower-yellow', 'flower-blue',
      'flower-purple', 'branch', 'branch-2']
    expect([...atlas.frames.keys()].sort()).toEqual([...names].sort())
    for (const name of names) {
      const f = atlas.frames.get(name)!
      const s = f.surface!
      expect(f.x >= 0 && f.y >= 0 && f.x + f.w <= image.width && f.y + f.h <= image.height).toBe(true)
      expect(0 <= s.left && s.left < s.right && s.right <= f.w && 0 < s.y && s.y < f.h).toBe(true)
      expect(f.anchor.length).toBe(2)
      expect(Math.abs(f.anchor[1] - s.y)).toBeLessThanOrEqual(0.5) // the anchor is on the walking line
      const kind: PerchKind.PerchKind = name.startsWith('branch') ? 'branch' : name.startsWith('leaf') ? 'leaf'
        : name === 'puff' ? 'puff' : 'flower'
      if (kind === 'branch') {
        expect(f.anchor[0]).toBe(0) // the anchor is at the root end (the left edge)
        // The root end lands beyond the playfield edge even for the shortest branch.
        const shortest = Math.max(Perch.Tuning.branchReach.lowerBound - Perch.Tuning.branchTipShort - Perch.Tuning.branchInset,
          AtlasPerchPainter.Tuning.branchMinWalk)
        expect(s.left / (s.right - s.left) * shortest).toBeGreaterThan(Perch.Tuning.branchInset)
      } else {
        expect(Math.abs(f.anchor[0] - (s.left + s.right) / 2)).toBeLessThanOrEqual(0.5) // the anchor is the line's middle
        // Drawn about the design's size (DESIGN §4.2): the walking line becomes the walkable width.
        const m = PerchMetrics.of(kind)
        expect(Math.abs(f.w * m.walkWidth / (s.right - s.left) - m.bodyWidth)).toBeLessThanOrEqual(m.bodyWidth * 0.15)
      }
    }
    // No two frames overlap.
    const rects = [...atlas.frames.values()]
    rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => {
      expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
    }))
  })

  test('the extras atlas has every extra sitting on its anchor', () => {
    const atlas = PerchAtlasFile.decode(json(`${TreeArt.spriteFolder}/${TreeArt.extras}`))!
    expect(atlas.image).toBe('extras.png')
    const image = texture(`${TreeArt.spriteFolder}/${TreeArt.extras}`)
    for (const name of ['bug', 'nest', 'bird', 'seed', 'petal', 'leaf-bit', 'bark-chip']) {
      const f = atlas.frames.get(name)!
      expect(f.surface).toBeNull()
      expect(f.x >= 0 && f.y >= 0 && f.x + f.w <= image.width && f.y + f.h <= image.height).toBe(true)
      expect(f.anchor.length).toBe(2)
      expect(0 < f.anchor[0] && f.anchor[0] < f.w && 0 < f.anchor[1] && f.anchor[1] <= f.h).toBe(true)
      if (['bug', 'nest', 'bird'].includes(name)) {
        expect(f.anchor[1]).toBeGreaterThan(f.h * 0.85) // bottom middle: where it sits on the perch
        expect(f.w * 0.25 < f.anchor[0] && f.anchor[0] < f.w * 0.75).toBe(true)
      }
    }
  })

  test('the backdrop manifest matches its segments', () => {
    const manifest = TreeManifest.decode(json(`${TreeArt.sceneFolder}/${TreeArt.manifest}`))!
    expect(manifest.segments.filter((s) => s.groundRow !== null).length).toBe(1) // one base
    expect(manifest.segments.filter((s) => s.crownRow !== null).length).toBe(1) // one top
    expect(manifest.segments.filter((s) => s.groundRow === null && s.crownRow === null).length).toBeGreaterThanOrEqual(1)
    expect(manifest.worldWidth).toBe(2400)
    expect(Math.abs(manifest.overlap - 0.08)).toBeLessThan(1e-6)
    const share = manifest.segments[0].trunkWidth / manifest.segments[0].w
    for (const s of manifest.segments) {
      expect(TreeArt.segments).toContain(s.name)
      const image = texture(`${TreeArt.sceneFolder}/${s.name}`)
      expect([image.width, image.height]).toEqual([s.w, s.h])
      expect(s.w).toBeLessThanOrEqual(1536) // texture budget
      expect(Math.abs(s.trunkWidth / s.w - share)).toBeLessThanOrEqual(share * 0.02) // the same trunk in the world
      expect(Math.abs(s.trunkX - s.w / 2)).toBeLessThanOrEqual(s.w * 0.02) // trunk about centred
      if (s.groundRow !== null) expect(s.h * 0.8 < s.groundRow && s.groundRow < s.h * 0.95).toBe(true)
      if (s.crownRow !== null) expect(s.h * 0.2 < s.crownRow && s.crownRow < s.h * 0.6).toBe(true)
    }
    expect(TreeManifest.decode({ segments: [], worldWidth: 'wide', overlap: 0 })).toBeNull()
    expect(TreeManifest.decode({ segments: [{ name: 'x', w: 1, h: 1, trunkX: 0, trunkWidth: 1, groundRow: 'g' }], worldWidth: 1,
      overlap: 0 })).toBeNull()
  })

  test('Pip\'s wings sheet has its frame and pivot', () => {
    const stem = `${TreeArt.pipWingsFolder}/${TreeArt.pipWings}`
    const image = texture(stem)
    const sheet = SpriteSheet.decode(json(stem) as unknown as SpriteSheet.SheetFile, image)
    const i = SpriteSheet.frame(sheet, TreeArt.pipWingsFrame)!
    const f = sheet.frames[i]
    expect([f.w, f.h]).toEqual([sheet.cellW, sheet.cellH])
    expect(f.x + f.w).toBeLessThanOrEqual(image.width)
    expect(f.y + f.h).toBeLessThanOrEqual(image.height)
    expect(0 < sheet.pivotFractionX && sheet.pivotFractionX < 1 && 0 < sheet.pivotFractionY && sheet.pivotFractionY < 1).toBe(true)
  })

  test('the atlas decodes and looks each perch up; a bad file is refused', () => {
    expect(PerchAtlasFile.decode({ image: 'p.png', frames: { a: { x: 0, y: 0, w: 1, h: 1, anchor: [] } } })?.frames.get('a')?.surface)
      .toBeNull()
    expect(PerchAtlasFile.decode({ image: 'p.png', frames: { a: { x: 0, y: 0, w: 1, anchor: [] } } })).toBeNull()
    expect(PerchAtlasFile.decode({ frames: {} })).toBeNull()
    const assets = treeArtAssets()
    const p = AtlasPerchPainter.createAtlases(assets.atlases.get(TreeArt.perches)!, assets.atlases.get(TreeArt.extras)!)!
    expect(AtlasPerchPainter.sprite(p, { kind: 'leaf', color: 'red', big: false, extra: 'none' })).toBe(p.leaves.red)
    expect(AtlasPerchPainter.sprite(p, { kind: 'branch', color: 'brown', big: false, extra: 'none' }, 1)).toBe(p.branches[1])
    expect(AtlasPerchPainter.sprite(p, { kind: 'branch', color: 'brown', big: false, extra: 'none' }, 2)).toBe(p.branches[0])
  })

  test('the climb uses the atlas painter, the stacked tree and Pip\'s sheet when the art is there, and draws them', () => {
    const h = climbHarness(PhraseSettings.create(false, 1), treeArtAssets())
    expect(h.story.backdrop.segments).not.toBeNull()
    expect(h.story.pipWings.sheet).not.toBeNull()
    skipIntro(h)
    step(h, 60)
    const r = Quads.create(null)
    Quads.beginFrame(r)
    Game.render(h.game, r, 1)
    Quads.endFrame(r)
    expect(r.quadCount).toBeGreaterThan(0)
    expect(r.droppedQuads + r.lostQuads).toBe(0)
    // Headless, the painter draws nothing (no atlases): the art adds the perches and the tree.
    const bare = climbHarness()
    skipIntro(bare)
    step(bare, 60)
    Quads.beginFrame(r)
    Game.render(bare.game, r, 1)
    const without = r.quadCount
    Quads.endFrame(r)
    Quads.beginFrame(r)
    Game.render(h.game, r, 1)
    expect(r.quadCount).toBeGreaterThan(without)
    Quads.endFrame(r)
  })
})
