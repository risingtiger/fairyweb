// Port of FairyWings/Game/Battle/Rhonoa.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { approach, f32, f32Add, lerp, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Glide from '../clouds/glide'

/**
 * Rhonoa, Twinkle's friend (docs/level4/DESIGN.md §9.4): a child unicorn, white, a long dark mane
 * and tail, lilac wings and a rainbow horn. After Crystal's last spell she rises far off behind the
 * bank of cloud, then flies right up beside them, and on three she strikes the final dragon with
 * them and kicks it out of the sky.
 *
 * Drawn from her sheet (`rhonoa`: fly-1 … 4, fight-1 … 4 and more, plus the finale's talk-1/2,
 * kick-1 … 3 and cheer; facing right, her cell's middle the pivot, sockets `horn` and, kicking,
 * `hooves`); from shapes when there's no art (the tests). She faces right unless `facing` is −1
 * (the art mirrored). Talking while she hovers shows her talk frames.
 */
export type Rhonoa = {
  /** Read only (Swift `private(set)`). */
  visible: boolean
  /** Her middle, world units. Read only. */
  x: number
  y: number
  /** Read only. */
  size: number
  facing: number
  /** Read only: change it with `show`. */
  act: Act
  /** Talking: her talk frames while she hovers (her head tossing a little without them). */
  talking: boolean
  // Private state.
  readonly sheet: SpriteSheet.SpriteSheet | null
  /** Swift's `fly` frames (the name is the method's here). */
  readonly fFly: readonly number[]
  readonly fRear: readonly number[]
  readonly fLunge: number | null
  readonly fStrike: number | null
  readonly fTalk: readonly number[]
  readonly fKick: readonly number[]
  readonly fCheer: number | null
  readonly horn: number | null
  readonly hooves: number | null
  actTime: number
  prevX: number
  prevY: number
  prevSize: number
  glide: Glide.Glide | null
  sizeFrom: number
  sizeTo: number
  readonly home: Vec2
  time: number
}

export const Tuning = {
  /** Her cell is this wide at full size, world units (her body is about 70 % of it). */
  width: 820,
  /** Wingbeats a second, flying and hovering; bobbing this far (at full size) at this rate. */
  flyFps: 11,
  hoverFps: 7,
  bob: 22,
  bobRate: 1.9,
  /** Where the horn's tip is until her sheet says, fractions of her width from her middle. */
  hornFallback: { x: 0.26, y: -0.28 } as Readonly<Vec2>,
  /** Her fight frames: rearing (fight-1, fight-4), the lunge (fight-3), the strike (fight-2). */
  rearFps: 6,
} as const

/**
 * What she's doing (her frames follow it): `fly` wings beating, flying or hovering; `rear` rearing
 * up, getting ready (fight-1 and fight-4 by turns); `lunge` horn first (fight-3), then the strike
 * (fight-2); `buck` ready to buck, looking back over her shoulder (kick-1); `kick` her hind legs
 * thrust out behind her (kick-2), then swinging back (kick-3); `cheer` rearing up for joy (cheer).
 */
export type Act = 'fly' | 'rear' | 'lunge' | 'buck' | 'kick' | 'cheer'

/** The kick's hind legs are out this long, then they swing back. */
export const kickHold = 0.35

export function create(sheet: SpriteSheet.SpriteSheet | null): Rhonoa {
  return {
    visible: false, x: 0, y: 0, size: 1, facing: 1, act: 'fly', talking: false, sheet,
    fFly: named(sheet, ['fly-1', 'fly-2', 'fly-3', 'fly-4']),
    fRear: named(sheet, ['fight-1', 'fight-4']),
    fLunge: sheet !== null ? SpriteSheet.frame(sheet, 'fight-3') : null,
    fStrike: sheet !== null ? SpriteSheet.frame(sheet, 'fight-2') : null,
    fTalk: named(sheet, ['talk-1', 'talk-2']),
    fKick: named(sheet, ['kick-1', 'kick-2', 'kick-3']),
    fCheer: sheet !== null ? SpriteSheet.frame(sheet, 'cheer') : null,
    horn: sheet !== null ? SpriteSheet.socketID(sheet, 'horn') : null,
    hooves: sheet !== null ? SpriteSheet.socketID(sheet, 'hooves') : null,
    actTime: 0, prevX: 0, prevY: 0, prevSize: 1, glide: null, sizeFrom: 1, sizeTo: 1, home: { x: 0, y: 0 }, time: 0,
  }
}

/** The frames among `names` that are there, in order (Swift's `compactMap`). Load time. */
function named(sheet: SpriteSheet.SpriteSheet | null, names: readonly string[]): number[] {
  const out: number[] = []
  if (sheet === null) return out
  for (const n of names) {
    const f = SpriteSheet.frame(sheet, n)
    if (f !== null) out.push(f)
  }
  return out
}

/** On her way. */
export function moving(rh: Rhonoa): boolean {
  return rh.glide !== null
}

/** How far along her flight she is, 0 … 1. */
export function progress(rh: Rhonoa): number {
  if (rh.glide !== null) return Glide.u(rh.glide)
  return rh.visible ? 1 : 0
}

/** Her middle, world units, into `out`. */
export function middle(rh: Rhonoa, out: Vec2): Vec2 {
  out.x = rh.x
  out.y = rh.y
  return out
}

/** Flies from `from` to `to` in `time` seconds, growing from `fromSize` to `toSize` (most of it
 *  late, as she comes close). (Swift `fly(from:to:fromSize:toSize:time:arc:)`.) */
export function fly(
  rh: Rhonoa, fromX: number, fromY: number, toX: number, toY: number, fromSize: number, toSize: number, time: number, arc = 0,
): void {
  rh.visible = true
  rh.x = fromX
  rh.y = fromY
  rh.size = fromSize
  rh.prevX = rh.x
  rh.prevY = rh.y
  rh.prevSize = rh.size
  rh.glide = Glide.create(fromX, fromY, toX, toY, time, arc)
  rh.sizeFrom = fromSize
  rh.sizeTo = toSize
  rh.home.x = toX
  rh.home.y = toY
}

/** Flies on from where she is to `to`, her size as it is. (Swift `fly(to:time:arc:)`.) */
export function flyTo(rh: Rhonoa, toX: number, toY: number, time: number, arc = 0): void {
  rh.glide = Glide.create(rh.x, rh.y, toX, toY, time, arc)
  rh.sizeFrom = rh.size
  rh.sizeTo = rh.size
  rh.home.x = toX
  rh.home.y = toY
}

/** Hovers at `p` (a place that moves: she follows it unless she's flying somewhere). */
export function hover(rh: Rhonoa, x: number, y: number): void {
  if (rh.glide !== null) return
  rh.home.x = x
  rh.home.y = y
}

/** Shows `a` from now. */
export function show(rh: Rhonoa, a: Act): void {
  if (a === rh.act) return
  rh.act = a
  rh.actTime = 0
}

const glideAt: Vec2 = { x: 0, y: 0 }

export function update(rh: Rhonoa, dt: number): void {
  if (!rh.visible) return
  rh.time = f32Add(rh.time, dt)
  rh.actTime = f32Add(rh.actTime, dt)
  rh.prevX = rh.x
  rh.prevY = rh.y
  rh.prevSize = rh.size
  const g = rh.glide
  if (g !== null) {
    Glide.step(g, dt, glideAt)
    rh.x = glideAt.x
    rh.y = glideAt.y
    const u = Glide.u(g)
    rh.size = lerp(rh.sizeFrom, rh.sizeTo, u * u)
    if (Glide.done(g)) rh.glide = null
    return
  }
  const bob = rh.act === 'fly' ? Tuning.bob * rh.size * Math.sin(Tuning.bobRate * rh.time) : 0
  rh.x = approach(rh.x, rh.home.x, 2400 * dt)
  rh.y = approach(rh.y, rh.home.y - bob, 2400 * dt)
}

/** Rearing by turns (fight-1, fight-4) at `rearFps`. */
function rearFrame(rh: Rhonoa): number {
  return rh.fRear[Math.trunc(f32(rh.actTime * Tuning.rearFps) / 2) % rh.fRear.length]
}

function firstFly(rh: Rhonoa): number | null {
  return rh.fFly.length > 0 ? rh.fFly[0] : null
}

/** The frame she shows now (null without her sheet). */
function frame(rh: Rhonoa): number | null {
  switch (rh.act) {
    case 'fly': {
      if (rh.fFly.length === 0) return null
      if (rh.talking && !moving(rh) && rh.fTalk.length > 0) return rh.fTalk[Math.trunc(f32(rh.time * 6)) % rh.fTalk.length]
      const fps = moving(rh) ? Tuning.flyFps : Tuning.hoverFps
      return rh.fFly[Math.trunc(f32(rh.time * fps)) % rh.fFly.length]
    }
    case 'rear':
      if (rh.fRear.length === 0) return firstFly(rh)
      return rearFrame(rh)
    case 'lunge':
      if (rh.actTime < f32(0.35)) return rh.fLunge ?? firstFly(rh)
      return rh.fStrike ?? rh.fLunge ?? firstFly(rh)
    case 'buck':
      return (rh.fKick.length > 0 ? rh.fKick[0] : null) ?? rh.fLunge ?? firstFly(rh)
    case 'kick':
      if (rh.fKick.length !== 3) return rh.fStrike ?? firstFly(rh)
      return rh.actTime < f32(kickHold) ? rh.fKick[1] : rh.fKick[2]
    case 'cheer':
      return rh.fCheer ?? (rh.fRear.length === 0 ? firstFly(rh) : rearFrame(rh))
  }
}

const socketAt: Vec2 = { x: 0, y: 0 }

/** Her back hooves at the height of the kick (kick-2's `hooves`), world units, into `out`;
 *  behind her middle until her sheet says. */
export function kickHooves(rh: Rhonoa, out: Vec2): Vec2 {
  const w = Tuning.width * rh.size
  const sheet = rh.sheet
  if (sheet !== null && rh.hooves !== null && rh.fKick.length === 3 && SpriteSheet.socket(sheet, rh.hooves, rh.fKick[1], socketAt)) {
    const k = w / sheet.cellW
    out.x = rh.x + socketAt.x * k * rh.facing
    out.y = rh.y + socketAt.y * k
    return out
  }
  out.x = rh.x - 0.4 * w * rh.facing
  out.y = rh.y
  return out
}

const hooves: Vec2 = { x: 0, y: 0 }

/** Where her middle goes for her kick to land at `p`, into `out`. (Swift `middle(kickingAt:)`.) */
export function middleKickingAt(rh: Rhonoa, x: number, y: number, out: Vec2): Vec2 {
  kickHooves(rh, hooves)
  out.x = x - (hooves.x - rh.x)
  out.y = y - (hooves.y - rh.y)
  return out
}

/** The tip of her horn, world units, into `out`. Frame path. */
export function hornTip(rh: Rhonoa, out: Vec2): Vec2 {
  const w = Tuning.width * rh.size
  const sheet = rh.sheet
  const f = frame(rh)
  if (sheet !== null && rh.horn !== null && f !== null && SpriteSheet.socket(sheet, rh.horn, f, socketAt)) {
    const k = w / sheet.cellW
    out.x = rh.x + socketAt.x * k * rh.facing
    out.y = rh.y + socketAt.y * k
    return out
  }
  out.x = rh.x + Tuning.hornFallback.x * w * rh.facing
  out.y = rh.y + Tuning.hornFallback.y * w
  return out
}

const HALO = Color.rgba(255, 245, 255, 0.35)

export function draw(rh: Rhonoa, r: Quads.Quads, alpha: number): void {
  if (!rh.visible) return
  const px = lerp(rh.prevX, rh.x, alpha)
  const py = lerp(rh.prevY, rh.y, alpha)
  const s = lerp(rh.prevSize, rh.size, alpha)
  const w = Tuning.width * s
  // A soft light round her, so she shows far away.
  Quads.shape(r, Shape.glow, px, py, 1.1 * w, 0.9 * w, HALO, 1, Blend.additive, 0.4)
  const toss = rh.talking && rh.fTalk.length === 0 ? 0.04 * Math.sin(9 * rh.time) : 0
  const sheet = rh.sheet
  const f = frame(rh)
  if (sheet !== null && f !== null) {
    const k = w / sheet.cellW
    Quads.spriteScaled(r, sheet, f, px, py, k * rh.facing, k, Color.WHITE, 1, Blend.alpha, toss * rh.facing)
    return
  }
  drawStandIn(rh, r, px, py, 0.7 * w)
}

const WHITE = Color.rgb(252, 250, 255)
const SHADE = Color.rgb(222, 210, 245)
const MANE = Color.rgb(70, 46, 60)
const HORN: readonly Color.Color[] = [0, 1, 2, 3, 4, 5].map((k) => Color.hsl(k / 6, 0.95, 0.6))

/** One of the stand-in's discs: offset, size (fractions of `w`), turned `rot` (mirrored with her). */
function disc(r: Quads.Quads, x: number, y: number, w: number, f: number, dx: number, dy: number, dw: number, dh: number,
  c: Color.Color, rot = 0): void {
  Quads.shape(r, Shape.disc, x + dx * w * f, y + dy * w, dw * w, dh * w, c, 1, Blend.alpha, 0.92, rot * f)
}

/** One of the stand-in's bars. */
function bar(r: Quads.Quads, x: number, y: number, w: number, f: number, dx: number, dy: number, dw: number, dh: number,
  c: Color.Color, rot = 0): void {
  Quads.shape(r, Shape.box, x + dx * w * f, y + dy * w, dw * w, dh * w, c, 1, Blend.alpha, 0.7, rot * f)
}

/** Without her sheet: a little unicorn of simple shapes. */
function drawStandIn(rh: Rhonoa, r: Quads.Quads, x: number, y: number, w: number): void {
  const beat = Math.sin(TAU * 2.2 * rh.time)
  const f = rh.facing
  disc(r, x, y, w, f, -0.08, -0.2 - 0.06 * beat, 0.52, 0.17, SHADE, 1.0 + 0.45 * beat)
  disc(r, x, y, w, f, -0.37, 0.03, 0.26, 0.09, MANE, 0.35)
  disc(r, x, y, w, f, -0.45, 0.1, 0.2, 0.08, MANE, 0.8)
  bar(r, x, y, w, f, 0.13, 0.17, 0.05, 0.16, SHADE, 0.5)
  bar(r, x, y, w, f, -0.18, 0.17, 0.05, 0.16, SHADE, 0.3)
  disc(r, x, y, w, f, -0.03, 0.03, 0.54, 0.25, WHITE)
  bar(r, x, y, w, f, 0.18, 0.2, 0.055, 0.17, WHITE, 0.5)
  bar(r, x, y, w, f, -0.13, 0.2, 0.055, 0.17, WHITE, 0.3)
  disc(r, x, y, w, f, 0.22, -0.12, 0.15, 0.31, WHITE, 0.5)
  disc(r, x, y, w, f, 0.33, -0.27, 0.23, 0.14, WHITE, 0.25)
  disc(r, x, y, w, f, 0.13, -0.2, 0.09, 0.27, MANE, 0.55)
  disc(r, x, y, w, f, 0.34, -0.29, 0.042, 0.052, MANE)
  const baseX = 0.32
  const baseY = -0.34
  const tipX = 0.47
  const tipY = -0.5
  const rot = Math.atan2(tipY - baseY, tipX - baseX)
  for (let k = 0; k < 6; k++) {
    const u = (k + 0.5) / 6
    bar(r, x, y, w, f, baseX + (tipX - baseX) * u, baseY + (tipY - baseY) * u, 0.045, 0.05 * (1 - 0.8 * u), HORN[k], rot)
  }
  disc(r, x, y, w, f, -0.13, -0.24 - 0.09 * beat, 0.68, 0.2, WHITE, 1.05 + 0.5 * beat)
  disc(r, x, y, w, f, -0.2, -0.17 - 0.07 * beat, 0.5, 0.15, SHADE, 1.3 + 0.5 * beat)
}
