// Port of FairyWingsTests/SpectacleTests.swift (the `SpectacleTests` class; its `ClueFieldTests`
// are in clueField.test.ts), with the protocol fakes it codes against. The Swift's Metal renderer
// is a headless `Quads` here (same counts: quads, glow layers, composite area).
import { expect, test } from 'bun:test'
import { heapStats } from 'bun:jsc'
import * as Damped from '../../../src/engine/core/damped'
import type * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import * as Ceremony from '../../../src/game/fx/ceremony'
import * as Effects from '../../../src/game/fx/effects'
import * as Party from '../../../src/game/fx/party'
import type * as SpectacleProtocols from '../../../src/game/fx/spectacleProtocols'

// MARK: - Fakes for the protocols the spectacle codes against

type FakePlayer = {
  x: number; y: number; vy: number; facing: number; grounded: boolean; levitating: boolean; targetY: number
  levitateCalls: number[]; released: number; damped: Damped.Damped
}

function makePlayer(): FakePlayer {
  return { x: 1000, y: 0, vy: 0, facing: 1, grounded: true, levitating: false, targetY: 0, levitateCalls: [], released: 0,
    damped: Damped.create(0) }
}

function playerRecord(p: FakePlayer): SpectacleProtocols.CeremonyPlayer {
  return {
    x: () => p.x, y: () => p.y, facing: () => p.facing, grounded: () => p.grounded,
    backSocket: (out) => {
      out.x = p.x - 25 * p.facing
      out.y = p.y - 173
      return out
    },
    levitate: (toY) => {
      if (!p.levitating) {
        p.levitating = true
        Damped.reset(p.damped, p.y)
        p.grounded = false
      }
      p.targetY = toY
      p.levitateCalls.push(toY)
    },
    release: () => {
      p.levitating = false
      p.released += 1
    },
  }
}

function stepPlayer(p: FakePlayer, dt: number): void {
  if (p.levitating) {
    p.y = Damped.follow(p.damped, p.targetY, 0.45, dt)
  } else if (!p.grounded) {
    p.vy += 3600 * dt
    p.y += p.vy * dt
    if (p.y >= 0) {
      p.y = 0
      p.vy = 0
      p.grounded = true
    }
  }
}

/** Touches her `touchAfter` seconds after being summoned (null: never). */
type FakeCharm = { x: number; currentY: number; excitement: number; summoned: boolean; touchAfter: number | null
  summonedFor: number }

function charmRecord(c: FakeCharm): SpectacleProtocols.CeremonyCharm {
  return {
    x: () => c.x, currentY: () => c.currentY, excitement: () => c.excitement,
    setExcitement: (v) => { c.excitement = v },
    summon: () => { c.summoned = true },
    touchingPlayer: () => c.summoned && c.touchAfter !== null && c.summonedFor >= c.touchAfter,
  }
}

type Rig = {
  effects: Effects.Effects
  player: FakePlayer
  charm: FakeCharm
  charmRecord: SpectacleProtocols.CeremonyCharm
  wings: { flash: number; celebrating: boolean[] }
  orbs: { escorts: number; cleared: number; flung: number; lastRadius: number }
  reactions: SpectacleProtocols.ReactionKind[]
  played: string[]
  ceremony: Ceremony.Ceremony
}

function rig(): Rig {
  const effects = Effects.create()
  const player = makePlayer()
  const charm: FakeCharm = { x: 1000, currentY: -520, excitement: 0, summoned: false, touchAfter: null, summonedFor: 0 }
  const wings = { flash: 0, celebrating: [] as boolean[] }
  const orbs = { escorts: 0, cleared: 0, flung: 0, lastRadius: 0 }
  const reactions: SpectacleProtocols.ReactionKind[] = []
  const played: string[] = []
  const ceremony = Ceremony.create(effects, playerRecord(player),
    { celebrate: (on) => { wings.celebrating.push(on) }, flash: () => wings.flash, setFlash: (v) => { wings.flash = v } },
    {
      escort: (_x, _y, radius) => {
        orbs.escorts += 1
        orbs.lastRadius = radius
      },
      clearEscort: () => { orbs.cleared += 1 },
      fling: () => { orbs.flung += 1 },
    },
    {
      react: (kind, _seconds, next) => {
        reactions.push(kind)
        if (next) reactions.push(next)
      },
    },
    { play: (name) => { played.push(name) } })
  return { effects, player, charm, charmRecord: charmRecord(charm), wings, orbs, reactions, played, ceremony }
}

const DT = 1 / 120

/** Steps the rig for `seconds` (or until `until` says so); returns the time stepped. */
function step(g: Rig, seconds: number, until: (() => boolean) | null = null): number {
  let t = 0
  while (t < seconds) {
    stepPlayer(g.player, DT)
    if (g.charm.summoned) g.charm.summonedFor += DT
    Ceremony.update(g.ceremony, DT, g.player.x, -335, 1440, 1080)
    Effects.update(g.effects, DT)
    t += DT
    if (until?.()) break
  }
  return t
}

// MARK: - Effects, party, ceremony

test('recipe counts never exceed the spec', () => {
  for (const { name, spray } of Effects.Recipe.all) {
    const spec = Effects.Recipe.specCounts.get(name)
    expect(spec).toBeDefined()
    expect(spray.count).toBeLessThanOrEqual(spec ?? 0)
    expect(spray.count).toBeGreaterThan(0)
  }
  expect(Effects.Recipe.all.length).toBe(Effects.Recipe.specCounts.size) // every spec 10.2 recipe is here
})

test('palettes', () => {
  expect(Effects.Palette.rainbow.length).toBe(24)
  expect(Effects.Palette.violets.length).toBe(8)
  expect(Effects.Palette.golds.length).toBe(6)
  expect(Effects.Palette.fireworkStreaks.length).toBe(12)
  expect(Effects.Palette.magic[0]).toEqual(Color.rgb(244, 84, 206))
})

test('every effect fits the world pool', () => {
  const e = Effects.create()
  // The heaviest moment of normal play: a catch, a collect, an earn burst, a star gift and a firework at once.
  Effects.capture(e, 0, 0, 1)
  Effects.collect(e, 0, 0)
  Effects.earnBurst(e, 0, 0, Color.rgb(196, 120, 255))
  Effects.starGift(e, 0, 0)
  Effects.firework(e, 0, 0)
  Effects.toss(e, 0, 0)
  Effects.hurt(e, 0, 0)
  Effects.cast(e, 0, 0, 1)
  expect(e.particles.count).toBeLessThan(400) // a burst of bursts stays small
  expect(Effects.isDizzy(e)).toBe(true)
  expect(Effects.spellOrbCount(e)).toBe(1)
  for (let i = 0; i < 121; i++) Effects.update(e, DT)
  expect(Effects.spellOrbCount(e)).toBe(0) // the spell orb bursts after 1 s
  for (let i = 0; i < 120 * 3; i++) Effects.update(e, DT)
  expect(e.particles.count).toBe(0)
  expect(Effects.isDizzy(e)).toBe(false)
})

test('the party runs on time', () => {
  const e = Effects.create()
  const p = Party.create(e)
  const view: Camera.CameraView = { x: 0, y: -335, width: 1440, height: 1080 }
  expect(Party.isVisible(p)).toBe(false)
  Party.start(p)
  let peak = 0
  let t = 0
  while (t < 1.45) {
    Party.update(p, DT, view)
    Effects.update(e, DT)
    peak = Math.max(peak, e.particles.count)
    t += DT
  }
  expect(p.fireworksFired).toBe(13) // all 13 fireworks by 1.43 s
  expect(p.running).toBe(true)
  expect(p.strength).toBeGreaterThan(0.99)
  while (t < 1.8) {
    Party.update(p, DT, view)
    Effects.update(e, DT)
    t += DT
  }
  expect(p.running).toBe(true)
  while (t < 1.9) {
    Party.update(p, DT, view)
    Effects.update(e, DT)
    t += DT
  }
  expect(p.running).toBe(false) // 1.85 s, a third of the spec's 5.5 s
  expect(Party.isVisible(p)).toBe(true) // fading out
  for (let i = 0; i < 120 * 5; i++) Party.update(p, DT, view)
  expect(Party.isVisible(p)).toBe(false)
  expect(peak).toBeLessThan(1200) // party particles stay well inside the 4 000 pool
})

test('the ceremony phases advance on time', () => {
  const g = rig()
  g.charm.touchAfter = 1.2
  let collected = 0
  let done = 0
  Ceremony.start(g.ceremony, g.charmRecord, () => { collected += 1 }, () => { done += 1 })
  expect(g.ceremony.phase).toBe('awaken')
  expect(Ceremony.busy(g.ceremony)).toBe(true)
  expect(Ceremony.featured(g.ceremony)).toBe(g.charmRecord)
  expect(g.ceremony.comets.length).toBe(10) // 10 looping comets at the start
  expect(g.reactions).toEqual(['spin', 'cheer'])
  expect(Ceremony.cameraY(g.ceremony)).not.toBeNull()

  step(g, 2.39)
  expect(g.ceremony.phase).toBe('awaken')
  expect(g.charm.excitement).toBeCloseTo(1, 3) // excited by 0.7 s
  step(g, 0.02)
  expect(g.ceremony.phase).toBe('descend') // awaken lasts 2.4 s
  expect(g.charm.summoned).toBe(true)
  expect(g.ceremony.light).toBeGreaterThan(0.9)

  const descend = step(g, 6, () => g.ceremony.phase !== 'descend')
  expect(Math.abs(descend - 1.2)).toBeLessThanOrEqual(0.02) // contact when the wings touch her
  expect(g.ceremony.phase).toBe('lift')
  expect(collected).toBe(1)
  expect(g.played).toEqual(['wings'])
  expect(g.player.levitateCalls).toEqual([-430])
  expect(g.wings.celebrating).toEqual([true])
  expect(g.wings.flash).toBe(1)
  expect(g.orbs.flung).toBe(1)
  expect(g.ceremony.comets.length).toBe(24) // +14 whirlwind comets
  expect(Ceremony.cameraY(g.ceremony)).toBeNull() // the camera frames both only while awakening and descending

  const lift = step(g, 10, () => g.ceremony.phase !== 'lift')
  expect(Math.abs(lift - 4.6)).toBeLessThanOrEqual(0.02) // lift lasts 4.6 s
  expect(g.ceremony.fireworksFired).toBe(10)
  expect(Math.abs(g.player.y - -430)).toBeLessThanOrEqual(10) // she floated up to −430
  expect(g.player.levitateCalls).toEqual([-430, -24])
  expect(g.ceremony.phase).toBe('settle')

  step(g, 10, () => g.ceremony.phase !== 'settle')
  expect(g.ceremony.phase).toBe('landing')
  expect(g.player.released).toBe(1)
  step(g, 3, () => g.ceremony.phase !== 'landing')
  expect(g.ceremony.phase).toBe('idle')
  expect(done).toBe(1)
  expect(g.wings.celebrating).toEqual([true, false])
  expect(g.orbs.cleared).toBe(1)
  expect(Ceremony.busy(g.ceremony)).toBe(false)
  expect(Ceremony.featured(g.ceremony)).toBeNull()
  step(g, 5)
  expect(Ceremony.isVisible(g.ceremony)).toBe(false) // the light fades out afterwards
  expect(g.ceremony.comets.length).toBe(0)
})

test('the ceremony collects anyway after six seconds', () => {
  const g = rig()
  g.charm.touchAfter = null
  let collected = 0
  Ceremony.start(g.ceremony, g.charmRecord, () => { collected += 1 }, () => {})
  step(g, 2.41)
  expect(g.ceremony.phase).toBe('descend')
  const t = step(g, 8, () => g.ceremony.phase !== 'descend')
  expect(Math.abs(t - 6)).toBeLessThanOrEqual(0.02)
  expect(collected).toBe(1)
  expect(g.ceremony.phase).toBe('lift')
})

/** The ceremony peak (mid-lift) drawn into a headless renderer at the iPad's 2732 × 2048: quads and
 *  particles inside the burst budgets, the soft glows in the two glow layers. */
test('peak budgets', () => {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 2732, 2048)
  const g = rig()
  g.charm.touchAfter = 0.5
  Ceremony.start(g.ceremony, g.charmRecord, null, () => {})
  step(g, 2.4 + 0.5 + 1.0) // a second into the lift: bursts, crown, comets, lanterns
  expect(g.ceremony.phase).toBe('lift')
  let maxQuads = 0
  let maxParticles = 0
  const view: Camera.CameraView = { x: 0, y: -500, width: 0, height: 1080 }
  for (let i = 0; i < 240; i++) {
    step(g, DT)
    maxParticles = Math.max(maxParticles, g.effects.particles.count + g.ceremony.big.count)
    Quads.beginFrame(r)
    view.x = g.player.x
    view.width = Quads.screenWidth(r)
    Quads.setViewCamera(r, view)
    Ceremony.drawBehind(g.ceremony, r, view)
    Effects.draw(g.effects, r)
    Ceremony.drawFront(g.ceremony, r, view)
    Quads.endFrame(r)
    maxQuads = Math.max(maxQuads, r.quadCount)
    expect(r.glowLayerCount).toBeLessThanOrEqual(2)
  }
  expect(maxParticles).toBeLessThan(Effects.Tuning.capacity) // world pool never fills
  expect(maxQuads).toBeLessThan(8000) // ≤ 8 000 quads in bursts
  console.log(`[fx] ceremony peak in test: ${maxQuads} quads, ${maxParticles} particles`)
})

/** Once warmed up, a ceremony + party + effects frame allocates nothing (the Swift counts malloc
 *  blocks; here JSC's heap capacity must not grow over windows of frames, as
 *  tests/engine/render/allocation.test.ts measures). The Swift frame also draws a clue field: that
 *  part is in clueField.test.ts (it needs reading/clueField). */
test('a spectacle frame does not allocate', () => {
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 64, 48)
  const g = rig()
  g.charm.touchAfter = 0.5
  const party = Party.create(g.effects)
  Ceremony.start(g.ceremony, g.charmRecord, null, () => {})
  Party.start(party)
  const view: Camera.CameraView = { x: 1000, y: -400, width: 1440, height: 1080 }
  step(g, 3.5)
  const frame = (): void => {
    Quads.beginFrame(r)
    step(g, DT)
    Party.update(party, DT, view)
    Effects.updateMotes(g.effects, DT, view)
    Quads.setViewCamera(r, view)
    Party.drawBehind(party, r, view)
    Ceremony.drawBehind(g.ceremony, r, view)
    Effects.draw(g.effects, r)
    Ceremony.drawFront(g.ceremony, r, view)
    Party.drawFront(party, r, view)
    Quads.endFrame(r)
  }
  for (let i = 0; i < 30; i++) frame()
  const windows: number[] = []
  for (let w = 0; w < 3; w++) {
    Bun.gc(true)
    const before = heapStats().heapCapacity
    for (let i = 0; i < 200; i++) frame()
    windows.push(heapStats().heapCapacity - before)
  }
  expect(Math.min(...windows)).toBe(0)
}, 30_000)
