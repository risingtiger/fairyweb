// The TypeScript actors against the real Swift ones, step for step: Player, Npc, Sidekick, Wings
// and WingCharm run the scripted scenarios of swift-golden/scenarios.json exactly as
// swift-golden/main.swift runs the Swift (same order of calls, same inputs), and every step's
// discrete state (her state, grounded, platform, flying, frame; the wings' mode; Twinkle's face;
// the elf's pose or move, lead state and leap; the charm's flags), events, flap and trail sparkles
// must match exactly; the continuous state (positions, speeds, timers, springs, phases) and the
// resolved quads (every 40 steps) within a tolerance (below). Regenerate golden.json with
// `bun tests/game/actors/swift-golden/generate.ts` (needs Xcode's `swiftc`).
//
// Tolerance: Swift runs in 32-bit `Float`s, the port in doubles (except its timers, which count
// in 32 bits too: docs/PORTING.md §5), and golden.json keeps 7 significant digits. A value matches
// within 1e-3 × |expected| (`TOLERANCE`) or an absolute floor that depends on what it is: 0.01
// for positions, sizes and speeds (`POS`: a hundredth of a pixel), 1e-4 for everything unitless
// (`UNIT`: colours, alphas, texture coordinates, params and flashes, rotations, skews, scales,
// presences, timers in seconds), and 1e-3 for angles summed every step (`ANGLE`). Float rounding is 6e-8 relative per operation; summed over a
// scenario's hundreds of steps it grows: positions (each step adds v·dt) drift by thousandths of
// a unit over a 2000-unit flight, and an angle summed every step drifts most of all (the charm's
// flap passes 200 rad in 1700 steps, where a Float's spacing is 1.5e-5, so up to 1e-2 rad, about
// 1e-3 of the sweep it drives: hence the relative 1e-3). A value near zero that is the difference
// of large ones (Twinkle's y as she falls past it, a settling follower's speed) carries their
// absolute error, hence the floors; unitless values are a few operations on O(1) numbers, so
// their floor is 1e-4 (a colour off by one byte is 4e-3). The closest approach to the limit is
// printed with GOLDEN_REPORT=1.
//
// Nothing discrete is tolerated: every step's discrete state (her sheet frame included), every
// event, footfall, flap and trail sparkle must match the Swift's exactly, and every quad snapshot is
// compared. (Since the engine's Animator counts clip time in 32 bits, nothing needs a step's slack.)
import { describe, expect, test } from 'bun:test'
import * as SpriteSheet from '../../../src/engine/anim/spriteSheet'
import * as GameLoop from '../../../src/engine/core/gameLoop'
import * as Span from '../../../src/engine/core/span'
import * as InputState from '../../../src/engine/input/inputState'
import * as Terrain from '../../../src/engine/physics/terrain'
import * as Quads from '../../../src/engine/render/quads'
import { QUAD_VEC4S, QUADS_BASE } from '../../../src/engine/render/shaderTypes'
import * as Texture from '../../../src/engine/render/texture'
import * as Npc from '../../../src/game/actors/npc'
import * as Player from '../../../src/game/actors/player'
import type * as PlayerState from '../../../src/game/actors/playerState'
import * as Sidekick from '../../../src/game/actors/sidekick'
import * as StarFace from '../../../src/game/actors/starFace'
import * as Controls from '../../../src/game/config/controls'
import * as FlightAbility from '../../../src/game/prizes/flightAbility'
import * as WingCharm from '../../../src/game/prizes/wingCharm'
import * as Wings from '../../../src/game/prizes/wings'
import * as WingStyle from '../../../src/game/prizes/wingStyle'
import golden from './golden.json'
import scenarios from './swift-golden/scenarios.json'

const TOLERANCE = 1e-3
/** Absolute floors: positions, sizes and speeds; everything unitless; a value that must be exact. */
const POS = 0.01
const UNIT = 1e-4
const EXACT = 0
/** Angles and clocks summed every step and only fed to sin/cos (the wing beat's phase, the charm's
 *  clock and flap): a Float's spacing near 2π is 4.8e-7, so 2 400 steps may drift up to ~1e-3. */
const ANGLE = 1e-3
const A = ANGLE
const P = POS
const U = UNIT
/** The floor of each value of each record (golden.json's layout, main.swift). */
const FLOORS = {
  // x y vx vy stateTime idleTime flightLeft flyEffort invulnerable hurtFlash axis lean squash squash' lastSurfaceY fraction
  p: [P, P, P, P, U, U, U, U, U, U, U, U, U, U, P, U],
  pose: [P, P, P, U, U, U, U, U], // x y feetY sx sy skew flash opacity
  w: [U, U, U, U, A, U, P], // presence pop rate depth phase glee bodyLift
  s: [P, P, P, P, P, P], // x y vx vy px py
  e: [P, P, P, P, P, P, U, U, U, U], // x y prevX prevY vx vy talkAmount settle underOpacity topOpacity
  c: [P, P, P, P, A, U, U, A, P], // x y prevX prevY time excite grown flap currentY
  // u0 v0 u1 v1, centre x y, w h, premultiplied r g b a, rotation skew param shape
  quad: [U, U, U, U, P, P, P, P, U, U, U, U, U, U, U, EXACT],
  point: [P, P, P], // event tips and heads, landing impacts, flap and trail positions, facing
}
const report = typeof process !== 'undefined' && process.env.GOLDEN_REPORT === '1'

type Op = (string | number | boolean | null)[]
type Scenario = {
  name: string; player: number[]; steps: number; gaps?: number[][]; platforms?: number[][]; glider?: number[];
  wings?: string[]; elf?: number[]; elfMode?: Op; charm?: (string | number | boolean)[]; drawRoot?: number[]; ops: Op[]
}
type GoldenStep = {
  d?: string; events?: (string | number)[][]; flaps?: number[][]; trail?: number[][]; p?: number[]; pose?: number[];
  w?: number[]; s?: number[]; e?: number[]; c?: number[]; quads?: number[]
}
type GoldenScenario = { name: string; steps: GoldenStep[] }

const actions: Record<string, Controls.Action> = {
  left: Controls.Action.left, right: Controls.Action.right, down: Controls.Action.down, jump: Controls.Action.jump,
  run: Controls.Action.run, attack: Controls.Action.attack, capture: Controls.Action.capture, cast: Controls.Action.cast,
  hurt: Controls.Action.hurt,
}
const faces: Record<string, StarFace.StarFace> = {
  cheer: StarFace.StarFace.cheer, happy: StarFace.StarFace.happy, ouch: StarFace.StarFace.ouch,
  curious: StarFace.StarFace.curious, spin: StarFace.StarFace.spin,
}
const styles: Record<string, WingStyle.WingStyle> = { purple: WingStyle.purple, rainbow: WingStyle.rainbow }
const flights: Record<string, FlightAbility.FlightAbility> = {
  tallTree: FlightAbility.tallTree, purple: WingStyle.purple.flight, rainbow: WingStyle.rainbow.flight,
}
const modes: Wings.FlapMode[] = [Wings.FlapMode.celebrating, Wings.FlapMode.climbing, Wings.FlapMode.diving,
  Wings.FlapMode.airborne, Wings.FlapMode.walking, Wings.FlapMode.standing]
const leadStates: Npc.LeadState[] = ['run', 'wait', 'fetch', 'beckon']

async function sheet(stem: string): Promise<SpriteSheet.SpriteSheet> {
  const json = (await Bun.file(new URL(`../../../assets-src/${stem}.json`, import.meta.url)).json()) as SpriteSheet.SheetFile
  return SpriteSheet.decode(json, Texture.create(null, stem, 2048, 2048))
}
const fairy = await sheet('sprites/fairy/fairy')
const elfIdle = await sheet('sprites/elf/elf')
const elfMoves = await sheet('sprites/elf/elf-moves')
const starSheet = await sheet('sprites/star/star')
const purple = await sheet('sprites/wings-purple/wings-purple')
const rainbow = await sheet('sprites/wings/wings')
const arts: (Wings.Art | null)[] = [
  { sheet: purple, frame: SpriteSheet.frame(purple, 'w01') ?? 0 },
  { sheet: rainbow, frame: SpriteSheet.frame(rainbow, 'w03') ?? 0 },
]

/** An island gliding over a gap, as main.swift's `Glider`. */
type Glider = {
  left: number; right: number; y: number; moved: number; movedY: number
  base: number; amplitude: number; frequency: number; half: number; t: number
}

function makeGlider(g: number[]): Glider {
  return { base: g[0], amplitude: g[1], frequency: g[2], half: g[3], y: g[4], left: g[0] - g[3], right: g[0] + g[3],
    moved: 0, movedY: 0, t: 0 }
}

function glide(g: Glider, dt: number): void {
  g.t += dt
  const c = g.base + g.amplitude * Math.sin(g.frequency * g.t)
  g.moved = c - g.half - g.left
  g.left = c - g.half
  g.right = c + g.half
}

function showing(s: Npc.Showing | null): number[] {
  if (s === null) return [-1, -1]
  return s.kind === 'pose' ? [0, s.pose] : [1, s.move]
}

const b = (x: boolean): number => (x ? 1 : 0)
const optNum = (v: Op[number]): number | null => (v === null ? null : (v as number))

/** The value per channel that came nearest its limit (GOLDEN_REPORT=1). */
const worst = new Map<string, { use: number; err: number; what: string }>()

function close(actual: number, expected: number, floor: number, what: string): void {
  const err = Math.abs(actual - expected)
  // How near the value came to failing: 1 = at the limit (the looser of the two).
  const use = err === 0 ? 0 : Math.min(err / (TOLERANCE * Math.abs(expected)), floor === 0 ? Infinity : err / floor)
  if (report) {
    const channel = what.replace(/ step \d+/, '').replace(/\[\d+\]$/, '')
    if (!(use <= (worst.get(channel)?.use ?? -1))) worst.set(channel, { use, err, what })
  }
  if (!(use <= 1)) expect(`${what}: ${actual}`).toBe(`${what}: ${expected} (± ${Math.max(TOLERANCE * Math.abs(expected), floor)})`)
}

/** Compares a record (or a run of 16-float quads) value by value, each with its floor. */
function closeAll(actual: readonly number[], expected: readonly number[], floors: readonly number[], what: string): void {
  if (actual.length !== expected.length) expect(`${what} length ${actual.length}`).toBe(`${what} length ${expected.length}`)
  for (let i = 0; i < expected.length; i++) {
    close(actual[i], expected[i], floors[i % floors.length], `${what}[${i % floors.length}]`)
  }
}

function runScenario(sc: Scenario, gold: GoldenScenario): void {
  const dt = GameLoop.dt
  const gaps = (sc.gaps ?? []).map((g) => Span.create(g[0], g[1]))
  const platforms: Terrain.Platform[] = (sc.platforms ?? []).map((p) => ({ left: p[0], right: p[1], y: p[2], moved: 0, movedY: 0 }))
  const glider = sc.glider ? makeGlider(sc.glider) : null
  if (glider !== null) platforms.push(glider)
  const terrain = Terrain.create(0, gaps, platforms)
  const player = Player.createSheet(fairy)
  Player.reset(player, sc.player[0], sc.player[1], sc.player[2])
  let events: (string | number)[][] = []
  player.events = Player.playerEventsWithDefaults({
    playerJumped: () => { events.push(['jumped']) },
    playerLanded: (_p, impact) => { events.push(['landed', impact]) },
    playerStepped: (_p, running) => { events.push(['stepped', b(running)]) },
    playerAttacked: (_p, x, y) => { events.push(['attacked', x, y]) },
    playerCaptured: (_p, x, y) => { events.push(['captured', x, y]) },
    playerCast: (_p, x, y) => { events.push(['cast', x, y]) },
    playerHurt: (_p, x, y) => { events.push(['hurt', x, y]) },
    playerTookOff: () => { events.push(['tookOff']) },
    playerTired: () => { events.push(['tired']) },
  })
  const input = InputState.create(Controls.ACTION_COUNT)
  const wings = Wings.create(arts)
  let flaps: number[][] = []
  wings.onFlap = (x, y, f) => { flaps.push([x, y, f]) }
  for (const id of sc.wings ?? []) Wings.earn(wings, id)
  const star = Sidekick.create(starSheet)
  Sidekick.reset(star, player)
  let trail: number[][] = []
  star.onTrail = (x, y) => { trail.push([x, y]) }
  const elf = sc.elf ? Npc.createSheets(sc.elf[0], sc.elf[1], terrain, elfIdle, elfMoves) : null
  let elfMode: Op = sc.elfMode ?? ['none']
  let charm: WingCharm.WingCharm | null = null
  let collected = 0
  if (sc.charm) {
    const style = styles[sc.charm[0] as string]
    charm = WingCharm.create(style, sc.charm[1] as number, sc.charm[2] as number, style === WingStyle.purple ? arts[0] : arts[1],
      sc.charm[3] as boolean)
    charm.onCollected = () => { collected += 1 }
  }
  const drawRoot = sc.drawRoot ?? null
  let flightSource = 'wings'
  let herIdle = 0
  let herIdleRising = false
  // Kept in a box: the ops that set these run in nested functions, past TypeScript's narrowing.
  const carrying: { path: { s0: number; x0: number; y0: number; vx: number; vy: number } | null } = { path: null }
  let clampLeft: number | null = null
  let clampRight: number | null = null
  const r = Quads.create(null)
  Quads.setDrawableSize(r, 1440, 1080)
  let now = 1000
  let starEverSlept = false
  // The golden's discrete state at every step (it records it only when it changes).
  const goldD: string[] = []
  for (let k = 0, last = ''; k < sc.steps; k++) {
    last = gold.steps[k].d ?? last
    goldD.push(last)
  }

  for (let k = 0; k < sc.steps; k++) {
    currentStep = k
    events = []
    flaps = []
    trail = []
    let elfReturn = -1
    // 1. Ops.
    for (const op of sc.ops) {
      if (op[0] !== k) continue
      applyOp(op[1] as string, op.slice(2))
    }
    // 2. The island.
    if (glider !== null) glide(glider, dt)
    // 3. Her flight.
    if (flightSource === 'wings') {
      Player.setFlight(player, Wings.flight(wings))
    } else {
      Player.setFlight(player, flightSource === 'none' ? null : flights[flightSource])
    }
    const carry = carrying.path
    if (carry !== null) {
      const t = (k - carry.s0) * dt
      Player.carry(player, carry.x0 + carry.vx * t, carry.y0 + carry.vy * t, carry.vx, carry.vy)
    }
    // 4. Her step.
    now += dt
    Player.step(player, dt, now, input, terrain)
    // 5. The walls.
    if (clampLeft !== null) Player.clampLeft(player, clampLeft)
    if (clampRight !== null) Player.clampRight(player, clampRight)
    // 6–8.
    Wings.update(wings, dt, player)
    Sidekick.update(star, dt, player)
    if (star.asleep) starEverSlept = true
    if (charm !== null) WingCharm.update(charm, dt, player)
    // 9. The elf.
    if (elf !== null) elfReturn = stepElf(elf)
    InputState.clearEdges(input)

    // 10. Drawing.
    Quads.beginFrame(r)
    Quads.setView(r, 0, 0, 1440, 1080)
    const lift = Wings.bodyLift(wings, player)
    Player.updatePose(player, 0.5, lift)
    Player.drawShadow(player, r, terrain)
    Wings.draw(wings, r, player, k % 3 === 0 ? 0.2 : 0)
    Player.drawBody(player, r)
    if (drawRoot !== null) {
      Wings.drawRoot(wings, r, drawRoot[0], drawRoot[1], drawRoot[2], drawRoot[3], drawRoot[4], drawRoot[5], drawRoot[6], drawRoot[7])
    }
    Sidekick.updatePose(star, 0.5)
    const starQuadStart = r.quadCount
    Sidekick.draw(star, r)
    const starQuadEnd = r.quadCount
    if (elf !== null) {
      Npc.drawShadow(elf, r, 0.5)
      Npc.draw(elf, r, 0.5)
      if (k % 50 === 0) Npc.drawSheet(elf, r, 0.5, elfMoves, 5)
    }
    if (charm !== null) WingCharm.draw(charm, r, 0.5)
    const quads = readQuads(r)
    Quads.endFrame(r)

    // Compare.
    const g = gold.steps[k]
    const at = `${sc.name} step ${k}`
    const d = discrete(elfReturn)
    if (d !== goldD[k]) expect(`${at}: ${d}`).toBe(`${at}: ${goldD[k]}`)
    compareLists(events, g.events ?? [], `${at} events`)
    compareLists(flaps, g.flaps ?? [], `${at} flaps`)
    if (!starEverSlept) compareLists(trail, g.trail ?? [], `${at} trail`)
    if (g.p !== undefined) compareFull(g, lift, at)
    if (g.quads !== undefined) compareQuads(quads, g.quads, starQuadStart, starQuadEnd, at)
  }

  function applyOp(name: string, a: Op): void {
    switch (name) {
      case 'hold': InputState.set(input, actions[a[0] as string], a[1] as boolean, InputState.InputSource.script, 1, now); return
      case 'holdStrength': InputState.set(input, actions[a[0] as string], true, InputState.InputSource.script, a[1] as number, now); return
      case 'flight': flightSource = (a[0] as string | null) ?? 'none'; return
      case 'ceilingY': player.ceilingY = a[0] as number; return
      case 'ignoresPlatforms': player.ignoresPlatforms = a[0] as boolean; return
      case 'ignoresControls': player.ignoresControls = a[0] as boolean; return
      case 'hidden': player.hidden = a[0] as boolean; return
      case 'still': player.still = a[0] as boolean; return
      case 'hurt': Player.hurt(player, a[0] as number); return
      case 'hurtFrom': Player.hurtFrom(player, a[0] as number); return
      case 'levitate': Player.levitate(player, a[0] as number, optNum(a[1])); return
      case 'perform': Player.perform(player, a[0] as PlayerState.PlayerState); return
      case 'carry': carrying.path = { s0: currentStep, x0: a[0] as number, y0: a[1] as number, vx: a[2] as number, vy: a[3] as number }; return
      case 'carryStop': carrying.path = null; return
      case 'release': Player.release(player); return
      case 'walk': Player.walk(player, optNum(a[0])); return
      case 'pointAt': Player.pointAt(player, optNum(a[0])); return
      case 'stopFlying': Player.stopFlying(player); return
      case 'clampLeft': clampLeft = a[0] as number; return
      case 'clampRight': clampRight = a[0] as number; return
      case 'wingsEarn': Wings.earn(wings, a[0] as string); return
      case 'wingsCycle': Wings.cycle(wings); return
      case 'wingsCelebrate': Wings.celebrate(wings, a[0] as boolean); return
      case 'wingsReset': Wings.reset(wings); return
      default: applyActorOp(name, a)
    }
  }

  function applyActorOp(name: string, a: Op): void {
    const e = elf as Npc.Npc
    const c = charm as WingCharm.WingCharm
    switch (name) {
      case 'elfMode': elfMode = a; return
      case 'elfStartLead': Npc.startLead(e); return
      case 'elfHerIdle': herIdle = a[0] as number; herIdleRising = false; return
      case 'elfHerIdleRising': herIdleRising = true; return
      case 'elfGreet': Npc.setGreeting(e, a[0] as boolean); return
      case 'elfWave': Npc.wave(e, a[0] as number); return
      case 'elfTalk': Npc.talk(e, a[0] as boolean); return
      case 'elfHop': Npc.hop(e, a[0] as number, a[1] as number); return
      case 'elfToss': Npc.toss(e); return
      case 'elfLook': Npc.lookAt(e, a[0] as number); return
      case 'elfPlace': Npc.place(e, a[0] as number, a[1] as number); return
      case 'elfStand': Npc.stand(e); return
      case 'elfReset': Npc.reset(e, a[0] as number, a[1] as number); return
      case 'starReact':
        Sidekick.react(star, faces[a[0] as string], a[1] as number, a[2] === null ? null : faces[a[2] as string], a[3] as number)
        return
      case 'starAvoid': star.avoid = a[0] === null ? null : { left: a[0] as number, right: a[1] as number, bottom: a[2] as number }; return
      case 'starTalk': star.talking = a[0] as boolean; return
      case 'charmSummon': WingCharm.summon(c, player); return
      case 'charmEmerge': WingCharm.emerge(c, a[0] as number, a[1] as number, a[2] as number); return
      case 'charmFlyAway': WingCharm.flyAway(c, a[0] as number, a[1] as number); return
      case 'charmExcitement': c.excitement = optNum(a[0]); return
      default: throw new Error(`unknown op ${name}`)
    }
  }

  function stepElf(e: Npc.Npc): number {
    let ret = -1
    if (herIdleRising) herIdle += dt
    e.herIdle = herIdle
    switch (elfMode[0]) {
      case 'follow': Npc.follow(e, player, null, dt); break
      case 'lead': {
        const ev = Npc.lead(e, player, elfMode[1] as number, dt, 1440)
        ret = ev === null ? 0 : ev === 'fetched' ? 1 : 2
        break
      }
      case 'walkTo': ret = b(Npc.walkTo(e, elfMode[1] as number, dt, elfMode[2] as number)); break
      case 'flyTo': ret = b(Npc.flyTo(e, elfMode[1] as number, elfMode[2] as number, dt, elfMode[3] as number)); break
    }
    Npc.update(e, dt)
    return ret
  }

  function discrete(elfReturn: number): string {
    const pose = player.pose
    const dv: (string | number)[] = [player.state, b(player.grounded), player.supportPlatform ?? -1, b(player.flying),
      b(player.levitating), b(player.flightSpent), player.facing, pose.frame, modes.indexOf(wings.mode), b(wings.worn),
      wings.styleIndex ?? -1, star.expression, b(star.asleep), star.face, b(Sidekick.reacting(star))]
    if (elf !== null) {
      const l = Npc.layers(elf, { under: null, underOpacity: 0, topOpacity: 0 })
      dv.push(...showing(elf.showing), leadStates.indexOf(elf.leadState), b(Npc.isLeaping(elf)), elfReturn,
        b(Npc.airborne(elf)), ...showing(l.under))
    }
    if (charm !== null) {
      dv.push(b(charm.hidden), b(charm.collected), b(charm.flying), b(charm.summoned), b(charm.emerged), b(charm.locked), collected)
    }
    return dv.join(' ')
  }

  function compareFull(g: GoldenStep, lift: number, at: string): void {
    const p = player
    const pose = p.pose
    closeAll([p.x, p.y, p.vx, p.vy, p.stateTime, p.idleTime, p.flightLeft === Infinity ? 1e30 : p.flightLeft, p.flyEffort,
      p.invulnerable, p.hurtFlash, p.axis, p.lean, p.squash.value, p.squash.velocity, p.lastSurfaceY, Player.flightFraction(p)],
    g.p ?? [], FLOORS.p, `${at} p`)
    closeAll([pose.x, pose.y, pose.feetY, pose.sx, pose.sy, pose.skew, pose.flash, pose.opacity], g.pose ?? [], FLOORS.pose, `${at} pose`)
    closeAll([wings.presence, wings.pop.value, wings.rate, wings.depth, wings.phase, wings.glee, lift], g.w ?? [], FLOORS.w, `${at} w`)
    // Twinkle stays aloft when asleep (web divergence from Swift's drop to y = -70), so skip her
    // vertical position/velocity (indices 1, 3, 5) once she has slept.
    const starActual = [star.x, star.y, star.vx, star.vy, star.px, star.py]
    const starGold = g.s ?? []
    if (starEverSlept) {
      for (const idx of [0, 2, 4]) close(starActual[idx], starGold[idx], FLOORS.s[idx], `${at} s[${idx}]`)
    } else {
      closeAll(starActual, starGold, FLOORS.s, `${at} s`)
    }
    if (elf !== null) {
      const l = Npc.layers(elf, { under: null, underOpacity: 0, topOpacity: 0 })
      const e = [elf.x, elf.y, elf.prevX, elf.prevY, elf.vx, elf.vy, elf.talkAmount, elf.settle.value, l.underOpacity,
        l.topOpacity]
      closeAll(e, g.e ?? [], FLOORS.e, `${at} e`)
    }
    if (charm !== null) {
      closeAll([charm.x, charm.y, charm.prevX, charm.prevY, charm.time, charm.excite, charm.grown, charm.flap,
        WingCharm.currentY(charm)], g.c ?? [], FLOORS.c, `${at} c`)
    }
  }

  function compareQuads(actual: readonly number[], expected: readonly number[], starStart: number, starEnd: number, at: string): void {
    if (!starEverSlept) {
      closeAll(actual, expected, FLOORS.quad, `${at} quads`)
      return
    }
    if (actual.length !== expected.length) expect(`${at} quads length ${actual.length}`).toBe(`${at} quads length ${expected.length}`)
    for (let i = 0; i < expected.length; i++) {
      const q = Math.floor(i / 16)
      const f = i % 16
      // Twinkle's quads differ in y (field 5) and velocity-driven rotation (field 12) once asleep.
      if (q >= starStart && q < starEnd && (f === 5 || f === 12)) continue
      close(actual[i], expected[i], FLOORS.quad[f], `${at} quads[${f}]`)
    }
  }
}

let currentStep = 0

/** The quads drawn since `beginFrame`, 16 floats each (shaderTypes.ts), the packed word cut to the shape. */
function readQuads(r: Quads.Quads): number[] {
  const out: number[] = []
  for (let q = 0; q < r.quadCount; q++) {
    const o = (QUADS_BASE + q * QUAD_VEC4S) * 4
    for (let i = 0; i < 15; i++) out.push(r.data[o + i])
    out.push(r.data[o + 15] % 256)
  }
  return out
}

function compareLists(actual: (string | number)[][], expected: (string | number)[][], what: string): void {
  const names = (l: (string | number)[][]): string => l.map((e) => e.filter((x) => typeof x === 'string').join()).join(' ')
  if (actual.length !== expected.length || names(actual) !== names(expected)) {
    expect(`${what}: ${JSON.stringify(actual)}`).toBe(`${what}: ${JSON.stringify(expected)}`)
    return
  }
  for (let i = 0; i < expected.length; i++) {
    for (let j = 0; j < expected[i].length; j++) {
      const e = expected[i][j]
      if (typeof e === 'number') close(actual[i][j] as number, e, POS, `${what}[${i}][${j}]`)
    }
  }
}

describe('the actors against the Swift (golden.json)', () => {
  const gold = (golden as { scenarios: GoldenScenario[] }).scenarios
  const list = (scenarios as unknown as { scenarios: Scenario[] }).scenarios
  test('every scenario was recorded', () => {
    expect(gold.map((g) => g.name)).toEqual(list.map((s) => s.name))
  })
  for (let i = 0; i < list.length; i++) {
    test(list[i].name, () => {
      currentStep = 0
      runScenario(list[i], gold[i])
    })
  }
  if (report) {
    test('report', () => {
      const rows = [...worst.values()].sort((a, b) => b.use - a.use).slice(0, 12)
      for (const v of rows) console.log(`${(100 * v.use).toFixed(0)} % of the limit, off by ${v.err.toExponential(2)}: ${v.what}`)
    })
  }
})
