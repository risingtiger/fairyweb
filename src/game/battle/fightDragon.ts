// Port of FairyWings/Game/Battle/FightDragon.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { approach, clamp, f32, f32Add, f32Sub, fract, lerp, sat, smooth, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Glide from '../clouds/glide'

/**
 * A dragon to fight (docs/level4/DESIGN.md §3): the castle's red dragon drawn from its fight
 * frames (`dragon-fight`), each new one turned round the colour wheel on the GPU (`hue`). It
 * hovers on the right; to attack it breathes in (its throat glowing brighter, a warning line
 * showing where the fire will go), then blows fire (`fire`, a separate sprite from its mouth)
 * along that line, then breathes out. Hit, it recoils (its hurt frames, flashing); knocked out
 * it tumbles down out of the sky. Between fights it flies past in the distance (its charge
 * frames, the fast flying), nearer each time. The art faces left; facing right mirrors it.
 */
export type FightDragon = {
  /** What it's doing. Read only. */
  act: Act
  actTime: number
  /** Its middle (the frame's pivot), world units; how big (1: full size). Read only. */
  x: number
  y: number
  size: number
  /** −1 faces left (the art's way). */
  facing: number
  /** Turned this far round the colour wheel (0: red as painted). */
  hue: number
  /** Multiplied over its colours (the final dragon's darkness until it's painted). Assign a constant `Color`. */
  tint: Color.Color
  /** It's talking (its talk frames, if it has them, while it hovers). */
  talking: boolean
  /** It has just had the worst of it: it holds its `beaten` frame while it hovers. */
  beaten: boolean
  /** 0 … 1: how far it has faded away (knocked out, falling away). Read only. */
  fade: number
  /** The line its fire goes along: its angle (0: straight ahead) and how far it's out (0 … 1). Read only. */
  aim: number
  fireOut: number
  /** Wingbeats so far (a downstroke whooshes). Read only. */
  strokes: number
  // Private state.
  sheet: SpriteSheet.SpriteSheet | null
  readonly fireSheet: SpriteSheet.SpriteSheet | null
  fHover: number[]
  fCharge: number[]
  fIn: number[]
  fBlow: number[]
  fOut: number[]
  fHurt: number[]
  /** Its mouth moving as it talks (empty without them: it just hovers). */
  fTalk: number[]
  /** The one frame it holds when it's `beaten`. */
  fBeaten: number
  /** Kicked out of the sky, head over heels (the final dragon's; empty: its beaten frame, spun). */
  fTumble: number[]
  /** Its knock-out frames (null until delivered: the hurt frames tumble instead). */
  fDefeat: number[] | null
  readonly fFire: readonly number[]
  mouthSocket: number | null
  chestSocket: number | null
  readonly fireTip: number
  prevX: number
  prevY: number
  prevSize: number
  prevSpin: number
  /** Its flight: where it's gliding (its middle), and its size along the way. */
  glide: Glide.Glide | null
  sizeFrom: number
  sizeTo: number
  /** Where it hovers (bobbing about it). */
  readonly home: Vec2
  time: number
  flash: number
  spin: number
  vy: number
  /** How long to blow for, seconds. */
  blowFor: number
  flapPhase: number
  /** Where it reels about (knocked out). */
  readonly reelFrom: Vec2
  falling: boolean
  readonly ejectFrom: Vec2
  readonly ejectTo: Vec2
  ejectFor: number
  ejectSize: number
}

/** Tunables. */
export const Tuning = {
  /** Its whole frame is this wide at full size, world units (like the castle's dragon). */
  width: 1300,
  /** Hovering it bobs this far at this rate (rad/s). */
  bob: 30,
  bobRate: 1.6,
  /** Frames a second: hover, charge, breathing in, blowing, breathing out, hurt, talking. */
  hoverFps: 8,
  chargeFps: 10,
  inFps: 5,
  blowFps: 8,
  outFps: 5,
  hurtFps: 5,
  talkFps: 6,
  /** Breathing out lasts this long, seconds; a hit's recoil this long, and it's knocked back this far. */
  exhaleFor: 0.5,
  hurtFor: 0.85,
  knock: 90,
  /** The fire is this many times its full width long (the brief: 2.5 × its visible width,
   *  which is a little narrower than the frame), takes this long to shoot out and to die away. */
  fireLength: 2.05,
  fireGrow: 0.18,
  fireFade: 0.2,
  /** Half the fire's thickness at its root and at its tip, world units at full size (what
   *  it hits: the flame's body, not its wispy edges). */
  fireRootHalf: 70,
  fireTipHalf: 240,
  /** The fire turns toward its target at most this far either way, radians. */
  maxAim: 0.42,
  /** Knocked out it first reels about the sky, dazed: it holds each of its first three
   *  knock-out frames this long (seconds), shaking this hard and lurching about this far
   *  (world units at full size). Then, curled up (the last frame), it falls for this long,
   *  this fast (units/s², at full size), turning. */
  reelHolds: [1.3, 1.6, 1.6] as readonly number[],
  reelFor: 4.5,
  shake: 42,
  lurch: { x: 260, y: 140 } as Readonly<Vec2>,
  fallFor: 2.6,
  fallGravity: 900,
  tumble: 1.9,
  /** The sockets when the sheet has none: the mouth and chest, sheet pixels from its middle. */
  mouthFallback: { x: -370, y: -112 } as Readonly<Vec2>,
  chestFallback: { x: -30, y: 10 } as Readonly<Vec2>,
} as const

export type Act = 'hidden' | 'hover' | 'fly' | 'windup' | 'blow' | 'exhale' | 'hurt' | 'defeat' | 'ejected'

/** The fire's blast loop: fire-2, 3, 4, 3 (indexes into its five frames). */
const blast: readonly number[] = [1, 2, 3, 2]

/** `k × dt` as Swift's `Float` multiplies them (a timer's step). */
function f32Times(k: number, dt: number): number {
  return f32(f32(k) * f32(dt))
}

/** `n` as a frame count from a 32-bit clock: Swift's `Int(t * fps)`. */
function frameAt(t: number, fps: number): number {
  return Math.trunc(f32(t * fps))
}

export function create(sheet: SpriteSheet.SpriteSheet | null, fire: SpriteSheet.SpriteSheet | null): FightDragon {
  const d: FightDragon = {
    act: 'hidden', actTime: 0, x: 0, y: 0, size: 1, facing: -1, hue: 0, tint: Color.WHITE, talking: false, beaten: false,
    fade: 0, aim: 0, fireOut: 0, strokes: 0,
    sheet: null, fireSheet: fire, fHover: [0], fCharge: [0], fIn: [0], fBlow: [0], fOut: [0], fHurt: [0], fTalk: [],
    fBeaten: 0, fTumble: [], fDefeat: null, fFire: frames(fire, 'fire', 5), mouthSocket: null, chestSocket: null,
    fireTip: fireTipOf(fire),
    prevX: 0, prevY: 0, prevSize: 1, prevSpin: 0, glide: null, sizeFrom: 1, sizeTo: 1, home: { x: 0, y: 0 }, time: 0,
    flash: 0, spin: 0, vy: 0, blowFor: f32(1.5), flapPhase: 0, reelFrom: { x: 0, y: 0 }, falling: false,
    ejectFrom: { x: 0, y: 0 }, ejectTo: { x: 0, y: 0 }, ejectFor: 1, ejectSize: 1,
  }
  useArt(d, sheet)
  return d
}

/** How far the flame's tip is from its root (fire-2's `tip`), sheet pixels; 1426 without it. */
function fireTipOf(fire: SpriteSheet.SpriteSheet | null): number {
  if (fire === null) return 1426
  const f2 = SpriteSheet.frame(fire, 'fire-2')
  const id = SpriteSheet.socketID(fire, 'tip')
  const tip: Vec2 = { x: 0, y: 0 }
  if (f2 === null || id === null || !SpriteSheet.socket(fire, id, f2, tip)) return 1426
  return Math.abs(tip.x)
}

/** Frames `<prefix>-1` … `<prefix>-n` that are there (Swift's `compactMap`). Load time. */
function frames(sheet: SpriteSheet.SpriteSheet | null, prefix: string, n: number): number[] {
  const out: number[] = []
  if (sheet === null) return out
  for (let i = 1; i <= n; i++) {
    const f = SpriteSheet.frame(sheet, `${prefix}-${i}`)
    if (f !== null) out.push(f)
  }
  return out
}

/** Draws it from `sheet` from now on (the final dragon has its own, in the same form). Event time. */
export function useArt(d: FightDragon, sheet: SpriteSheet.SpriteSheet | null): void {
  d.sheet = sheet
  const hover = frames(sheet, 'hover', 4)
  d.fHover = hover.length === 0 ? [0] : hover
  const charge = frames(sheet, 'charge', 4)
  d.fCharge = charge.length === 0 ? d.fHover : charge
  const breath = frames(sheet, 'breath', 8)
  if (breath.length === 8) {
    d.fIn = breath.slice(0, 4)
    d.fBlow = breath.slice(4, 6)
    d.fOut = breath.slice(6, 8)
  } else {
    d.fIn = d.fHover
    d.fBlow = d.fHover
    d.fOut = d.fHover
  }
  const hurt = frames(sheet, 'hurt', 4)
  d.fHurt = hurt.length === 0 ? d.fHover : hurt
  const defeat = frames(sheet, 'defeat', 4)
  d.fDefeat = defeat.length === 4 ? defeat : null
  d.fTalk = frames(sheet, 'talk', 2)
  d.fBeaten = (sheet !== null ? SpriteSheet.frame(sheet, 'beaten') : null) ?? d.fHurt[d.fHurt.length - 1]
  d.fTumble = frames(sheet, 'tumble', 4)
  d.mouthSocket = sheet !== null ? SpriteSheet.socketID(sheet, 'mouth') : null
  d.chestSocket = sheet !== null ? SpriteSheet.socketID(sheet, 'chest') : null
}

/** It's showing its beaten frame now (a hit's recoil plays out first). */
export function showsBeaten(d: FightDragon): boolean {
  return d.beaten && d.act === 'hover'
}

// MARK: Moves

export function visible(d: FightDragon): boolean {
  return d.act !== 'hidden'
}

/** Breathing in, blowing or breathing out. */
export function busy(d: FightDragon): boolean {
  return d.act === 'windup' || d.act === 'blow' || d.act === 'exhale'
}

/** Knocked out and gone (fallen away out of sight). */
export function gone(d: FightDragon): boolean {
  return d.act === 'defeat' && d.actTime >= f32(f32(Tuning.reelFor) + f32(Tuning.fallFor))
}

/** Knocked out and still reeling about the sky (not falling yet). */
export function reeling(d: FightDragon): boolean {
  return d.act === 'defeat' && d.actTime < f32(Tuning.reelFor)
}

/** Which knock-out frame it's reeling in (0 …; one past the last once it falls). */
export function reelStep(d: FightDragon): number {
  return reelStepAt(d.actTime)
}

/** The knock-out frame at `time` into it (a 32-bit clock, counted down hold by hold). */
function reelStepAt(time: number): number {
  let t = time
  const holds = Tuning.reelHolds
  for (let i = 0; i < holds.length; i++) {
    if (t < f32(holds[i])) return i
    t = f32Sub(t, holds[i])
  }
  return holds.length
}

/** Its flight is over. */
export function landed(d: FightDragon): boolean {
  return d.glide === null
}

function enter(d: FightDragon, a: Act): void {
  d.act = a
  d.actTime = 0
}

/** Hovers at `at`, `size` big, at once (the fight opening from white). */
export function put(d: FightDragon, atX: number, atY: number, size: number, facing = -1): void {
  d.x = atX
  d.y = atY
  d.size = size
  d.prevX = d.x
  d.prevY = d.y
  d.prevSize = size
  d.home.x = atX
  d.home.y = atY
  d.facing = facing
  d.glide = null
  d.fade = 0
  d.spin = 0
  d.prevSpin = 0
  enter(d, 'hover')
}

/** Flies from `from` to `to` in `time` seconds, growing (or shrinking) from `fromSize` to
 *  `toSize`, wings swept back (its fast flight), facing the way it goes; then hovers there. */
export function fly(
  d: FightDragon, fromX: number, fromY: number, toX: number, toY: number, fromSize: number, toSize: number, time: number,
  arc = 0,
): void {
  put(d, fromX, fromY, fromSize, toX > fromX ? 1 : -1)
  d.glide = Glide.create(fromX, fromY, toX, toY, time, arc)
  d.sizeFrom = fromSize
  d.sizeTo = toSize
  enter(d, 'fly')
}

/** Glides on to hover at `to` (a nudge during the fight: lining up with its target). */
export function drift(d: FightDragon, toX: number, toY: number, time: number): void {
  d.glide = Glide.create(d.home.x, d.home.y, toX, toY, time)
  d.sizeFrom = d.size
  d.sizeTo = d.size
}

/** Breathes in, its fire going to come out toward `target` (clamped to `Tuning.maxAim`). */
export function windUp(d: FightDragon, targetX: number, targetY: number): void {
  aimAt(d, targetX, targetY)
  enter(d, 'windup')
}

const m: Vec2 = { x: 0, y: 0 }

/** Turns the fire's line toward `target` (while breathing in, it follows its target a little). Frame path. */
export function aimAt(d: FightDragon, targetX: number, targetY: number): void {
  mouth(d, m)
  const dx = (targetX - m.x) * d.facing
  const dy = targetY - m.y
  d.aim = clamp(Math.atan2(dy, Math.max(dx, 1)), -Tuning.maxAim, Tuning.maxAim)
}

/** Blows its fire for `time` seconds. (Swift `blow(for:)`.) */
export function blow(d: FightDragon, time: number): void {
  d.blowFor = f32(time)
  enter(d, 'blow')
}

/** Hit: recoils, flashing, then hovers again. */
export function hurt(d: FightDragon): void {
  d.flash = 1
  d.x += Tuning.knock * d.size * -d.facing
  enter(d, 'hurt')
}

/** A flash of light over it, nothing more. */
export function flashNow(d: FightDragon): void {
  d.flash = 1
}

/** Knocked out: it reels about the sky, dazed, then falls away out of it. */
export function defeat(d: FightDragon): void {
  d.flash = 1
  d.vy = 0
  d.glide = null
  d.reelFrom.x = d.x
  d.reelFrom.y = d.y
  d.falling = false
  enter(d, 'defeat')
}

/** Kicked out of the sky (the end of the final dragon): it shoots off to `to`, spinning head over
 *  heels and shrinking to a speck in the far distance over `time` seconds, then it's gone. */
export function eject(d: FightDragon, toX: number, toY: number, time: number): void {
  d.flash = 1
  d.beaten = false
  d.talking = false
  d.ejectFrom.x = d.x
  d.ejectFrom.y = d.y
  d.ejectTo.x = toX
  d.ejectTo.y = toY
  d.ejectFor = f32(time)
  d.ejectSize = d.size
  enter(d, 'ejected')
}

/** How far along its flight out of the sky, 0 … 1 (1 once it's gone). */
export function ejectProgress(d: FightDragon): number {
  return d.act === 'ejected' ? sat(f32(d.actTime / d.ejectFor)) : 0
}

/** Gone from the sky. */
export function hide(d: FightDragon): void {
  d.glide = null
  enter(d, 'hidden')
}

// MARK: Step

export function update(d: FightDragon, dt: number): void {
  if (!visible(d)) return
  d.time = f32Add(d.time, dt)
  d.actTime = f32Add(d.actTime, dt)
  d.prevX = d.x
  d.prevY = d.y
  d.prevSize = d.size
  d.prevSpin = d.spin
  d.flash = Math.max(0, f32(d.flash - f32Times(2.4, dt)))
  const before = d.flapPhase
  const phase = f32(d.flapPhase + f32Times(d.act === 'fly' ? 1.6 : 1.1, dt))
  d.flapPhase = f32(fract(phase))
  if (d.flapPhase < before) d.strokes += 1

  switch (d.act) {
    case 'hidden':
      return
    case 'ejected':
      stepEjected(d, dt)
      return
    case 'defeat':
      stepDefeat(d, dt)
      return
    case 'windup':
      break
    case 'blow':
      d.fireOut = Math.min(1, f32(d.fireOut + f32(f32(dt) / f32(Tuning.fireGrow))))
      if (d.actTime >= d.blowFor) enter(d, 'exhale')
      break
    case 'exhale':
      if (d.actTime >= f32(Tuning.exhaleFor)) enter(d, 'hover')
      break
    case 'hurt':
      if (d.actTime >= f32(Tuning.hurtFor)) enter(d, 'hover')
      break
    case 'hover':
    case 'fly':
      break
  }
  if (d.act !== 'blow') fadeFire(d, dt)
  stepGlide(d, dt)
  // Back to where it hovers after a recoil, bobbing as it beats its wings.
  const bob = d.act === 'fly' ? 0 : Tuning.bob * d.size * Math.sin(Tuning.bobRate * d.time)
  d.x = approach(d.x, d.home.x, 260 * dt)
  d.y = d.home.y - bob
  if (d.act === 'fly') d.x = d.home.x
}

/** The fire dies away. */
function fadeFire(d: FightDragon, dt: number): void {
  d.fireOut = Math.max(0, f32(d.fireOut - f32(f32(dt) / f32(Tuning.fireFade))))
}

const glideAt: Vec2 = { x: 0, y: 0 }

function stepGlide(d: FightDragon, dt: number): void {
  const g = d.glide
  if (g === null) return
  Glide.step(g, dt, glideAt)
  d.home.x = glideAt.x
  d.home.y = glideAt.y
  d.size = lerp(d.sizeFrom, d.sizeTo, smooth(Glide.u(g)))
  if (!Glide.done(g)) return
  d.glide = null
  if (d.act === 'fly') enter(d, 'hover')
}

/** Fast at first, slowing as it dwindles away; a little hop up before it goes over the hills. */
function stepEjected(d: FightDragon, dt: number): void {
  const u = sat(f32(d.actTime / d.ejectFor))
  const e = 1 - (1 - u) * (1 - u) * (1 - u)
  d.x = lerp(d.ejectFrom.x, d.ejectTo.x, e)
  d.y = lerp(d.ejectFrom.y, d.ejectTo.y, e) - 260 * d.ejectSize * Math.sin(Math.PI * e)
  d.size = d.ejectSize * lerp(1, 0.025, e)
  // Its painted tumble turns it over itself: it only rolls a little more.
  d.spin += (14 - 9 * u) * (d.fTumble.length === 0 ? 1 : 0.35) * dt * -d.facing
  if (u >= 1) enter(d, 'hidden')
}

function stepDefeat(d: FightDragon, dt: number): void {
  fadeFire(d, dt)
  const t = d.actTime
  if (t < f32(Tuning.reelFor)) {
    // Lurching about, shaking, wobbling; a flash with each new frame.
    if (reelStepAt(t) !== reelStepAt(f32Sub(t, dt))) d.flash = 1
    const ease = smooth(sat(t / 0.4))
    const lx = (Tuning.lurch.x * d.size * (Math.sin(1.7 * t) + 0.4 * Math.sin(4.3 * t + 1))) / 1.4
    const ly = (Tuning.lurch.y * d.size * (Math.sin(2.3 * t + 0.5) + 0.5 * Math.sin(5.1 * t))) / 1.5
    const shake = Tuning.shake * d.size * (1 - (0.3 * t) / Tuning.reelFor)
    d.x = d.reelFrom.x + ease * lx + shake * Math.sin(47 * t)
    d.y = d.reelFrom.y + ease * ly + 0.7 * shake * Math.sin(53 * t + 1)
    d.spin = (0.28 * Math.sin(3.1 * t) + 0.06 * Math.sin(29 * t)) * -d.facing
    return
  }
  if (!d.falling) {
    // It gives up: a little hop, a flash, and down it goes.
    d.falling = true
    d.vy = -260 * d.size
    d.flash = 1
  }
  d.vy += Tuning.fallGravity * dt
  d.y += d.vy * dt
  // Its painted knock-out frames turn it over themselves: it only rolls a little more.
  d.spin += Tuning.tumble * (d.fDefeat === null ? 1 : 0.5) * dt * -d.facing
  d.size = Math.max(0.2, d.size - 0.08 * dt)
  const fall = f32(t - f32(Tuning.reelFor))
  const from = f32(fall - f32(f32(0.55) * f32(Tuning.fallFor)))
  d.fade = sat(f32(from / f32(f32(0.45) * f32(Tuning.fallFor))))
}

// MARK: Where things are

function scale(d: FightDragon): number {
  if (d.sheet === null) return d.size
  return (Tuning.width / d.sheet.cellW) * d.size
}

/** Sheet x to world x: the art faces left. */
function flip(d: FightDragon): number {
  return d.facing > 0 ? -1 : 1
}

const socketAt: Vec2 = { x: 0, y: 0 }

/** Its mouth (where the fire comes out), world units, into `out`. Frame path. */
export function mouth(d: FightDragon, out: Vec2): Vec2 {
  return socketPoint(d, d.mouthSocket, Tuning.mouthFallback, out)
}

/** Its chest (where magic strikes it), world units, into `out`. Frame path. */
export function chest(d: FightDragon, out: Vec2): Vec2 {
  return socketPoint(d, d.chestSocket, Tuning.chestFallback, out)
}

/** The frame's socket `id` (else `fallback`, sheet pixels from its middle) in the world. */
function socketPoint(d: FightDragon, id: number | null, fallback: Readonly<Vec2>, out: Vec2): Vec2 {
  let sx = fallback.x
  let sy = fallback.y
  if (d.sheet !== null && id !== null && SpriteSheet.socket(d.sheet, id, frame(d), socketAt)) {
    sx = socketAt.x
    sy = socketAt.y
  }
  const k = scale(d)
  out.x = d.x + sx * k * flip(d)
  out.y = d.y + sy * k
  return out
}

/** The fire's line: its direction (unit), into `out`. */
export function fireDirection(d: FightDragon, out: Vec2): Vec2 {
  out.x = d.facing * Math.cos(d.aim)
  out.y = Math.sin(d.aim)
  return out
}

/** How long the fire is now, world units. */
export function fireLength(d: FightDragon): number {
  return Tuning.fireLength * Tuning.width * d.size * d.fireOut
}

const dir: Vec2 = { x: 0, y: 0 }

/** The fire reaches point `p` now (its body, along its line; it narrows toward the mouth). */
export function fireHits(d: FightDragon, x: number, y: number): boolean {
  const len = fireLength(d)
  if (!(len > 1)) return false
  mouth(d, m)
  fireDirection(d, dir)
  const rx = x - m.x
  const ry = y - m.y
  const along = rx * dir.x + ry * dir.y
  if (!(along > 0 && along < len)) return false
  const across = Math.abs(rx * dir.y - ry * dir.x)
  const u = along / (Tuning.fireLength * Tuning.width * d.size)
  return across < lerp(Tuning.fireRootHalf, Tuning.fireTipHalf, u) * d.size
}

// MARK: Drawing

function loop(d: FightDragon, f: readonly number[], fps: number): number {
  return f[frameAt(d.time, fps) % f.length]
}

function once(d: FightDragon, f: readonly number[], fps: number): number {
  return f[Math.min(f.length - 1, frameAt(d.actTime, fps))]
}

function frame(d: FightDragon): number {
  switch (d.act) {
    case 'hidden':
    case 'hover':
      if (d.beaten) return d.fBeaten
      if (d.talking && d.fTalk.length > 0) return loop(d, d.fTalk, Tuning.talkFps)
      return loop(d, d.fHover, Tuning.hoverFps)
    case 'fly':
      return loop(d, d.fCharge, Tuning.chargeFps)
    case 'windup':
      return once(d, d.fIn, Tuning.inFps)
    case 'blow':
      return loop(d, d.fBlow, Tuning.blowFps)
    case 'exhale':
      return once(d, d.fOut, Tuning.outFps)
    case 'hurt':
      return once(d, d.fHurt, Tuning.hurtFps)
    case 'ejected':
      return d.fTumble.length === 0 ? d.fBeaten : loop(d, d.fTumble, 8)
    case 'defeat':
      if (d.fDefeat !== null) return d.fDefeat[Math.min(d.fDefeat.length - 1, reelStep(d))]
      return d.fHurt[Math.min(d.fHurt.length - 1, 1 + (frameAt(d.actTime, Tuning.hurtFps) % 2))]
  }
}

/** 0 … 1 while it breathes in: the throat's glow and the warning line build up. */
export function charge(d: FightDragon): number {
  if (d.act === 'windup') return sat(d.actTime / 1.2)
  return d.act === 'blow' ? 1 : 0
}

const tinted = Color.rgba(0, 0, 0, 0)

export function draw(d: FightDragon, r: Quads.Quads, alpha: number): void {
  if (!visible(d) || !(d.fade < 1)) return
  const px = lerp(d.prevX, d.x, alpha)
  const py = lerp(d.prevY, d.y, alpha)
  const s = lerp(d.prevSize, d.size, alpha)
  const rot = lerp(d.prevSpin, d.spin, alpha)
  const a = 1 - d.fade
  const sheet = d.sheet
  if (sheet === null) {
    drawStandIn(d, r, px, py, s, rot, a)
    drawFire(d, r)
    return
  }
  const sc = (Tuning.width / sheet.cellW) * s
  const f = frame(d)
  Quads.spriteScaled(r, sheet, f, px, py, sc * flip(d), sc, Color.withAlphaInto(tinted, d.tint, a), 1, Blend.alpha, rot, 0,
    0, d.hue)
  if (d.flash > f32(0.01)) {
    Quads.spriteScaled(r, sheet, f, px, py, sc * flip(d), sc, Color.WHITE, a * d.flash * 0.8, Blend.alpha, rot, 0, 1)
  }
  drawGlow(d, r, s)
  drawFire(d, r)
}

const throat = Color.rgba(0, 0, 0, 0)

/** Its throat glowing as it breathes in (and its eyes gleaming). */
function drawGlow(d: FightDragon, r: Quads.Quads, s: number): void {
  const k = charge(d)
  if (!(k > 0) || d.act === 'defeat') return
  mouth(d, m)
  const pulse = 0.6 + 0.4 * Math.sin(18 * d.time)
  const g = (160 + 260 * k) * s
  Quads.shape(r, Shape.glow, m.x - 40 * flip(d) * s, m.y + 30 * s, g, g * 0.8,
    Color.hslInto(throat, fract(0.07 + d.hue), 1, 0.6, (0.3 + 0.5 * k) * pulse), 1, Blend.additive, 0.35)
}

const flame = Color.rgba(0, 0, 0, 0)

/** The fire along its line from the mouth (the flame sprite, or glows until it's there). */
function drawFire(d: FightDragon, r: Quads.Quads): void {
  if (!(d.fireOut > f32(0.01))) return
  mouth(d, m)
  const len = Tuning.fireLength * Tuning.width * d.size
  // The flame's art runs left from its root: turned so it runs along `fireDirection`.
  const rot = d.facing < 0 ? -d.aim : d.aim
  const fire = d.fireSheet
  if (fire !== null && d.fFire.length === 5) {
    let i: number
    if (d.act === 'blow' && d.actTime < f32(Tuning.fireGrow)) {
      i = d.fFire[0]
    } else if (d.act !== 'blow') {
      i = d.fFire[4]
    } else {
      i = d.fFire[blast[frameAt(d.actTime, 10) % 4]]
    }
    const sc = (len / d.fireTip) * (0.4 + 0.6 * d.fireOut)
    Quads.spriteScaled(r, fire, i, m.x, m.y, sc * flip(d), sc, Color.WHITE, Math.min(1, 1.5 * d.fireOut), Blend.alpha, rot)
    return
  }
  fireDirection(d, dir)
  for (let k = 0; k < 7; k++) {
    const u = ((k + 0.5) / 7) * d.fireOut
    const w = lerp(Tuning.fireRootHalf, Tuning.fireTipHalf, u) * 2.4 * d.size
    Quads.shape(r, Shape.glow, m.x + dir.x * (u * len), m.y + dir.y * (u * len), w, w * 0.8,
      Color.set(flame, 1, lerp(230, 90, u) / 255, 40 / 255, 0.75), 1, Blend.additive, 0.3)
  }
}

const body = Color.rgba(0, 0, 0, 0)
const dark = Color.rgba(0, 0, 0, 0)
const FLASH = Color.rgba(255, 255, 255, 1)

/** Until there's art: a dragon of simple shapes in its colour. */
function drawStandIn(d: FightDragon, r: Quads.Quads, px: number, py: number, s: number, rot: number, a: number): void {
  const w = Tuning.width * s
  const f = -flip(d)
  Color.hslInto(body, fract(0.0 + d.hue), 0.7, 0.45, a)
  Color.hslInto(dark, fract(0.97 + d.hue), 0.7, 0.3, a)
  const beat = Math.sin(TAU * d.flapPhase)
  Quads.shape(r, Shape.disc, px + 0.05 * w * f, py - 0.18 * w, 0.5 * w, 0.16 * w, dark, 1, Blend.alpha, 0.85,
    rot + (0.5 - 0.5 * beat) * -f)
  Quads.shape(r, Shape.disc, px, py, 0.42 * w, 0.2 * w, body, 1, Blend.alpha, 0.85, rot)
  Quads.shape(r, Shape.disc, px + 0.3 * w * f, py - 0.12 * w, 0.24 * w, 0.1 * w, body, 1, Blend.alpha, 0.85, rot)
  Quads.shape(r, Shape.disc, px - 0.3 * w * f, py + 0.05 * w, 0.4 * w, 0.06 * w, body, 1, Blend.alpha, 0.85, rot)
  if (d.flash > f32(0.01)) {
    Quads.shape(r, Shape.glow, px, py, 0.8 * w, 0.5 * w, FLASH, d.flash * a, Blend.additive)
  }
}
