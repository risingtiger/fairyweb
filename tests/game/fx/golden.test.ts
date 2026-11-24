// The FX package against the real Swift: tests/game/fx/golden.json is what the Swift files drew and
// counted in the scenarios of swift-golden/main.swift (regenerate with
// `bun tests/game/fx/swift-golden/generate.ts`); this file runs the same scenarios on the port and
// compares every quad (position, size, premultiplied colour, rotation, param, shape, glow layer or
// not) and every state the Swift recorded. The step is 1/128 s, which sums exactly in Float and in
// double, so phase changes fall on the same step on both sides.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import * as Damped from '../../../src/engine/core/damped'
import type { Vec2 } from '../../../src/engine/core/math'
import type * as Camera from '../../../src/engine/render/camera'
import * as Color from '../../../src/engine/render/color'
import type * as Quads from '../../../src/engine/render/quads'
import * as BetweenWorlds from '../../../src/game/fx/betweenWorlds'
import * as Ceremony from '../../../src/game/fx/ceremony'
import * as Effects from '../../../src/game/fx/effects'
import * as OrbDoor from '../../../src/game/fx/orbDoor'
import * as Party from '../../../src/game/fx/party'
import type * as SpectacleProtocols from '../../../src/game/fx/spectacleProtocols'
import * as StarOrbs from '../../../src/game/fx/starOrbs'
import * as WandStream from '../../../src/game/fx/wandStream'
import { begin, close, compare, fromSwift, headless, read, worst } from './recorded'

const dt = 1 / 128
/** Swift computes in 32-bit floats, written with 7 digits; the port in doubles, stored in f32
 *  (`close`: relative, plus ten times as much absolutely). */
const TOLERANCE = 1e-4
type Calls = number[][]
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

const r = headless()
let worstSeen = 0

/** Draws with `paint` into a fresh frame and checks it against the Swift calls. */
function expectFrame(label: string, calls: Calls, paint: (q: Quads.Quads) => void, tolerance = TOLERANCE): void {
  begin(r)
  paint(r)
  const got = read(r)
  const want = fromSwift(calls)
  if (tolerance === TOLERANCE) worstSeen = Math.max(worstSeen, worst(got.quads, want.quads))
  expect(`${label}: ${compare(got.quads, want.quads, tolerance) ?? 'same'}`).toBe(`${label}: same`)
  expect(r.glowLayerCount).toBeLessThanOrEqual(2)
}

function expectRow(label: string, got: number[], want: number[]): void {
  for (let k = 0; k < want.length; k++) {
    if (!close(got[k], want[k], TOLERANCE)) expect(`${label} [${k}] ${got[k]}`).toBe(`${label} [${k}] ${want[k]}`)
  }
}

const view = (x: number, y: number, width: number, height: number): Camera.CameraView => ({ x, y, width, height })

describe('the port draws what the Swift draws', () => {
  test('effects: every effect, motes, dizzy stars, spell orbs, shadows', () => {
    const g: Golden['effects'] = golden().effects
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
      expectRow(`effects step ${step}`, [e.particles.count, Effects.isDizzy(e) ? 1 : 0, Effects.spellOrbCount(e), e.time],
        g.steps[step - 1])
      if (g.frames[frame]?.step !== step) continue
      expectFrame(`effects step ${step}`, g.frames[frame].calls, (q) => Effects.draw(e, q))
      frame++
    }
    expectFrame('shadows', g.frames[frame].calls, (q) => {
      Effects.drawShadow(q, 10, 0, 200, null, 0.3)
      Effects.drawShadow(q, 10, 0, 200, 50, 0.3)
      Effects.drawShadow(q, 10, 0, 200, null, 0.0005)
    })
  })

  test('party: the schedule, strength, dim, spotlights and pulse', () => {
    const g: Golden['party'] = golden().party
    const e = Effects.create()
    const p = Party.create(e)
    const v = view(0, -335, 1440, 1080)
    Party.start(p)
    let frame = 0
    for (let step = 1; step <= 800; step++) {
      Party.update(p, dt, v)
      Effects.update(e, dt)
      expectRow(`party step ${step}`, [p.time, p.running ? 1 : 0, p.strength, p.fireworksFired, e.particles.count,
        Party.isVisible(p) ? 1 : 0], g.steps[step - 1])
      const f = g.frames[frame]
      if (f?.step !== step) continue
      expectFrame(`party step ${step}`, f.calls, (q) => {
        Party.drawBehind(p, q, v, f.alpha)
        Party.drawFront(p, q, v, f.alpha)
      })
      frame++
    }
  })

  test('ceremony: every phase, hand-over and quad of the light show', () => {
    const g: Golden['ceremony'] = golden().ceremony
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
      expectRow(`ceremony step ${step}`, [phases[c.phase], c.phaseTime, c.time, c.light, c.rain, c.boost, c.flash,
        c.focus.x, c.focus.y, c.comets.length, c.fireworksFired, e.particles.count, c.big.count, player.y,
        charm.excitement, cameraY ?? -9999, Ceremony.busy(c) ? 1 : 0, Ceremony.isVisible(c) ? 1 : 0,
        Ceremony.featured(c) ? 1 : 0, rig.wings.flash], g.steps[step - 1])
      const f = g.frames[frame]
      if (f?.step !== step) continue
      expectFrame(`ceremony behind step ${step}`, f.behind, (q) => Ceremony.drawBehind(c, q, v, f.alpha))
      expectFrame(`ceremony front step ${step}`, f.front, (q) => Ceremony.drawFront(c, q, v, f.alpha))
      frame++
    }
    expect(frame).toBe(g.frames.length)
    expect(events).toEqual(g.events)
    expectRow('levitate and release', player.log, g.player)
    expect(player.log.length).toBe(g.player.length)
    expect(rig.wings.log).toEqual(g.wings)
    expectRow('orbs', rig.orbs.log, g.orbs)
    expect(rig.orbs.log.length).toBe(g.orbs.length)
    expect(rig.reactor.log).toEqual(g.reactor)
    expect(rig.sound.log).toEqual(g.sound)
  })

  test('ceremony on a perch: floorY, floorX, no collaborators, collected anyway after 6 s', () => {
    const g: Golden['perchCeremony'] = golden().perchCeremony
    const rig = ceremonyRig()
    const { e, player, charm } = rig
    player.y = -800
    charm.touchAfter = Infinity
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
        expectRow(`perch ceremony step ${step}`, [step, c.phaseTime, c.light, c.boost, c.focus.x, c.focus.y,
          c.comets.length, e.particles.count, c.big.count, player.y], g.steps[row++])
      }
      const f = g.frames[frame]
      if (f?.step !== step) continue
      expectFrame(`perch ceremony behind ${step}`, f.behind, (q) => Ceremony.drawBehind(c, q, v))
      expectFrame(`perch ceremony front ${step}`, f.front, (q) => Ceremony.drawFront(c, q, v))
      frame++
    }
    expect(frame).toBe(g.frames.length)
    expect(events).toEqual(g.events)
    expectRow('levitate and release', player.log, g.player)
    expect(player.log.length).toBe(g.player.length)
    expect(rig.wings.log).toEqual(g.wings)
  })

  test('star orbs: pop, wait, round up, swirl, escort, fling, clear', () => {
    const g: Golden['starOrbs'] = golden().starOrbs
    const s = StarOrbs.create()
    const at: Vec2 = { x: 0, y: 0 }
    let step = 0
    let row = 0
    let frame = 0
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
          expect(got.length).toBe(g.steps[row].length)
          expectRow(`star orbs step ${step}`, got, g.steps[row++])
        }
        if (step % 80 === 0) {
          const f = g.frames[frame++]
          expectFrame(`star orbs back ${step}`, f.back, (q) => StarOrbs.draw(s, q, 0.5, 'back'))
          expectFrame(`star orbs front ${step}`, f.front, (q) => StarOrbs.draw(s, q, 0.5, 'front'))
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

  test('wand stream: reach, splash, lights, glints, let go', () => {
    const g: Golden['wandStream'] = golden().wandStream
    const w = WandStream.create()
    const target: Vec2 = { x: 0, y: 0 }
    let frame = 0
    for (let step = 1; step <= 400; step++) {
      const t = step * dt
      const lit = step < 150 || (step >= 220 && step < 330)
      target.x = 100 + 50 * Math.sin(2 * t)
      target.y = -350
      WandStream.update(w, dt, -300 + 40 * Math.sin(t), 200, lit ? target : null)
      expectRow(`wand stream step ${step}`, [w.reach, WandStream.active(w) ? 1 : 0, w.particles.count], g.steps[step - 1])
      const f = g.frames[frame]
      if (f?.step !== step) continue
      // Each light's place along the line accumulates in Float every step on iOS: after a few
      // hundred steps the lights sit ~1e-3 units apart from the port's, so a looser bound here.
      expectFrame(`wand stream step ${step}`, f.calls, (q) => WandStream.draw(w, q, step % 2 === 0 ? 1 : 0.5), 4e-4)
      frame++
    }
    expect(frame).toBe(g.frames.length)
  })

  test('between worlds: the space at moments through its timeline', () => {
    const g: Golden['betweenWorlds'] = golden().betweenWorlds
    const b = BetweenWorlds.create()
    const v = view(100, -300, 1440, 1080)
    let step = 0
    for (const f of g.frames.slice(0, -1)) {
      while (step < f.step) {
        BetweenWorlds.update(b, dt)
        step++
      }
      expectFrame(`between worlds step ${step}`, f.calls, (q) => BetweenWorlds.draw(b, q, v, step % 2 === 0 ? 1 : 0.5))
    }
    BetweenWorlds.reset(b)
    BetweenWorlds.update(b, dt)
    expectFrame('between worlds just arrived', g.frames[g.frames.length - 1].calls, (q) => BetweenWorlds.draw(b, q, v, 0))
  })

  test('door: aura, rays, doorway, portal and hint (the painted leaves and frame apart)', () => {
    const g: Golden['orbDoor'] = golden().orbDoor
    const door = OrbDoor.create()
    g.frames.forEach((f, k) => {
      for (let i = 0; i < 37 * (k + 1); i++) OrbDoor.update(door, dt)
      door.open = f.open
      door.hint = f.hint
      door.glare = f.glare
      expectFrame(`door aura ${k}`, f.aura, (q) => OrbDoor.drawAura(door, q, 600, -900, 0.5))
      // Headless there is no painted art: the Swift's three atlas parts are compared in
      // doorPainted.isolated.ts (below); everything else must match as it is.
      expectFrame(`door ${k}`, f.door.filter((c) => c[0] !== 4), (q) => OrbDoor.draw(door, q, 600, -900, 0.5))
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

function ceremonyRig() {
  const e = Effects.create()
  const player = {
    x: 1000, y: 0, vy: 0, facing: 1, grounded: true, levitating: false, targetY: 0, log: [] as number[],
    damped: Damped.create(0),
    step(this: void, _dt: number): void {},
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
  const charm = { x: 1000, currentY: -520, excitement: 0, summoned: false, touchAfter: 1.2, summonedFor: 0,
    step: (h: number): void => {
      if (!charm.summoned) return
      charm.summonedFor += h
      charm.currentY += (-200 - charm.currentY) * Math.min(1, 2 * h)
      charm.x += 30 * h
    } }
  const charmRecord: SpectacleProtocols.CeremonyCharm = {
    x: () => charm.x, currentY: () => charm.currentY, excitement: () => charm.excitement,
    setExcitement: (v) => { charm.excitement = v },
    summon: () => { charm.summoned = true },
    touchingPlayer: () => charm.summoned && charm.summonedFor >= charm.touchAfter,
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
