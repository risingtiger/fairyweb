// Port of FairyWings/Game/Battle/FightDragon.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type { Vec2 } from '../../engine/core/math'
import type * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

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
  // + private state (sheets, frame lists, sockets, prev values, glide, home, clocks, flash, spin,
  //   vy, blowFor, flapPhase, reel and eject state)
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

export function create(_sheet: SpriteSheet.SpriteSheet | null, _fire: SpriteSheet.SpriteSheet | null): FightDragon {
  return notPorted('FightDragon.create')
}

/** Draws it from `sheet` from now on (the final dragon has its own, in the same form). Event time. */
export function useArt(_d: FightDragon, _sheet: SpriteSheet.SpriteSheet | null): void {
  return notPorted('FightDragon.useArt')
}

/** It's showing its beaten frame now (a hit's recoil plays out first). */
export function showsBeaten(_d: FightDragon): boolean {
  return notPorted('FightDragon.showsBeaten')
}

export function visible(_d: FightDragon): boolean {
  return notPorted('FightDragon.visible')
}

/** Breathing in, blowing or breathing out. */
export function busy(_d: FightDragon): boolean {
  return notPorted('FightDragon.busy')
}

/** Knocked out and gone (fallen away out of sight). */
export function gone(_d: FightDragon): boolean {
  return notPorted('FightDragon.gone')
}

/** Knocked out and still reeling about the sky (not falling yet). */
export function reeling(_d: FightDragon): boolean {
  return notPorted('FightDragon.reeling')
}

/** Which knock-out frame it's reeling in (0 …; one past the last once it falls). */
export function reelStep(_d: FightDragon): number {
  return notPorted('FightDragon.reelStep')
}

/** Its flight is over. */
export function landed(_d: FightDragon): boolean {
  return notPorted('FightDragon.landed')
}

/** Hovers at `at`, `size` big, at once (the fight opening from white). */
export function put(_d: FightDragon, _atX: number, _atY: number, _size: number, _facing = -1): void {
  return notPorted('FightDragon.put')
}

/** Flies from `from` to `to` in `time` seconds, growing (or shrinking) from `fromSize` to
 *  `toSize`, wings swept back (its fast flight), facing the way it goes; then hovers there. */
export function fly(
  _d: FightDragon, _fromX: number, _fromY: number, _toX: number, _toY: number, _fromSize: number, _toSize: number, _time: number,
  _arc = 0,
): void {
  return notPorted('FightDragon.fly')
}

/** Glides on to hover at `to` (a nudge during the fight: lining up with its target). */
export function drift(_d: FightDragon, _toX: number, _toY: number, _time: number): void {
  return notPorted('FightDragon.drift')
}

/** Breathes in, its fire going to come out toward `target` (clamped to `Tuning.maxAim`). */
export function windUp(_d: FightDragon, _targetX: number, _targetY: number): void {
  return notPorted('FightDragon.windUp')
}

/** Turns the fire's line toward `target` (while breathing in, it follows its target a little). Frame path. */
export function aimAt(_d: FightDragon, _targetX: number, _targetY: number): void {
  return notPorted('FightDragon.aimAt')
}

/** Blows its fire for `time` seconds. (Swift `blow(for:)`.) */
export function blow(_d: FightDragon, _time: number): void {
  return notPorted('FightDragon.blow')
}

/** Hit: recoils, flashing, then hovers again. */
export function hurt(_d: FightDragon): void {
  return notPorted('FightDragon.hurt')
}

/** A flash of light over it, nothing more. */
export function flashNow(_d: FightDragon): void {
  return notPorted('FightDragon.flashNow')
}

/** Knocked out: it reels about the sky, dazed, then falls away out of it. */
export function defeat(_d: FightDragon): void {
  return notPorted('FightDragon.defeat')
}

/** Kicked out of the sky (the end of the final dragon): it shoots off to `to`, spinning head over
 *  heels and shrinking to a speck in the far distance over `time` seconds, then it's gone. */
export function eject(_d: FightDragon, _toX: number, _toY: number, _time: number): void {
  return notPorted('FightDragon.eject')
}

/** How far along its flight out of the sky, 0 … 1 (1 once it's gone). */
export function ejectProgress(_d: FightDragon): number {
  return notPorted('FightDragon.ejectProgress')
}

/** Gone from the sky. */
export function hide(_d: FightDragon): void {
  return notPorted('FightDragon.hide')
}

export function update(_d: FightDragon, _dt: number): void {
  return notPorted('FightDragon.update')
}

/** Its mouth (where the fire comes out), world units, into `out`. Frame path. */
export function mouth(_d: FightDragon, _out: Vec2): Vec2 {
  return notPorted('FightDragon.mouth')
}

/** Its chest (where magic strikes it), world units, into `out`. Frame path. */
export function chest(_d: FightDragon, _out: Vec2): Vec2 {
  return notPorted('FightDragon.chest')
}

/** The fire's line: its direction (unit), into `out`. */
export function fireDirection(_d: FightDragon, _out: Vec2): Vec2 {
  return notPorted('FightDragon.fireDirection')
}

/** How long the fire is now, world units. */
export function fireLength(_d: FightDragon): number {
  return notPorted('FightDragon.fireLength')
}

/** The fire reaches point `p` now (its body, along its line; it narrows toward the mouth). */
export function fireHits(_d: FightDragon, _x: number, _y: number): boolean {
  return notPorted('FightDragon.fireHits')
}

/** 0 … 1 while it breathes in: the throat's glow and the warning line build up. */
export function charge(_d: FightDragon): number {
  return notPorted('FightDragon.charge')
}

export function draw(_d: FightDragon, _r: Quads.Quads, _alpha: number): void {
  return notPorted('FightDragon.draw')
}
