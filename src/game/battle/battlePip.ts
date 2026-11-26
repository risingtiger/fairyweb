// Port of FairyWings/Game/Battle/BattleFriends.swift (BattlePip)
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import * as GameLoop from '../../engine/core/gameLoop'
import { f32, f32Add, fract, lerp, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend } from '../../engine/render/shape'
import * as ElfMove from '../actors/elfMove'
import * as Npc from '../actors/npc'
import * as CloudPip from '../clouds/cloudPip'
import * as Glide from '../clouds/glide'
import * as HoverLoop from '../clouds/hoverLoop'

/**
 * Pip in the dragon fights (docs/level4/DESIGN.md §3.3): the game's `Npc`, flying side-on with
 * his emerald wings on his back. He hovers in his place beside Crystal (his hover loop), flies in
 * to throw a glowing magic seed at the dragon (his fight frames once they're painted, his throw
 * clip until then), tumbles when the fire catches him and cheers when it's down. The story moves
 * him; this keeps his wings beating and draws him.
 */
export type BattlePip = {
  readonly elf: Npc.Npc
  /** What he shows now. Change it with `show` (writing it skips the pose's start). */
  pose: Pose
  /** He faces left (the end of the final dragon, in the ring round the light); else right, at the dragon. */
  facesLeft: boolean
  /** Read only. */
  poseTime: number
  /** Where he hovers when nothing moves him, feet. Read only. */
  readonly home: Vec2
  /** He turns head over heels as he tumbles (radians; only his painted frames can show it). Read only. */
  spin: number
  // Private state.
  readonly wings: SpriteSheet.SpriteSheet | null
  readonly hover: HoverLoop.HoverLoop | null
  readonly hoverSheet: SpriteSheet.SpriteSheet | null
  readonly hoverBack: number | null
  /** His fight frames (`pip-fight`: drawn like his own sheets, at his scale). */
  readonly fight: SpriteSheet.SpriteSheet | null
  readonly fightBack: number | null
  readonly fightHand: number | null
  readonly fReady: number | null
  readonly fHurt: number | null
  readonly fCheer: number | null
  readonly fThrow: readonly number[]
  readonly fTumble: readonly number[]
  glide: Glide.Glide | null
  flap: number
  time: number
}

/** What he shows now. */
export type Pose = 'flying' | 'ready' | 'throwing' | 'hurt' | 'tumbling' | 'cheering'

export function create(
  elf: Npc.Npc, wings: SpriteSheet.SpriteSheet | null, hover: SpriteSheet.SpriteSheet | null, fight: SpriteSheet.SpriteSheet | null,
): BattlePip {
  const loop = HoverLoop.create(hover, 406)
  return {
    elf, pose: 'flying', facesLeft: false, poseTime: 0, home: { x: 0, y: 0 }, spin: 0,
    wings, hover: loop, hoverSheet: loop === null ? null : hover,
    hoverBack: hover !== null ? SpriteSheet.socketID(hover, 'back') : null,
    fight,
    fightBack: fight !== null ? SpriteSheet.socketID(fight, 'back') : null,
    fightHand: fight !== null ? SpriteSheet.socketID(fight, 'hand') : null,
    fReady: fight !== null ? SpriteSheet.frame(fight, 'ready') : null,
    fHurt: fight !== null ? SpriteSheet.frame(fight, 'hurt') : null,
    fCheer: fight !== null ? SpriteSheet.frame(fight, 'cheer') : null,
    fThrow: frames(fight, 'throw', 3),
    fTumble: frames(fight, 'tumble', 2),
    glide: null, flap: 0, time: 0,
  }
}

/** Frames `<prefix>-1` … `<prefix>-n` that are there (Swift's `compactMap`). Load time. */
function frames(sheet: SpriteSheet.SpriteSheet | null, prefix: string, n: number): number[] {
  const out: number[] = []
  if (sheet === null) return out
  for (let i = 1; i <= n; i++) {
    const f = SpriteSheet.frame(sheet, `${prefix}-${i}`)
    if (f !== null) out.push(f)
  }
  return out
}

/** `elf.x`. */
export function x(p: BattlePip): number {
  return p.elf.x
}

/** `elf.y`. */
export function y(p: BattlePip): number {
  return p.elf.y
}

/** His feet, into `out`. */
export function feet(p: BattlePip, out: Vec2): Vec2 {
  out.x = p.elf.x
  out.y = p.elf.y
  return out
}

/** His chest (what the fire hits, where things he's given go), world units, into `out`. Frame path. */
export function chest(p: BattlePip, out: Vec2): Vec2 {
  out.x = p.elf.x
  out.y = p.elf.y - 160
  return out
}

const socketAt: Vec2 = { x: 0, y: 0 }

/** His throwing hand, world units, into `out`: where the seed leaves it (his painted throw, else his clip's). */
export function hand(p: BattlePip, out: Vec2): Vec2 {
  const id = p.fightHand
  if (p.fight === null || p.fThrow.length !== 3 || id === null || !SpriteSheet.socket(p.fight, id, p.fThrow[1], socketAt)) {
    return Npc.handPoint(p.elf, out)
  }
  out.x = p.elf.x + socketAt.x * Npc.Tuning.scale * p.elf.facing
  out.y = p.elf.y + socketAt.y * Npc.Tuning.scale
  return out
}

/** His tumble is painted (the frames turn him over; nothing else needs to). */
export function paintedTumble(p: BattlePip): boolean {
  return p.fTumble.length > 0
}

/** On his way somewhere. */
export function moving(p: BattlePip): boolean {
  return p.glide !== null
}

/** Puts him hovering at `at` (feet) at once. */
export function put(p: BattlePip, atX: number, atY: number): void {
  p.home.x = atX
  p.home.y = atY
  p.glide = null
  snap(p, atX, atY, GameLoop.dt)
  Npc.lookAt(p.elf, atX + 1000)
}

/** Flies him to `to` (feet) in `time` seconds; he hovers there. */
export function fly(p: BattlePip, toX: number, toY: number, time: number, arc = 0): void {
  p.glide = Glide.create(p.elf.x, p.elf.y, toX, toY, time, arc)
  p.home.x = toX
  p.home.y = toY
}

/** Hovers in a place that moves (flying along with the others): `p` unless he's gliding. */
export function hold(p: BattlePip, atX: number, atY: number): void {
  if (p.glide !== null) return
  p.home.x = atX
  p.home.y = atY
}

/** Shows `pose` from now. */
export function show(p: BattlePip, pose: Pose): void {
  if (pose === p.pose) return
  p.pose = pose
  p.poseTime = 0
  if (pose === 'throwing' && p.fThrow.length < 3) Npc.toss(p.elf)
  if (pose === 'tumbling' && p.fTumble.length === 0) Npc.play(p.elf, ElfMove.ElfMove.fall)
}

const glideAt: Vec2 = { x: 0, y: 0 }

/** One step. `carried` (a fall or a rescue: pass the fall's own `feet` record, read at once and
 *  never kept) puts his feet there instead of his own flight. Frame path. */
export function update(p: BattlePip, dt: number, carried: Readonly<Vec2> | null = null, spin = 0): void {
  p.time += dt
  p.poseTime = f32Add(p.poseTime, dt)
  p.flap = fract(p.flap + 4.5 * dt)
  if (p.hover !== null) HoverLoop.step(p.hover, dt)
  p.spin = p.fTumble.length === 0 ? spin : 0
  if (carried !== null) {
    Npc.place(p.elf, carried.x, carried.y)
  } else if (p.glide !== null) {
    const g = p.glide
    Glide.step(g, dt, glideAt)
    snap(p, glideAt.x, glideAt.y, dt)
    if (Glide.done(g)) p.glide = null
  } else if (p.pose === 'throwing' || p.pose === 'hurt' || p.pose === 'cheering') {
    // Held still so his throw (or cheer) plays out; bobbing gently.
    Npc.place(p.elf, p.home.x, p.home.y - 12 * Math.sin(2.4 * p.time + 2.2))
  } else {
    snap(p, p.home.x, p.home.y - 12 * Math.sin(2.4 * p.time + 2.2), dt)
  }
  if (p.pose !== 'tumbling' && p.pose !== 'hurt') Npc.lookAt(p.elf, p.elf.x + (p.facesLeft ? -1000 : 1000))
  Npc.update(p.elf, dt)
}

function snap(p: BattlePip, tx: number, ty: number, dt: number): void {
  const dx = tx - p.elf.x
  const dy = ty - p.elf.y
  Npc.flyTo(p.elf, tx, ty, dt, Math.sqrt(dx * dx + dy * dy) / dt + 10)
}

// MARK: Drawing

/** The fight frame he shows now, if painted. */
function fightFrame(p: BattlePip): number | null {
  switch (p.pose) {
    case 'flying':
      return null
    case 'ready':
      return p.fReady
    case 'throwing':
      if (p.fThrow.length !== 3) return null
      return p.fThrow[Math.min(2, Math.trunc(f32(p.poseTime * 8)))]
    case 'hurt':
      return p.fHurt
    case 'tumbling':
      return p.fTumble.length === 0 ? null : p.fTumble[Math.trunc(f32(p.poseTime * 6)) % p.fTumble.length]
    case 'cheering':
      return p.fCheer
  }
}

const back: Vec2 = { x: 0, y: 0 }

/** His wings on his back, then him. Frame path. */
export function draw(p: BattlePip, r: Quads.Quads, alpha: number): void {
  const elf = p.elf
  const px = lerp(elf.prevX, elf.x, alpha)
  const py = lerp(elf.prevY, elf.y, alpha)
  const fl = 1 - 0.22 * (0.5 + 0.5 * Math.sin(TAU * p.flap))
  const wingScale = CloudPip.Tuning.sideWingsScale
  const f = p.fight !== null ? fightFrame(p) : null
  if (p.fight !== null && f !== null) {
    drawFight(p, r, p.fight, f, px, py, fl, alpha)
    return
  }
  const still = p.glide === null && p.pose === 'flying'
  if (still && p.hoverSheet !== null && p.hover !== null) {
    const sheet = p.hoverSheet
    const frame = HoverLoop.frame(p.hover)
    Npc.backPointAlpha(elf, alpha, back)
    if (p.hoverBack !== null && SpriteSheet.socket(sheet, p.hoverBack, frame, socketAt)) {
      back.x = px + socketAt.x * Npc.Tuning.scale * elf.facing
      back.y = py + socketAt.y * Npc.Tuning.scale
    }
    if (p.wings !== null) {
      Quads.spriteScaled(r, p.wings, 0, back.x, back.y, wingScale * fl * elf.facing, wingScale)
    }
    Npc.drawSheet(elf, r, alpha, sheet, frame)
    return
  }
  if (p.wings !== null && p.pose !== 'tumbling') {
    Npc.backPointAlpha(elf, alpha, back)
    Quads.spriteScaled(r, p.wings, 0, back.x, back.y, wingScale * fl * elf.facing, wingScale)
  }
  Npc.draw(elf, r, alpha)
}

/** His painted fight frame `f`, his wings on its back socket (turned with his tumble). */
function drawFight(
  p: BattlePip, r: Quads.Quads, fight: SpriteSheet.SpriteSheet, f: number, px: number, py: number, fl: number, alpha: number,
): void {
  const elf = p.elf
  const wingScale = CloudPip.Tuning.sideWingsScale
  Npc.backPointAlpha(elf, alpha, back)
  if (p.fightBack !== null && SpriteSheet.socket(fight, p.fightBack, f, socketAt)) {
    // CloudPip.swift's `rotate(_:by:)`, written out.
    const vx = socketAt.x * Npc.Tuning.scale * elf.facing
    const vy = socketAt.y * Npc.Tuning.scale
    if (p.spin === 0) {
      back.x = px + vx
      back.y = py + vy
    } else {
      const s = Math.sin(p.spin)
      const c = Math.cos(p.spin)
      back.x = px + (vx * c - vy * s)
      back.y = py + (vx * s + vy * c)
    }
  }
  if (p.wings !== null && p.pose !== 'tumbling') {
    Quads.spriteScaled(r, p.wings, 0, back.x, back.y, wingScale * fl * elf.facing, wingScale, Color.WHITE, 1,
      Blend.alpha, p.spin)
  }
  Quads.spriteScaled(r, fight, f, px, py, Npc.Tuning.scale * elf.facing, Npc.Tuning.scale, Color.WHITE, 1, Blend.alpha,
    p.spin)
}
