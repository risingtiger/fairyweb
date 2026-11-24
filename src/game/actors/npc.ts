// Port of FairyWings/Game/Actors/Npc.swift
// `ElfPose`, `ElfMove` and `ElfRig`, declared in Npc.swift, have members of their own:
// actors/elfPose.ts, actors/elfMove.ts, actors/elfRig.ts.
import * as Animator from '../../engine/anim/animator'
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import { approach, clamp, lerp } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Span from '../../engine/core/span'
import * as Spring from '../../engine/core/spring'
import * as Terrain from '../../engine/physics/terrain'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as ElfMove from './elfMove'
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
  // Private state (this module only).
  readonly rng: Rng.Rng
  usual: ElfPose.ElfPose
  holdLeft: number
  waving: boolean
  waveLeft: number
  greetStart: number
  /** He was waiting on her last step (so the book comes out the moment she goes quiet). */
  waitedBefore: boolean
  readonly anim: Animator.Animator
  hopping: boolean
  hopGravity: number
  leaping: boolean
  leapFrom: number
  leapTo: number
  leapTime: number
  leapDuration: number
  leapHeight: number
  following: boolean
  moving: boolean
  /** True between the first move of a step and `update` (see `beginStep`). */
  stepBegun: boolean
  // The cross-fade: what was shown before the last change.
  oldShowing: Showing | null
  oldFrame: number
  sinceChange: number
  fadeTime: number
  leadTime: number
}

/** `Npc` with `greeting` writable: only `setGreeting` writes it. */
type Writable = { -readonly [K in keyof Npc]: Npc[K] }

/**
 * One shared `Showing` per pose and per move: Swift's enum values cost nothing, so `showing`
 * points at these instead of a new record per change (compare with `sameShowing`).
 */
const POSE_SHOWINGS: readonly Showing[] = ElfPose.allElfPoses.map((pose) => Object.freeze({ kind: 'pose', pose }))
const MOVE_SHOWINGS: readonly Showing[] = ElfMove.allElfMoves.map((move) => Object.freeze({ kind: 'move', move }))

function poseShowing(pose: ElfPose.ElfPose): Showing {
  return POSE_SHOWINGS[pose]
}

function moveShowing(move: ElfMove.ElfMove): Showing {
  return MOVE_SHOWINGS[move]
}

/** Swift's `Showing ==`. */
function sameShowing(a: Showing, b: Showing): boolean {
  if (a.kind === 'pose') return b.kind === 'pose' && a.pose === b.pose
  return b.kind === 'move' && a.move === b.move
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
  const rng = Rng.create(Tuning.seed)
  const usual = Tuning.usualPoses[Rng.int(rng, Tuning.usualPoses.length)]
  const holdLeft = Rng.range(rng, Tuning.holdTime.lowerBound, Tuning.holdTime.upperBound)
  return {
    x, y: 0, prevX: x, prevY: 0, vy: 0, facing, vx: 0, showing: poseShowing(usual), greeting: false, herIdle: 0,
    talking: false, talkAmount: 0, settle: Spring.create(Tuning.settleStiffness, Tuning.settleDamping), time: 0,
    terrain, leadState: 'run', rig, idleSheet: idle, movesSheet: moves,
    rng, usual, holdLeft, waving: false, waveLeft: 0, greetStart: -100, waitedBefore: false,
    anim: Animator.create(rig.moves[ElfMove.ElfMove.walk]),
    hopping: false, hopGravity: 0, leaping: false, leapFrom: 0, leapTo: 0, leapTime: 0, leapDuration: 1, leapHeight: 0,
    following: false, moving: false, stepBegun: false,
    oldShowing: null, oldFrame: 0, sinceChange: 10, fadeTime: Tuning.poseBlend, leadTime: 0,
  }
}

/** The elf drawn from loaded sheets, his rig read from them. Swift `Npc(x:facing:terrain:idle:moves:)`. */
export function createSheets(
  x: number, facing: number, terrain: Terrain.Terrain, idle: SpriteSheet.SpriteSheet, moves: SpriteSheet.SpriteSheet,
): Npc {
  return create(x, facing, terrain, ElfRig.createSheets(idle, moves), idle, moves)
}

// Swift keeps him in 32-bit `Float`s. His clocks and countdowns (`time` for the greeting's 5 s,
// the pose blend, the wave, the lead's waits) run whole numbers of 1/120 s steps, which land on
// one side of their limit in `Float` and on the other in doubles; they count in 32 bits, against
// the `Float` values of their limits, to end on the same step as on iOS (see Player.step).
const f32 = Math.fround

/** Sets `greeting` (the Swift `didSet`: turning it on restarts the 5 s wave). */
export function setGreeting(npc: Npc, on: boolean): void {
  const old = npc.greeting
  ;(npc as Writable).greeting = on
  if (on && !old) npc.greetStart = npc.time
}

/** Puts him at (x, 0) standing. */
export function reset(npc: Npc, x: number, facing: number): void {
  npc.x = x
  npc.prevX = x
  npc.y = 0
  npc.prevY = 0
  npc.vy = 0
  npc.facing = facing
  npc.leaping = false
  npc.hopping = false
  npc.following = false
  npc.stepBegun = false
  show(npc, poseShowing(npc.usual), 0)
}

// Behaviours

/**
 * Plays a moves-sheet clip (cross-fading from idling, or a hard cut from another move).
 * One-shot clips return him to idling when they finish; looping ones run until `stand`.
 */
export function play(npc: Npc, move: ElfMove.ElfMove, rate = 1, restart = false): void {
  const clip = npc.rig.moves[move]
  const current = npc.showing
  if (current.kind === 'move') {
    if (current.move !== move || restart) {
      Animator.play(npc.anim, clip, true)
      npc.showing = moveShowing(move) // hard cut between moves
    }
  } else {
    Animator.play(npc.anim, clip, true)
    show(npc, moveShowing(move), Tuning.moveBlend)
  }
  npc.anim.rate = rate
}

/** The throw (tossing the sentence). His hand is at `handPoint`. */
export function toss(npc: Npc): void {
  play(npc, ElfMove.ElfMove.toss, 1, true)
}

/** Where his throwing hand is, world units, into `out`. Frame path. */
export function handPoint(npc: Npc, out: Vec2): Vec2 {
  out.x = npc.x + npc.facing * Tuning.hand.x
  out.y = npc.y + Tuning.hand.y
  return out
}

/** Where wings fasten on his back, world units, into `out` (drawn between steps: `backPointAlpha`). Frame path. */
export function backPoint(npc: Npc, out: Vec2): Vec2 {
  out.x = npc.x + npc.facing * Tuning.back.x
  out.y = npc.y + Tuning.back.y
  return out
}

/** His back between the last two steps (drawing), into `out`. Swift `backPoint(alpha:)`. Frame path. */
export function backPointAlpha(npc: Npc, alpha: number, out: Vec2): Vec2 {
  out.x = lerp(npc.prevX, npc.x, alpha) + npc.facing * Tuning.back.x
  out.y = lerp(npc.prevY, npc.y, alpha) + Tuning.back.y
  return out
}

/** Holds the waving pose for `seconds` (extends to the longer of the current and new wave). */
export function wave(npc: Npc, seconds: number): void {
  npc.waveLeft = Math.max(npc.waveLeft, f32(seconds))
}

/** He's talking (drives the chatter bounce). */
export function talk(npc: Npc, on: boolean): void {
  npc.talking = on
}

/** Turns to face x if it's more than 60 units away on the other side (not mid-leap). */
export function lookAt(npc: Npc, tx: number): void {
  if (npc.leaping) return
  const d = tx - npc.x
  if (!(Math.abs(d) > Tuning.lookDistance && (d > 0) !== (npc.facing > 0))) return
  npc.facing = d > 0 ? 1 : -1
  Spring.kick(npc.settle, Tuning.lookKick)
}

/** True if no gap lies between him and x (he could walk there without leaping). */
export function canWalkTo(npc: Npc, tx: number): boolean {
  return gapBetween(npc, npc.x, tx) === null
}

/**
 * Walks (or runs, above 420 units/s) toward x for one step, leaping any gap on the way.
 * Returns true on arrival (then he stands). If x is inside a gap he waits at its edge.
 */
export function walkTo(npc: Npc, tx: number, dt: number, speed: number): boolean {
  if (npc.leaping) return false
  let target = tx
  let arriveCounts = true
  const dir = tx >= npc.x ? 1 : -1
  const g = gapBetween(npc, npc.x, tx)
  if (g !== null) {
    const near = dir > 0 ? g.left : g.right
    const far = dir > 0 ? g.right : g.left
    const takeoff = near - dir * Tuning.edgeMargin
    if (!Span.containsStrictly(g, tx) && (tx - near) * dir > 0 && Math.abs(takeoff - npc.x) <= speed * dt + Tuning.arrive) {
      leap(npc, far + dir * Tuning.edgeMargin)
      return false
    }
    // She's over the gap (wait at its edge), or he's still on his way to the take-off.
    target = takeoff
    arriveCounts = false
  }
  const d = target - npc.x
  if (Math.abs(d) < Tuning.arrive) {
    stand(npc)
    return arriveCounts
  }
  npc.facing = d > 0 ? 1 : -1
  const stepX = npc.facing * Math.min(Math.abs(d), speed * dt)
  beginStep(npc)
  npc.x += stepX
  npc.vx = stepX / Math.max(dt, 0.0001)
  npc.moving = true
  playGait(npc, speed)
  return false
}

/** The run cycle above `runAbove`, else the walk, played at `speed` over their rates. */
function playGait(npc: Npc, speed: number): void {
  if (speed > Tuning.runAbove) {
    play(npc, ElfMove.ElfMove.run, speed / Tuning.runRate)
  } else {
    play(npc, ElfMove.ElfMove.walk, speed / Tuning.walkRate)
  }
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
  const desired = overhead ? x : x - facing * behind
  const dist = Math.abs(desired - npc.x)
  if (!npc.following && dist > (overhead ? Tuning.followSetOffOverhead : Tuning.followSetOff)) npc.following = true
  if (!npc.following) {
    if (!npc.leaping) lookAt(npc, x)
    return
  }
  const leaderMoving = Math.abs(vx) > Tuning.followLeaderMoving
  if (leaderMoving && !npc.leaping && dist < Tuning.arrive) {
    keepPace(npc, desired, Math.abs(vx), vx > 0 ? 1 : -1, dt)
    return
  }
  const s = Math.min(speed, Math.abs(vx) + Math.max(Tuning.followMinSpeed, dist * Tuning.followPerDistance))
  if (walkTo(npc, desired, dt, s)) {
    npc.following = false
    lookAt(npc, x)
  }
}

/**
 * One step at his place beside a moving leader: steps onto `tx` (it moves with her), in the
 * walk or run cycle at her pace, facing the way she goes.
 */
function keepPace(npc: Npc, tx: number, leaderSpeed: number, leaderDirection: number, dt: number): void {
  beginStep(npc)
  const d = tx - npc.x
  const stepX = (d > 0 ? 1 : -1) * Math.min(Math.abs(d), (leaderSpeed + Tuning.followMinSpeed) * dt)
  npc.x += stepX
  npc.vx = stepX / Math.max(dt, 0.0001)
  npc.facing = Math.abs(d) > 0.5 ? (d > 0 ? 1 : -1) : leaderDirection
  npc.moving = true
  playGait(npc, Math.max(leaderSpeed, Tuning.followPaceFloor))
}

/**
 * Follows the fairy; `underneath` null (the default) means "she's flying or high up". Swift's
 * default sits before the required `dt`: pass null for it.
 */
export function follow(
  npc: Npc, player: Player.Player, underneath: boolean | null = null, dt: number, behind = 240, speed = 980,
): void {
  const overhead = underneath ?? (player.flying || player.y < Tuning.overheadAbove)
  followX(npc, player.x, player.vx, player.facing, overhead, dt, behind, speed)
}

/** Starts leading from the running state. */
export function startLead(npc: Npc): void {
  npc.leadState = 'run'
  npc.leadTime = 0
}

/**
 * Leads her toward `goal` for one step (spec 8.4): runs ahead (leaping gaps) at 640, waits
 * waving when she falls behind or a gap still lies between them, runs back at 980 to fetch
 * her if she dawdles, beckons, then runs on. `viewWidth` sets how far ahead is "far"
 * (0.36 of it). Returns what happened this step, or null.
 */
export function lead(npc: Npc, player: Player.Player, goal: number, dt: number, viewWidth: number): LeadEvent | null {
  npc.leadTime = f32(npc.leadTime + f32(dt))
  const ahead = npc.x - player.x
  const far = Tuning.leadFar * viewWidth
  // A gap only holds him up while she has yet to cross it (she's behind him); if she has
  // run on ahead over it, he goes on leading.
  const gapBehind = ahead > 0 && !canWalkTo(npc, player.x)
  if (npc.x >= goal && !npc.leaping) {
    waitForHer(npc, player)
    return ahead < 0.8 * far ? 'reachedGoal' : null
  }
  switch (npc.leadState) {
    case 'run':
      if (ahead > far || (!npc.leaping && gapBehind)) {
        npc.leadState = 'wait'
        npc.leadTime = 0
        waitForHer(npc, player)
      } else {
        walkTo(npc, goal + 30, dt, Tuning.leadSpeed)
      }
      return null
    case 'wait':
      waitForHer(npc, player)
      if (gapBehind) {
        npc.leadTime = 0
      } else if (ahead < 0.6 * far) {
        npc.leadState = 'run'
        npc.leadTime = 0
      } else if (npc.leadTime >= f32(Tuning.leadWaitFor)) {
        npc.leadState = 'fetch'
        npc.leadTime = 0
      }
      return null
    case 'fetch':
      return fetchHer(npc, player, dt)
    case 'beckon':
      lookAt(npc, player.x)
      if (npc.leadTime >= f32(Tuning.beckonFor)) {
        npc.leadState = 'run'
        npc.leadTime = 0
      }
      return null
  }
}

/** Leading: he stands, looks at her and waves. */
function waitForHer(npc: Npc, player: Player.Player): void {
  stand(npc)
  lookAt(npc, player.x)
  wave(npc, Tuning.leadWave)
}

/** Leading: he runs back to her; once there he beckons ('fetched'). */
function fetchHer(npc: Npc, player: Player.Player, dt: number): LeadEvent | null {
  const arrived = walkTo(npc, player.x + 200, dt, Tuning.fetchSpeed)
  if (!(!npc.leaping && (arrived || Math.abs(npc.x - player.x) < 260))) return null
  stand(npc)
  lookAt(npc, player.x)
  wave(npc, Tuning.beckonWave)
  npc.leadState = 'beckon'
  npc.leadTime = 0
  return 'fetched'
}

/**
 * Flies toward (tx, ty) for one step at up to `speed` (once he has wings — the story draws
 * them), facing the way he goes, in the fly clip (the fast one when he's mostly going sideways
 * quickly). Nothing holds him up there but his wings: gaps and the ground don't matter. Call it
 * every step with a point moving along a path to follow it smoothly. Returns true once there.
 */
export function flyTo(npc: Npc, tx: number, ty: number, dt: number, speed: number): boolean {
  if (npc.leaping || npc.hopping) return false
  const dx = tx - npc.x
  const dy = ty - npc.y
  const dist = Math.sqrt(dx * dx + dy * dy)
  const there = dist <= speed * dt
  const k = there ? 1 : speed * dt / dist
  beginStep(npc)
  npc.x += dx * k
  npc.y += dy * k
  const step = Math.max(dt, 0.0001)
  npc.vx = dx * k / step
  npc.vy = dy * k / step
  if (Math.abs(dx) > 1) npc.facing = dx > 0 ? 1 : -1
  npc.moving = true
  const pace = dist * k / step
  const fast = pace > Tuning.flyFastAbove && Math.abs(dy) < Math.abs(dx)
  play(npc, fast ? ElfMove.ElfMove.flyFast : ElfMove.ElfMove.fly, Math.max(0.5, pace / Tuning.flyRate))
  return there
}

/**
 * A cutscene puts him at (tx, ty) this step without choosing his clip (it shows its own: the
 * dragon fights' throws and tumbles). Nothing holds him up there but the cutscene.
 */
export function place(npc: Npc, tx: number, ty: number): void {
  if (npc.leaping || npc.hopping) return
  beginStep(npc)
  npc.x = tx
  npc.y = ty
}

/** A hop for joy: up at `speed`, down under `gravity`, `land` on touching the ground. */
export function hop(npc: Npc, speed: number, gravity: number): void {
  if (npc.leaping) return
  npc.vy = -speed
  npc.hopGravity = gravity
  npc.hopping = true
  play(npc, ElfMove.ElfMove.jumpUp, 1, true)
}

/** Above the ground, rising, or mid-leap. */
export function airborne(npc: Npc): boolean {
  return npc.y < 0 || npc.vy < 0 || npc.leaping
}

/** Mid-leap over a gap. */
export function isLeaping(npc: Npc): boolean {
  return npc.leaping
}

/** Stops a looping move and cross-fades back to idling (not mid-leap or mid-hop). */
export function stand(npc: Npc): void {
  if (npc.leaping || npc.hopping) return
  npc.following = false
  if (npc.showing.kind !== 'move') return
  npc.holdLeft = Rng.range(npc.rng, Tuning.holdTime.lowerBound, Tuning.holdTime.upperBound)
  if (npc.usual === ElfPose.ElfPose.read && !waiting(npc)) pickUsual(npc)
  show(npc, poseShowing(npc.waving ? ElfPose.ElfPose.wave : npc.usual), Tuning.moveBlend)
}

// Step

/**
 * Remembers where he stood before this step moved him, for drawing between steps. The first
 * call in a step counts: behaviours that move him (`walkTo`, `follow`, `lead`) call it before
 * moving, and `update` calls it too, so either order of behaviours and `update` interpolates
 * right. `update` closes the step.
 */
function beginStep(npc: Npc): void {
  if (npc.stepBegun) return
  npc.stepBegun = true
  npc.prevX = npc.x
  npc.prevY = npc.y
}

/**
 * One step: leaps, hops, idle poses, waving, talking, the settle spring. Call it after this
 * step's behaviours, so what they asked for shows in the same step.
 */
export function update(npc: Npc, dt: number): void {
  beginStep(npc)
  const dt32 = f32(dt)
  npc.time = f32(npc.time + dt32)
  npc.sinceChange = f32(npc.sinceChange + dt32)
  if (!npc.moving) npc.vx = 0
  npc.moving = false
  npc.talkAmount = approach(npc.talkAmount, npc.talking ? 1 : 0, Tuning.talkEase * dt)
  npc.waveLeft = Math.max(0, f32(npc.waveLeft - dt32))

  if (npc.leaping) {
    stepLeap(npc, dt)
  } else if (npc.hopping) {
    stepHop(npc, dt)
  }

  // She has just gone quiet: he's waiting on her now, and out comes the book.
  const startedWaiting = waiting(npc) && !npc.waitedBefore
  npc.waitedBefore = waiting(npc)

  if (npc.showing.kind === 'move') {
    updatePlayingMove(npc, dt)
  } else {
    updateHeldPose(npc, dt, startedWaiting)
  }
  Spring.update(npc.settle, dt)
  npc.stepBegun = false
}

/** Mid-leap: along the arc, the fall frame past halfway, `land` at the far side. */
function stepLeap(npc: Npc, dt: number): void {
  npc.leapTime += dt
  const u = Math.min(1, npc.leapTime / npc.leapDuration)
  const nx = lerp(npc.leapFrom, npc.leapTo, u)
  npc.vx = (nx - npc.x) / Math.max(dt, 0.0001)
  npc.x = nx
  npc.y = -4 * npc.leapHeight * u * (1 - u)
  if (u > 0.5) play(npc, ElfMove.ElfMove.fall)
  if (u >= 1) {
    npc.leaping = false
    npc.y = 0
    play(npc, ElfMove.ElfMove.land, 1, true)
  }
}

/** Mid-hop: up and down under the hop's gravity, `land` on the ground. */
function stepHop(npc: Npc, dt: number): void {
  npc.vy += npc.hopGravity * dt
  npc.y += npc.vy * dt
  if (npc.y < 0) return
  npc.y = 0
  npc.vy = 0
  npc.hopping = false
  play(npc, ElfMove.ElfMove.land, 1, true)
}

/** Showing a move: it plays; a finished one-shot hands back to idling. */
function updatePlayingMove(npc: Npc, dt: number): void {
  Animator.update(npc.anim, dt)
  if (!(Animator.isFinished(npc.anim) && !npc.leaping && !npc.hopping)) return
  npc.holdLeft = Rng.range(npc.rng, Tuning.holdTime.lowerBound, Tuning.holdTime.upperBound)
  if (npc.usual === ElfPose.ElfPose.read && !waiting(npc)) pickUsual(npc)
  const w = wantsWave(npc)
  show(npc, poseShowing(w ? ElfPose.ElfPose.wave : npc.usual), Tuning.moveBlend)
  npc.waving = w
}

/** Holding a pose: waving on and off, and the next usual pose when its time is up. */
function updateHeldPose(npc: Npc, dt: number, startedWaiting: boolean): void {
  const w = wantsWave(npc)
  if (w !== npc.waving) {
    npc.waving = w
    if (!w) pickUsual(npc)
    show(npc, poseShowing(w ? ElfPose.ElfPose.wave : npc.usual), Tuning.poseBlend)
    Spring.kick(npc.settle, Tuning.poseKick)
    return
  }
  if (w) return
  npc.holdLeft -= dt
  // She's back while he reads: the book goes away at once.
  const bookAway = npc.usual === ElfPose.ElfPose.read && !waiting(npc)
  if (!(npc.holdLeft <= 0 || bookAway || startedWaiting)) return
  pickUsual(npc)
  show(npc, poseShowing(npc.usual), Tuning.poseBlend)
  Spring.kick(npc.settle, Tuning.poseKick)
}

function wantsWave(npc: Npc): boolean {
  return (npc.greeting && f32(npc.time - npc.greetStart) < Tuning.greetFor) || npc.waveLeft > 0
}

/** She has done nothing for long enough that he's waiting on her (the book may come out). */
function waiting(npc: Npc): boolean {
  return npc.herIdle > Tuning.readAfter
}

/**
 * The next idle pose: while he waits on her, his book every other time; otherwise one of the
 * usual poses, never the same twice running.
 */
function pickUsual(npc: Npc): void {
  if (waiting(npc) && npc.usual !== ElfPose.ElfPose.read) {
    npc.usual = ElfPose.ElfPose.read
  } else {
    const n = Tuning.usualPoses.length
    let next = npc.usual
    while (next === npc.usual) next = Tuning.usualPoses[Rng.int(npc.rng, n)]
    npc.usual = next
  }
  npc.holdLeft = Rng.range(npc.rng, Tuning.holdTime.lowerBound, Tuning.holdTime.upperBound)
}

function show(npc: Npc, s: Showing, fade: number): void {
  if (sameShowing(s, npc.showing)) return
  npc.oldShowing = npc.showing
  npc.oldFrame = currentFrame(npc)
  npc.showing = s
  npc.sinceChange = 0
  npc.fadeTime = fade
}

function leap(npc: Npc, tx: number): void {
  const across = Math.abs(tx - npc.x)
  npc.leapFrom = npc.x
  npc.leapTo = tx
  npc.leapTime = 0
  npc.leapDuration = Tuning.leapBase + across * Tuning.leapPerUnit
  npc.leapHeight = Tuning.leapHeight + Tuning.leapHeightPerUnit * across
  npc.leaping = true
  npc.facing = tx > npc.x ? 1 : -1
  play(npc, ElfMove.ElfMove.jumpUp, 1, true)
}

/** The first gap between a and b (in the direction from a to b), or null. */
function gapBetween(npc: Npc, a: number, b: number): Span.Span | null {
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  const gaps = npc.terrain.gaps
  let best: Span.Span | null = null
  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i]
    if (!(g.right > lo && g.left < hi)) continue
    if (best === null || (b >= a ? g.left < best.left : g.right > best.right)) best = g
  }
  return best
}

// Drawing

/** The frame shown now: an idle-sheet frame for poses, a moves-sheet frame for moves. */
function currentFrame(npc: Npc): number {
  const s = npc.showing
  return s.kind === 'pose' ? npc.rig.poses[s.pose] : Animator.frame(npc.anim)
}

/** His shadow's colour; its alpha fades as he rises. */
const SHADOW = Color.rgb(52, 28, 70)

/**
 * His shadow on the ground (only where there's ground under him; it stays on the grass when
 * he hops). Draw before him.
 */
export function drawShadow(npc: Npc, r: Quads.Quads, alpha: number): void {
  const px = lerp(npc.prevX, npc.x, alpha)
  const py = lerp(npc.prevY, npc.y, alpha)
  if (!Terrain.isSolid(npc.terrain, px)) return
  const lift = clamp(-py / Tuning.shadowFade, 0, 1)
  const w = Tuning.shadowWidth * (1 - 0.55 * lift)
  Quads.shape(r, Shape.disc, px - npc.facing * 6, npc.terrain.groundY + 4, w, 0.18 * w, SHADOW, 0.3 * (1 - 0.6 * lift),
    Blend.alpha, 0.1)
}

/** What `draw` lays down now (see `Layers`), into `out`. Frame path. */
export function layers(npc: Npc, out: Layers): Layers {
  const e = npc.fadeTime > 0 ? smooth32(Math.min(1, f32(npc.sinceChange / f32(npc.fadeTime)))) : 1
  const old = npc.oldShowing
  out.topOpacity = 1
  if (!(e < 1) || old === null) {
    out.under = null
    out.underOpacity = 0
    return out
  }
  out.under = old
  out.underOpacity = 1 - e
  return out
}

/** `smooth` in 32-bit steps (Swift's `Float`): whether the blend has ended (`e < 1`) matches iOS. */
function smooth32(t: number): number {
  return f32(f32(t * t) * f32(3 - 2 * t))
}

/** Scratch for `draw`. */
const drawLayers: Layers = { under: null, underOpacity: 0, topOpacity: 1 }

/**
 * Draws him. After a change of held pose the old pose fades out underneath the new one,
 * which is drawn at full opacity; moves snap.
 */
export function draw(npc: Npc, r: Quads.Quads, alpha: number): void {
  const px = lerp(npc.prevX, npc.x, alpha)
  const py = lerp(npc.prevY, npc.y, alpha)
  const c = Math.abs(Math.sin(Tuning.chatterFrequency * npc.time)) * npc.talkAmount
  const l = layers(npc, drawLayers)
  if (l.under !== null) drawFrame(npc, r, l.under, npc.oldFrame, px, py, c, l.underOpacity)
  drawFrame(npc, r, npc.showing, currentFrame(npc), px, py, c, l.topOpacity)
}

/**
 * Draws him in a frame of another sheet drawn like his own (the castle's hover loop), with
 * his chatter bounce. Swift `draw(_:alpha:sheet:frame:)`.
 */
export function drawSheet(npc: Npc, r: Quads.Quads, alpha: number, sheet: SpriteSheet.SpriteSheet, frame: number): void {
  const px = lerp(npc.prevX, npc.x, alpha)
  const py = lerp(npc.prevY, npc.y, alpha)
  const c = Math.abs(Math.sin(Tuning.chatterFrequency * npc.time)) * npc.talkAmount
  Quads.spriteScaled(r, sheet, frame, px, py - 7 * c, Tuning.scale * npc.facing, Tuning.scale * (1 + 0.015 * c))
}

function drawFrame(
  npc: Npc, r: Quads.Quads, s: Showing, frame: number, px: number, py: number, c: number, opacity: number,
): void {
  const isPose = s.kind === 'pose'
  const sheet = isPose ? npc.idleSheet : npc.movesSheet
  if (sheet === null || !(opacity > 0.001)) return
  const sv = isPose ? npc.settle.value : 0
  const breathe = isPose ? Math.sin(2.2 * npc.time) * 0.008 : 0
  const sx = Tuning.scale * (1 + 0.4 * sv) * npc.facing
  const sy = Tuning.scale * (1 - sv + breathe + 0.015 * c)
  Quads.spriteScaled(r, sheet, frame, px, py - 7 * c, sx, sy, Color.WHITE, opacity)
}
