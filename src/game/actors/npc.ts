// Port of FairyWings/Game/Actors/Npc.swift
// SKELETON: signatures only
// `ElfPose`, `ElfMove` and `ElfRig`, declared in Npc.swift, have members of their own:
// actors/elfPose.ts, actors/elfMove.ts, actors/elfRig.ts.
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Spring from '../../engine/core/spring'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as ElfMove from './elfMove'
import * as ElfPose from './elfPose'
import * as ElfRig from './elfRig'
import type * as Player from './player'

/** Spec 5.1. */
export const Tuning = {
  /** World units per sheet pixel (both sheets). */
  scale: 0.5,
  /** The usual idle poses he cycles through while she's busy. */
  usualPoses: [ElfPose.ElfPose.ponder, ElfPose.ElfPose.smile] as readonly ElfPose.ElfPose[],
  /**
   * Once she has done nothing for this long he's waiting on her: his book comes out, and he
   * takes turns reading it and his usual poses until she does something, seconds.
   */
  readAfter: 15,
  /**
   * Each pose is held for a random 6–11 s. A change of held pose blends over this long: the
   * new pose at full opacity on top, the old one fading out underneath (never two
   * see-through bodies), seconds.
   */
  holdTime: closed(6, 11),
  poseBlend: 0.2,
  /**
   * Between idling and a move (and between moves) he snaps: a moving body cross-faded
   * against a standing one shows two of him.
   */
  moveBlend: 0,
  /** Greeting shows the wave for this long each time it turns on, seconds. */
  greetFor: 5,
  /** Settle spring (a little dip as his weight shifts) and its kicks. */
  settleStiffness: 170,
  settleDamping: 13,
  /** Kick on a pose change (not given by the spec; a small dip), and on turning to look. */
  poseKick: 0.7,
  lookKick: 0.25,
  /** He turns to look only if the point is further than this on the other side, world units. */
  lookDistance: 60,
  /** Walking: arrival distance; stop/take-off this far before a gap edge, land this far past. */
  arrive: 16,
  edgeMargin: 45,
  /** Run (not walk) above this speed; animation rates speed / these. */
  runAbove: 420,
  runRate: 750,
  walkRate: 260,
  /** Leap: duration 0.45 + across / 1500 s, height 110 + 0.3 × across. */
  leapBase: 0.45,
  leapPerUnit: 1.0 / 1500,
  leapHeight: 110,
  leapHeightPerUnit: 0.3,
  /**
   * Follow: sets off beyond this distance (overhead: the smaller one); catch-up speed floor
   * and per unit of distance.
   */
  followSetOff: 170,
  followSetOffOverhead: 90,
  followMinSpeed: 260,
  followPerDistance: 2.4,
  /**
   * Once he has set off he keeps going until she has stopped: while she moves faster than
   * this he runs (or walks) alongside at his place behind her instead of stopping there and
   * setting off again 170 units later, which flickered between standing and running
   * several times a second. Units/s.
   */
  followLeaderMoving: 40,
  /** Slowest the walk cycle plays while he keeps pace with a slow leader, as a speed, units/s. */
  followPaceFloor: 160,
  /** She counts as overhead when flying or her feet are above this, world y. */
  overheadAbove: -380,
  /** Chatter: bounce frequency, talk ease rate (per second). */
  chatterFrequency: 8.5,
  talkEase: 6,
  /** Shadow width; fades as he rises over this height. */
  shadowWidth: 180,
  shadowFade: 700,
  /** RNG seed (starting pose and hold times). */
  seed: 5,
  /** His throwing hand relative to his feet (x × facing), world units (spec 8.3). */
  hand: { x: 128, y: -216 } as const,
  /**
   * Between his shoulder blades, where wings fasten, relative to his feet (x × facing:
   * behind him), world units.
   */
  back: { x: -16, y: -190 } as const,
  /**
   * Flying (once he has wings): above this speed he flies in the fast, stretched-out
   * pose unless he's mostly climbing; the clip plays at speed / this, units/s.
   */
  flyFastAbove: 600,
  flyRate: 500,
  /**
   * Leading (spec 8.1, 8.4): run speed, "far" as a fraction of the view width, wave while
   * waiting (s), wait before fetching (s), fetch speed, beckon wave and time (s).
   */
  leadSpeed: 640,
  leadFar: 0.36,
  leadWave: 0.5,
  leadWaitFor: 2.5,
  fetchSpeed: 980,
  beckonWave: 1.2,
  beckonFor: 1.2,
} as const

/** What he shows: a held idle pose or a moves clip. */
export type Showing = { kind: 'pose'; pose: ElfPose.ElfPose } | { kind: 'move'; move: ElfMove.ElfMove }

/** Where he is in leading her (spec 8.4). */
export type LeadState = 'run' | 'wait' | 'fetch' | 'beckon'

/**
 * What happened this step while leading.
 * - fetched: he ran back to fetch her and now beckons (the game has Twinkle look curious for 0.8 s).
 * - reachedGoal: he's at the goal and she's close: the story moves on (to seeking).
 */
export type LeadEvent = 'fetched' | 'reachedGoal'

/**
 * What `draw` lays down now, bottom to top (Swift's `layers` tuple): the previous look fading out
 * underneath while a pose blend runs (`under`, null otherwise, with its opacity) and the current
 * look on top, **always fully opaque**.
 */
export type Layers = {
  under: Showing | null
  underOpacity: number
  topOpacity: number
}

/**
 * The elf boy (spec 5.1): a full NPC with a behaviour API so stories can script him — idle poses,
 * greeting and waving, talking, looking, walking and leaping gaps, following, hopping, the toss.
 *
 * Per step: call the behaviours you want (`walkTo`, `follow`, `lookAt`, …), then `update(npc, dt)`.
 * Per frame: `drawShadow`, `draw`. Fields the Swift marks `private(set)` are read only outside
 * this module.
 */
export type Npc = {
  x: number
  y: number
  prevX: number
  prevY: number
  vy: number
  /** +1 right, −1 left. */
  facing: number
  /** Speed he moved at this step (for the camera-free follow maths), units/s. */
  vx: number
  showing: Showing
  /**
   * Set by the story while she's near: shows the wave for 5 s each time it turns on. Change it
   * with `setGreeting` (it had a `didSet`).
   */
  readonly greeting: boolean
  /**
   * Seconds she has done nothing (no controls, no reading finger); the game sets it every step.
   * Past `Tuning.readAfter` he's waiting on her and reads his book now and then. Writable.
   */
  herIdle: number
  /** True while one of his lines plays (the chatter bounce). */
  talking: boolean
  talkAmount: number
  readonly settle: Spring.Spring
  time: number
  /** The terrain (for gaps and his shadow). */
  readonly terrain: Terrain.Terrain
  /** Where he is in leading her. */
  leadState: LeadState
  // Look
  readonly rig: ElfRig.ElfRig
  readonly idleSheet: SpriteSheet.SpriteSheet | null
  readonly movesSheet: SpriteSheet.SpriteSheet | null
  // + private state
}

/**
 * The elf at (x, 0) facing `facing`, drawn from the two sheets if given.
 *
 * Defaults: y, prevY, vy, vx 0; prevX = x; showing a pose: one of `Tuning.usualPoses` picked by his
 * seeded RNG (as are the hold times); greeting false; herIdle 0; talking false; talkAmount 0; settle a
 * `Spring(Tuning.settleStiffness, Tuning.settleDamping)`; time 0; leadState 'run'.
 */
export function create(
  x: number, facing: number, terrain: Terrain.Terrain, rig: ElfRig.ElfRig = ElfRig.spec,
  idle: SpriteSheet.SpriteSheet | null = null, moves: SpriteSheet.SpriteSheet | null = null,
): Npc {
  void [x, facing, terrain, rig, idle, moves]
  return notPorted('Npc.init')
}

/** The elf drawn from loaded sheets, his rig read from them. Swift `Npc(x:facing:terrain:idle:moves:)`. */
export function createSheets(
  x: number, facing: number, terrain: Terrain.Terrain, idle: SpriteSheet.SpriteSheet, moves: SpriteSheet.SpriteSheet,
): Npc {
  void [x, facing, terrain, idle, moves]
  return notPorted('Npc.initSheets')
}

/** Sets `greeting` (the Swift `didSet`: turning it on restarts the 5 s wave). */
export function setGreeting(npc: Npc, on: boolean): void {
  void [npc, on]
  return notPorted('Npc.setGreeting')
}

/** Puts him at (x, 0) standing. */
export function reset(npc: Npc, x: number, facing: number): void {
  void [npc, x, facing]
  return notPorted('Npc.reset')
}

// Behaviours

/**
 * Plays a moves-sheet clip (cross-fading from idling, or a hard cut from another move).
 * One-shot clips return him to idling when they finish; looping ones run until `stand`.
 */
export function play(npc: Npc, move: ElfMove.ElfMove, rate = 1, restart = false): void {
  void [npc, move, rate, restart]
  return notPorted('Npc.play')
}

/** The throw (tossing the sentence). His hand is at `handPoint`. */
export function toss(npc: Npc): void {
  void npc
  return notPorted('Npc.toss')
}

/** Where his throwing hand is, world units, into `out`. Frame path. */
export function handPoint(npc: Npc, out: Vec2): Vec2 {
  void [npc, out]
  return notPorted('Npc.handPoint')
}

/** Where wings fasten on his back, world units, into `out` (drawn between steps: `backPointAlpha`). Frame path. */
export function backPoint(npc: Npc, out: Vec2): Vec2 {
  void [npc, out]
  return notPorted('Npc.backPoint')
}

/** His back between the last two steps (drawing), into `out`. Swift `backPoint(alpha:)`. Frame path. */
export function backPointAlpha(npc: Npc, alpha: number, out: Vec2): Vec2 {
  void [npc, alpha, out]
  return notPorted('Npc.backPointAlpha')
}

/** Holds the waving pose for `seconds` (extends to the longer of the current and new wave). */
export function wave(npc: Npc, seconds: number): void {
  void [npc, seconds]
  return notPorted('Npc.wave')
}

/** He's talking (drives the chatter bounce). */
export function talk(npc: Npc, on: boolean): void {
  void [npc, on]
  return notPorted('Npc.talk')
}

/** Turns to face x if it's more than 60 units away on the other side (not mid-leap). */
export function lookAt(npc: Npc, tx: number): void {
  void [npc, tx]
  return notPorted('Npc.lookAt')
}

/** True if no gap lies between him and x (he could walk there without leaping). */
export function canWalkTo(npc: Npc, tx: number): boolean {
  void [npc, tx]
  return notPorted('Npc.canWalkTo')
}

/**
 * Walks (or runs, above 420 units/s) toward x for one step, leaping any gap on the way.
 * Returns true on arrival (then he stands). If x is inside a gap he waits at its edge.
 */
export function walkTo(npc: Npc, tx: number, dt: number, speed: number): boolean {
  void [npc, tx, dt, speed]
  return notPorted('Npc.walkTo')
}

/**
 * Follows a leader (spec 5.1): behind her (or right underneath when she's overhead), setting
 * off once she's more than 170 away (90 overhead), catching up at
 * min(speed, |her vx| + max(260, distance × 2.4)), then standing and looking at her.
 *
 * Hysteresis: once he has set off he only stands again when he's at his place **and** she
 * has stopped (below `followLeaderMoving`); while she keeps moving he keeps pace at his place,
 * in the walk or run cycle, so he never flickers between standing and running.
 * Swift `follow(x:vx:facing:overhead:dt:behind:speed:)`.
 */
export function followX(
  npc: Npc, x: number, vx: number, facing: number, overhead: boolean, dt: number, behind = 240, speed = 980,
): void {
  void [npc, x, vx, facing, overhead, dt, behind, speed]
  return notPorted('Npc.followX')
}

/**
 * Follows the fairy; `underneath` null (the default) means "she's flying or high up". Swift's
 * default sits before the required `dt`: pass null for it.
 */
export function follow(
  npc: Npc, player: Player.Player, underneath: boolean | null = null, dt: number, behind = 240, speed = 980,
): void {
  void [npc, player, underneath, dt, behind, speed]
  return notPorted('Npc.follow')
}

/** Starts leading from the running state. */
export function startLead(npc: Npc): void {
  void npc
  return notPorted('Npc.startLead')
}

/**
 * Leads her toward `goal` for one step (spec 8.4): runs ahead (leaping gaps) at 640, waits
 * waving when she falls behind or a gap still lies between them, runs back at 980 to fetch
 * her if she dawdles, beckons, then runs on. `viewWidth` sets how far ahead is "far"
 * (0.36 of it). Returns what happened this step, or null.
 */
export function lead(npc: Npc, player: Player.Player, goal: number, dt: number, viewWidth: number): LeadEvent | null {
  void [npc, player, goal, dt, viewWidth]
  return notPorted('Npc.lead')
}

/**
 * Flies toward (tx, ty) for one step at up to `speed` (once he has wings — the story draws
 * them), facing the way he goes, in the fly clip (the fast one when he's mostly going sideways
 * quickly). Nothing holds him up there but his wings: gaps and the ground don't matter. Call it
 * every step with a point moving along a path to follow it smoothly. Returns true once there.
 */
export function flyTo(npc: Npc, tx: number, ty: number, dt: number, speed: number): boolean {
  void [npc, tx, ty, dt, speed]
  return notPorted('Npc.flyTo')
}

/**
 * A cutscene puts him at (tx, ty) this step without choosing his clip (it shows its own: the
 * dragon fights' throws and tumbles). Nothing holds him up there but the cutscene.
 */
export function place(npc: Npc, tx: number, ty: number): void {
  void [npc, tx, ty]
  return notPorted('Npc.place')
}

/** A hop for joy: up at `speed`, down under `gravity`, `land` on touching the ground. */
export function hop(npc: Npc, speed: number, gravity: number): void {
  void [npc, speed, gravity]
  return notPorted('Npc.hop')
}

/** Above the ground, rising, or mid-leap. */
export function airborne(npc: Npc): boolean {
  void npc
  return notPorted('Npc.airborne')
}

/** Mid-leap over a gap. */
export function isLeaping(npc: Npc): boolean {
  void npc
  return notPorted('Npc.isLeaping')
}

/** Stops a looping move and cross-fades back to idling (not mid-leap or mid-hop). */
export function stand(npc: Npc): void {
  void npc
  return notPorted('Npc.stand')
}

// Step

/**
 * One step: leaps, hops, idle poses, waving, talking, the settle spring. Call it after this
 * step's behaviours, so what they asked for shows in the same step.
 */
export function update(npc: Npc, dt: number): void {
  void [npc, dt]
  return notPorted('Npc.update')
}

// Drawing

/**
 * His shadow on the ground (only where there's ground under him; it stays on the grass when
 * he hops). Draw before him.
 */
export function drawShadow(npc: Npc, r: Quads.Quads, alpha: number): void {
  void [npc, r, alpha]
  return notPorted('Npc.drawShadow')
}

/** What `draw` lays down now (see `Layers`), into `out`. Frame path. */
export function layers(npc: Npc, out: Layers): Layers {
  void [npc, out]
  return notPorted('Npc.layers')
}

/**
 * Draws him. After a change of held pose the old pose fades out underneath the new one,
 * which is drawn at full opacity; moves snap.
 */
export function draw(npc: Npc, r: Quads.Quads, alpha: number): void {
  void [npc, r, alpha]
  return notPorted('Npc.draw')
}

/**
 * Draws him in a frame of another sheet drawn like his own (the castle's hover loop), with
 * his chatter bounce. Swift `draw(_:alpha:sheet:frame:)`.
 */
export function drawSheet(npc: Npc, r: Quads.Quads, alpha: number, sheet: SpriteSheet.SpriteSheet, frame: number): void {
  void [npc, r, alpha, sheet, frame]
  return notPorted('Npc.drawSheet')
}
