// The tall tree's drawing against the real Swift (art-golden/main.swift runs the same script; regenerate
// art-golden.json with `bun tests/game/climb/art-golden/generate.ts`, which needs Xcode's `swiftc`):
// the perch painter over the real atlases (every kind arriving, idle, glowing, a puff dipping,
// breaking, a branch's stub, regrowing; the debris), its pure geometry, the stacked tree for six
// crowns and seeds, the backdrop at ten heights, the color orb through all its modes, the
// confirmation pulse (restarted mid-way), and Pip's wings from resting to worn. Every quad is
// compared with its view (size, haze, saturation, top fade); state rows step by step.
//
// Tolerance: Swift computes in `Float`, the port in doubles, and the perches drift by `sin` of a
// `Float` clock: a position or size matches within 2e-4 × |expected| or 0.02 (a fiftieth of a
// pixel); a UV within 1e-5; a colour, rotation or param within 1e-4; the shape exactly.
import { describe, expect, test } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import { QuadFlags } from '../../../src/engine/render/shape'
import { FLAGS_SHIFT, QUAD_VEC4S, QUADS_BASE, VIEW_SHIFT, VIEW_VEC4S, VIEWS_BASE } from '../../../src/engine/render/shaderTypes'
import * as ParallaxBackground from '../../../src/engine/render/parallaxBackground'
import * as Texture from '../../../src/engine/render/texture'
import * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import * as AtlasPerchPainter from '../../../src/game/climb/atlasPerchPainter'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchAtlasFile from '../../../src/game/climb/perchAtlasFile'
import * as PerchDebris from '../../../src/game/climb/perchDebris'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as PipWings from '../../../src/game/climb/pipWings'
import * as TreeArt from '../../../src/game/climb/treeArt'
import * as TreeBackdrop from '../../../src/game/climb/treeBackdrop'
import * as TreeManifest from '../../../src/game/climb/treeManifest'
import * as TreeSegments from '../../../src/game/climb/treeSegments'
import * as ConfirmPulse from '../../../src/game/climbReading/confirmPulse'
import * as GuideOrb from '../../../src/game/climbReading/guideOrb'
import * as ReadingCast from '../../../src/game/climbReading/readingCast'
import * as Effects from '../../../src/game/fx/effects'
import { fakeCandidate } from '../climbReading/climbReadingHarness'
import { json } from './treeArtAssets'
import golden from './art-golden.json'

const dt = GameLoop.dt
let worst = 0

function near(actual: number, expected: number, tolerance: number, floor: number, at: string): void {
  const off = Math.abs(actual - expected)
  if (off > Math.max(floor, tolerance * Math.abs(expected))) throw new Error(`${at}: ${actual}, expected ${expected}`)
  worst = Math.max(worst, off / Math.max(1, Math.abs(expected)))
}

/** Per column of a quad's 25 floats: (relative tolerance, floor). */
function columnTolerance(c: number): [number, number] {
  if (c < 4) return [0, 1e-5]
  if (c < 8) return [2e-4, 0.02]
  if (c < 12) return [0, 1e-4]
  if (c < 15) return [2e-5, 1e-4]
  if (c === 15) return [0, 0]
  return [1e-5, 1e-6]
}

/** This frame's quads, each with its view, as Stubs.swift records them. */
function readQuads(r: Quads.Quads): number[] {
  const out: number[] = []
  for (let q = 0; q < r.quadCount; q++) {
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    const packed = r.data[o + 15]
    // The glow layer's composite (the web renderer's own quad; Swift's stub draws no layers).
    if (((packed >> FLAGS_SHIFT) & QuadFlags.fullScreen) !== 0) continue
    for (let i = 0; i < 15; i++) out.push(r.data[o + i])
    out.push(packed % 256)
    const v = (VIEWS_BASE + ((packed >> VIEW_SHIFT) & 0xff) * VIEW_VEC4S) * 4
    for (let i = 0; i < 9; i++) out.push(r.data[v + i])
  }
  return out
}

function compareQuads(actual: number[], expected: number[], at: string): void {
  if (actual.length !== expected.length) throw new Error(`${at}: ${actual.length / 25} quads, expected ${expected.length / 25}`)
  for (let i = 0; i < actual.length; i++) {
    // A shape's UV slot holds the web renderer's own extra floats: only a texture's UVs compare.
    if (i % 25 < 4 && expected[i - (i % 25) + 15] !== 0) continue
    // An orb's param is the falloff the renderer fills in for `shape(.orb)` (as iOS's QuadRenderer does).
    if (i % 25 === 14 && expected[i - (i % 25) + 15] === 5) continue
    const [t, f] = columnTolerance(i % 25)
    near(actual[i], expected[i], t, f, `${at} quad ${Math.trunc(i / 25)} column ${i % 25}`)
  }
}

function compareRows(actual: number[], expected: number[], width: number, at: string, floor = 0.02): void {
  expect(actual.length).toBe(expected.length)
  for (let i = 0; i < actual.length; i++) near(actual[i], expected[i], 2e-4, floor, `${at} row ${Math.trunc(i / width)} column ${i % width}`)
}

const r = Quads.create(null)

/** One recorded frame: `draw` in a fresh frame on the stub's default view. */
function frame(draw: () => void, view = true): number[] {
  Quads.beginFrame(r)
  if (view) Quads.setView(r, 0, 0, 1440, 1080)
  draw()
  const q = readQuads(r)
  Quads.endFrame(r)
  return q
}

describe('the tall tree\'s drawing against the Swift', () => {
  test('the perch painter: its geometry, every kind in every state, the debris', () => {
    const g: number[] = []
    const f = AtlasPerchPainter.floating({ w: 400, h: 300, ax: 180, ay: 90, surface: 310 }, 260, 10, -20, 0.1,
      AtlasPerchPainter.makeFloatingPlacement())
    g.push(f.centre.x, f.centre.y, f.size.x, f.size.y, f.scale)
    for (const [side, reach, grown] of [[-1, 700, 0.3], [1, 400, 1], [1, 950, 0], [-1, 520, 1]]) {
      const b = AtlasPerchPainter.branch({ w: 1287, h: 340, ax: 0, ay: 87, left: 344.8, right: 1110.9 }, side, reach, grown, -500,
        AtlasPerchPainter.makeBranchPlacement())
      g.push(b.centre.x, b.centre.y, b.size.x, b.size.y, b.scale, b.anchorX, b.rootEndX)
    }
    compareRows(g, golden.geometry, 7, 'geometry', 1e-3)

    const painter = AtlasPerchPainter.create(PerchAtlasFile.decode(json('sprites/climb/perches'))!,
      Texture.create(null, 'perches', 1984, 2032), PerchAtlasFile.decode(json('sprites/climb/extras'))!,
      Texture.create(null, 'extras', 472, 1496))
    const specs: [PerchLook.PerchLook, number, number, number, number, number][] = [
      [PerchLook.create('leaf', 'green'), -500, -600, 0, 0, 1],
      [PerchLook.create('leaf', 'yellow', true, 'bug'), -200, -650, 0, 0, 2],
      [PerchLook.create('leaf', 'red', false, 'bug'), 100, -600, 0, 0, 3],
      [PerchLook.create('flower', 'red'), 400, -700, 0, 0, 4],
      [PerchLook.create('flower', 'pink', true, 'bug'), -500, -900, 0, 0, 5],
      [PerchLook.create('flower', 'yellow'), -150, -950, 0, 0, 6],
      [PerchLook.create('flower', 'blue'), 150, -900, 0, 0, 7],
      [PerchLook.create('flower', 'purple'), 450, -950, 0, 0, 8],
      [PerchLook.create('puff'), 0, -1150, 0, 0, 9],
      [PerchLook.create('branch'), 0, -1300, -1, 700, 10],
      [PerchLook.create('branch', null, false, 'nest'), 0, -1450, 1, 900, 11],
      [PerchLook.create('branch', null, false, 'bird'), 0, -1600, -1, 520, 12],
      [PerchLook.create('branch', null, false, 'bird'), 0, -1750, 1, 640, 13],
    ]
    const perches = specs.map(([look, x, y, side, reach, seed]) =>
      Perch.create(look, x, y, 'stable', { kind: 'path', section: 0 }, side, reach, null, seed))
    for (const p of perches) Perch.arrive(p)
    const debris = PerchDebris.create()
    const draws = new Set([30, 60, 120, 300, 320, 340, 360, 400, 450, 500, 520, 545, 600, 719])
    const tint = Color.rgb(200, 150, 90)
    const accent = Color.rgb(128, 84, 50)
    let k = 0
    for (let s = 0; s < 720; s++) {
      if (s === 250) Perch.landed(perches[8], 600)
      if (s === 290) {
        perches[0].glow = 0.7
        perches[9].glow = 0.4
      }
      if (s === 310) {
        for (const p of perches) {
          p.glow = 0
          Perch.breakApart(p)
          PerchDebris.burst(debris, p, tint, accent)
        }
      }
      if (s === 530) for (const p of perches) Perch.regrow(p)
      for (const p of perches) Perch.update(p, dt)
      PerchDebris.update(debris, dt)
      if (!draws.has(s)) continue
      const q = frame(() => {
        for (const p of perches) AtlasPerchPainter.draw(painter, p, r, 0.5)
        AtlasPerchPainter.drawDebris(painter, debris, r, 0.5)
      })
      compareQuads(q, golden.painter[k], `painter step ${s}`)
      k += 1
    }
    expect(k).toBe(golden.painter.length)
  })

  const manifest = TreeManifest.decode(json('scenes/tree/tree'))!
  const sizes: Record<string, [number, number]> = { 'tree-base': [1024, 1536], 'tree-middle-1': [1024, 1025],
    'tree-middle-2': [1024, 1075], 'tree-middle-3': [1024, 1096], 'tree-top': [1024, 1536] }
  const textures = new Map(Object.entries(sizes).map(([n, [w, h]]) => [n, Texture.create(null, n, w, h)]))
  const lookup = (n: string): Texture.Texture | null => textures.get(n) ?? null

  test('the stacked tree for six crowns and seeds', () => {
    const cases: [number, number][] = [[-15800, 1], [-15800, 77], [-9000, 5], [-3000, 9], [-1500, 3], [-2600, 4]]
    cases.forEach(([crown, seed], i) => {
      const segs = TreeSegments.create(manifest, lookup, crown, seed)!
      const rows = segs.placed.flatMap((p) => [TreeArt.segments.findIndex((n) => textures.get(n) === p.texture), p.top, p.width,
        p.height, p.centreX, p.fade])
      compareRows(rows, golden.segments[i], 6, `segments ${crown} ${seed}`, 1e-3)
    })
  })

  test('the backdrop at ten heights', () => {
    const backdrop = TreeBackdrop.create(-15800, 1, ParallaxBackground.create([]), TreeSegments.create(manifest, lookup, -15800, 1))
    const ys = [0, -335, -2000, -5000, -8000, -11000, -13000, -14500, -15500, -16300]
    ys.forEach((y, k) => {
      TreeBackdrop.update(backdrop, 0.5)
      const wide = k === 6
      const q = frame(() => TreeBackdrop.draw(backdrop, r, { x: -300 + 70 * k, y, width: wide ? 1920 : 1440, height: wide ? 1440 : 1080 },
        k % 2 === 0), false)
      const want = golden.backdrop[k]
      compareRows([r.clearColor.r, r.clearColor.g, r.clearColor.b], want.slice(0, 3), 3, `clear colour ${k}`, 1e-5)
      compareQuads(q, want.slice(3), `backdrop ${k}`)
    })
  })

  test('the color orb through its modes', () => {
    const orb = GuideOrb.create(null, null)
    const cand = fakeCandidate(PerchLook.create('flower', 'yellow'), 300, -700)
    let t = 0
    const rows: number[] = []
    let k = 0
    for (let s = 0; s < 900; s++) {
      if (s === 0) GuideOrb.form(orb, 0, -900, 'pink', -1, 0.2)
      if (s === 200) GuideOrb.guide(orb, cand)
      if (s === 420) GuideOrb.urge(orb)
      if (s === 600) GuideOrb.dive(orb, cand)
      if (s === 700) GuideOrb.appear(orb, cand, null)
      if (s === 760) GuideOrb.dive(orb, cand)
      if (s === 800) GuideOrb.form(orb, 100, -1000, 'white', 1)
      t = Math.fround(t + Math.fround(dt))
      cand.x = 300 + 40 * Math.sin(t)
      GuideOrb.update(orb, dt, { x: -100 + s * 0.2, y: -800, width: 1440, height: 1080 })
      rows.push(GuideOrb.allModes.indexOf(orb.mode), orb.modeTime, orb.position.x, orb.position.y, orb.beckons, orb.urgency)
      if (s % 15 !== 0) continue
      compareQuads(frame(() => GuideOrb.draw(orb, r, 0.5)), golden.orb.frames[k], `orb step ${s}`)
      k += 1
    }
    compareRows(rows, golden.orb.rows, 6, 'orb')
  })

  test('the confirmation pulse, restarted mid-way', () => {
    const player = Player.create()
    Player.reset(player, 300, -700, 1)
    const star = Sidekick.create(null)
    Sidekick.reset(star, player)
    const pulse = ConfirmPulse.create(ReadingCast.create(player, star, Effects.create(), null))
    const target = fakeCandidate(PerchLook.create('flower', 'yellow'), 300, -700)
    const rows: number[] = []
    let k = 0
    for (let s = 0; s < 300; s++) {
      if (s === 0 || s === 150) ConfirmPulse.start(pulse, target)
      Player.reset(player, 300 + s, -700, 1)
      ConfirmPulse.update(pulse, dt)
      rows.push(target.glowValue, pulse.washes, pulse.active ? 1 : 0, pulse.time)
      if (s % 6 !== 0) continue
      compareQuads(frame(() => ConfirmPulse.draw(pulse, r, 0.5)), golden.pulse.frames[k], `pulse step ${s}`)
      k += 1
    }
    compareRows(rows, golden.pulse.rows, 4, 'pulse', 1e-5)
  })

  test('Pip\'s wings from resting to worn', () => {
    const sheet = SpriteSheet.decode(json('sprites/pip-wings/pip-wings') as unknown as SpriteSheet.SheetFile,
      Texture.create(null, 'pip-wings', 622, 569))
    const wings = PipWings.create(sheet)
    const her = Player.create()
    Player.reset(her, 0, -1000, 1)
    const twinkle = Sidekick.create(null)
    Sidekick.reset(twinkle, her)
    const flower = Perch.create(PerchLook.create('flower', 'yellow', true), 100, -900, 'stable', { kind: 'wings' })
    const pip = Npc.create(400, -1, Terrain.create())
    const rows: number[] = []
    const events: number[] = []
    let k = 0
    for (let s = 0; s < 1500; s++) {
      if (s === 0) PipWings.rest(wings, flower)
      if (s === 200) PipWings.wake(wings)
      if (s === 300) wings.excitement = 0.8
      if (s === 400) PipWings.summon(wings)
      if (s > 400 && wings.state < PipWings.State.shrinking && PipWings.touching(wings, her)) {
        PipWings.becomeKeepsake(wings)
        events.push(s)
      }
      if (s === 900) PipWings.glide(wings, pip)
      if (s > 900 && wings.state === PipWings.State.toPip && PipWings.reachedWearer(wings)) {
        PipWings.fasten(wings)
        events.push(s)
      }
      Perch.update(flower, dt)
      Sidekick.update(twinkle, dt, her)
      PipWings.update(wings, dt, her, twinkle)
      rows.push(wings.state, wings.stateTime, wings.x, wings.y, wings.size, wings.excitement)
      if (s % 20 !== 0) continue
      compareQuads(frame(() => PipWings.draw(wings, r, 0.5)), golden.wings.frames[k], `wings step ${s}`)
      k += 1
    }
    expect(events).toEqual(golden.wings.events)
    compareRows(rows, golden.wings.rows, 6, 'wings')
    console.log(`[climb art golden] worst difference from the Swift (× max(1, |value|)): ${worst.toExponential(2)}`)
  })
})
