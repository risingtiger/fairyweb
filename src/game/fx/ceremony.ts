// Port of FairyWings/Game/FX/Ceremony.swift

// The wing ceremony (spec 10.9): the light show when she finds her wings.
//
// awaken (2.4 s: the wings glow and get excited, the camera frames both) → descend (the wings
// spiral down to her) → contact → lift (4.6 s: she floats up to −430 in a storm of fireworks,
// comets, lanterns, god rays and aurora) → settle (down to −24) → landing (released; done).
// Heights are measured from `floorY` (the meadow's grass, 0; Level 2's wings perch).
//
// The big soft things (violet tint, aurora, bloom, heart glow, god rays, the column of light, the
// burst rings and the flash) are drawn inside the renderer's half-resolution glow layer; particles
// and the comets' heads and tails stay full resolution.
//
// Per step: `update(c, dt, camX, camY, viewW, viewH)` (pass `cameraY(c)` to the camera while it is
// set). Draw `drawBehind` after the elf and before the featured wing charm and the fairy;
// `drawFront` after the effects. Both in the world camera view.

import { closed } from '../../engine/core/closedRange'
import * as Damped from '../../engine/core/damped'
import { f32, f32Add, f32Sub, fract, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import { spawnCount } from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Effects from './effects'
import * as SpectacleProtocols from './spectacleProtocols'

/** Where the ceremony is. */
export type Phase = 'idle' | 'awaken' | 'descend' | 'lift' | 'settle' | 'landing'

/** Tunables (spec 10.9). */
export const Tuning = {
  /** The wings wake up for this long, seconds. */
  awaken: 2.4,
  /** Excitement reaches 1 over this long while awakening, seconds. */
  exciteTime: 0.7,
  /** If the wings haven't touched her after this long descending they're collected anyway, s. */
  descendMax: 6,
  /** She floats to feet y −430 for 4.6 s, then settles to −24 and is released within 6 units. */
  liftY: -430,
  liftTime: 4.6,
  settleY: -24,
  settleWithin: 6,
  /** Landing gives up waiting for the ground after this long, seconds. */
  landingMax: 2,
  /** Glitter rain at full strength, per second (spec 110; 90 keeps the look). */
  rainPerSecond: 90,
  /** Glitter round the wings while awake and descending, per second. */
  wingGlitterPerSecond: 60,
  /** Wing spray from her back while lifted and settling, per second (spec 80; 64 keeps the look). */
  wingSprayPerSecond: 64,
  /** Lanterns per second at full boost. */
  lanternsPerSecond: 16,
  /** Fireworks after contact, seconds into the lift. */
  fireworkTimes: [0.35, 0.75, 1.05, 1.45, 1.8, 2.15, 2.5, 2.85, 3.2, 3.6] as readonly number[],
  /** The crown of fireworks and the second burst, seconds into the lift. */
  crownAt: 0.25,
  secondBurstAt: 1.5,
  /** Comet tails: samples and their spacing in time, seconds. */
  tailSamples: 16,
  tailStep: 0.02,
  /** Comets: how many loop at the start, how many whirl at contact; storage. */
  loopingComets: 10,
  whirlwindComets: 14,
  maxComets: 32,
  /** A comet sheds a glitter every this many seconds at its head (spec 0.03–0.07; trimmed). */
  cometGlitterEvery: closed(0.05, 0.1),
  /** Easing rates toward targets, 1/s; flash decay per second. */
  lightRate: 2,
  boostRate: 3,
  flashDecay: 1.4,
  /** Focus smoothing, seconds. */
  focusSmoothing: 0.08,
  /** Her chest is this far above her feet. */
  chest: 160,
  /** Star-orb escort: radius and spin while awakening/descending, and while lifted. */
  escortRadius: 240,
  escortSpin: 1.6,
  liftEscortRadius: 200,
  liftEscortSpin: 2.6,
  /** Her star orbs are flung outward at contact at this speed, units/s. */
  flingSpeed: 900,
  /** The violet tint colour (alpha × light). */
  tint: Color.rgba(70, 30, 150, 0.38),
  /** Below this light the behind layer isn't drawn. */
  visibleFrom: 0.004,
} as const

/** A comet looping (or whirling) round the focus (spec 10.9 "Comets"). Stored in `comets` and
 *  updated in place. */
export type Comet = {
  phase: number
  omega: number
  reach: number
  flat: number
  tilt: number
  size: number
  /** Whirlwind comets climb from below her feet to high over her head, narrowing. */
  whirl: boolean
  climb: number
  hue: number
  fade: number
  target: number
  glitterIn: number
}

/** Swift's `Comet()`: every field 0 / false, `target` 1. Load time. */
export function makeComet(): Comet {
  return {
    phase: 0, omega: 0, reach: 0, flat: 0, tilt: 0, size: 0, whirl: false, climb: 0, hue: 0, fade: 0, target: 1,
    glitterIn: 0,
  }
}

export type Ceremony = {
  /** The floor the show lifts her from and settles her back onto, world y: `Tuning.liftY` and
   *  `Tuning.settleY` (and the lanterns' rise) are measured from it. The meadow's is the grass
   *  (0); Level 2 sets it to the top of the wings perch, high up the tree. */
  floorY: number
  /** Where she floats while lifted and settling, world x (null: wherever she is, drifting to a
   *  stop — the meadow). Level 2 keeps her over the middle of the wings perch. */
  floorX: number | null

  // Collaborators.
  readonly effects: Effects.Effects
  readonly player: SpectacleProtocols.CeremonyPlayer
  readonly wings: SpectacleProtocols.CeremonyWings
  readonly orbs: SpectacleProtocols.CeremonyOrbs | null
  readonly reactor: SpectacleProtocols.Reactor | null
  readonly sound: SpectacleProtocols.SoundPlayer | null

  /** Where the ceremony is and for how long it's been there. Read only. */
  phase: Phase
  phaseTime: number
  /** Seconds since the ceremony started (keeps running while it fades out). Read only. */
  time: number
  /** 0...1 strengths: the light show, the glitter rain, the lift's boost, the white flash. Read only. */
  light: number
  rain: number
  boost: number
  flash: number
  /** The point the show centres on (the wings, then her chest). Updated in place; read only. */
  readonly focus: Vec2
  /** Comets alive (at most `Tuning.maxComets`; swap-removed). Read only. */
  readonly comets: Comet[]
  /** Lift fireworks fired so far. Read only. */
  fireworksFired: number
  /** The burst rings and glows: big and soft, so drawn in the behind glow layer (capacity 96,
   *  seed 778). */
  readonly big: ParticlePool.ParticlePool
  // Private state.
  charm: SpectacleProtocols.CeremonyCharm | null
  collected: (() => void) | null
  done: (() => void) | null
  readonly focusX: Damped.Damped
  readonly focusY: Damped.Damped
  readonly prevFocus: Vec2
  crownDone: boolean
  secondBurstDone: boolean
  lastDt: number
  readonly rng: Rng.Rng
  /** Comet records not in `comets`: all `Tuning.maxComets` are made in `create`, taken by
   *  `addComet` and given back when swap-removed (Swift's reserved `ContiguousArray` storage). */
  readonly spareComets: Comet[]
}

// The show's colours, made once.
const BURST_PINK = Color.rgba(236, 90, 220, 0.85)
const BURST_VIOLET = Color.rgba(150, 90, 250, 0.85)
const BURST_WHITE = Color.rgba(255, 240, 255, 0.9)
const BURST_GLOW = Color.rgba(255, 225, 250, 0.65)
const HEART = Color.rgb(255, 220, 250)
const COLUMN = Color.rgb(255, 230, 255)
const FLASH = Color.rgb(255, 236, 252)
/** Per-frame colours (read at once by the renderer or copied by the pool). */
const tint = Color.rgb(0, 0, 0)
const tail = Color.rgb(0, 0, 0)
const core = Color.rgb(0, 0, 0)
/** Her back socket, filled by the player each step of the lift. */
const back: Vec2 = { x: 0, y: 0 }
/** The two particles of a lantern (filled and emitted one after the other). */
const lanternHalo = ParticlePool.makeParticle(0, 0)
const lanternCore = ParticlePool.makeParticle(0, 0)
/** Where a comet is (the Swift's tuple `(x, y, depth, alpha)`), filled by `cometPoint`. */
type CometPoint = { x: number; y: number; depth: number; alpha: number }
const point: CometPoint = { x: 0, y: 0, depth: 0, alpha: 0 }

export function create(
  effects: Effects.Effects, player: SpectacleProtocols.CeremonyPlayer, wings: SpectacleProtocols.CeremonyWings,
  orbs: SpectacleProtocols.CeremonyOrbs | null = null, reactor: SpectacleProtocols.Reactor | null = null,
  sound: SpectacleProtocols.SoundPlayer | null = null,
): Ceremony {
  return {
    floorY: 0, floorX: null, effects, player, wings, orbs, reactor, sound,
    phase: 'idle', phaseTime: 0, time: 0, light: 0, rain: 0, boost: 0, flash: 0, focus: { x: 0, y: 0 },
    comets: [], fireworksFired: 0, big: ParticlePool.create(96, 778),
    charm: null, collected: null, done: null, focusX: Damped.create(0), focusY: Damped.create(0),
    prevFocus: { x: 0, y: 0 }, crownDone: false, secondBurstDone: false, lastDt: 1 / 120, rng: Rng.create(777),
    spareComets: makeSpareComets(),
  }
}

/** Storage for every comet, made up front (Swift's `comets.reserveCapacity(Tuning.maxComets)`), so
 *  adding one never allocates. */
function makeSpareComets(): Comet[] {
  const spare: Comet[] = []
  for (let i = 0; i < Tuning.maxComets; i++) spare.push(makeComet())
  return spare
}

// MARK: - Public state

/** The ceremony is running (awaken through landing). */
export function busy(c: Ceremony): boolean {
  return c.phase !== 'idle'
}

/** The wing charm being given, while the ceremony runs: draw it after `drawBehind` (above the
 *  violet tint), and every other charm before. */
export function featured(c: Ceremony): SpectacleProtocols.CeremonyCharm | null {
  return busy(c) ? c.charm : null
}

/** The camera's framing height during awaken and descend ((wingsY + feetY)/2 − 60), else null. */
export function cameraY(c: Ceremony): number | null {
  if (!(c.phase === 'awaken' || c.phase === 'descend') || !c.charm) return null
  return (c.charm.currentY() + c.player.y()) / 2 - 60
}

/** Anything to draw (running, or the light still fading). */
export function isVisible(c: Ceremony): boolean {
  return busy(c) || c.light > Tuning.visibleFrom || c.flash > f32(0.001) || c.comets.length > 0 || c.big.count > 0
}

// MARK: - Control

/** Starts the ceremony for `charm` (it has emerged from the burst thing and is rising to −520,
 *  locked). `collected` runs when the wings touch her (or at 6 s): equip them, update the HUD.
 *  `done` runs when she's back on the grass with her wings on. Event time. */
export function start(
  c: Ceremony, charm: SpectacleProtocols.CeremonyCharm, collected: (() => void) | null = null, done: () => void,
): void {
  c.charm = charm
  c.collected = collected
  c.done = done
  enter(c, 'awaken')
  c.time = 0
  c.fireworksFired = 0
  c.crownDone = false
  c.secondBurstDone = false
  Damped.reset(c.focusX, charm.x())
  Damped.reset(c.focusY, charm.currentY())
  c.focus.x = charm.x()
  c.focus.y = charm.currentY()
  c.prevFocus.x = c.focus.x
  c.prevFocus.y = c.focus.y
  burst(c, charm.x(), charm.currentY(), 0.55)
  for (let i = 0; i < Tuning.loopingComets; i++) addComet(c, i, false)
  c.reactor?.react('spin', 1.2, 'cheer', 1.6)
}

/** The wings touched her (the ceremony calls this itself when the charm reports `touchingPlayer`
 *  or after 6 s): fanfare, she floats up, the wings celebrate, a flash and a big burst, her star
 *  orbs fling out, the whirlwind comets join, Twinkle cheers. → lift. */
export function contact(c: Ceremony): void {
  if (!(c.phase === 'descend' || c.phase === 'awaken')) return
  c.sound?.play('wings', 1, 1)
  c.player.levitate(c.floorY + Tuning.liftY, c.floorX)
  c.wings.celebrate(true)
  c.wings.setFlash(1)
  c.flash = f32(1)
  const cx = c.player.x()
  const cy = c.player.y() - Tuning.chest
  burst(c, cx, cy, 1)
  c.orbs?.fling(cx, cy, Tuning.flingSpeed)
  for (let i = 0; i < Tuning.whirlwindComets; i++) addComet(c, i, true)
  if (c.reactor) SpectacleProtocols.react(c.reactor, 'cheer', 3)
  enter(c, 'lift')
}

function enter(c: Ceremony, p: Phase): void {
  c.phase = p
  c.phaseTime = 0
}

// MARK: - Step

/** One step. (camX, camY) is the camera centre, viewW × viewH the view, world units. */
export function update(c: Ceremony, dt: number, camX: number, camY: number, viewW: number, viewH: number): void {
  c.lastDt = dt
  c.prevFocus.x = c.focus.x
  c.prevFocus.y = c.focus.y
  if (!isVisible(c)) return
  // Timers count in 32 bits (docs/PORTING.md §5): the phases change on iOS's step.
  c.time = f32Add(c.time, dt)
  c.phaseTime = f32Add(c.phaseTime, dt)
  // The targets are the phase's as the step begins (a phase change takes effect next step).
  const begun = c.phase
  stepPhase(c, dt, camX, camY, viewW, viewH)
  easeStrengths(c, dt, lightTarget(begun), rainTarget(begun), begun === 'lift' ? 1 : 0)
  // Focus: the wings while they wake and descend, else her chest.
  const wingsFocused = c.phase === 'awaken' || c.phase === 'descend'
  followFocus(c, dt, wingsFocused)
  escortOrbs(c)
  spawn(c, dt, camX, camY, viewW, viewH, wingsFocused)
  updateComets(c, dt)
  ParticlePool.update(c.big, dt)
}

/** The light each phase eases toward. */
function lightTarget(p: Phase): number {
  if (p === 'idle') return 0
  return p === 'settle' || p === 'landing' ? 0.3 : 1
}

/** The glitter rain each phase eases toward. */
function rainTarget(p: Phase): number {
  if (p === 'awaken') return 0.55
  if (p === 'descend') return 0.7
  if (p === 'lift') return 1
  return 0
}

/** The phase's own work for this step, and its hand-over to the next. */
function stepPhase(c: Ceremony, dt: number, camX: number, camY: number, viewW: number, viewH: number): void {
  switch (c.phase) {
    case 'idle':
      return
    case 'awaken':
      stepAwaken(c, dt)
      return
    case 'descend':
      stepDescend(c)
      return
    case 'lift':
      stepLift(c, camX, camY, viewW, viewH)
      return
    case 'settle':
      stepSettle(c)
      return
    case 'landing':
      stepLanding(c)
      return
  }
}

function stepAwaken(c: Ceremony, dt: number): void {
  const charm = c.charm
  if (charm) charm.setExcitement(Math.min(1, charm.excitement() + dt / Tuning.exciteTime))
  if (c.phaseTime < f32(Tuning.awaken)) return
  if (charm) charm.summon(c.player)
  enter(c, 'descend')
}

function stepDescend(c: Ceremony): void {
  const charm = c.charm
  if (!charm || !(charm.touchingPlayer() || c.phaseTime >= f32(Tuning.descendMax))) return
  c.collected?.()
  contact(c)
}

function stepLift(c: Ceremony, camX: number, camY: number, viewW: number, viewH: number): void {
  const rng = c.rng
  while (c.fireworksFired < Tuning.fireworkTimes.length && c.phaseTime >= f32(Tuning.fireworkTimes[c.fireworksFired])) {
    c.fireworksFired += 1
    Effects.firework(c.effects, camX + Rng.spread(rng, 0.42) * viewW, camY + Rng.range(rng, -0.42, 0.02) * viewH)
  }
  if (!c.crownDone && c.phaseTime >= f32(Tuning.crownAt)) {
    c.crownDone = true
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2
      Effects.firework(c.effects, c.player.x() + Math.cos(a) * 430, c.player.y() - 260 + Math.sin(a) * 300, 0.7)
    }
  }
  if (!c.secondBurstDone && c.phaseTime >= f32(Tuning.secondBurstAt)) {
    c.secondBurstDone = true
    burst(c, c.player.x(), c.player.y() - Tuning.chest, 0.5)
  }
  if (c.phaseTime < f32(Tuning.liftTime)) return
  c.player.levitate(c.floorY + Tuning.settleY, c.floorX)
  for (let i = 0; i < c.comets.length; i++) c.comets[i].target = 0
  enter(c, 'settle')
}

function stepSettle(c: Ceremony): void {
  if (!(Math.abs(c.player.y() - (c.floorY + Tuning.settleY)) <= Tuning.settleWithin)) return
  c.player.release()
  enter(c, 'landing')
}

function stepLanding(c: Ceremony): void {
  if (!(c.player.grounded() || c.phaseTime >= f32(Tuning.landingMax))) return
  c.wings.celebrate(false)
  c.orbs?.clearEscort()
  enter(c, 'idle')
  const finished = c.done
  c.done = null
  c.collected = null
  c.charm = null
  finished?.()
}

/** Light, rain and boost ease toward their targets; the flash decays. */
function easeStrengths(c: Ceremony, dt: number, light: number, rain: number, boost: number): void {
  c.light += (light - c.light) * Math.min(1, Tuning.lightRate * dt)
  c.rain += (rain - c.rain) * Math.min(1, Tuning.lightRate * dt)
  c.boost += (boost - c.boost) * Math.min(1, Tuning.boostRate * dt)
  if (c.phase === 'idle' && c.light < Tuning.visibleFrom) c.light = 0
  // The flash fades at a constant rate and hides below 0.001: a timer.
  c.flash = Math.max(0, f32Sub(c.flash, f32(Tuning.flashDecay) * f32(dt)))
}

function followFocus(c: Ceremony, dt: number, wingsFocused: boolean): void {
  const charm = c.charm
  if (wingsFocused && charm) {
    Damped.follow(c.focusX, charm.x(), Tuning.focusSmoothing, dt)
    Damped.follow(c.focusY, charm.currentY(), Tuning.focusSmoothing, dt)
  } else {
    Damped.follow(c.focusX, c.player.x(), Tuning.focusSmoothing, dt)
    Damped.follow(c.focusY, c.player.y() - Tuning.chest, Tuning.focusSmoothing, dt)
  }
  c.focus.x = c.focusX.value
  c.focus.y = c.focusY.value
}

/** The star orbs escort the focus. */
function escortOrbs(c: Ceremony): void {
  const orbs = c.orbs
  if (!orbs || c.phase === 'idle') return
  if (c.phase === 'awaken' || c.phase === 'descend') {
    orbs.escort(c.focus.x, c.focus.y, Tuning.escortRadius, Tuning.escortSpin)
    return
  }
  orbs.escort(c.focus.x, c.focus.y, Tuning.liftEscortRadius, Tuning.liftEscortSpin)
}

function spawn(
  c: Ceremony, dt: number, camX: number, camY: number, viewW: number, viewH: number, wingsFocused: boolean,
): void {
  const p = c.effects.particles
  const rng = c.rng
  const rain = spawnCount(c.rain * Tuning.rainPerSecond * dt, rng)
  for (let i = 0; i < rain; i++) {
    ParticlePool.spray(p, camX + Rng.spread(rng, 0.55) * viewW, camY + Rng.range(rng, -0.6, 0.25) * viewH,
      Effects.Recipe.ceremonyRain)
  }
  const charm = c.charm
  if (wingsFocused && charm) {
    const glitter = spawnCount(Tuning.wingGlitterPerSecond * dt, rng)
    for (let i = 0; i < glitter; i++) {
      ParticlePool.spray(p, charm.x() + Rng.spread(rng, 170), charm.currentY() + Rng.spread(rng, 100),
        Effects.Recipe.ceremonyGlitter, 1, 1, Effects.Palette.violets)
    }
  }
  if (c.phase === 'lift' || c.phase === 'settle') {
    c.player.backSocket(back)
    const f = c.player.facing()
    const sprays = spawnCount(Tuning.wingSprayPerSecond * dt, rng)
    for (let i = 0; i < sprays; i++) {
      ParticlePool.spray(p, back.x - f * 110, back.y - 20, Effects.Recipe.wingSpray, 1, f)
    }
  }
  const lanterns = spawnCount(c.boost * Tuning.lanternsPerSecond * dt, rng)
  for (let i = 0; i < lanterns; i++) lantern(c, camX + Rng.spread(rng, 0.55) * viewW, c.floorY + Rng.range(rng, -60, 10))
}

/** Two particles moving together: a soft coloured halo and a hot core, rising slowly. */
function lantern(c: Ceremony, x: number, y: number): void {
  const rng = c.rng
  const hue = Rng.next(rng)
  const size = Rng.range(rng, 70, 110)
  const halo = ParticlePool.resetParticle(lanternHalo, x, y)
  halo.vx = Rng.spread(rng, 25)
  halo.vy = -Rng.range(rng, 70, 150)
  halo.life = Rng.range(rng, 3, 4.5)
  halo.fadeIn = 0.5
  halo.fadeOut = 0.4
  halo.size0 = size
  halo.size1 = size
  halo.shape = Shape.glow
  halo.param = 0.2
  halo.color = Color.hslInto(tint, hue, 0.9, 0.62, 0.6)
  halo.blend = Blend.alpha
  // `var core = halo` in the Swift: the same particle with a smaller, hotter look.
  const glowCore = ParticlePool.resetParticle(lanternCore, x, y)
  glowCore.vx = halo.vx
  glowCore.vy = halo.vy
  glowCore.life = halo.life
  glowCore.fadeIn = halo.fadeIn
  glowCore.fadeOut = halo.fadeOut
  glowCore.size0 = 0.36 * size
  glowCore.size1 = glowCore.size0
  glowCore.shape = Shape.orb
  glowCore.param = 0
  glowCore.color = Color.hslInto(core, hue, 1, 0.9)
  glowCore.blend = Blend.additive
  ParticlePool.emit(c.effects.particles, halo)
  ParticlePool.emit(c.effects.particles, glowCore)
}

/** A ceremony burst at (x, y): three huge rings, a glow (glow layer), streaks and sparks. */
export function burst(c: Ceremony, x: number, y: number, power: number): void {
  const life = 0.6 + 0.4 * power
  ParticlePool.ring(c.big, x, y, 60, 1700 * power, life, BURST_PINK, 0.05)
  ParticlePool.ring(c.big, x, y, 60, 1200 * power, 0.8 * life, BURST_VIOLET, 0.05)
  ParticlePool.ring(c.big, x, y, 60, 800 * power, 0.6 * life, BURST_WHITE, 0.05, Blend.additive)
  ParticlePool.glow(c.big, x, y, 700 * power, 160, 0.5, BURST_GLOW, 0.8)
  ParticlePool.spray(c.effects.particles, x, y, Effects.Recipe.ceremonyStreaks, power)
  ParticlePool.spray(c.effects.particles, x, y, Effects.Recipe.ceremonySparks, power)
}

// MARK: - Comets

function addComet(c: Ceremony, i: number, whirl: boolean): void {
  if (!(c.comets.length < Tuning.maxComets)) return
  const rng = c.rng
  // Never empty: `comets` holds at most `maxComets` and every other record is here.
  const comet = c.spareComets.pop() ?? makeComet()
  comet.phase = Rng.range(rng, 0, TAU)
  comet.whirl = whirl
  if (whirl) {
    comet.omega = Rng.range(rng, 4, 5.5)
    comet.reach = Rng.range(rng, 170, 260)
    comet.flat = Rng.range(rng, 0.22, 0.32)
    comet.tilt = Rng.spread(rng, 0.12)
    comet.size = Rng.range(rng, 44, 64)
    comet.climb = Rng.range(rng, 260, 360)
    comet.hue = fract(0.75 + 0.13 * i + 0.05)
  } else {
    const alt = i % 2 === 0 ? 1 : -1
    comet.omega = Rng.range(rng, 2.2, 3.4) * alt
    comet.reach = Rng.range(rng, 150, 280)
    comet.flat = Rng.range(rng, 0.25, 0.55)
    comet.tilt = alt * Rng.range(rng, 0.25, 0.9)
    comet.size = Rng.range(rng, 52, 76)
    // A fresh `Comet()` in the Swift: a looping comet doesn't climb.
    comet.climb = 0
    comet.hue = fract(0.75 + 0.13 * i)
  }
  comet.fade = 0
  comet.target = 1
  comet.glitterIn = Rng.range(rng, Tuning.cometGlitterEvery.lowerBound, Tuning.cometGlitterEvery.upperBound)
  c.comets.push(comet)
}

/** Where comet `comet` is at time t round (fx, fy): position, depth (sin a: ≥ 0 near side) and
 *  alpha, into the module's `point`. */
function cometPoint(comet: Comet, t: number, fx: number, fy: number): CometPoint {
  const a = comet.phase + t * comet.omega
  let reach = comet.reach
  let rise = 0
  let alpha = 1
  if (comet.whirl) {
    const u = fract((t * comet.climb) / 720 + comet.phase / TAU)
    reach *= 1 - 0.6 * u
    rise = 200 - 720 * u
    alpha = Math.sin(Math.PI * u)
  }
  const lx = Math.cos(a) * reach
  const ly = Math.sin(a) * reach * comet.flat
  const ct = Math.cos(comet.tilt)
  const st = Math.sin(comet.tilt)
  point.x = fx + lx * ct - ly * st
  point.y = fy + lx * st + ly * ct + rise
  point.depth = Math.sin(a)
  point.alpha = alpha
  return point
}

function updateComets(c: Ceremony, dt: number): void {
  const comets = c.comets
  let i = 0
  while (i < comets.length) {
    const comet = comets[i]
    // A constant-rate ramp compared with 0 and 0.3: a timer (32 bits, as on iOS).
    comet.fade = comet.target > comet.fade ? Math.min(comet.target, f32Add(comet.fade, 3 * f32(dt)))
      : Math.max(comet.target, f32Sub(comet.fade, 2 * f32(dt)))
    if (comet.target === 0 && comet.fade <= 0) {
      removeComet(c, i)
      continue
    }
    comet.glitterIn -= dt
    if (comet.glitterIn <= 0) shedGlitter(c, comet)
    i += 1
  }
}

/** Swift's `swapAt(i, count − 1)` + `removeLast()`; the record is kept for the next comet. */
function removeComet(c: Ceremony, i: number): void {
  const comets = c.comets
  const last = comets.length - 1
  const gone = comets[i]
  comets[i] = comets[last]
  comets[last] = gone
  comets.pop()
  c.spareComets.push(gone)
}

/** A comet's head sheds a glitter in its current hue (when it shows). */
function shedGlitter(c: Ceremony, comet: Comet): void {
  comet.glitterIn = Rng.range(c.rng, Tuning.cometGlitterEvery.lowerBound, Tuning.cometGlitterEvery.upperBound)
  const p = cometPoint(comet, c.time, c.focus.x, c.focus.y)
  if (!(f32(p.alpha * comet.fade) > f32(0.3))) return
  const hue = fract(comet.hue + 0.05 * c.time)
  const singles = Effects.Palette.rainbowSingles
  const k = Math.min(singles.length - 1, Math.trunc(hue * singles.length))
  ParticlePool.spray(c.effects.particles, p.x, p.y, Effects.Recipe.ceremonyGlitter, 1, 1, singles[k])
}

function drawComets(c: Ceremony, r: Quads.Quads, near: boolean, t: number, fx: number, fy: number): void {
  for (let n = 0; n < c.comets.length; n++) {
    const comet = c.comets[n]
    if (comet.fade > f32(0.001)) drawComet(r, comet, near, t, fx, fy)
  }
}

/** One comet's half (near or far): its tail samples, oldest first, and its head. */
function drawComet(r: Quads.Quads, comet: Comet, near: boolean, t: number, fx: number, fy: number): void {
  Color.hslInto(tail, comet.hue + 0.05 * t, 0.95, 0.62)
  Color.hslInto(core, comet.hue, 1, 0.9)
  for (let i = Tuning.tailSamples - 1; i >= 0; i--) {
    const p = cometPoint(comet, t - Tuning.tailStep * i, fx, fy)
    if ((p.depth >= 0) !== near) continue
    const f = 1 - i / Tuning.tailSamples
    const a = p.alpha * comet.fade * f
    if (!(a > 0.004)) continue
    const nearness = 0.8 + 0.25 * p.depth
    const gs = comet.size * nearness * (0.35 + 0.65 * f)
    Quads.shape(r, Shape.glow, p.x, p.y, gs, gs, tail, 0.55 * a, Blend.alpha, 0.25)
    if (i < 4) {
      const os = 0.42 * comet.size * nearness * (1 - 0.18 * i)
      Quads.shape(r, Shape.orb, p.x, p.y, os, os, core, a, Blend.additive)
    }
    if (i === 0) {
      const ss = 1.3 * comet.size * nearness
      Quads.shape(r, Shape.sparkle, p.x, p.y, ss, ss, Color.WHITE, 0.7 * a, Blend.additive, 0, 2 * t)
    }
  }
}

// MARK: - Drawing

/** The behind layer (world camera view): through the glow layer the violet tint, the aurora, the
 *  great bloom, the heart glow, the god rays, the column of light and the burst rings; then the
 *  far halves of the comets at full resolution. */
export function drawBehind(c: Ceremony, r: Quads.Quads, view: Camera.CameraView, alpha = 1): void {
  if (!isVisible(c)) return
  const t = c.time - (1 - alpha) * c.lastDt
  const fx = c.prevFocus.x + (c.focus.x - c.prevFocus.x) * alpha
  const fy = c.prevFocus.y + (c.focus.y - c.prevFocus.y) * alpha
  const showLight = c.light > Tuning.visibleFrom
  if (showLight || c.big.count > 0) {
    Quads.beginGlowLayer(r)
    if (showLight) drawLight(c, r, view, t, fx, fy)
    ParticlePool.draw(c.big, r)
    Quads.endGlowLayer(r)
  }
  drawComets(c, r, false, t, fx, fy)
}

/** The light show inside the behind glow layer: tint, aurora, bloom, heart glow, god rays and
 *  the column of light. */
function drawLight(c: Ceremony, r: Quads.Quads, view: Camera.CameraView, t: number, fx: number, fy: number): void {
  const l = c.light
  const boost = c.boost
  Quads.shape(r, Shape.disc, view.x, view.y, 2.2 * view.width, 2.2 * view.height, Tuning.tint, l, Blend.alpha, 1)
  drawAurora(r, view, t, l)
  const bloom = 2600 * (1 + 0.25 * boost)
  Color.hslInto(tint, 0.86 + 0.05 * Math.sin(0.7 * t), 0.9, 0.7, 0.32 * l)
  Quads.shape(r, Shape.glow, fx, fy, bloom, bloom, tint, 1, Blend.additive, 0.2)
  const heart = 900 * (1 + 0.3 * boost)
  Quads.shape(r, Shape.glow, fx, fy, heart, heart, HEART, 0.4 * l, Blend.additive, 0.6)
  drawGodRays(r, fx, fy, t, l * (0.75 + 0.5 * boost), 1 + 0.35 * boost)
  if (boost > Tuning.visibleFrom) {
    Quads.shape(r, Shape.glow, fx, fy - 700, 320, 2000, COLUMN, 0.35 * boost, Blend.additive, 0.3)
  }
}

/** The front layer (world camera view, after the effects): the near halves of the comets, then
 *  the white flash through the glow layer. */
export function drawFront(c: Ceremony, r: Quads.Quads, view: Camera.CameraView, alpha = 1): void {
  if (!isVisible(c)) return
  const t = c.time - (1 - alpha) * c.lastDt
  const fx = c.prevFocus.x + (c.focus.x - c.prevFocus.x) * alpha
  const fy = c.prevFocus.y + (c.focus.y - c.prevFocus.y) * alpha
  drawComets(c, r, true, t, fx, fy)
  if (!(c.flash > f32(0.001))) return
  Quads.beginGlowLayer(r)
  Quads.shape(r, Shape.disc, view.x, view.y, 2.2 * view.width, 2.2 * view.height, FLASH, 0.38 * c.flash * c.flash,
    Blend.additive, 1)
  Quads.endGlowLayer(r)
}

/** 16 slowly turning, flickering beams from the focus. */
function drawGodRays(r: Quads.Quads, fx: number, fy: number, t: number, strength: number, scale: number): void {
  for (let i = 0; i < 16; i++) {
    const dir = i % 2 === 0 ? 1 : -1
    const a = (i / 16) * TAU + 0.13 * t * dir + 0.06 * Math.sin(0.4 * t + 1.3 * i)
    const flicker = 0.55 + 0.45 * Math.sin(1.6 * t + 2.1 * i)
    const length = (1400 + 800 * fract(0.618 * i)) * scale
    const width = (150 + 140 * fract(0.37 * i + 0.2)) * scale
    Color.hslInto(tint, 0.82 + 0.1 * Math.sin(1.7 * i + 0.3 * t), 0.7, 0.85, 0.28 * strength * flicker)
    Quads.shape(r, Shape.beam, fx + (Math.cos(a) * length) / 2, fy + (Math.sin(a) * length) / 2, length, width, tint, 1,
      Blend.additive, 0.5, a)
  }
}

/** Three bands of nine soft blobs waving across the top of the view. */
function drawAurora(r: Quads.Quads, view: Camera.CameraView, t: number, strength: number): void {
  for (let b = 0; b < 3; b++) {
    const base = view.y - view.height * (0.38 - 0.09 * b)
    const hue = 0.78 + 0.09 * b + 0.05 * Math.sin(0.2 * t + b)
    for (let i = 0; i < 9; i++) {
      const u = i / 8 - 0.5
      const wave = 5 * u + 0.6 * t + 1.7 * b
      const x = view.x + 1.2 * u * view.width + 80 * Math.sin(0.15 * t + b)
      const y = base + 60 * Math.sin(wave)
      const h = 150 + 60 * Math.sin(0.8 * t + i + b)
      Color.hslInto(tint, hue + 0.1 * u, 0.9, 0.65, 0.18 * strength * (0.7 + 0.3 * Math.sin(1.1 * t + 0.9 * i + b)))
      Quads.shape(r, Shape.glow, x, y, 0.26 * view.width, h, tint, 1, Blend.additive, 0, 0.25 * Math.cos(wave))
    }
  }
}
