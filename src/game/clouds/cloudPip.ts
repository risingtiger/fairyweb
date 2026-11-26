// Port of FairyWings/Game/Clouds/CloudPip.swift
// Also the file's top-level functions `drawOpenWings` and `rotate`.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import * as GameLoop from '../../engine/core/gameLoop'
import { f32, f32Add, f32Sub, fract, lerp, sat, smooth, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as Npc from '../actors/npc'
import * as PipWings from '../climb/pipWings'
import * as CloudsArt from './cloudsArt'
import type * as CloudCourse from './cloudCourse'
import * as HoverLoop from './hoverLoop'
import * as SkyAtlas from './skyAtlas'
import * as SkyFrame from './skyFrame'
import * as SkyFrameView from './skyFrameView'
import * as SkyScenery from './skyScenery'
import type * as SteppingCloud from './steppingCloud'

/** Tunables. */
export const Tuning = {
  /**
   * A hop on to the next cloud takes this long plus this per unit across, seconds. The arc rises
   * this high plus this much per unit across.
   */
  forwardTime: 1.2,
  forwardPerUnit: 1.0 / 2400,
  arc: 110,
  arcPerUnit: 0.18,
  /**
   * He stands this fraction of a cloud's half width to one side of its middle (away from where
   * she'll come, so he isn't hidden behind her).
   */
  aside: 0.5,
  /** Waiting, he waves her on this long, every so often, seconds. */
  waveFor: 1.3,
  waveEvery: closed(3.5, 6),
  /** He banks this much into a diagonal hop (radians) when there are no diagonal frames. */
  bank: 0.26,
  /**
   * Seen from behind: the sheet drawn this many units per pixel, his open wings this many,
   * flapping this fast (beats per second, while flying / standing).
   */
  backScale: 0.62,
  openWingsScale: 0.42,
  flapFlying: 4.5,
  flapResting: 0.7,
  /** His side wings: sheet scale (Level 2's worn wings). */
  sideWingsScale: PipWings.Tuning.sheetScale * PipWings.Tuning.wornScale,
  seed: 404,
} as const

/** What he's doing: standing (`none`), or hopping across his row, forward (from behind) or back. */
export type Hop = 'none' | 'across' | 'forward' | 'back'

/**
 * Pip in the clouds (docs/level3/DESIGN.md §4): he shows her the way. He always waits on the
 * cloud after the one she's on (to one side of it, so she can see him past herself), looking back
 * at her and waving her on now and then; when she takes off for it he's already off to the next
 * one. While she's being carried back by a dandelion he waits. Standing he's drawn from the side
 * (his moves sheet, his wings on his back); flying on into the next row, from behind (`pip-back`,
 * his wings open). He's the game's `Npc`, but the clouds step and draw him at his own depth (the
 * level has `hasElf` off).
 */
export type CloudPip = {
  readonly elf: Npc.Npc
  readonly course: CloudCourse.CloudCourse
  readonly backSheet: SpriteSheet.SpriteSheet | null
  /** Hovering in place at the castle: drawn in his hover loop (when the art has it) instead of his fly clip. Starts false. */
  hovering: boolean
  /** The cloud he's on (or flying to), and his depth now and a step ago. Read only. Start 0. */
  at: number
  depth: number
  prevDepth: number
  /** Read only. Starts 'none'. */
  hop: Hop
  /** The story holds him where he is (she's being rescued; the reading; the ending). Starts false. */
  holding: boolean
  /**
   * He never hops on past this cloud (a reading challenge's, until she has chosen the cloud after
   * it: he mustn't give the answer away). Swift's `Int.max` default is `Number.MAX_SAFE_INTEGER`.
   */
  limit: number
  /** Cheering (from behind): the ceremony. This flag and the two below start false. */
  cheering: boolean
  /** Seen from behind even standing (he looks out at the reading with her). */
  facingAway: boolean
  /** Wearing the emerald wings. Read only. */
  emerald: boolean
  /** His side-view wings: the leaf pair, then the emerald pair once earned. */
  sideWings: SpriteSheet.SpriteSheet | null
  emeraldSide: SpriteSheet.SpriteSheet | null
  wingsAtlas: SkyAtlas.SkyAtlas | null
  openFrame: SkyFrame.SkyFrame | null
  emeraldOpen: SkyFrame.SkyFrame | null
  /** Back-view frames, and flying diagonally away to the left and right (null until the art has them: he banks). */
  fStand: number
  fStand2: number
  fFly1: number
  fFly2: number
  fCheer: number
  fFlyLeft: CloudsArt.FramePair | null
  fFlyRight: CloudsArt.FramePair | null
  backSocket: number | null
  /** His hover loop at the castle (`pip-hover`), and its sheet's back socket. */
  hoverLoop: HoverLoop.HoverLoop | null
  hoverSheet: SpriteSheet.SpriteSheet | null
  hoverBack: number | null
  hopFrom: Vec2
  hopTo: Vec2
  depthFrom: number
  depthTo: number
  /** The hop's clock and length (Swift `Float`s: it lands on their crossing). */
  hopTime: number
  hopFor: number
  arc: number
  /** The way his hop goes: −1 diagonally left, 0 straight ahead, +1 diagonally right. */
  lean: number
  target: number
  /** Until he waves her on again (a Swift `Float` countdown). */
  waveIn: number
  flap: number
  time: number
  rng: Rng.Rng
}

/** Load time. A null sheet or atlas leaves that part undrawn, as the Swift does. */
export function create(
  elf: Npc.Npc, course: CloudCourse.CloudCourse, back: SpriteSheet.SpriteSheet | null,
  sideWings: SpriteSheet.SpriteSheet | null, emeraldSide: SpriteSheet.SpriteSheet | null,
  wings: SkyAtlas.SkyAtlas | null, hover: SpriteSheet.SpriteSheet | null = null,
): CloudPip {
  const f = (n: string): number | null => (back === null ? null : SpriteSheet.frame(back, n))
  const fStand = f('stand') ?? 0
  const fFly1 = f('fly-1') ?? fStand
  const loop = HoverLoop.create(hover, 405)
  return {
    elf, course, backSheet: back, hovering: false, at: 0, depth: 0, prevDepth: 0, hop: 'none', holding: false,
    limit: Number.MAX_SAFE_INTEGER, cheering: false, facingAway: false, emerald: false,
    sideWings, emeraldSide, wingsAtlas: wings,
    openFrame: wings === null ? null : SkyAtlas.frame(wings, 'pip-wings'),
    emeraldOpen: wings === null ? null : SkyAtlas.frame(wings, 'pip-wings-emerald'),
    fStand, fStand2: f('stand-2') ?? fStand, fFly1, fFly2: f('fly-2') ?? fFly1, fCheer: f('cheer') ?? fStand,
    fFlyLeft: back === null ? null : CloudsArt.framePair(back, 'fly-left'),
    fFlyRight: back === null ? null : CloudsArt.framePair(back, 'fly-right'),
    backSocket: back === null ? null : SpriteSheet.socketID(back, 'back'),
    hoverLoop: loop, hoverSheet: loop === null ? null : hover,
    hoverBack: hover === null ? null : SpriteSheet.socketID(hover, 'back'),
    hopFrom: { x: 0, y: 0 }, hopTo: { x: 0, y: 0 }, depthFrom: 0, depthTo: 0, hopTime: 0, hopFor: 1, arc: 0, lean: 0,
    target: 0, waveIn: 2, flap: 0, time: 0, rng: Rng.create(Tuning.seed),
  }
}

/** The cloud he's on. */
export function cloud(p: CloudPip): SteppingCloud.SteppingCloud {
  return p.course.clouds[p.at]
}

/** Standing on a cloud (not hopping). */
export function standing(p: CloudPip): boolean {
  return p.hop === 'none'
}

/** Seen from behind now. */
export function fromBehind(p: CloudPip): boolean {
  return p.hop === 'forward' || ((p.facingAway || p.cheering) && p.hop === 'none')
}

/** Puts him on cloud `i` (standing, `dx` from its middle, or to one side of it when null). */
export function put(p: CloudPip, i: number, dx: number | null = null): void {
  p.at = i
  p.target = i
  const c = p.course.clouds[i]
  p.hop = 'none'
  p.depth = c.row
  p.prevDepth = p.depth
  snap(p, c.x + (dx ?? aside(c)), c.y, GameLoop.dt)
  Npc.stand(p.elf)
}

/**
 * Flies him (from behind) from (fromX, fromY) at depth `fromDepth` to stand on cloud `i` (to one
 * side), taking `time` seconds (the level's opening).
 */
export function flyIn(p: CloudPip, fromX: number, fromY: number, fromDepth: number, i: number, time: number): void {
  const c = p.course.clouds[i]
  startHop(p, 'forward', i, c.x + aside(c), c.y, c.row, time)
  p.hopFrom.x = fromX
  p.hopFrom.y = fromY
  p.depthFrom = fromDepth
  p.depth = fromDepth
  p.prevDepth = fromDepth
  snap(p, fromX, fromY, GameLoop.dt)
}

/** Swift's `Float.rounded()`: half away from zero. */
function rounded(x: number): number {
  return x < 0 ? -Math.round(-x) : Math.round(x)
}

/** Flies him to stand on cloud `i`, `dx` from its middle, whatever he was doing (the ending). */
export function come(p: CloudPip, i: number, dx: number): void {
  const c = p.course.clouds[i]
  const d = rounded(p.depth)
  const kind: Hop = c.row > d ? 'forward' : c.row < d ? 'back' : 'across'
  p.hopFrom.x = p.elf.x
  p.hopFrom.y = p.elf.y
  p.depthFrom = p.depth
  startHop(p, kind, i, c.x + dx, c.y, c.row, kind === 'across' ? 1.1 : 1.6)
  p.target = i
}

/**
 * Flies him (from behind) straight on and away into the distance, to (pointX, pointY) at depth
 * `d`, taking `time` seconds (the flight to the castle; the story holds him there after).
 */
export function flyAway(p: CloudPip, pointX: number, pointY: number, d: number, time: number): void {
  startHop(p, 'forward', p.at, pointX, pointY, d, time)
  p.arc = 0
  p.lean = 0
}

/** His new wings (the ending). */
export function wearEmerald(p: CloudPip): void {
  p.emerald = true
  if (p.emeraldSide !== null) p.sideWings = p.emeraldSide
  if (p.emeraldOpen !== null) p.openFrame = p.emeraldOpen
}

function snap(p: CloudPip, x: number, y: number, dt: number): void {
  const dx = x - p.elf.x
  const dy = y - p.elf.y
  const d = Math.sqrt(dx * dx + dy * dy)
  Npc.flyTo(p.elf, x, y, dt, d / dt + 10)
}

function startHop(p: CloudPip, kind: Hop, i: number, pointX: number, pointY: number, d: number, time: number): void {
  p.hop = kind
  p.at = i
  p.hopFrom.x = p.elf.x
  p.hopFrom.y = p.elf.y
  p.hopTo.x = pointX
  p.hopTo.y = pointY
  p.depthFrom = p.depth
  p.depthTo = d
  p.hopTime = 0
  p.hopFor = f32(time)
  p.arc = Tuning.arc + Tuning.arcPerUnit * Math.abs(pointX - p.elf.x)
  p.lean = kind === 'forward' ? p.course.clouds[i].lean : 0
}

// MARK: Step

/**
 * Where he stands on cloud `c` (its middle's offset): to the side of it away from the cloud before
 * (so she sees him past herself), or the far side of a cloud straight ahead.
 */
function aside(c: SteppingCloud.SteppingCloud): number {
  const side = c.lean !== 0 ? c.lean : c.index % 2 === 0 ? 1 : -1
  return side * c.halfWalk * Tuning.aside
}

/** Swift's `rng.range` over `waveEvery`, in `Float`. */
function nextWave(rng: Rng.Rng): number {
  const lo = Tuning.waveEvery.lowerBound
  return f32(lo + f32(f32(Tuning.waveEvery.upperBound - lo) * Rng.next(rng)))
}

/**
 * One step: hop on to the cloud ahead of hers (`herIndex`: the cloud she's on or flying to), or
 * wait there for her.
 */
export function update(p: CloudPip, dt: number, herIndex: number, herX: number, _herDepth: number): void {
  p.time += dt
  p.prevDepth = p.depth
  const flying = p.hop !== 'none'
  p.flap = fract(p.flap + (flying ? Tuning.flapFlying : Tuning.flapResting) * dt)
  if (flying) stepHop(p, dt)
  else stepStanding(p, dt, herIndex, herX)
  Npc.update(p.elf, dt)
}

function stepHop(p: CloudPip, dt: number): void {
  p.hopTime = f32Add(p.hopTime, dt)
  const u = sat(p.hopTime / p.hopFor)
  const e = smooth(u)
  snap(p, lerp(p.hopFrom.x, p.hopTo.x, e), lerp(p.hopFrom.y, p.hopTo.y, e) - p.arc * Math.sin(Math.PI * u), dt)
  p.depth = lerp(p.depthFrom, p.depthTo, e)
  if (!(u >= 1)) return
  p.hop = 'none'
  p.depth = p.depthTo
  Npc.stand(p.elf)
  p.waveIn = f32(0.4)
}

function stepStanding(p: CloudPip, dt: number, herIndex: number, herX: number): void {
  p.target = p.holding ? p.at : Math.min(herIndex + 1, p.course.clouds.length - 1, Math.max(p.at, p.limit))
  if (p.target > p.at) {
    const c = p.course.clouds[p.at + 1]
    const to = c.x + aside(c)
    startHop(p, 'forward', p.at + 1, to, c.y, c.row, Tuning.forwardTime + Tuning.forwardPerUnit * Math.abs(to - p.elf.x))
    return
  }
  // Waiting for her: he looks back at her and waves her on now and then.
  Npc.lookAt(p.elf, herX)
  p.waveIn = f32Sub(p.waveIn, dt)
  if (p.waveIn <= 0 && !p.holding) {
    Npc.wave(p.elf, Tuning.waveFor)
    p.waveIn = nextWave(p.rng)
  }
}

// MARK: Drawing

const rowView = { x: 0, y: 0, width: 0, height: 0 }
const root = { x: 0, y: 0 }
const socket = { x: 0, y: 0 }
const backAt = { x: 0, y: 0 }

/** Draws him at his depth (in his row's world view), then goes back to the screen view. Frame path. */
export function draw(p: CloudPip, r: Quads.Quads, view: SkyFrameView.SkyFrameView, alpha: number): void {
  const d = lerp(p.prevDepth, p.depth, alpha)
  const show = SkyScenery.presence(d - view.depth)
  if (!(show > 0.02)) return
  Quads.setViewCamera(r, SkyFrameView.view(view, d, rowView))
  const back = p.backSheet
  if (fromBehind(p) && back !== null) drawFromBehind(p, r, back, alpha, show)
  else drawSide(p, r, alpha, show, p.hop !== 'none')
  Quads.setView(r, 0, 0, view.screenWidth, 1080)
}

function drawFromBehind(p: CloudPip, r: Quads.Quads, back: SpriteSheet.SpriteSheet, alpha: number, show: number): void {
  const flapK = 0.5 + 0.5 * Math.sin(TAU * p.flap)
  const px = lerp(p.elf.prevX, p.elf.x, alpha)
  const py = lerp(p.elf.prevY, p.elf.y, alpha)
  let frame: number
  let bank = 0
  if (p.cheering) {
    frame = p.fCheer
  } else if (p.hop === 'forward') {
    // Diagonally away to the side he's hopping (banking into it without those frames).
    frame = p.flap < 0.5 ? p.fFly1 : p.fFly2
    const pair = p.lean < 0 ? p.fFlyLeft : p.lean > 0 ? p.fFlyRight : null
    if (pair !== null) frame = p.flap < 0.5 ? pair.first : pair.second
    else bank = p.lean * Tuning.bank * Math.sin(Math.PI * sat(p.hopTime / p.hopFor))
  } else {
    frame = Math.sin(1.3 * p.time) > 0 ? p.fStand : p.fStand2
  }
  Quads.sprite(r, back, frame, px, py, Tuning.backScale, false, Color.WHITE, show, Blend.alpha, bank)
  const atlas = p.wingsAtlas
  const f = p.openFrame
  if (atlas === null || f === null || p.backSocket === null) return
  if (!SpriteSheet.socket(back, p.backSocket, frame, socket)) return
  rotate(socket.x * Tuning.backScale, socket.y * Tuning.backScale, bank, root)
  const fold = 1 - (p.hop === 'forward' ? 0.35 : 0.12) * flapK
  drawOpenWings(r, atlas.texture, f, px + root.x, py + root.y, Tuning.openWingsScale, fold, show, 0, bank)
}

/**
 * Draws him side-on in the view the renderer is on (his wings on his back, then him): on the
 * clouds at his depth, and at the castle on its stage, flapping hard when `beating` (null: when
 * he's airborne). Frame path.
 */
export function drawSide(p: CloudPip, r: Quads.Quads, alpha: number, opacity = 1, beating: boolean | null = null): void {
  if (p.hovering && p.hoverSheet !== null && p.hoverLoop !== null) {
    drawHovering(p, r, p.hoverSheet, HoverLoop.frame(p.hoverLoop), alpha)
    return
  }
  if (p.sideWings !== null) {
    Npc.backPointAlpha(p.elf, alpha, backAt)
    const flapK = 0.5 + 0.5 * Math.sin(TAU * p.flap)
    const fl = 1 - 0.16 * flapK * ((beating ?? Npc.airborne(p.elf)) ? 1.4 : 0.6)
    Quads.spriteScaled(r, p.sideWings, 0, backAt.x, backAt.y, Tuning.sideWingsScale * fl * p.elf.facing,
      Tuning.sideWingsScale, Color.WHITE, opacity)
  }
  Npc.draw(p.elf, r, alpha)
}

/** Hovering at the castle: his wings on the hover frame's back socket, then the frame, drawn like his own sheets. */
function drawHovering(p: CloudPip, r: Quads.Quads, sheet: SpriteSheet.SpriteSheet, frame: number, alpha: number): void {
  if (p.sideWings !== null) {
    const px = lerp(p.elf.prevX, p.elf.x, alpha)
    const py = lerp(p.elf.prevY, p.elf.y, alpha)
    Npc.backPointAlpha(p.elf, alpha, backAt)
    if (p.hoverBack !== null && SpriteSheet.socket(sheet, p.hoverBack, frame, socket)) {
      backAt.x = px + socket.x * Npc.Tuning.scale * p.elf.facing
      backAt.y = py + socket.y * Npc.Tuning.scale
    }
    const fl = 1 - 0.16 * 1.4 * (0.5 + 0.5 * Math.sin(TAU * p.flap))
    Quads.spriteScaled(r, p.sideWings, 0, backAt.x, backAt.y, Tuning.sideWingsScale * fl * p.elf.facing, Tuning.sideWingsScale)
  }
  Npc.drawSheet(p.elf, r, alpha, sheet, frame)
}

/** Keeps his wings beating (the castle steps him itself, not through `update`), and his hover loop going. */
export function flutter(p: CloudPip, dt: number, flying: boolean): void {
  p.flap = fract(p.flap + (flying ? Tuning.flapFlying : Tuning.flapResting) * dt)
  if (p.hoverLoop !== null) HoverLoop.step(p.hoverLoop, dt)
}

const offset = { x: 0, y: 0 }

/**
 * Draws an open pair of wings seen from behind with its root at (x, y), `fold` (1 open … less)
 * narrowing them toward the middle as they beat, `alpha` its opacity, turned `rotation` about the
 * root. Frame path.
 */
export function drawOpenWings(
  r: Quads.Quads, texture: Texture.Texture, f: SkyFrame.SkyFrame, x: number, y: number, scale: number, fold: number,
  alpha: number, flash = 0, rotation = 0,
): void {
  const w = f.w * scale * fold
  const h = f.h * scale
  rotate((f.w / 2 - f.anchor.x) * scale * fold, (f.h / 2 - f.anchor.y) * scale, rotation, offset)
  Quads.image(r, texture, x + offset.x, y + offset.y, w, h, f.u0, f.v0, f.u1, f.v1, Color.WHITE, alpha, Blend.alpha,
    rotation, flash)
}

/** (vx, vy) turned clockwise (on the y-down screen) by `angle` radians, like a rotated quad, into `out`. Frame path. */
export function rotate(vx: number, vy: number, angle: number, out: Vec2): Vec2 {
  if (angle === 0) {
    out.x = vx
    out.y = vy
    return out
  }
  const s = Math.sin(angle)
  const c = Math.cos(angle)
  out.x = vx * c - vy * s
  out.y = vx * s + vy * c
  return out
}
