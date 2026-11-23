// Port of FairyWings/Game/Clouds/CloudPip.swift
// SKELETON: signatures only
// Also the file's top-level functions `drawOpenWings` and `rotate`.
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Npc from '../actors/npc'
import * as PipWings from '../climb/pipWings'
import { notPorted } from '../notPorted'
import type * as CloudCourse from './cloudCourse'
import type * as SkyAtlas from './skyAtlas'
import type * as SkyFrame from './skyFrame'
import type * as SkyFrameView from './skyFrameView'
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
  // + private state (wings sheets and frames, back frames, sockets, hover loop, hop timing, lean, target, waveIn, flap, time, rng)
}

/** Load time. A null sheet or atlas leaves that part undrawn, as the Swift does. */
export function create(
  _elf: Npc.Npc, _course: CloudCourse.CloudCourse, _back: SpriteSheet.SpriteSheet | null,
  _sideWings: SpriteSheet.SpriteSheet | null, _emeraldSide: SpriteSheet.SpriteSheet | null,
  _wings: SkyAtlas.SkyAtlas | null, _hover: SpriteSheet.SpriteSheet | null = null,
): CloudPip {
  return notPorted('CloudPip.create')
}

/** The cloud he's on. */
export function cloud(_p: CloudPip): SteppingCloud.SteppingCloud {
  return notPorted('CloudPip.cloud')
}

/** Standing on a cloud (not hopping). */
export function standing(_p: CloudPip): boolean {
  return notPorted('CloudPip.standing')
}

/** Seen from behind now. */
export function fromBehind(_p: CloudPip): boolean {
  return notPorted('CloudPip.fromBehind')
}

/** Puts him on cloud `i` (standing, `dx` from its middle, or to one side of it when null). */
export function put(_p: CloudPip, _i: number, _dx: number | null = null): void {
  return notPorted('CloudPip.put')
}

/**
 * Flies him (from behind) from (fromX, fromY) at depth `fromDepth` to stand on cloud `i` (to one
 * side), taking `time` seconds (the level's opening).
 */
export function flyIn(_p: CloudPip, _fromX: number, _fromY: number, _fromDepth: number, _i: number, _time: number): void {
  return notPorted('CloudPip.flyIn')
}

/** Flies him to stand on cloud `i`, `dx` from its middle, whatever he was doing (the ending). */
export function come(_p: CloudPip, _i: number, _dx: number): void {
  return notPorted('CloudPip.come')
}

/**
 * Flies him (from behind) straight on and away into the distance, to (pointX, pointY) at depth
 * `d`, taking `time` seconds (the flight to the castle; the story holds him there after).
 */
export function flyAway(_p: CloudPip, _pointX: number, _pointY: number, _d: number, _time: number): void {
  return notPorted('CloudPip.flyAway')
}

/** His new wings (the ending). */
export function wearEmerald(_p: CloudPip): void {
  return notPorted('CloudPip.wearEmerald')
}

/**
 * One step: hop on to the cloud ahead of hers (`herIndex`: the cloud she's on or flying to), or
 * wait there for her.
 */
export function update(_p: CloudPip, _dt: number, _herIndex: number, _herX: number, _herDepth: number): void {
  return notPorted('CloudPip.update')
}

/** Draws him at his depth (in his row's world view), then goes back to the screen view. Frame path. */
export function draw(_p: CloudPip, _r: Quads.Quads, _view: SkyFrameView.SkyFrameView, _alpha: number): void {
  return notPorted('CloudPip.draw')
}

/**
 * Draws him side-on in the view the renderer is on (his wings on his back, then him): on the
 * clouds at his depth, and at the castle on its stage, flapping hard when `beating` (null: when
 * he's airborne). Frame path.
 */
export function drawSide(_p: CloudPip, _r: Quads.Quads, _alpha: number, _opacity = 1, _beating: boolean | null = null): void {
  return notPorted('CloudPip.drawSide')
}

/** Keeps his wings beating (the castle steps him itself, not through `update`), and his hover loop going. */
export function flutter(_p: CloudPip, _dt: number, _flying: boolean): void {
  return notPorted('CloudPip.flutter')
}

/**
 * Draws an open pair of wings seen from behind with its root at (x, y), `fold` (1 open … less)
 * narrowing them toward the middle as they beat, `alpha` its opacity, turned `rotation` about the
 * root. Frame path.
 */
export function drawOpenWings(
  _r: Quads.Quads, _texture: Texture.Texture, _f: SkyFrame.SkyFrame, _x: number, _y: number, _scale: number, _fold: number,
  _alpha: number, _flash = 0, _rotation = 0,
): void {
  return notPorted('CloudPip.drawOpenWings')
}

/** (vx, vy) turned clockwise (on the y-down screen) by `angle` radians, like a rotated quad, into `out`. Frame path. */
export function rotate(_vx: number, _vy: number, _angle: number, _out: Vec2): Vec2 {
  return notPorted('CloudPip.rotate')
}
