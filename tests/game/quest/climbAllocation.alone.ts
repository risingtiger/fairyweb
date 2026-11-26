// The tall tree's frame path allocates nothing (FairyWingsTests/ClimbAllocationTests.swift's
// climbing frame, ClimbReadingAllocationTests.swift's reading, orb and confirmation frames, and
// GameAllocationTests' "a tall tree frame"), drawn through the real painters over the tree's art
// (treeArtAssets.ts). How it measures: as tests/game/actors/actorsAllocation.alone.ts — the median
// of five windows of 20 000 frames, each after a full collection, must not grow `heapCapacity`; a
// control running the same frames plus one small object each must. In a process of its own.
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Quads from '../../../src/engine/render/quads'
import * as AtlasPerchPainter from '../../../src/game/climb/atlasPerchPainter'
import * as ClimbCourse from '../../../src/game/climb/climbCourse'
import * as Perch from '../../../src/game/climb/perch'
import * as PerchDebris from '../../../src/game/climb/perchDebris'
import * as PerchLook from '../../../src/game/climb/perchLook'
import * as PipWings from '../../../src/game/climb/pipWings'
import * as ClimbReading from '../../../src/game/climbReading/climbReading'
import * as ConfirmPulse from '../../../src/game/climbReading/confirmPulse'
import * as GuideOrb from '../../../src/game/climbReading/guideOrb'
import * as ReadingCast from '../../../src/game/climbReading/readingCast'
import * as Effects from '../../../src/game/fx/effects'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as Game from '../../../src/game/game'
import * as Color from '../../../src/engine/render/color'
import * as Player from '../../../src/game/actors/player'
import * as Sidekick from '../../../src/game/actors/sidekick'
import { treeArtAssets } from '../climb/treeArtAssets'
import { climbHarness, skipIntro, stand } from './climbHarness'
import { climbReadingHarness, fakeCandidate, playQuickly, step as readingStep, tapAim, until } from '../climbReading/climbReadingHarness'
import * as PhraseSettings from '../../../src/game/pool/phraseSettings'

function measure(frame: (f: number) => void, first: number): number {
  const windows: number[] = []
  for (let w = 0; w < 5; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 20_000; i++) frame(first + w * 20_000 + i)
    windows.push(heapStats().heapCapacity - before)
  }
  windows.sort((a, b) => a - b)
  return windows[2]
}

const sink: { v: unknown } = { v: null }
const r = Quads.create(null)

test('a tall tree frame allocates nothing (the game: perches, the tree, Pip, Pip\'s wings, the HUD-less render)', () => {
  const h = climbHarness(PhraseSettings.create(false, 1), treeArtAssets())
  skipIntro(h)
  stand(h, ClimbCourse.perch(h.story.course, 2))
  // Pip's wings at rest on a perch in view, glowing, as at the top.
  PipWings.rest(h.story.pipWings, ClimbCourse.perch(h.story.course, 3))
  let now = h.now
  const frame = (): void => {
    for (let s = 0; s < 2; s++) {
      now += GameLoop.dt
      Game.step(h.game, GameLoop.dt, now, null, null)
    }
    Quads.beginFrame(r)
    Game.render(h.game, r, 0.5)
    Quads.endFrame(r)
  }
  for (let i = 0; i < 2000; i++) frame()
  expect(r.quadCount).toBeGreaterThan(20)
  expect(measure(frame, 0)).toBe(0)
  expect(measure(() => { frame(); sink.v = { i: 1 } }, 0)).toBeGreaterThan(0)
}, 300_000)

test('the perch painter allocates nothing: every kind arriving, breaking, gone, regrowing, its debris and glow', () => {
  const painter = AtlasPerchPainter.best(treeArtAssets())
  const debris = PerchDebris.create()
  const looks = [PerchLook.create('leaf', 'green', false, 'bug'), PerchLook.create('puff', 'white'),
    PerchLook.create('flower', 'red', true), PerchLook.create('branch', 'brown', false, 'bird'),
    PerchLook.create('branch', 'brown', false, 'nest')]
  const perches = looks.map((l, i) => Perch.create(l, -600 + 300 * i, -800, 'stable', { kind: 'path', section: 0 },
    i === 3 ? -1 : 1, 700, null, 7 + i))
  for (const p of perches) Perch.arrive(p)
  const tint = Color.rgb(200, 150, 90)
  Quads.setView(r, 0, -800, 1920, 1080)
  const frame = (f: number): void => {
    for (const p of perches) {
      Perch.update(p, GameLoop.dt)
      if (p.state === 'idle' && f % 400 === 0) {
        Perch.breakApart(p)
        PerchDebris.burst(debris, p, tint, tint)
      }
      if (p.state === 'gone') Perch.regrow(p)
      p.glow = 0.5 + 0.5 * Math.sin(f * 0.05)
    }
    PerchDebris.update(debris, GameLoop.dt)
    if (f % 600 === 300) PerchDebris.sparkle(debris, 0, -800, 300)
    Quads.beginFrame(r)
    for (const p of perches) painter.draw(p, r, 0.5)
    painter.drawDebris(debris, r, 0.5)
    Quads.endFrame(r)
  }
  for (let i = 0; i < 2000; i++) frame(i)
  expect(measure(frame, 2000)).toBe(0)
  expect(measure((f) => { frame(f); sink.v = { i: f } }, 2000)).toBeGreaterThan(0)
}, 300_000)

test('a reading frame allocates nothing (the letter lit, the wand stream flowing, the stars swirling)', () => {
  const h = climbReadingHarness()
  ClimbReading.landedOnStop(h.reading, 0)
  until(h, 4, () => ClimbReading.phase(h.reading) === 'read')
  const aim = tapAim(h, 0)
  const frame = (): void => {
    readingStep(h, 2, aim)
    Quads.beginFrame(r)
    Quads.setView(r, h.view.x, h.view.y, h.view.width, h.view.height)
    ClimbReading.drawWorld(h.reading, r, 0.5)
    StarOrbs.draw(h.reading.starOrbs, r, 0.5, 'back')
    Sidekick.updatePose(h.star, 0.5)
    Sidekick.draw(h.star, r)
    StarOrbs.draw(h.reading.starOrbs, r, 0.5, 'front')
    Effects.draw(h.effects, r)
    Quads.setView(r, 0, 0, h.view.width, 1080)
    ClimbReading.drawScreen(h.reading, r, 0.5)
    Quads.endFrame(r)
  }
  for (let i = 0; i < 200; i++) frame()
  expect(h.reading.reader.lit).toBe(0)
  expect(measure(frame, 0)).toBe(0)
}, 300_000)

test('the color orb beckoning over the right perch, and the confirmation, allocate nothing', () => {
  const h = climbReadingHarness()
  playQuickly(h, 0) // a few stars swirling round Twinkle
  const effects = Effects.create()
  const orb = GuideOrb.create(effects, null)
  const perch = fakeCandidate(PerchLook.create('flower', 'yellow'), 300, -700)
  GuideOrb.form(orb, 0, -900, 'pink', 1)
  const view = { x: 0, y: -800, width: 1440, height: 1080 }
  for (let i = 0; i < 120; i++) GuideOrb.update(orb, GameLoop.dt, view)
  GuideOrb.guide(orb, perch)
  GuideOrb.urge(orb)
  const player = Player.create()
  Player.reset(player, 300, -700, 1)
  const pulse = ConfirmPulse.create(ReadingCast.create(player, Sidekick.create(null), effects, null))
  const frame = (f: number): void => {
    if (f % 300 === 0) ConfirmPulse.start(pulse, perch)
    for (let s = 0; s < 2; s++) {
      GuideOrb.update(orb, GameLoop.dt, view)
      ConfirmPulse.update(pulse, GameLoop.dt)
      Effects.update(effects, GameLoop.dt)
    }
    Quads.beginFrame(r)
    Quads.setView(r, view.x, view.y, view.width, view.height)
    GuideOrb.draw(orb, r, 0.5)
    ConfirmPulse.draw(pulse, r, 0.5)
    Effects.draw(effects, r)
    Quads.endFrame(r)
  }
  for (let i = 0; i < 600; i++) frame(i)
  expect(orb.mode).toBe('beckoning')
  expect(measure(frame, 600)).toBe(0)
}, 300_000)

