// Port of FairyWings/Game/Battle/GemSky.swift
// SKELETON: signatures only
// (`Potion`, the second class in GemSky.swift, is battle/potion.ts.)
import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Effects from '../fx/effects'
import { notPorted } from '../notPorted'
import type * as BattleArt from './battleArt'

/**
 * The gems after each dragon (docs/level4/DESIGN.md §5.1): first a shower of them floating
 * through the sky, sparkling; then gems waiting here and there across the sky ahead, turning and
 * bobbing, as the scene pans on. Crystal can catch any of them from the moment they appear: she
 * flies up to one (the nearest in reach glows, a little hand over it) and presses the hand button.
 * It's hers: it bursts into sparkles and a light flies up to the potion at the top of the screen.
 */
export type GemSky = {
  /** The gems there now, exactly (length = how many; at most `Tuning.capacity`). Read only.
   *  NOTE: the filler may recycle `Gem` records from a private free list, but this array holds the live ones only. */
  readonly gems: Gem[]
  /** New gems keep appearing ahead. Read only. */
  spawning: boolean
  /** Gems she has caught in all. Read only. */
  caught: number
  /** Where the gems caught this step were (emptied every step). Read only. */
  readonly caughtNow: Vec2[]
  // + private state (effects, battle, rng seeded 2626, shower count and clock, nextX, time)
}

/** One gem (a Swift struct: copy its fields, don't keep the record). */
export type Gem = {
  /** Index into `BattleArt.gemNames` / `colors`. */
  kind: number
  x: number
  y: number
  vx: number
  vy: number
  phase: number
  age: number
  /** Only shower gems move. */
  drifting: boolean
}

/** Tunables (world units: the stage's). */
export const Tuning = {
  /** The shower: this many gems over this long, floating this fast. */
  showerCount: 70,
  showerFor: 4.5,
  showerSpeed: closed(260, 620) as Readonly<ClosedRange.ClosedRange>,
  /** The gems to catch: this far apart along the way (one every so often), anywhere in this
   *  band of the stage's height (fractions from its middle, y down). */
  spacing: closed(340, 470) as Readonly<ClosedRange.ClosedRange>,
  band: closed(-0.36, 0.34) as Readonly<ClosedRange.ClosedRange>,
  /** Each is drawn this wide; it bobs this far at this rate and turns this fast. */
  size: 120,
  bob: 28,
  bobRate: 2.2,
  turn: 1.6,
  capacity: 96,
} as const

/** Each gem's colour, in `BattleArt.gemNames` order (the stand-ins and their sparkles). */
export const colors: readonly Color.Color[] = [
  Color.rgb(240, 50, 90), Color.rgb(60, 120, 250), Color.rgb(40, 200, 110), Color.rgb(170, 80, 240),
  Color.rgb(255, 190, 40), Color.rgb(220, 240, 255),
]

export function create(_effects: Effects.Effects, _battle: BattleArt.BattleThings | null): GemSky {
  return notPorted('GemSky.create')
}

/** The shower starts, floating through the view (left from its right side, rising). */
export function shower(_sky: GemSky): void {
  return notPorted('GemSky.shower')
}

/** The shower is still coming or some of it is still drifting through. */
export function showering(_sky: GemSky): boolean {
  return notPorted('GemSky.showering')
}

/** Gems to catch start appearing from `x` on (just off the right of the screen). */
export function startField(_sky: GemSky, _x: number): void {
  return notPorted('GemSky.startField')
}

/** No more new gems (the ones there drift away). */
export function stopField(_sky: GemSky): void {
  return notPorted('GemSky.stopField')
}

/** Every gem gone at once. */
export function clear(_sky: GemSky): void {
  return notPorted('GemSky.clear')
}

/** One step: the shower, new gems ahead of `view`, drifting, and the gone ones removed. Frame path. */
export function update(_sky: GemSky, _dt: number, _view: Camera.CameraView): void {
  return notPorted('GemSky.update')
}

/** The hand button pressed with her chest at `her`: the nearest gem to catch within `reach`
 *  is hers (true), bursting into sparkles (`caughtNow` has it this step). Event time. */
export function grab(_sky: GemSky, _herX: number, _herY: number, _reach: number): boolean {
  return notPorted('GemSky.grab')
}

/** Where gem `g` is now (bobbing about its place), into `out`. Frame path. */
export function at(_sky: GemSky, _g: Gem, _out: Vec2): Vec2 {
  return notPorted('GemSky.at')
}

/** The gems; with her chest at `her` (a record read at once, never kept; null: none), the nearest
 *  within `reach` (the one the hand button would catch) glows gold with a little hand over it. Frame path. */
export function draw(_sky: GemSky, _r: Quads.Quads, _her: Readonly<Vec2> | null = null, _reach = 0, _time = 0): void {
  return notPorted('GemSky.draw')
}
