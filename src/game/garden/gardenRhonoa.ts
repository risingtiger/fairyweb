// Level 5 (The Castle Gardens): Rhonoa standing, talking, munching carrots, and cheering on the lawn.
// Reuses the existing `sprites/rhonoa/rhonoa` sprite sheet (`stand`, `talk-1`, `talk-2`, `cheer`,
// and optional `eat-1`, `eat-2`) with a clean procedural stand-in when headless.
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { f32, f32Add, lerp, sat, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'

export type Pose = 'stand' | 'eat' | 'cheer'

export const Tuning = {
  /** World width of Rhonoa's 640×640 cell on the castle garden lawn (fits beside Crystal & Twinkle). */
  width: 560,
  /** Ground socket offset in sheet pixels (from rhonoa.json: [0, 157]). */
  groundOffsetY: 157,
  /** Fallback horn tip offset, fractions of `width` from her middle. */
  hornFallback: { x: 0.24, y: -0.26 } as Readonly<Vec2>,
  /** Talk mouth chatter fps. */
  talkFps: 6,
  /** Munching bob speed (rad/s). */
  munchRate: 11,
} as const

export type GardenRhonoa = {
  /** Feet position on the lawn (world units, y = 0 at grass line). */
  x: number
  y: number
  facing: number
  pose: Pose
  talking: boolean
  /** 0 … 1: how brightly her rainbow horn glows (builds as she eats carrots!). */
  hornGlow: number
  /** Seconds in the current pose. */
  poseTime: number
  time: number
  // Private sheet frames and sockets.
  readonly sheet: SpriteSheet.SpriteSheet | null
  readonly eatSheet: SpriteSheet.SpriteSheet | null
  readonly fStand: number | null
  readonly fTalk: readonly number[]
  readonly fEat: readonly number[]
  readonly fCheer: number | null
  readonly hornSocket: number | null
  readonly groundSocket: number | null
  readonly eatHornSocket: number | null
  readonly eatGroundSocket: number | null
}

export function create(
  sheet: SpriteSheet.SpriteSheet | null, eatSheet: SpriteSheet.SpriteSheet | null = null, x = 0, y = 0, facing = 1,
): GardenRhonoa {
  const f = (s: SpriteSheet.SpriteSheet | null, name: string): number | null => (s === null ? null : SpriteSheet.frame(s, name))
  const collect = (s: SpriteSheet.SpriteSheet | null, names: readonly string[]): number[] => {
    const out: number[] = []
    for (const n of names) {
      const id = f(s, n)
      if (id !== null) out.push(id)
    }
    return out
  }
  const eatSource = eatSheet ?? sheet
  return {
    x, y, facing, pose: 'stand', talking: false, hornGlow: 0, poseTime: 0, time: 0,
    sheet,
    eatSheet,
    fStand: f(sheet, 'stand') ?? f(sheet, 'fly-1'),
    fTalk: collect(sheet, ['talk-1', 'talk-2']),
    fEat: collect(eatSource, ['eat-1', 'eat-2']),
    fCheer: f(sheet, 'cheer') ?? f(sheet, 'fight-1'),
    hornSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'horn'),
    groundSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'ground'),
    eatHornSocket: eatSheet === null ? null : SpriteSheet.socketID(eatSheet, 'horn'),
    eatGroundSocket: eatSheet === null ? null : SpriteSheet.socketID(eatSheet, 'ground'),
  }
}

export function setPose(rh: GardenRhonoa, pose: Pose): void {
  if (rh.pose === pose) return
  rh.pose = pose
  rh.poseTime = 0
}

export function update(rh: GardenRhonoa, dt: number): void {
  rh.time = f32Add(rh.time, dt)
  rh.poseTime = f32Add(rh.poseTime, dt)
}

function usingEatSheet(rh: GardenRhonoa): boolean {
  return rh.pose === 'eat' && rh.eatSheet !== null && rh.fEat.length > 0
}

function activeSheet(rh: GardenRhonoa): SpriteSheet.SpriteSheet | null {
  return usingEatSheet(rh) ? rh.eatSheet : rh.sheet
}

function activeFrame(rh: GardenRhonoa): number | null {
  switch (rh.pose) {
    case 'cheer':
      return rh.fCheer ?? rh.fStand
    case 'eat':
      if (rh.fEat.length > 0) return rh.fEat[Math.trunc(f32(rh.poseTime * 4)) % rh.fEat.length]!
      if (rh.fTalk.length > 0) return rh.fTalk[Math.trunc(f32(rh.poseTime * 6)) % rh.fTalk.length]!
      return rh.fStand
    case 'stand':
      if (rh.talking && rh.fTalk.length > 0) return rh.fTalk[Math.trunc(f32(rh.time * Tuning.talkFps)) % rh.fTalk.length]!
      return rh.fStand
  }
}

const sock: Vec2 = { x: 0, y: 0 }

/** Rhonoa's visual middle (her sprite pivot) above her feet (x, y). */
function middleY(rh: GardenRhonoa, f: number | null): number {
  const sheet = activeSheet(rh)
  if (sheet !== null) {
    const k = Tuning.width / sheet.cellW
    let g: number = Tuning.groundOffsetY
    const gSock = usingEatSheet(rh) ? rh.eatGroundSocket : rh.groundSocket
    if (gSock !== null && f !== null && SpriteSheet.socket(sheet, gSock, f, sock)) g = sock.y
    return rh.y - g * k
  }
  return rh.y - 138
}

/** World position of the tip of Rhonoa's rainbow horn, into `out`. Frame path. */
export function hornTip(rh: GardenRhonoa, out: Vec2): Vec2 {
  const f = activeFrame(rh)
  const midY = middleY(rh, f)
  const sheet = activeSheet(rh)
  const hSock = usingEatSheet(rh) ? rh.eatHornSocket : rh.hornSocket
  if (sheet !== null && hSock !== null && f !== null && SpriteSheet.socket(sheet, hSock, f, sock)) {
    const k = Tuning.width / sheet.cellW
    out.x = rh.x + sock.x * k * rh.facing
    out.y = midY + sock.y * k
    return out
  }
  out.x = rh.x + Tuning.hornFallback.x * Tuning.width * rh.facing
  out.y = midY + Tuning.hornFallback.y * Tuning.width
  return out
}

const SHADOW = Color.rgba(40, 62, 48, 0.28)
const HORN_RING = Color.rgba(255, 244, 196, 0.9)
const HORN_HALO = Color.rgba(255, 224, 255, 0.65)
const RAINBOW_GLOW: readonly Color.Color[] = [0, 1, 2, 3, 4, 5].map((i) => Color.hsl(i / 6, 0.95, 0.68))
const WHITE = Color.rgb(252, 250, 255)
const SHADE = Color.rgb(220, 206, 244)
const MANE = Color.rgb(70, 46, 60)
const hornAt: Vec2 = { x: 0, y: 0 }

export function draw(rh: GardenRhonoa, r: Quads.Quads, _alpha: number): void {
  const f = activeFrame(rh)
  const midY = middleY(rh, f)
  // Soft ground shadow beneath hooves.
  Quads.shape(r, Shape.disc, rh.x, rh.y + 4, 240, 36, SHADOW, 1, Blend.alpha, 0.85)

  // Gentle breathing, joyful munch squash, or cheer lift.
  let sx = 1
  let sy = 1
  let dy = 0
  let rot = 0
  if (rh.pose === 'eat') {
    const chew = Math.sin(rh.poseTime * Tuning.munchRate)
    sx = 1 + 0.045 * chew
    sy = 1 - 0.045 * chew
    dy = 6 * Math.abs(chew)
    rot = 0.04 * chew * rh.facing
  } else if (rh.pose === 'cheer') {
    const hop = Math.abs(Math.sin(rh.poseTime * 4.5))
    dy = -26 * hop
    rot = -0.05 * hop * rh.facing
  } else {
    const breath = Math.sin(rh.time * 2.2)
    sy = 1 + 0.012 * breath
    sx = 1 - 0.008 * breath
  }

  const sheet = activeSheet(rh)
  if (sheet !== null && f !== null) {
    const k = Tuning.width / sheet.cellW
    Quads.spriteScaled(r, sheet, f, rh.x, midY + dy, k * sx * rh.facing, k * sy, Color.WHITE, 1, Blend.alpha, rot)
  } else {
    drawStandIn(rh, r, rh.x, midY + dy, 0.7 * Tuning.width)
  }

  // Rainbow horn glow (brightens with every carrot crunch and peaks during the rainbow arch!).
  const g = sat(rh.hornGlow)
  if (g > 0.01) {
    hornTip(rh, hornAt)
    const pulse = 1 + 0.16 * Math.sin(rh.time * 9)
    const size = lerp(55, 220, g) * pulse
    const idx = Math.trunc(rh.time * 6) % RAINBOW_GLOW.length
    Quads.shape(r, Shape.glow, hornAt.x, hornAt.y + dy, size * 1.4, size * 1.4, RAINBOW_GLOW[idx]!, 1, Blend.additive, 0.45 * g)
    Quads.shape(r, Shape.glow, hornAt.x, hornAt.y + dy, size, size, HORN_HALO, 1, Blend.additive, 0.65 * g)
    Quads.shape(r, Shape.star, hornAt.x, hornAt.y + dy, size * 0.55, size * 0.55, HORN_RING, 1, Blend.additive, 0.85 * g, rh.time * 2.2)
  }
}

function disc(
  r: Quads.Quads, x: number, y: number, w: number, f: number, dx: number, dy: number, dw: number, dh: number,
  c: Color.Color, rot = 0,
): void {
  Quads.shape(r, Shape.disc, x + dx * w * f, y + dy * w, dw * w, dh * w, c, 1, Blend.alpha, 0.94, rot * f)
}

function bar(
  r: Quads.Quads, x: number, y: number, w: number, f: number, dx: number, dy: number, dw: number, dh: number,
  c: Color.Color, rot = 0,
): void {
  Quads.shape(r, Shape.box, x + dx * w * f, y + dy * w, dw * w, dh * w, c, 1, Blend.alpha, 0.92, rot * f)
}

function drawStandIn(rh: GardenRhonoa, r: Quads.Quads, x: number, y: number, w: number): void {
  const f = rh.facing
  const wingBeat = Math.sin(TAU * 1.4 * rh.time) * 0.12
  disc(r, x, y, w, f, -0.08, -0.16, 0.46, 0.16, SHADE, 0.85 + wingBeat)
  disc(r, x, y, w, f, -0.35, 0.05, 0.22, 0.09, MANE, 0.4)
  bar(r, x, y, w, f, 0.14, 0.22, 0.055, 0.22, SHADE)
  bar(r, x, y, w, f, -0.16, 0.22, 0.055, 0.22, SHADE)
  disc(r, x, y, w, f, -0.02, 0.03, 0.52, 0.24, WHITE)
  bar(r, x, y, w, f, 0.18, 0.23, 0.06, 0.22, WHITE)
  bar(r, x, y, w, f, -0.12, 0.23, 0.06, 0.22, WHITE)
  disc(r, x, y, w, f, 0.21, -0.11, 0.14, 0.28, WHITE, 0.35)
  disc(r, x, y, w, f, 0.31, -0.25, 0.22, 0.13, WHITE, 0.2)
  disc(r, x, y, w, f, 0.13, -0.18, 0.085, 0.24, MANE, 0.45)
  disc(r, x, y, w, f, -0.1, -0.2, 0.56, 0.18, WHITE, 0.95 + wingBeat)
  for (let k = 0; k < 6; k++) {
    const u = (k + 0.5) / 6
    bar(r, x, y, w, f, 0.31 + 0.14 * u, -0.32 - 0.15 * u, 0.042, 0.048 * (1 - 0.7 * u), RAINBOW_GLOW[k]!, -0.78)
  }
}
