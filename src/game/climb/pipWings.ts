// Port of FairyWings/Game/Climb/PipWings.swift
// SKELETON: signatures only
// NOTE: iOS draws a procedural stand-in (leaf-green butterfly shapes) when `pip-wings.png` is not
// in the bundle; the art exists, so the stand-in and its colours (`leaf`, `leafDeep`, `gold`) and
// size (`height`) are not ported and the sheet is required. `width` stays: the glow and the
// sparkles are sized by it.
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import type * as Npc from '../actors/npc'
import type * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import type * as Perch from './perch'
import { notPorted } from '../notPorted'

/**
 * Where the wings are in their little story. Numbered in order because the Swift enum is
 * `Comparable` by raw value (`state >= .waking`, `state < .summoned`): compare the numbers.
 * - `hidden`: not there yet (before the wings perch comes in).
 * - `resting`: resting on the wings perch, glowing, riding its drift.
 * - `waking`: caught: rising above the perch and glowing brighter (the ceremony's awaken).
 * - `summoned`: gliding to her chest (the ceremony's descend).
 * - `shrinking`: they touched her: shrinking on their way to Twinkle.
 * - `keepsake`: a little glowing keepsake floating beside Twinkle.
 * - `toPip`: gliding from beside Twinkle to Pip's back, growing to full size (the finale).
 * - `worn`: fastened on Pip's back: his wings now.
 */
export const State = { hidden: 0, resting: 1, waking: 2, summoned: 3, shrinking: 4, keepsake: 5, toPip: 6, worn: 7 } as const
export type State = (typeof State)[keyof typeof State]

/** Tunables. */
export const Tuning = {
  /** Resting, the wing roots sit this far above the perch's walking surface, world units. */
  restAbove: 130,
  /** Waking, they rise to this far above it, world units, easing there over this long, s. */
  riseAbove: 330,
  riseSmoothing: 0.7,
  /**
   * Summoned, they glide to her chest with this smoothing, seconds, swaying this far either side at
   * first (narrowing as they come), world units.
   */
  glideSmoothing: 0.45,
  glideSway: 160,
  glideNarrowFor: 2.2,
  /** They touch her once within this far of her chest, world units. */
  touchWithin: 90,
  /** The sheet is drawn this many world units per sheet pixel (like the purple wings). */
  sheetScale: 0.42,
  /** Their width, world units (sizes the glow and the sparkles' circle). */
  width: 320,
  /** A keepsake is this many times their size, reached over this long, seconds. */
  keepsakeScale: 0.3,
  shrinkFor: 1.1,
  /**
   * The keepsake floats this far from Twinkle (x away from her facing, y above), world units,
   * following with this smoothing, seconds, bobbing this far, world units.
   */
  keepsakeBehind: 74,
  keepsakeAbove: -54,
  keepsakeSmoothing: 0.35,
  keepsakeBob: 9,
  /**
   * Gliding to Pip: smoothing, seconds, arcing this high at first (flattening as they come), world
   * units; they're on his back once within this far, world units.
   */
  toPipSmoothing: 0.4,
  toPipArc: 140,
  toPipArcFor: 1.2,
  fastenWithin: 24,
  /** On Pip they're this many times their full size (he's a little smaller than she is). */
  wornScale: 0.82,
  /** Flapping: beats per second resting and fully excited; how deep (0…1). */
  flapRest: 0.6,
  flapExcited: 4.5,
  flapDepth: 0.16,
  /** Cream (Pip's palette, DESIGN §9.1): the sparkles. */
  cream: Color.rgb(250, 244, 214),
  /** Their glow. */
  glow: Color.rgb(200, 255, 170),
  /** Sparkles round them. */
  sparkles: 6,
} as const

/**
 * Pip's wings (DESIGN §1 beats 7–8, §7): stuck at the very top of the tall tree, resting on the
 * golden wings perch, glowing. When Crystal catches them they rise and glow (the wing ceremony's
 * awaken), glide to her (its descend) and, at contact, shrink into a little glowing keepsake that
 * floats beside Twinkle from then on — Crystal keeps her own purple wings; these are for Pip. Back
 * at the foot of the tree (the finale) the keepsake glides over to Pip, growing back to full size,
 * and fastens on his back.
 *
 * Drawn from `sprites/pip-wings/pip-wings` (the wings sheet format, one frame `w01` with its pivot
 * at the wing roots).
 *
 * Per step: `update` (after Twinkle). Per frame: `draw` — behind the cast while they rest
 * (`inFront` false), in front of her once they wake.
 */
export type PipWings = {
  /** The art. */
  readonly sheet: SpriteSheet.SpriteSheet
  /** The sheet frame drawn (`w01`). */
  readonly frame: number
  state: State
  /** Seconds in the current state. */
  stateTime: number
  /** The wing roots now and a step ago, world units. */
  x: number
  y: number
  prevX: number
  prevY: number
  /** 0…1: how awake they are (the ceremony raises it while they wake): brighter, faster flaps. */
  excitement: number
  /** 1 full size … `keepsakeScale` as a keepsake. */
  size: number
  // + private state
}

/**
 * Pip's wings, drawn from `sheet` (frame `w01`; Swift falls back to frame 0 if it is missing).
 * Load time.
 */
export function create(_sheet: SpriteSheet.SpriteSheet): PipWings {
  return notPorted('PipWings.create')
}

/** True once they're in the world (resting or later). */
export function shown(_wings: PipWings): boolean {
  return notPorted('PipWings.shown')
}

/** Draw them in front of her (after they wake, until Pip wears them), not behind the cast. */
export function inFront(_wings: PipWings): boolean {
  return notPorted('PipWings.inFront')
}

/** They're a keepsake now (or shrinking into one). */
export function isKeepsake(_wings: PipWings): boolean {
  return notPorted('PipWings.isKeepsake')
}

/** On Pip's back. */
export function isWorn(_wings: PipWings): boolean {
  return notPorted('PipWings.isWorn')
}

// MARK: What happens to them

/** They appear resting on `perch` (the golden wings perch drifting in). */
export function rest(_wings: PipWings, _perch: Perch.Perch): void {
  return notPorted('PipWings.rest')
}

/** Caught: they rise above the perch and glow (the ceremony's awaken). */
export function wake(_wings: PipWings): void {
  return notPorted('PipWings.wake')
}

/** They glide to her chest (the ceremony's descend). */
export function summon(_wings: PipWings): void {
  return notPorted('PipWings.summon')
}

/** True once they're close enough to her chest to count as touching her. Frame path. */
export function touching(_wings: PipWings, _player: Player.Player): boolean {
  return notPorted('PipWings.touching')
}

/** They touched her (the ceremony's "collected"): they shrink into a keepsake that floats beside Twinkle. */
export function becomeKeepsake(_wings: PipWings): void {
  return notPorted('PipWings.becomeKeepsake')
}

/** They're already a keepsake floating beside Twinkle (the finale begins with them there). (Swift `startAsKeepsake(beside:)`.) */
export function startAsKeepsake(_wings: PipWings, _star: Sidekick.Sidekick): void {
  return notPorted('PipWings.startAsKeepsake')
}

/** The keepsake glides over to `elf`'s back, growing back to full size. (Swift `glide(to:)`.) */
export function glide(_wings: PipWings, _elf: Npc.Npc): void {
  return notPorted('PipWings.glide')
}

/** True once they've reached the back of whoever they glide to. Frame path. */
export function reachedWearer(_wings: PipWings): boolean {
  return notPorted('PipWings.reachedWearer')
}

/** They fasten on his back: his wings now, following him wherever he goes. */
export function fasten(_wings: PipWings): void {
  return notPorted('PipWings.fasten')
}

// MARK: Step

/** One step: ride the perch, rise, glide to her, shrink, follow Twinkle. Frame path. */
export function update(_wings: PipWings, _dt: number, _player: Player.Player, _star: Sidekick.Sidekick): void {
  return notPorted('PipWings.update')
}

// MARK: Drawing

/**
 * The wings with their glow and sparkles (world view). Worn, they follow his back exactly, between
 * steps too. Frame path.
 */
export function draw(_wings: PipWings, _r: Quads.Quads, _alpha: number): void {
  return notPorted('PipWings.draw')
}
