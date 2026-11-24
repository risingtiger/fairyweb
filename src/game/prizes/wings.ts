// Port of FairyWings/Game/Prizes/Wings.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Spring from '../../engine/core/spring'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Texture from '../../engine/render/texture'
import * as Player from '../actors/player'
import type * as FlightAbility from './flightAbility'
import * as WingStyle from './wingStyle'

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
  readonly owned: readonly WingStyle.WingStyle[]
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
  // Private state (this module only).
  sheenTime: number
  /** Aligned with `WingStyle.all`. */
  readonly arts: readonly (Art | null)[]
}

/**
 * A wardrobe drawn with `arts` (aligned with `WingStyle.all`, padded with nulls; empty = draws nothing).
 *
 * Defaults: owned []; worn false; styleIndex null; presence 0; pop a `Spring(Tuning.popStiffness,
 * Tuning.popDamping)`; rate, depth and mode `FlapMode.standing`; phase 0; celebrating false; glee 0;
 * onFlap null.
 */
export function create(arts: readonly (Art | null)[] = []): Wings {
  const a = [...arts]
  while (a.length < WingStyle.all.length) a.push(null)
  return {
    owned: [], worn: false, styleIndex: null, presence: 0, pop: Spring.create(Tuning.popStiffness, Tuning.popDamping),
    rate: FlapMode.standing.rate, depth: FlapMode.standing.depth, phase: 0, mode: FlapMode.standing, celebrating: false,
    glee: 0, onFlap: null, sheenTime: 0, arts: a,
  }
}

/** Loads every style's sheet, aligned with `WingStyle.all` (load time). */
export async function loadArts(loader: Texture.Loader): Promise<(Art | null)[]> {
  return Promise.all(WingStyle.all.map(async (s): Promise<Art | null> => {
    const sheet = await SpriteSheet.load(loader, `${s.subdirectory}/${s.sheet}`)
    return { sheet, frame: SpriteSheet.frame(sheet, s.frame) ?? 0 }
  }))
}

/** The pair on (or the one fading out after being put away), or null. */
export function style(wings: Wings): WingStyle.WingStyle | null {
  return wings.styleIndex === null ? null : WingStyle.all[wings.styleIndex]
}

/** The flight the worn pair gives (null when none is worn). */
export function flight(wings: Wings): FlightAbility.FlightAbility | null {
  if (!wings.worn) return null
  const s = style(wings)
  return s === null ? null : s.flight
}

/** The loaded art of a style (null if not loaded). */
export function art(wings: Wings, style: WingStyle.WingStyle): Art | null {
  const i = WingStyle.all.indexOf(style)
  if (i < 0) return null
  return wings.arts[i]
}

/**
 * She picks up a pair: added to the wardrobe and put on, unless she's wearing a better tier.
 * Returns true if she's now wearing it (the game shows a poof and updates the HUD badge).
 */
export function earn(wings: Wings, id: string): boolean {
  const pair = WingStyle.named(id)
  if (pair === null) return false
  const index = WingStyle.all.indexOf(pair)
  if (index < 0) return false
  if (!wings.owned.includes(pair)) {
    const owned = ownedList(wings)
    owned.push(pair)
    owned.sort((a, b) => b.tier - a.tier)
  }
  const current = style(wings)
  if (wings.worn && current !== null && current.tier > pair.tier) return false
  if (wings.worn && wings.styleIndex === index) return true
  wear(wings, index)
  return true
}

/**
 * The wings button (spec 10.10): the next owned pair (best tier first), then put away, then
 * round again. Returns true if anything changed (the game shows a poof at
 * (x − facing × 40, y − 150) and updates the badge). The caller ignores it during the ceremony.
 */
export function cycle(wings: Wings): boolean {
  if (wings.owned.length === 0) return false
  const current = style(wings)
  const i = current === null ? -1 : wings.owned.indexOf(current)
  if (wings.worn && i >= 0) {
    const next = i + 1 < wings.owned.length ? WingStyle.all.indexOf(wings.owned[i + 1]) : -1
    if (next >= 0) {
      wear(wings, next)
    } else {
      wings.worn = false
    }
    return true
  }
  const first = WingStyle.all.indexOf(wings.owned[0])
  if (first >= 0) wear(wings, first)
  return true
}

/** Takes them all away (a new game). */
export function reset(wings: Wings): void {
  ownedList(wings).length = 0
  wings.worn = false
  wings.styleIndex = null
  wings.presence = 0
  wings.celebrating = false
  wings.glee = 0
}

/** The ceremony's fast, joyful flutter and stronger sheen. */
export function celebrate(wings: Wings, on: boolean): void {
  wings.celebrating = on
}

/** `owned` as this module writes it (Swift's `private(set)`). */
function ownedList(wings: Wings): WingStyle.WingStyle[] {
  return wings.owned as WingStyle.WingStyle[]
}

function wear(wings: Wings, index: number): void {
  if (wings.styleIndex !== index) wings.presence = 0
  wings.styleIndex = index
  wings.worn = true
  Spring.kick(wings.pop, Tuning.popKick)
}

/**
 * The flap mode for what she's doing now (spec 10.10 table): one of the shared `FlapMode`
 * constants. Running low on flight doesn't change the beat (a frantic flutter shook her about);
 * the game pulses lights round her instead.
 */
export function flapMode(wings: Wings, player: Player.Player): FlapMode {
  if (wings.celebrating) return FlapMode.celebrating
  if (player.flying) return player.flyEffort > 0 ? FlapMode.diving : FlapMode.climbing
  if (!player.grounded) return FlapMode.airborne
  return Math.abs(player.vx) > 20 ? FlapMode.walking : FlapMode.standing
}

/** Scratch for the frame path. */
const back: Vec2 = { x: 0, y: 0 }
const nearRoot: Vec2 = { x: 0, y: 0 }
const farRoot: Vec2 = { x: 0, y: 0 }

/** One step: presence, beat, sheen; fires `onFlap` on downstrokes. */
export function update(wings: Wings, dt: number, player: Player.Player): void {
  const target = wings.worn ? 1 : 0
  const k = wings.worn ? Tuning.growRate : Tuning.shrinkRate
  wings.presence += (target - wings.presence) * Math.min(1, k * dt)
  if (Math.abs(target - wings.presence) < Tuning.snap) wings.presence = target
  Spring.update(wings.pop, dt)

  wings.mode = flapMode(wings, player)
  const e = Math.min(1, Tuning.modeEase * dt)
  wings.rate += (wings.mode.rate - wings.rate) * e
  wings.depth += (wings.mode.depth - wings.depth) * e
  const before = wings.phase
  wings.phase += dt * wings.rate * TAU
  if ((player.flying || wings.celebrating) && wings.presence > 0.9 && before < Math.PI && wings.phase >= Math.PI) {
    Player.backPoint(player, back)
    if (wings.onFlap !== null) {
      wings.onFlap(back.x - player.facing * Tuning.flapBehind, back.y + Tuning.flapBelow, player.facing)
    }
  }
  if (wings.phase >= TAU) wings.phase -= TAU
  wings.glee += ((wings.celebrating ? 1 : 0) - wings.glee) * Math.min(1, Tuning.gleeRate * dt)
  wings.sheenTime += dt
}

/** How far the wing beat lifts her body this frame (while flying or levitating), world units. */
export function bodyLift(wings: Wings, player: Player.Player): number {
  return (player.flying || player.levitating) ? Math.sin(wings.phase) * Tuning.bob * wings.presence : 0
}

/**
 * Draws the pair on her back (far half, then near half; each tinted, then its sheen), using
 * her pose from `Player.updatePose`. `flash` adds a white-hot flash (e.g. the ceremony's).
 */
export function draw(wings: Wings, r: Quads.Quads, player: Player.Player, flash = 0): void {
  const s = style(wings)
  if (s === null) return
  const pose = player.pose
  Player.backSocket(player, back)
  Player.socketPoint(player, back.x, back.y, 0, 0, nearRoot)
  Player.socketPoint(player, back.x, back.y, s.farOffset.x, s.farOffset.y, farRoot)
  drawPair(wings, r, nearRoot.x, nearRoot.y, farRoot.x, farRoot.y, pose.facing, pose.opacity, pose.flash, flash, 0)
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
  const s = style(wings)
  if (s === null) return
  // root + rotate(farOffset × scale (x mirrored by facing), by: turn), written out (CloudPip's `rotate`).
  let ox = s.farOffset.x * scale * facing
  let oy = s.farOffset.y * scale
  if (turn !== 0) {
    const sn = Math.sin(turn)
    const cs = Math.cos(turn)
    const rx = ox * cs - oy * sn
    oy = ox * sn + oy * cs
    ox = rx
  }
  drawPair(wings, r, rootX, rootY, rootX + ox, rootY + oy, facing, opacity, poseFlash, flash, turn)
}

/** Scratch tint for the far half: rgb(shade, shade, shade + 8). */
const farTint = Color.rgb(0, 0, 0)

function drawPair(
  wings: Wings, r: Quads.Quads, nearX: number, nearY: number, farX: number, farY: number, f: number,
  bodyOpacity: number, poseFlash: number, flash: number, turn: number,
): void {
  const s = style(wings)
  const i = wings.styleIndex
  if (!(wings.presence > 0.001) || s === null || i === null) return
  const art = wings.arts[i]
  if (art === null) return
  const grow = wings.presence * (1 + Tuning.popGrow * wings.pop.value)
  const sweep = 1 - wings.depth * (0.5 - 0.5 * Math.cos(wings.phase))
  const swing = Math.sin(wings.phase) * 0.12 * wings.depth
  const tall = 1 - 0.06 * (1 - sweep)
  const opacity = Math.min(1, 1.4 * wings.presence) * bodyOpacity
  const fl = Math.max(flash, poseFlash, 0.8 * (1 - wings.presence))
  const t = wings.sheenTime
  const sheen = 0.1 + 0.08 * Math.sin(2.3 * t) + wings.glee * (0.3 + 0.15 * Math.sin(9 * t))
  const sheenAlpha = Math.min(1, sheen * wings.presence) * bodyOpacity
  const shade = s.farShade
  Color.set(farTint, shade / 255, shade / 255, Math.min(255, shade + 8) / 255, 1)

  // Far half: right of the root, cropped above its bottom, fading out.
  setHalf(farGeo, art, true, s.far.scale * grow, sweep, tall, f, (s.far.tilt + swing) * f + turn, farX, farY)
  const keep = art.sheet.pivotY + s.farCut
  drawFar(r, farGeo, keep, s.farCutFade, farTint, opacity, fl, Blend.alpha)
  drawFar(r, farGeo, keep, s.farCutFade, s.sheen, sheenAlpha, 0, Blend.additive)

  // Near half: left of the root, whole height.
  setHalf(nearGeo, art, false, s.near.scale * grow, sweep, tall, f, (s.near.tilt - swing) * f + turn, nearX, nearY)
  const h = art.sheet.cellH
  band(r, nearGeo, 0, h, Color.WHITE, opacity, fl, Blend.alpha)
  band(r, nearGeo, 0, h, s.sheen, sheenAlpha, 0, Blend.additive)
}

function drawFar(
  r: Quads.Quads, g: HalfGeometry, keep: number, fade: number, tint: Color.Color, alpha: number, flash: number,
  blend: Blend,
): void {
  const solid = Math.max(0, keep - fade)
  band(r, g, 0, solid, tint, alpha, flash, blend)
  const n = Tuning.fadeStrips
  const step = (keep - solid) / n
  if (!(step > 0)) return
  for (let k = 0; k < n; k++) {
    const a = solid + k * step
    const fadeK = 1 - (k + 0.5) / n
    band(r, g, a, a + step, tint, alpha * fadeK, flash, blend)
  }
}

/**
 * How one half of the wing image maps onto the world: columns of the sheet on one side of the
 * root, scaled and rotated about the root. Swift's private `HalfGeometry`; two kept records,
 * refilled by `setHalf` for each draw.
 */
type HalfGeometry = {
  art: Art | null
  far: boolean
  /** World units per wing pixel across (signed by facing, narrowed by the sweep) and down. */
  wx: number
  wy: number
  rotation: number
  rootX: number
  rootY: number
  /** Column range in sheet pixels. */
  c0: number
  c1: number
}

const farGeo: HalfGeometry = { art: null, far: true, wx: 0, wy: 0, rotation: 0, rootX: 0, rootY: 0, c0: 0, c1: 0 }
const nearGeo: HalfGeometry = { art: null, far: false, wx: 0, wy: 0, rotation: 0, rootX: 0, rootY: 0, c0: 0, c1: 0 }

/** Swift `HalfGeometry.init(art:far:scale:sweep:tall:facing:rotation:root:)`, into `g`. */
function setHalf(
  g: HalfGeometry, art: Art, far: boolean, scale: number, sweep: number, tall: number, facing: number,
  rotation: number, rootX: number, rootY: number,
): void {
  g.art = art
  g.far = far
  g.wx = scale * sweep * facing
  g.wy = scale * tall
  g.rotation = rotation
  g.rootX = rootX
  g.rootY = rootY
  const px = art.sheet.pivotX
  g.c0 = far ? px : 0
  g.c1 = far ? art.sheet.cellW : px
}

/** Draws rows [a, b] (sheet pixels from the cell top) of this half. */
function band(
  r: Quads.Quads, g: HalfGeometry, a: number, b: number, color: Color.Color, alpha: number, flash: number, blend: Blend,
): void {
  const art = g.art
  if (art === null || !(b > a) || !(color.a * alpha > 0.001)) return
  const sheet = art.sheet
  const cellW = sheet.cellW
  const cellH = sheet.cellH
  const py = sheet.pivotY
  const w = (g.c1 - g.c0) * g.wx
  const h = (b - a) * g.wy
  // From the root to the quad's centre, before rotating: the near half lies behind the
  // root (−x for a right-facing fairy), the far half in front.
  const ox = g.far ? w / 2 : -w / 2
  const oy = ((a + b) / 2 - py) * g.wy
  const s = Math.sin(g.rotation)
  const c = Math.cos(g.rotation)
  const cx = g.rootX + ox * c - oy * s
  const cy = g.rootY + ox * s + oy * c
  const fr = sheet.frames[art.frame]
  const du = fr.u1 - fr.u0
  const dv = fr.v1 - fr.v0
  Quads.quad(r, Shape.texture, cx, cy, w, h, g.rotation, 0, fr.u0 + du * g.c0 / cellW, fr.v0 + dv * a / cellH,
    fr.u0 + du * g.c1 / cellW, fr.v0 + dv * b / cellH, color, alpha, blend, flash, sheet.texture)
}
