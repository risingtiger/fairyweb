// Port of FairyWings/Game/Battle/GemSky.swift (Potion)
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

/**
 * The magic potion (docs/level4/DESIGN.md §5.2), pinned to the screen (screen units: the screen
 * is 1080 tall, its middle at (0, 0)). It waits at the very top while she catches gems, a little
 * fuller with every one (a light flies up into it from where the gem was); full, it glows,
 * floats down to the bottom middle of the screen, its cork pops, and out comes the next reading
 * challenge (`mouth`, where the story tosses it from).
 */
export type Potion = {
  /** Read only. */
  stage: Stage
  stageTime: number
  /** How many gems fill it, and how many are in. Read only. */
  goal: number
  count: number
  /** The liquid shown (catching up with `count / goal`). Read only. */
  level: number
  // + private state (battle, hue, time, the lights flying up: at most 12, kept records)
}

/** Tunables (screen units). */
export const Tuning = {
  /** At the top (just under the HUD's buttons): its middle and height; down low: its middle and how much bigger. */
  top: { x: 0, y: -330 } as Readonly<Vec2>,
  height: 190,
  low: { x: 0, y: 300 } as Readonly<Vec2>,
  lowGrow: 1.5,
  /** Floating down takes this long; the cork pops this long after it's down. */
  sinkFor: 1.8,
  popAfter: 0.6,
  /** The liquid catches up with the gems this fast (fill per second). */
  fillRate: 0.9,
  /** A gem's light takes this long to fly up into it. */
  lightFor: 0.6,
  /** The painted liquid's inside runs between these fractions of its frame's height, and its
   *  neck opens this far down (process_level4.py prints them). */
  insideTop: 0.183,
  insideBottom: 0.945,
  neck: 0.176,
} as const

export type Stage = 'hidden' | 'appearing' | 'waiting' | 'sinking' | 'popped' | 'leaving'

export function create(_battle: BattleArt.BattleThings | null): Potion {
  return notPorted('Potion.create')
}

export function full(_p: Potion): boolean {
  return notPorted('Potion.full')
}

export function visible(_p: Potion): boolean {
  return notPorted('Potion.visible')
}

/** Down low with its cork out: the reading can come out of it. */
export function ready(_p: Potion): boolean {
  return notPorted('Potion.ready')
}

/** Appears empty at the top, `goal` gems to fill, its liquid this colour (hue in turns). */
export function appear(_p: Potion, _goal: number, _hue: number): void {
  return notPorted('Potion.appear')
}

/** A gem caught at `from` (screen units): its light flies up and the potion fills a little. Event time. */
export function add(_p: Potion, _fromX: number, _fromY: number): void {
  return notPorted('Potion.add')
}

/** Floats down to the bottom middle and pops its cork. */
export function sink(_p: Potion): void {
  return notPorted('Potion.sink')
}

/** Fades away (the reading's out). */
export function leave(_p: Potion): void {
  return notPorted('Potion.leave')
}

export function update(_p: Potion, _dt: number): void {
  return notPorted('Potion.update')
}

/** Its open neck (the reading comes out of it), screen units, into `out`. */
export function mouth(_p: Potion, _out: Vec2): Vec2 {
  return notPorted('Potion.mouth')
}

/** Screen view. Frame path. */
export function draw(_p: Potion, _r: Quads.Quads): void {
  return notPorted('Potion.draw')
}
