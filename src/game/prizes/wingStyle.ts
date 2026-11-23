// Port of FairyWings/Game/Prizes/WingStyle.swift
// SKELETON: signatures only
// (the styles are data, ported in full)
// `FlightAbility`, declared in WingStyle.swift, has members of its own: prizes/flightAbility.ts.
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import { notPorted } from '../notPorted'
import * as FlightAbility from './flightAbility'

/**
 * How one half of the pair is drawn: size (world units per wing-sheet pixel) and resting tilt
 * (radians, mirrored when she faces left). Swift `WingStyle.Half`.
 */
export type Half = {
  readonly scale: number
  readonly tilt: number
}

/**
 * One pair of wings as data (spec 3.6, 10.10): which sheet, how the two halves attach and flap,
 * their colours, and the flight they give. Styles are shared constants: compare with `===`
 * (Swift `==`).
 */
export type WingStyle = {
  /** "purple", "rainbow". */
  readonly id: string
  /** Shown on the HUD badge. */
  readonly name: string
  /** Higher is better: picking up a pair equips it unless she wears a better tier. */
  readonly tier: number
  /** The sheet (`sheet.json` in `subdirectory`) and its single frame. */
  readonly sheet: string
  readonly subdirectory: string
  readonly frame: string
  /** The big wing (left of the root) and the small far wing (right of the root). */
  readonly near: Half
  readonly far: Half
  /** The far wing's root sits this far from her back socket, body-sheet pixels. */
  readonly farOffset: Readonly<Vec2>
  /** The far wing is tinted rgb(shade, shade, shade + 8). */
  readonly farShade: number
  /**
   * The far wing is cropped `farCut` pixels from its root (negative = above it) and its bottom
   * fades out over `farCutFade` pixels.
   */
  readonly farCut: number
  readonly farCutFade: number
  /** Additive sheen over the wings, and the glow round the floating charm. */
  readonly sheen: Color.Color
  readonly glow: Color.Color
  /** The floating charm's size, world units per wing-sheet pixel. */
  readonly charmScale: number
  /** What wearing them gives. */
  readonly flight: FlightAbility.FlightAbility
}

/** Purple Wings: tier 1, 3 s flights, ceiling y = −720 (spec 3.6). */
export const purple: WingStyle = {
  id: 'purple', name: 'Purple Wings', tier: 1,
  sheet: 'wings-purple', subdirectory: 'sprites/wings-purple', frame: 'w01',
  near: { scale: 0.40, tilt: 0.22 }, far: { scale: 0.46, tilt: -0.30 },
  farOffset: { x: 12, y: -16 }, farShade: 232, farCut: -8, farCutFade: 30,
  sheen: Color.rgb(235, 220, 255), glow: Color.rgb(150, 90, 240), charmScale: 0.26,
  flight: FlightAbility.create(-720, 3),
}

/** Rainbow Wings: tier 2, unlimited flight up to the world ceiling (spec 3.6). */
export const rainbow: WingStyle = {
  id: 'rainbow', name: 'Rainbow Wings', tier: 2,
  sheet: 'wings', subdirectory: 'sprites/wings', frame: 'w03',
  near: { scale: 0.94, tilt: 0.24 }, far: { scale: 1.26, tilt: -0.62 },
  farOffset: { x: 18, y: -26 }, farShade: 228, farCut: -10, farCutFade: 40,
  sheen: Color.rgb(255, 230, 255), glow: Color.rgb(236, 90, 210), charmScale: 0.50,
  flight: FlightAbility.create(-2160, null),
}

/** Every style, lowest tier first. */
export const all: readonly WingStyle[] = [purple, rainbow]

/** A style by id, or null. */
export function named(id: string): WingStyle | null {
  void id
  return notPorted('WingStyle.named')
}
