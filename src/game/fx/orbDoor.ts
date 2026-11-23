// Port of FairyWings/Game/FX/OrbDoor.swift
// SKELETON: signatures only

// The door out of every level: an arched frame of glowing orbs with two leaves of smaller orbs
// inside, standing on the exit island. A catch opens it: the leaves swing back on their hinges and
// the doorway shows the dark space between worlds beyond, swirling with light; she walks into it.
//
// Drawn in the world view with its bottom middle on (x, y). `drawAura` is the big soft light round
// it, for a glow layer; `draw` is the door itself (crisp orbs, inline). The exit sets `open`
// (0 shut … 1 wide open) and `hint` (0 … 1: the bubble with a catching hand in the doorway, and a
// brighter pulse, while she stands by it).

import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as ObjectArt from './objectArt'

/** Tunables. */
export const Tuning = {
  /** The arch's outer width and height, world units (she's about 380 tall). */
  width: 330,
  height: 520,
  /** Frame orbs sit this far apart along the arch, and their size, world units. */
  frameSpacing: 34,
  frameOrb: 64,
  /** The leaves' orbs: grid spacing, inset from the frame, size, world units. */
  leafSpacing: 40,
  leafInset: 38,
  leafOrb: 42,
  /** The orbs' halo falloff (negative = denser, so they read against the bright sky). */
  halo: -0.6,
  /** The leaves' hinges sit this far inside the frame's outer edge, world units. */
  hingeInset: 22,
  /** A leaf swings back this far when fully open, radians (it shows nearly edge-on). */
  leafSwing: 1.35,
  /** How many orbs spiral into the open portal. */
  vortexOrbs: 28,
  /** Light rays fanning out of the open door. */
  rays: 7,
  /** The hint bubble floats in the doorway this far up it (fraction of the height), and its size,
   *  world units. */
  hintUp: 0.62,
  hintSize: 110,
  /** What shows through the open doorway: the space between worlds. */
  beyond: Color.rgb(36, 12, 70),
  /** The frame's colours drift through these hues (turns): violet to pink. */
  hueBase: 0.78,
  hueRange: 0.14,
} as const

export type OrbDoor = {
  /** Frame orb centres, relative to the bottom middle (y up is negative): up the left pillar, over
   *  the arch, down the right pillar. Made once. */
  readonly frame: readonly Vec2[]
  /** Leaf orb centres (relative, shut) and which leaf each belongs to (−1 left, +1 right). */
  readonly leaf: readonly Vec2[]
  readonly leafSide: readonly number[]
  /** 0 shut … 1 wide open. */
  open: number
  /** 0 … 1: the catch hint (bubble and pulse). */
  hint: number
  /** Extra brightness as she steps in (0 … 1). */
  glare: number
  /** Seconds of shimmer. Read only. */
  time: number
  /** The painted door (null: drawn from orbs). Set once at load. */
  art: ObjectArt.ObjectArt | null
  // + private state (leafPhase from rng seed 0xd00e, lastDt)
}

/** The painted frame's height, world units (it stands a little taller than the orb arch, whose
 *  keystone orb pokes above it). */
export const paintedHeight = 560

/** The middle of the doorway (where the portal swirls), relative to the bottom middle. The Swift
 *  static computed `middle` is a constant, so it is one here (read `OrbDoor.middle.y`). */
export const middle: Readonly<Vec2> = { x: 0, y: -0.47 * Tuning.height }

/** Lays out the frame and leaf orbs. Load time. */
export function create(): OrbDoor {
  return notPorted('OrbDoor.create')
}

/** One step of shimmer. */
export function update(_door: OrbDoor, _dt: number): void {
  return notPorted('OrbDoor.update')
}

/** The big soft light round the door and, once it opens, the rays fanning out. Put it in a glow
 *  layer. */
export function drawAura(_door: OrbDoor, _r: Quads.Quads, _x: number, _y: number, _alpha = 1): void {
  return notPorted('OrbDoor.drawAura')
}

/** The door: its glassy body (fading as it opens), the portal behind the leaves, the leaves, the
 *  frame, and the hint bubble. */
export function draw(_door: OrbDoor, _r: Quads.Quads, _x: number, _y: number, _alpha = 1): void {
  return notPorted('OrbDoor.draw')
}
