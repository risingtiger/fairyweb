// Port of FairyWings/Game/Prizes/Wings.swift
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import type * as Spring from '../../engine/core/spring'
import type * as Quads from '../../engine/render/quads'
import type * as Texture from '../../engine/render/texture'
import type * as Player from '../actors/player'
import { notPorted } from '../notPorted'
import type * as FlightAbility from './flightAbility'
import type * as WingStyle from './wingStyle'

/** Spec 10.10. */
export const Tuning = {
  /**
   * Presence eases toward 1 when worn and 0 when put away at these rates (per second), snapping
   * when this close.
   */
  growRate: 7,
  shrinkRate: 10,
  snap: 0.002,
  /** Pop spring (grow = presence × (1 + 0.06 pop)) and its kick on every equip. */
  popStiffness: 170,
  popDamping: 11,
  popKick: -4.5,
  popGrow: 0.06,
  /** Flap rate and depth ease toward the mode at min(1, this × dt). */
  modeEase: 6,
  /** Glee (celebration sheen) eases at this rate. */
  gleeRate: 3,
  /** The body bobs this much with the beat while flying, world units. */
  bob: 9,
  /** The downstroke glitter comes off her back at this offset (behind her), world units. */
  flapBehind: 145,
  flapBelow: 5,
  /** Fade-out strips at the bottom of the cropped far wing. */
  fadeStrips: 3,
} as const

/** A flap mode: beats per second and depth (fraction of the sweep). Shared constants, never edited. */
export type FlapMode = {
  readonly rate: number
  readonly depth: number
}

/** The flap modes (Swift `FlapMode.celebrating` …). */
export const FlapMode = {
  celebrating: { rate: 7.5, depth: 0.50 } as FlapMode,
  climbing: { rate: 7.5, depth: 0.44 } as FlapMode,
  diving: { rate: 2.2, depth: 0.30 } as FlapMode,
  airborne: { rate: 2.6, depth: 0.28 } as FlapMode,
  walking: { rate: 1.2, depth: 0.16 } as FlapMode,
  standing: { rate: 0.7, depth: 0.12 } as FlapMode,
} as const

/** One style's loaded sheet and frame. */
export type Art = {
  readonly sheet: SpriteSheet.SpriteSheet
  readonly frame: number
}

/**
 * Her wardrobe of wings and the pair she wears (spec 3.6, 10.10): which pairs she owns, which one
 * is on (or put away), the flight it gives, and how it flaps, grows in, shines and bobs her body.
 *
 * Per step: `update(wings, dt, player)` after the player steps; set the player's flight from
 * `flight(wings)` before her step. Per frame: `Player.updatePose(player, alpha, bodyLift(wings,
 * player))`, then `draw(wings, r, player)` between her shadow and her body. Fields the Swift marks
 * `private(set)` are read only outside this module.
 */
export type Wings = {
  /** Pairs she owns, best tier first. */
  owned: WingStyle.WingStyle[]
  /** A pair is on (false = put away, or none owned). */
  worn: boolean
  /** Index into `WingStyle.all` of the pair on (or last on), null if none yet. */
  styleIndex: number | null
  /** 0 (gone) … 1 (fully grown in). */
  presence: number
  readonly pop: Spring.Spring
  /** The current beat (eased toward `mode`), and its phase in radians (0..<2π). */
  rate: number
  depth: number
  phase: number
  /** What the beat is easing toward. */
  mode: FlapMode
  /** The ceremony's joyful flutter and strong sheen. */
  celebrating: boolean
  glee: number
  /**
   * Each downstroke while flying or celebrating (fully grown in): FLAP_GLITTER at (x, y),
   * mirrored by `facing`. Set once at load.
   */
  onFlap: ((x: number, y: number, facing: number) => void) | null
  // + private state (the arts, the sheen clock)
}

/**
 * A wardrobe drawn with `arts` (aligned with `WingStyle.all`, padded with nulls; empty = draws nothing).
 *
 * Defaults: owned []; worn false; styleIndex null; presence 0; pop a `Spring(Tuning.popStiffness,
 * Tuning.popDamping)`; rate, depth and mode `FlapMode.standing`; phase 0; celebrating false; glee 0;
 * onFlap null.
 */
export function create(arts: readonly (Art | null)[] = []): Wings {
  void arts
  return notPorted('Wings.init')
}

/** Loads every style's sheet, aligned with `WingStyle.all` (load time). */
export function loadArts(loader: Texture.Loader): Promise<(Art | null)[]> {
  void loader
  return notPorted('Wings.loadArts')
}

/** The pair on (or the one fading out after being put away), or null. */
export function style(wings: Wings): WingStyle.WingStyle | null {
  void wings
  return notPorted('Wings.style')
}

/** The flight the worn pair gives (null when none is worn). */
export function flight(wings: Wings): FlightAbility.FlightAbility | null {
  void wings
  return notPorted('Wings.flight')
}

/** The loaded art of a style (null if not loaded). */
export function art(wings: Wings, style: WingStyle.WingStyle): Art | null {
  void [wings, style]
  return notPorted('Wings.art')
}

/**
 * She picks up a pair: added to the wardrobe and put on, unless she's wearing a better tier.
 * Returns true if she's now wearing it (the game shows a poof and updates the HUD badge).
 */
export function earn(wings: Wings, id: string): boolean {
  void [wings, id]
  return notPorted('Wings.earn')
}

/**
 * The wings button (spec 10.10): the next owned pair (best tier first), then put away, then
 * round again. Returns true if anything changed (the game shows a poof at
 * (x − facing × 40, y − 150) and updates the badge). The caller ignores it during the ceremony.
 */
export function cycle(wings: Wings): boolean {
  void wings
  return notPorted('Wings.cycle')
}

/** Takes them all away (a new game). */
export function reset(wings: Wings): void {
  void wings
  return notPorted('Wings.reset')
}

/** The ceremony's fast, joyful flutter and stronger sheen. */
export function celebrate(wings: Wings, on: boolean): void {
  void [wings, on]
  return notPorted('Wings.celebrate')
}

/**
 * The flap mode for what she's doing now (spec 10.10 table): one of the shared `FlapMode`
 * constants. Running low on flight doesn't change the beat (a frantic flutter shook her about);
 * the game pulses lights round her instead.
 */
export function flapMode(wings: Wings, player: Player.Player): FlapMode {
  void [wings, player]
  return notPorted('Wings.flapMode')
}

/** One step: presence, beat, sheen; fires `onFlap` on downstrokes. */
export function update(wings: Wings, dt: number, player: Player.Player): void {
  void [wings, dt, player]
  return notPorted('Wings.update')
}

/** How far the wing beat lifts her body this frame (while flying or levitating), world units. */
export function bodyLift(wings: Wings, player: Player.Player): number {
  void [wings, player]
  return notPorted('Wings.bodyLift')
}

/**
 * Draws the pair on her back (far half, then near half; each tinted, then its sheen), using
 * her pose from `Player.updatePose`. `flash` adds a white-hot flash (e.g. the ceremony's).
 */
export function draw(wings: Wings, r: Quads.Quads, player: Player.Player, flash = 0): void {
  void [wings, r, player, flash]
  return notPorted('Wings.draw')
}

/**
 * Draws the pair with its roots at (rootX, rootY) (the far half's root `farOffset` sheet pixels
 * away, `scale` world units a pixel: a body drawn from another sheet, like Level 4's fight
 * frames), facing ±1, turned `turn` radians with the body's lean. Swift `draw(_:root:scale:…)`.
 */
export function drawRoot(
  wings: Wings, r: Quads.Quads, rootX: number, rootY: number, scale: number, facing: number, opacity = 1,
  poseFlash = 0, flash = 0, turn = 0,
): void {
  void [wings, r, rootX, rootY, scale, facing, opacity, poseFlash, flash, turn]
  return notPorted('Wings.drawRoot')
}
