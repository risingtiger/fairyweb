// Port of FairyWings/Game/Prizes/WingCharm.swift
// SKELETON: signatures only
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import { notPorted } from '../notPorted'
import type * as Wings from './wings'
import type * as WingStyle from './wingStyle'

/** Spec 10.11. */
export const Tuning = {
  /** Bob: ± world units at 2 rad/s. */
  bob: 18,
  /** Flap speed: base + per unit of excitement, rad/s. */
  flapBase: 5,
  flapExcited: 27,
  /** Flying away: smoothing x / y (s), sideways flutter (world units), hidden after (s). */
  awaySmoothingX: 0.9,
  awaySmoothingY: 1.1,
  awayFlutter: 30,
  awayHideAfter: 4,
  awayMaxExcite: 0.7,
  /** Emerging: grows per second, rises with this smoothing (s). */
  growRate: 1.4,
  emergeSmoothing: 0.45,
  /** Summoned: aims at her chest (this far above her feet); smoothing x / y (s); sway. */
  summonAbove: 170,
  summonSmoothingX: 0.7,
  summonSmoothingY: 1.3,
  summonSway: 110,
  summonFar: 450,
  /** Excitement rises to its target over this long, seconds. */
  exciteTime: 0.7,
  /** Touch box: |dx| < 150, |her y − 150 − charm y| < 190. */
  touchX: 150,
  touchAbove: 150,
  touchY: 190,
} as const

/**
 * A pair of wings floating in the air as a glowing pickup (spec 10.11, 10.9): it bobs and
 * flutters, can fly away to hide, emerge from a burst, get excited, be summoned to spiral down
 * to her, and be collected by touching her.
 *
 * Per step: `update(charm, dt, player)` (it checks the touch itself and calls `onCollected`).
 * Per frame: `draw(charm, r, alpha)`. Fields the Swift marks `private(set)` are read only
 * outside this module.
 */
export type WingCharm = {
  readonly style: WingStyle.WingStyle
  /** Base position (the bob is added on top), world units; last step's for interpolation. */
  x: number
  y: number
  prevX: number
  prevY: number
  /** Its own clock (starts at x × 0.001 so neighbours bob out of step). */
  time: number
  /** 0 calm … 1 thrilled. */
  excite: number
  /** 0 … 1 while it grows in after emerging. */
  grown: number
  flap: number
  /** Locked charms can't be grabbed (unless summoned). Writable. */
  locked: boolean
  /** Writable. */
  hidden: boolean
  collected: boolean
  /** Flying away to hide. */
  flying: boolean
  /** Spiralling down to her. */
  summoned: boolean
  /** Waiting where it rose to after emerging. */
  emerged: boolean
  /** If set, `excite` rises (or falls) toward it over 0.7 s (the ceremony's awaken). Writable. */
  excitement: number | null
  /** Called once when she touches it. Set once at load. */
  onCollected: ((charm: WingCharm) => void) | null
  // + private state
}

/**
 * Defaults: prevX, prevY = x, y; time x × 0.001; excite 0; grown 1; flap 0; hidden, collected, flying,
 * summoned, emerged false; excitement null; onCollected null.
 */
export function create(style: WingStyle.WingStyle, x: number, y: number, art: Wings.Art | null, locked = true): WingCharm {
  void [style, x, y, art, locked]
  return notPorted('WingCharm.init')
}

/** Where it's drawn and touch-tested: the base y plus the bob. */
export function currentY(charm: WingCharm): number {
  void charm
  return notPorted('WingCharm.currentY')
}

/** Flutters away to (x, y) and hides after 4 s. */
export function flyAway(charm: WingCharm, x: number, y: number): void {
  void [charm, x, y]
  return notPorted('WingCharm.flyAway')
}

/** Grows out of a burst at (x, y), rising to `riseTo`, locked, and waits there to be summoned. */
export function emerge(charm: WingCharm, x: number, y: number, riseTo: number): void {
  void [charm, x, y, riseTo]
  return notPorted('WingCharm.emerge')
}

/**
 * Spirals down to her (a wide lazy sway that narrows as it arrives); touching then collects it
 * even if locked.
 */
export function summon(charm: WingCharm, player: Player.Player): void {
  void [charm, player]
  return notPorted('WingCharm.summon')
}

/** True if she touches it and it can be taken (spec 10.11 "Touch"). */
export function touching(charm: WingCharm, player: Player.Player): boolean {
  void [charm, player]
  return notPorted('WingCharm.touching')
}

/** Takes it (calls `onCollected` once). */
export function collect(charm: WingCharm): void {
  void charm
  return notPorted('WingCharm.collect')
}

/** One step. With a player, a touch collects it. */
export function update(charm: WingCharm, dt: number, player: Player.Player | null): void {
  void [charm, dt, player]
  return notPorted('WingCharm.update')
}

/** Draws it (nothing while hidden or collected). */
export function draw(charm: WingCharm, r: Quads.Quads, alpha: number): void {
  void [charm, r, alpha]
  return notPorted('WingCharm.draw')
}
