// Port of FairyWings/Game/FX/OrbDoor.swift

// The door out of every level: an arched frame of glowing orbs with two leaves of smaller orbs
// inside, standing on the exit island. A catch opens it: the leaves swing back on their hinges and
// the doorway shows the dark space between worlds beyond, swirling with light; she walks into it.
//
// Drawn in the world view with its bottom middle on (x, y). `drawAura` is the big soft light round
// it, for a glow layer; `draw` is the door itself (crisp orbs, inline). The exit sets `open`
// (0 shut … 1 wide open) and `hint` (0 … 1: the bubble with a catching hand in the doorway, and a
// brighter pulse, while she stands by it).
//
// Not ported: the door drawn from orbs without the painted art (the frame and leaf orb layouts, the
// Swift's `frame`, `leaf`, `leafSide` and `leafPhase`, and that branch of `draw`): a stand-in for
// art that now exists (the objects atlas has the door). The portal, the aura, the rays and the hint
// bubble are drawn either way. `Tuning` stays whole.

import * as GameLoop from '../../engine/core/gameLoop'
import { f32Add, fract, TAU, type Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as CloudsArt from '../clouds/cloudsArt'
import type * as SkyFrame from '../clouds/skyFrame'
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
  /** 0 shut … 1 wide open. */
  open: number
  /** 0 … 1: the catch hint (bubble and pulse). */
  hint: number
  /** Extra brightness as she steps in (0 … 1). */
  glare: number
  /** Seconds of shimmer. Read only. */
  time: number
  /** The painted door (null, headless: only the portal, the aura and the hint are drawn). Set once
   *  at load. */
  art: ObjectArt.ObjectArt | null
  /** The last step's dt, to draw between steps. Private. */
  lastDt: number
}

/** The painted frame's height, world units (it stands a little taller than the orb arch, whose
 *  keystone orb pokes above it). */
export const paintedHeight = 560

/** The middle of the doorway (where the portal swirls), relative to the bottom middle. The Swift
 *  static computed `middle` is a constant, so it is one here (read `OrbDoor.middle.y`). */
export const middle: Readonly<Vec2> = { x: 0, y: -0.47 * Tuning.height }

export function create(): OrbDoor {
  // NOTE: the Swift init also lays out the orb frame and leaves (`frame`, `leaf`, `leafSide`,
  // `leafPhase`, rng seed 0xd00e) for the stand-in door; not ported (see the header).
  return { open: 0, hint: 0, glare: 0, time: 0, art: null, lastDt: GameLoop.dt }
}

// The door's colours, made once.
const AURA = Color.rgb(190, 120, 255)
const GLASS = Color.rgb(200, 150, 255)
const PORTAL = Color.rgb(190, 90, 255)
const PORTAL_HEART = Color.rgb(255, 235, 255)
const VORTEX_CORE = Color.rgb(255, 255, 255)
const HINT_GLOW = Color.rgb(255, 200, 250)
const HINT_DISC = Color.rgb(255, 255, 255)
const HINT_RING = Color.rgb(200, 120, 255)
const HINT_HAND = Color.rgb(150, 70, 230)
const HINT_SPARKLE = Color.rgb(255, 230, 255)
/** Per-frame colours (read at once by the renderer). */
const tint = Color.rgb(0, 0, 0)

/** One step of shimmer. */
export function update(door: OrbDoor, dt: number): void {
  door.lastDt = dt
  // A timer (PORTING §5): the vortex orbs wrap from the middle back to the rim (`fract`) as it
  // crosses steps of their period.
  door.time = f32Add(door.time, dt)
}

/** The big soft light round the door and, once it opens, the rays fanning out. Put it in a glow
 *  layer. */
export function drawAura(door: OrbDoor, r: Quads.Quads, x: number, y: number, alpha = 1): void {
  const t = door.time - (1 - alpha) * door.lastDt
  const w = Tuning.width
  const h = Tuning.height
  const cy = y + middle.y
  const pulse = 0.5 + 0.5 * Math.sin(3.2 * t)
  const shut = 0.45 + 0.25 * door.hint * pulse
  Quads.shape(r, Shape.glow, x, cy, 2.6 * w, 1.5 * h, AURA, shut + 0.4 * door.open, Blend.additive, 0.3)
  if (!(door.open > 0.01)) return
  const length = 620
  for (let i = 0; i < Tuning.rays; i++) {
    const a = -Math.PI / 2 + (i / (Tuning.rays - 1) - 0.5) * 2.4 + 0.08 * Math.sin(0.9 * t + i)
    Color.hslInto(tint, Tuning.hueBase + 0.1 * Math.sin(0.7 * t + i), 0.9, 0.78, (0.28 + 0.25 * door.glare) * door.open)
    Quads.shape(r, Shape.beam, x + (Math.cos(a) * length) / 2, cy + (Math.sin(a) * length) / 2, length, 170, tint, 1,
      Blend.additive, 0.4, a)
  }
}

/** The door: its glassy body (fading as it opens), the portal behind the leaves, the painted leaves
 *  and frame, and the hint bubble. */
export function draw(door: OrbDoor, r: Quads.Quads, x: number, y: number, alpha = 1): void {
  const t = door.time - (1 - alpha) * door.lastDt
  const h = Tuning.height
  const rad = Tuning.width / 2
  const springY = y - (h - rad)
  const shut = 1 - door.open
  // The doorway: shut, a pale glassy glow; open, the dark space between worlds beyond.
  if (shut > 0.01) fillDoorway(r, x, y, springY, GLASS, 0.3 * shut)
  if (door.open > 0.01) fillDoorway(r, x, y, springY, Tuning.beyond, 0.92 * door.open)
  // The portal: light swirling into the dark beyond.
  if (door.open > 0.01) drawPortal(door, r, x, y + middle.y, t)
  // NOTE: without the painted art the Swift draws the door from orbs (leaves swinging on their
  // hinges, the arched frame, the keystone and foot orbs); that stand-in is not ported, so only the
  // doorway, the portal and the hint show then (headless tests).
  if (door.art) drawPainted(door, r, door.art, x, y)
  drawHint(door, r, x, y - Tuning.hintUp * h, t)
}

function drawPortal(door: OrbDoor, r: Quads.Quads, mx: number, my: number, t: number): void {
  const w = Tuning.width
  const h = Tuning.height
  const open = door.open
  Quads.shape(r, Shape.glow, mx, my, 0.9 * w, 0.9 * h, PORTAL, 0.8 * open, Blend.additive, -0.2)
  Quads.shape(r, Shape.glow, mx, my, 0.5 * w, 0.55 * h, PORTAL_HEART, (0.5 + 0.5 * door.glare) * open, Blend.additive,
    0.2)
  for (let i = 0; i < Tuning.vortexOrbs; i++) {
    const u = fract(0.37 * i + 0.45 * t)
    const k = 1 - u
    const a = 2.4 * i + 2.6 * t + 3 * u
    const size = 12 + 30 * k
    Color.hslInto(tint, Tuning.hueBase + 0.3 * fract(0.13 * i + 0.1 * t), 0.95, 0.72, open * Math.sin(Math.PI * u))
    Quads.orb(r, mx + Math.cos(a) * k * 0.36 * w, my + Math.sin(a) * k * 0.4 * h, size, tint, 1, VORTEX_CORE, open, 0.45,
      0.2, Blend.additive)
  }
}

/** The painted leaves, swinging back on their hinges (squeezed toward them) and fading as it
 *  opens, then the frame over their edges, brightening with the hint and the glare. */
function drawPainted(door: OrbDoor, r: Quads.Quads, art: ObjectArt.ObjectArt, x: number, y: number): void {
  const k = paintedHeight / art.doorFrame.span.y
  const swing = Math.max(0.04, Math.cos(door.open * Tuning.leafSwing))
  drawLeaf(door, r, art, art.leafLeft, x, y, k, swing)
  drawLeaf(door, r, art, art.leafRight, x, y, k, swing)
  CloudsArt.atlasPart(r, art.texture, art.doorFrame, x, y, art.doorFrame.span.x * k, null, 0, Color.WHITE, 1,
    Math.min(0.5, 0.15 * door.hint + 0.35 * door.glare))
}

/** One painted leaf on its hinge (the Swift's `for leaf in [art.leafLeft, art.leafRight]`). */
function drawLeaf(
  door: OrbDoor, r: Quads.Quads, art: ObjectArt.ObjectArt, leaf: SkyFrame.SkyFrame, x: number, y: number, k: number,
  swing: number,
): void {
  if (!leaf.hasMark) return
  CloudsArt.atlasPart(r, art.texture, leaf, x + leaf.mark.x * k, y + leaf.mark.y * k, leaf.span.x * k * swing,
    leaf.span.y * k, 0, Color.WHITE, 1 - 0.55 * door.open, 0.25 * door.hint)
}

/** The arch-shaped inside of the frame filled with `color` × `alpha`: a rectangle below the spring
 *  line and a disc for the arch. */
function fillDoorway(r: Quads.Quads, x: number, y: number, springY: number, color: Color.Color, alpha: number): void {
  const inner = Tuning.width - 26
  Quads.shape(r, Shape.box, x, (y + springY) / 2, inner, y - springY, color, alpha, Blend.alpha, 0)
  Quads.shape(r, Shape.disc, x, springY, inner, inner, color, alpha, Blend.alpha, 1)
}

/** A white bubble with a catching hand in it (the touch pad's Catch icon), bobbing in the doorway:
 *  "use your catch here". */
function drawHint(door: OrbDoor, r: Quads.Quads, x: number, y: number, t: number): void {
  const hint = door.hint
  if (!(hint > 0.01)) return
  const bob = 9 * Math.sin(4 * t)
  const s = Tuning.hintSize * (0.8 + 0.2 * hint) * (1 + 0.05 * Math.sin(8 * t))
  Quads.shape(r, Shape.glow, x, y + bob, 1.9 * s, 1.9 * s, HINT_GLOW, 0.6 * hint, Blend.additive, 0.4)
  Quads.shape(r, Shape.disc, x, y + bob, s, s, HINT_DISC, 0.92 * hint, Blend.alpha, 0.85)
  Quads.shape(r, Shape.ring, x, y + bob, s, s, HINT_RING, 0.9 * hint, Blend.alpha, 0.07)
  Quads.shape(r, Shape.hand, x, y + bob, 0.6 * s, 0.6 * s, HINT_HAND, hint)
  for (let i = 0; i < 3; i++) {
    const a = 1.6 * t + (i * TAU) / 3
    const sz = 22 * (0.6 + 0.4 * Math.sin(5 * t + 2 * i))
    Quads.shape(r, Shape.sparkle, x + Math.cos(a) * 0.68 * s, y + bob + Math.sin(a) * 0.68 * s, sz, sz, HINT_SPARKLE,
      hint, Blend.additive, 0, t + i)
  }
}
