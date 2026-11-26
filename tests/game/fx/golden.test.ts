// The FX package against the real Swift: tests/game/fx/golden.json is what the Swift files drew and
// counted in the scenarios of swift-golden/main.swift (regenerate with
// `bun tests/game/fx/swift-golden/generate.ts`); this file runs the same scenarios on the port, at
// the game's step (1/120 s), and compares every quad (position, size, premultiplied colour,
// rotation, param, shape, glow layer or not), every glow layer's composite (how many, and its
// rectangle), every state the Swift recorded, and every spray recipe field by field.
//
// Each scenario runs twice: once comparing everything but the particles (the spectacle's own quads,
// glow layers and composites, states), once comparing the particles alone (the pools' counts on
// every step, every particle quad one to one in order). The engine counts particle ages and lives
// in 32 bits as Swift's `Float` does, so they die on iOS's step and both must match exactly; the two
// halves only make a failure say which side it is on.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import * as Damped from '../../../src/engine/core/damped'
import type * as ParticlePool from '../../../src/engine/fx/particlePool'
import { f32, f32Add, type Vec2 } from '../../../src/engine/core/math'
import type * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import * as Quads from '../../../src/engine/render/quads'
import * as BetweenWorlds from '../../../src/game/fx/betweenWorlds'
import * as Ceremony from '../../../src/game/fx/ceremony'
import * as Effects from '../../../src/game/fx/effects'
import * as OrbDoor from '../../../src/game/fx/orbDoor'
import * as Party from '../../../src/game/fx/party'
import type * as SpectacleProtocols from '../../../src/game/fx/spectacleProtocols'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as WandStream from '../../../src/game/fx/wandStream'
import { begin, close, compare, compareComposites, fromSwift, headless, particleQuads, read, worst } from './recorded'

/** The game's step (`GameLoop.dt`); the fx timers round it to 32 bits as Swift's `Float` does. */
const dt = 1 / 120
/** Swift computes in 32-bit floats, written with 7 digits; the port in doubles, stored in f32
 *  (`close`: relative, plus ten times as much absolutely). */
const TOLERANCE = 1e-4

/** The golden file's shape. It is read in `beforeAll` and dropped after, not imported: a 1 MB module
 *  would stay alive for the whole `bun test` run and change how later files' allocation checks see
 *  the heap. */
type Golden = typeof import('./golden.json')
let loaded: Golden | null = null
const golden = (): Golden => {
  if (loaded === null) throw new Error('golden.json not loaded')
  return loaded
}
beforeAll(async () => {
  loaded = (await Bun.file(`${import.meta.dir}/golden.json`).json()) as Golden
})
afterAll(() => {
  loaded = null
  Bun.gc(true)
})

/** What a run compares: everything but the particles, or only the particles. */
type Mode = 'exact' | 'particles'
/** A recorded frame: its calls and, where it drew particles, how many each pool held. */
type SwiftFrame = { calls: number[][]; particles?: number; motes?: number; big?: number
  /** The particles are the frame's last quads (the wand stream draws its pool last). */
  particlesLast?: boolean }
/** The port's pools at the moment it drew, and the oldest particle's age in steps. */
type Counts = { particles: number; motes: number; big: number; oldest: number }
const NO_PARTICLES: Counts = { particles: 0, motes: 0, big: 0, oldest: 0 }
/** One ulp of a 32-bit float between 1024 and 2048 world units (every position here is inside). */
const ULP_2048 = 2 ** -13

/** The oldest particle's age in the pools, in steps. */
function oldest(...pools: ParticlePool.ParticlePool[]): number {
  let m = 0
  for (const p of pools) for (let i = 0; i < p.count; i++) m = Math.max(m, p.age[i])
  return Math.ceil(m / dt)
}

const r = headless()
let worstSeen = 0

/** Draws with `paint` into a fresh frame (it calls `mark()` where Effects.draw begins) and checks it
 *  against the Swift's calls: in 'exact' mode every non-particle quad, the glow layers and their
 *  composites; in 'particles' mode the particle quads. */
function expectFrame(
  mode: Mode, label: string, f: SwiftFrame, counts: () => Counts, paint: (q: Quads.Quads, mark: () => void) => void,
  tolerance = TOLERANCE,
): void {
  const marks: number[] = []
  begin(r)
  paint(r, () => marks.push(r.quadCount))
  const got = read(r, marks)
  Quads.endFrame(r)
  const want = fromSwift(f.calls)
  const ours = counts()
  const gotAt = f.particlesLast ? got.quads.length - ours.particles : got.marks[0] ?? -1
  const wantAt = f.particlesLast ? want.quads.length - (f.particles ?? 0) : want.effectsAt
  const gotParticles = particleQuads(got.quads, gotAt, ours.motes, ours.particles, ours.big)
  const wantParticles = particleQuads(want.quads, wantAt, f.motes ?? 0, f.particles ?? 0, f.big ?? 0)
  const keep = mode === 'exact'
  const g = got.quads.filter((_, i) => gotParticles.has(i) !== keep)
  const w = want.quads.filter((_, i) => wantParticles.has(i) !== keep)
  if (keep && tolerance === TOLERANCE) worstSeen = Math.max(worstSeen, worst(g, w))
  // Particle centres: iOS integrates them in 32-bit floats, the engine's pool in doubles (positions
  // stay doubles, PORTING §5); one ulp a step bounds the drift (measured: up to 0.0066 units for
  // the party's confetti after 300 steps). Everything else about a particle must match.
  const positionBound = keep ? 0 : ours.oldest * ULP_2048
  expect(`${label}: ${compare(g, w, tolerance, positionBound) ?? 'same'}`).toBe(`${label}: same`)
  if (!keep) return
  expect(`${label}: ${compareComposites(got.composites, want.composites, tolerance) ?? 'same composites'}`)
    .toBe(`${label}: same composites`)
  expect(r.glowLayerCount).toBe(want.composites.length)
}

/** Compares a recorded row; `particleColumns` are compared only in 'particles' mode, the rest only
 *  in 'exact' mode. */
function expectRow(mode: Mode, label: string, got: number[], want: number[], particleColumns: number[] = []): void {
  expect(got.length).toBe(want.length)
  for (let k = 0; k < want.length; k++) {
    if (particleColumns.includes(k) !== (mode === 'particles')) continue
    if (!close(got[k], want[k], TOLERANCE)) expect(`${label} [${k}] ${got[k]}`).toBe(`${label} [${k}] ${want[k]}`)
  }
}

const view = (x: number, y: number, width: number, height: number): Camera.CameraView => ({ x, y, width, height })

// MARK: - Scenarios (as in swift-golden/main.swift)

function effectsScenario(mode: Mode): void {
  const g = golden().effects
  const e = Effects.create()
  const v = view(0, -335, 1440, 1080)
  Effects.jumped(e, 10, 0)
  Effects.landed(e, 20, 0, 900)
  for (let k = 0; k < 4; k++) Effects.stepped(e, k * 30, 0, k % 2 === 0 ? 1 : -1, k < 2)
  Effects.attacked(e, 100, -200, 1)
  Effects.attacked(e, -100, -200, -1)
  Effects.cast(e, 0, -250, 1)
  Effects.cast(e, 0, -260, -1)
  Effects.capture(e, 50, -220, -1)
  Effects.hurt(e, 0, -150)
  Effects.tookOff(e, 300, 0)
  Effects.toss(e, -300, -260)
  Effects.stomp(e, 400, 0)
  Effects.zap(e, 450, -100, -1)
  Effects.collect(e, 0, -300)
  Effects.starGift(e, 100, -500)
  Effects.poof(e, 200, -100)
  Effects.firework(e, 0, -700)
  Effects.firework(e, 300, -600, 0.7)
  Effects.flapped(e, 0, -170, -1)
  Effects.trail(e, 10, -400)
  Effects.earnBurst(e, 0, -400, Color.rgba(196, 120, 255, 0.5))
  Effects.wingsTired(e, 0, -100, 1)
  let frame = 0
  for (let step = 1; step <= 400; step++) {
    Effects.headAt(e, step, -10)
    Effects.update(e, dt)
    Effects.updateMotes(e, dt, v)
    expectRow(mode, `effects step ${step}`, [e.particles.count, Effects.isDizzy(e) ? 1 : 0, Effects.spellOrbCount(e),
      e.time], g.steps[step - 1], [0])
    const f = g.frames[frame]
    if (f?.step !== step) continue
    expectFrame(mode, `effects step ${step}`, f, () => ({ particles: e.particles.count, motes: 46, big: 0, oldest: oldest(e.particles) }), (q, mark) => {
      mark()
      Effects.draw(e, q)
    })
    frame++
  }
  if (mode === 'particles') return
  expectFrame(mode, 'shadows', g.frames[frame], () => NO_PARTICLES, (q) => {
    Effects.drawShadow(q, 10, 0, 200, null, 0.3)
    Effects.drawShadow(q, 10, 0, 200, 50, 0.3)
    Effects.drawShadow(q, 10, 0, 200, null, 0.0005)
  })
}

function partyScenario(mode: Mode): void {
  const g = golden().party
  const e = Effects.create()
  const p = Party.create(e)
  const v = view(0, -335, 1440, 1080)
  Party.start(p)
  let frame = 0
  for (let step = 1; step <= 800; step++) {
    if (step === 300) Party.start(p) // again while the first is still fading out
    Party.update(p, dt, v)
    Effects.update(e, dt)
    expectRow(mode, `party step ${step}`, [p.time, p.running ? 1 : 0, p.strength, p.fireworksFired, e.particles.count,
      Party.isVisible(p) ? 1 : 0], g.steps[step - 1], [4])
    const f = g.frames[frame]
    if (f?.step !== step) continue
    expectFrame(mode, `party step ${step}`, f, () => ({ particles: e.particles.count, motes: 0, big: 0, oldest: oldest(e.particles) }), (q, mark) => {
      Party.drawBehind(p, q, v, f.alpha)
      mark()
      Effects.draw(e, q)
      Party.drawFront(p, q, v, f.alpha)
    })
    frame++
  }
  expect(frame).toBe(g.frames.length)
}

function ceremonyScenario(mode: Mode): void {
  const g = golden().ceremony
  const rig = ceremonyRig()
  const { c, e, player, charm } = rig
  const events: string[] = []
  Ceremony.start(c, rig.charmRecord, () => events.push('collected'), () => events.push('done'))
  const v = view(1000, -400, 1440, 1080)
  const phases: Record<Ceremony.Phase, number> = { idle: 0, awaken: 1, descend: 2, lift: 3, settle: 4, landing: 5 }
  let frame = 0
  for (let step = 1; step <= 1800; step++) {
    player.step(dt)
    charm.step(dt)
    Ceremony.update(c, dt, player.x, -335, 1440, 1080)
    Effects.update(e, dt)
    const cameraY = Ceremony.cameraY(c)
    expectRow(mode, `ceremony step ${step}`, [phases[c.phase], c.phaseTime, c.time, c.light, c.rain, c.boost, c.flash,
      c.focus.x, c.focus.y, c.comets.length, c.fireworksFired, e.particles.count, c.big.count, player.y,
      charm.excitement, cameraY ?? -9999, Ceremony.busy(c) ? 1 : 0, Ceremony.isVisible(c) ? 1 : 0,
      Ceremony.featured(c) ? 1 : 0, rig.wings.flash], g.steps[step - 1], [11, 12])
    const f = g.frames[frame]
    if (f?.step !== step) continue
    expectFrame(mode, `ceremony step ${step}`, f, () => ({ particles: e.particles.count, motes: 0, big: c.big.count, oldest: oldest(e.particles, c.big) }),
      (q, mark) => {
        Ceremony.drawBehind(c, q, v, f.alpha)
        mark()
        Effects.draw(e, q)
        Ceremony.drawFront(c, q, v, f.alpha)
      })
    frame++
  }
  expect(frame).toBe(g.frames.length)
  if (mode === 'particles') return
  expect(events).toEqual(g.events)
  expectRow(mode, 'levitate and release', player.log, g.player)
  expect(rig.wings.log).toEqual(g.wings)
  expectRow(mode, 'orbs', rig.orbs.log, g.orbs)
  expect(rig.reactor.log).toEqual(g.reactor)
  expect(rig.sound.log).toEqual(g.sound)
}

function perchCeremonyScenario(mode: Mode): void {
  const g = golden().perchCeremony
  const rig = ceremonyRig()
  const { e, player, charm } = rig
  player.y = -800
  charm.touchAfter = null
  const c = Ceremony.create(e, rig.playerRecord, rig.wingsRecord)
  c.floorY = -800
  c.floorX = 1100
  const events: string[] = []
  Ceremony.start(c, rig.charmRecord, null, () => events.push('done'))
  const v = view(1000, -1200, 1440, 1080)
  let row = 0
  let frame = 0
  for (let step = 1; step <= 2400; step++) {
    player.step(dt)
    charm.step(dt)
    Ceremony.update(c, dt, player.x, -1100, 1440, 1080)
    Effects.update(e, dt)
    if (step % 8 === 0) {
      expectRow(mode, `perch ceremony step ${step}`, [step, c.phaseTime, c.light, c.boost, c.focus.x, c.focus.y,
        c.comets.length, e.particles.count, c.big.count, player.y], g.steps[row++], [7, 8])
    }
    // The ceremony started again while it runs: ten more comets, the whirlwind capped at 32.
    if (step === 400) Ceremony.start(c, rig.charmRecord, null, () => events.push('done again'))
    const f = g.frames[frame]
    if (f?.step !== step) continue
    expectFrame(mode, `perch ceremony step ${step}`, f, () => ({ particles: e.particles.count, motes: 0, big: c.big.count, oldest: oldest(e.particles, c.big) }),
      (q, mark) => {
        Ceremony.drawBehind(c, q, v)
        mark()
        Effects.draw(e, q)
        Ceremony.drawFront(c, q, v)
      })
    frame++
  }
  expect(frame).toBe(g.frames.length)
  if (mode === 'particles') return
  expect(events).toEqual(g.events)
  expectRow(mode, 'levitate and release', player.log, g.player)
  expect(rig.wings.log).toEqual(g.wings)
}

function wandStreamScenario(mode: Mode): void {
  const g = golden().wandStream
  const w = WandStream.create()
  const target: Vec2 = { x: 0, y: 0 }
  let frame = 0
  for (let step = 1; step <= 400; step++) {
    const t = step * f32(dt)
    const lit = step < 150 || (step >= 220 && step < 330)
    target.x = 100 + 50 * Math.sin(2 * t)
    target.y = -350
    WandStream.update(w, dt, -300 + 40 * Math.sin(t), 200, lit ? target : null)
    expectRow(mode, `wand stream step ${step}`, [w.reach, WandStream.active(w) ? 1 : 0, w.particles.count],
      g.steps[step - 1], [2])
    const f = g.frames[frame]
    if (f?.step !== step) continue
    // Its particles are the pool's whole draw, the last quads of the frame.
    expectFrame(mode, `wand stream step ${step}`, { ...f, particlesLast: true },
      () => ({ particles: w.particles.count, motes: 0, big: 0, oldest: oldest(w.particles) }),
      (q) => WandStream.draw(w, q, step % 2 === 0 ? 1 : 0.5))
    frame++
  }
  expect(frame).toBe(g.frames.length)
}

// MARK: - Tests

describe('the port draws what the Swift draws', () => {
  test('every spray recipe, field by field, as the Swift builds it', () => {
    const want = golden().recipes
    expect(Effects.Recipe.all.map((x): string => x.name)).toEqual(want.map((x) => x.name))
    const colours = (cs: Color.Color[]): number[][] => cs.map((c) => [c.r, c.g, c.b, c.a])
    for (const [i, { name, spray: s }] of Effects.Recipe.all.entries()) {
      const w = want[i]
      const got = [s.count, s.shape, s.param, s.direction, s.spread, s.even ? 1 : 0, s.mirror ? 1 : 0, s.speed.lowerBound,
        s.speed.upperBound, s.rise, s.jitter.x, s.jitter.y, s.life.lowerBound, s.life.upperBound, s.size.lowerBound,
        s.size.upperBound, s.end.lowerBound, s.end.upperBound, s.drag, s.gravity, s.spin, s.tilt, s.stretch, s.fadeIn,
        s.fadeOut, s.shineChance, s.blend, Effects.Recipe.specCounts.get(name) ?? -1, ...colours(s.colors).flat(),
        ...colours(s.shine).flat()]
      const exp = [w.count, w.shape, w.param, w.direction, w.spread, w.even ? 1 : 0, w.mirror ? 1 : 0, w.speed[0], w.speed[1],
        w.rise, w.jitter[0], w.jitter[1], w.life[0], w.life[1], w.size[0], w.size[1], w.end[0], w.end[1], w.drag, w.gravity,
        w.spin, w.tilt, w.stretch, w.fadeIn, w.fadeOut, w.shineChance, w.blend, w.specCount, ...w.colors.flat(),
        ...w.shine.flat()]
      expect([name as string, s.colors.length, s.shine.length]).toEqual([w.name, w.colors.length, w.shine.length])
      expectRow('exact', `recipe ${name}`, got, exp)
    }
  })

  test('effects: every effect, motes, dizzy stars, spell orbs, shadows', () => effectsScenario('exact'))
  test(`effects: the particles`, () => effectsScenario('particles'))

  test('party: the schedule, strength, dim, spotlights, pulse, and a restart mid-fade', () => partyScenario('exact'))
  test(`party: fireworks, confetti and twinkles`, () => partyScenario('particles'))

  test('ceremony: every phase, hand-over and quad of the light show', () => ceremonyScenario('exact'))
  test(`ceremony: bursts, rain, glitter, lanterns, wing spray`, () => ceremonyScenario('particles'))

  test('ceremony on a perch: floorY, floorX, no collaborators, collected after 6 s, started again while running',
    () => perchCeremonyScenario('exact'))
  test(`ceremony on a perch: the particles`, () => perchCeremonyScenario('particles'))

  test('wand stream: reach, splash, lights, glints, let go', () => wandStreamScenario('exact'))
  test(`wand stream: splash, glints and the let-go sparkles`, () => wandStreamScenario('particles'))

  test('star orbs: pop, wait, round up, swirl, escort, fling, clear', () => {
    const g = golden().starOrbs
    const s = StarOrbs.create()
    const at: Vec2 = { x: 0, y: 0 }
    let step = 0
    let row = 0
    let frame = 0
    // Their clock only feeds sin/cos (bob, wander, swirl radius), so it stays a double (PORTING §5);
    // iOS's Float clock drifts from it by ~1e-5 s over these 700 steps, moving the orbs by up to
    // ~0.02 units: a looser bound here.
    const tolerance = TOLERANCE
    const run = (n: number): void => {
      for (let k = 0; k < n; k++) {
        step++
        StarOrbs.update(s, dt, 500 + 100 * Math.sin(step * 0.01), -400)
        if (step % 16 === 0) {
          const got = [step, s.count, StarOrbs.waiting(s) ? 1 : 0, StarOrbs.swirling(s)]
          for (let i = 0; i < s.count; i++) {
            StarOrbs.position(s, i, 0.5, at)
            got.push(at.x, at.y)
          }
          const want = g.steps[row++]
          expect(got.length).toBe(want.length)
          for (let j = 0; j < want.length; j++) {
            if (!close(got[j], want[j], tolerance)) expect(`star orbs ${step} [${j}] ${got[j]}`).toBe(`${want[j]}`)
          }
        }
        if (step % 80 === 0) {
          const f = g.frames[frame++]
          expectFrame('exact', `star orbs back ${step}`, { calls: f.back }, () => NO_PARTICLES,
            (q) => StarOrbs.draw(s, q, 0.5, 'back'), tolerance)
          expectFrame('exact', `star orbs front ${step}`, { calls: f.front }, () => NO_PARTICLES,
            (q) => StarOrbs.draw(s, q, 0.5, 'front'), tolerance)
        }
      }
    }
    for (let k = 0; k < 5; k++) {
      StarOrbs.pop(s, k * 150, -600, k * 150, -520)
      run(60)
    }
    StarOrbs.roundUp(s)
    run(256)
    for (let k = 0; k < 128; k++) {
      StarOrbs.escort(s, 800, -300, 200, 2.6)
      run(1)
    }
    StarOrbs.fling(s, 800, -300, 900)
    run(64)
    StarOrbs.clearEscort(s)
    run(128)
    StarOrbs.clear(s)
    StarOrbs.pop(s, 0, 0, 10, -50)
    run(64)
    expect(row).toBe(g.steps.length)
    expect(frame).toBe(g.frames.length)
  })

  test('between worlds: the space at moments through its timeline', () => {
    const g = golden().betweenWorlds
    const b = BetweenWorlds.create()
    const v = view(100, -300, 1440, 1080)
    let step = 0
    for (const f of g.frames.slice(0, -1)) {
      while (step < f.step) {
        BetweenWorlds.update(b, dt)
        step++
      }
      expectFrame('exact', `between worlds step ${step}`, f, () => NO_PARTICLES,
        (q) => BetweenWorlds.draw(b, q, v, step % 2 === 0 ? 1 : 0.5))
    }
    BetweenWorlds.reset(b)
    BetweenWorlds.update(b, dt)
    expectFrame('exact', 'between worlds just arrived', g.frames[g.frames.length - 1], () => NO_PARTICLES,
      (q) => BetweenWorlds.draw(b, q, v, 0))
  })

  test('door: aura, rays, doorway, portal and hint (the painted leaves and frame apart)', () => {
    const g = golden().orbDoor
    const door = OrbDoor.create()
    g.frames.forEach((f, k) => {
      for (let i = 0; i < 37 * (k + 1); i++) OrbDoor.update(door, dt)
      door.open = f.open
      door.hint = f.hint
      door.glare = f.glare
      expectFrame('exact', `door aura ${k}`, { calls: f.aura }, () => NO_PARTICLES,
        (q) => OrbDoor.drawAura(door, q, 600, -900, 0.5))
      // Headless there is no painted art: the Swift's three atlas parts are compared in
      // doorPainted.isolated.ts (below); everything else must match as it is.
      expectFrame('exact', `door ${k}`, { calls: f.door.filter((c) => c[0] !== 4) }, () => NO_PARTICLES,
        (q) => OrbDoor.draw(door, q, 600, -900, 0.5))
      expect(f.door.filter((c) => c[0] === 4).length).toBe(3)
    })
  })

  test('door: the painted leaves and frame (in a process of their own: it mocks CloudsArt)', () => {
    const run = Bun.spawnSync(['bun', 'test', './tests/game/fx/doorPainted.isolated.ts'], {
      cwd: `${import.meta.dir}/../../..`, stdout: 'pipe', stderr: 'pipe',
    })
    const log = run.stderr.toString()
    expect(log).toContain(' 1 pass')
    expect(run.exitCode).toBe(0)
  }, 30_000)

  test('worst difference seen', () => {
    console.log(`[fx golden] worst difference from the Swift (× (10 + |value|)): ${worstSeen.toExponential(2)}`)
    expect(worstSeen).toBeLessThan(TOLERANCE)
  })
})

/** A number as Swift prints a `Float` ("3.0", "1.2"). */
function swiftFloat(x: number): string {
  return Number.isInteger(x) ? x.toFixed(1) : String(x)
}

// MARK: - The ceremony's collaborators (SpectacleTests' fakes, as in main.swift)

type Rig = {
  c: Ceremony.Ceremony
  e: Effects.Effects
  player: { x: number; y: number; vy: number; facing: number; grounded: boolean; levitating: boolean; targetY: number
    log: number[]; damped: Damped.Damped; step: (h: number) => void }
  charm: { x: number; currentY: number; excitement: number; summoned: boolean; touchAfter: number | null
    summonedFor: number; step: (h: number) => void }
  charmRecord: SpectacleProtocols.CeremonyCharm
  playerRecord: SpectacleProtocols.CeremonyPlayer
  wings: { flash: number; log: number[] }
  wingsRecord: SpectacleProtocols.CeremonyWings
  orbs: { log: number[]; escorts: number }
  reactor: { log: string[] }
  sound: { log: string[] }
}

function ceremonyRig(): Rig {
  const e = Effects.create()
  const player: Rig['player'] = {
    x: 1000, y: 0, vy: 0, facing: 1, grounded: true, levitating: false, targetY: 0, log: [], damped: Damped.create(0),
    step: () => {},
  }
  player.step = (h: number): void => {
    if (player.levitating) {
      player.y = Damped.follow(player.damped, player.targetY, 0.45, h)
    } else if (!player.grounded) {
      player.vy += 3600 * h
      player.y += player.vy * h
      if (player.y >= 0) {
        player.y = 0
        player.vy = 0
        player.grounded = true
      }
    }
  }
  const playerRecord: SpectacleProtocols.CeremonyPlayer = {
    x: () => player.x, y: () => player.y, facing: () => player.facing, grounded: () => player.grounded,
    backSocket: (out) => {
      out.x = player.x - 25 * player.facing
      out.y = player.y - 173
      return out
    },
    levitate: (toY, x) => {
      if (!player.levitating) {
        player.levitating = true
        Damped.reset(player.damped, player.y)
        player.grounded = false
      }
      player.targetY = toY
      player.log.push(toY, x ?? -9999)
    },
    release: () => {
      player.levitating = false
      player.log.push(7777)
    },
  }
  // The fake's own clock is a Float timer in the Swift, so it counts in 32 bits here too.
  const charm: Rig['charm'] = { x: 1000, currentY: -520, excitement: 0, summoned: false, touchAfter: 1.2, summonedFor: 0,
    step: () => {} }
  charm.step = (h: number): void => {
    if (!charm.summoned) return
    charm.summonedFor = f32Add(charm.summonedFor, h)
    charm.currentY += (-200 - charm.currentY) * Math.min(1, 2 * h)
    charm.x += 30 * h
  }
  const charmRecord: SpectacleProtocols.CeremonyCharm = {
    x: () => charm.x, currentY: () => charm.currentY, excitement: () => charm.excitement,
    setExcitement: (v) => { charm.excitement = v },
    summon: () => { charm.summoned = true },
    touchingPlayer: () => charm.summoned && charm.touchAfter !== null && charm.summonedFor >= f32(charm.touchAfter),
  }
  const wings = { flash: 0, log: [] as number[] }
  const wingsRecord: SpectacleProtocols.CeremonyWings = {
    celebrate: (on) => { wings.log.push(on ? 1 : 0) }, flash: () => wings.flash, setFlash: (v) => { wings.flash = v },
  }
  const orbs = { log: [] as number[], escorts: 0 }
  const orbsRecord: SpectacleProtocols.CeremonyOrbs = {
    escort: (x, y, radius, spin) => {
      orbs.escorts++
      if (orbs.escorts % 97 === 1) orbs.log.push(1, x, y, radius, spin)
    },
    clearEscort: () => { orbs.log.push(2) },
    fling: (x, y, speed) => { orbs.log.push(3, x, y, speed) },
  }
  const reactor = { log: [] as string[] }
  const reactorRecord: SpectacleProtocols.Reactor = {
    react: (kind, seconds, next, nextSeconds) => {
      reactor.log.push(`${kind} ${swiftFloat(seconds)} ${next ?? 'nil'} ${swiftFloat(nextSeconds)}`)
    },
  }
  const sound = { log: [] as string[] }
  const soundRecord: SpectacleProtocols.SoundPlayer = {
    play: (name, volume, rate) => { sound.log.push(`${name} ${swiftFloat(volume)} ${swiftFloat(rate)}`) },
  }
  const c = Ceremony.create(e, playerRecord, wingsRecord, orbsRecord, reactorRecord, soundRecord)
  return { c, e, player, charm, charmRecord, playerRecord, wings, wingsRecord, orbs, reactor, sound }
}
