// Port of FairyWings/Game/Battle/Rhonoa.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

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
  // + private state (frames, sockets, glide, prev values, home, clocks)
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

export function create(_sheet: SpriteSheet.SpriteSheet | null): Rhonoa {
  return notPorted('Rhonoa.create')
}

/** On her way. */
export function moving(_rh: Rhonoa): boolean {
  return notPorted('Rhonoa.moving')
}

/** How far along her flight she is, 0 … 1. */
export function progress(_rh: Rhonoa): number {
  return notPorted('Rhonoa.progress')
}

/** Her middle, world units, into `out`. */
export function middle(_rh: Rhonoa, _out: Vec2): Vec2 {
  return notPorted('Rhonoa.middle')
}

/** Flies from `from` to `to` in `time` seconds, growing from `fromSize` to `toSize` (most of it
 *  late, as she comes close). (Swift `fly(from:to:fromSize:toSize:time:arc:)`.) */
export function fly(
  _rh: Rhonoa, _fromX: number, _fromY: number, _toX: number, _toY: number, _fromSize: number, _toSize: number, _time: number, _arc = 0,
): void {
  return notPorted('Rhonoa.fly')
}

/** Flies on from where she is to `to`, her size as it is. (Swift `fly(to:time:arc:)`.) */
export function flyTo(_rh: Rhonoa, _toX: number, _toY: number, _time: number, _arc = 0): void {
  return notPorted('Rhonoa.flyTo')
}

/** Hovers at `p` (a place that moves: she follows it unless she's flying somewhere). */
export function hover(_rh: Rhonoa, _x: number, _y: number): void {
  return notPorted('Rhonoa.hover')
}

/** Shows `a` from now. */
export function show(_rh: Rhonoa, _a: Act): void {
  return notPorted('Rhonoa.show')
}

export function update(_rh: Rhonoa, _dt: number): void {
  return notPorted('Rhonoa.update')
}

/** Her back hooves at the height of the kick (kick-2's `hooves`), world units, into `out`;
 *  behind her middle until her sheet says. */
export function kickHooves(_rh: Rhonoa, _out: Vec2): Vec2 {
  return notPorted('Rhonoa.kickHooves')
}

/** Where her middle goes for her kick to land at `p`, into `out`. (Swift `middle(kickingAt:)`.) */
export function middleKickingAt(_rh: Rhonoa, _x: number, _y: number, _out: Vec2): Vec2 {
  return notPorted('Rhonoa.middleKickingAt')
}

/** The tip of her horn, world units, into `out`. Frame path. */
export function hornTip(_rh: Rhonoa, _out: Vec2): Vec2 {
  return notPorted('Rhonoa.hornTip')
}

export function draw(_rh: Rhonoa, _r: Quads.Quads, _alpha: number): void {
  return notPorted('Rhonoa.draw')
}
