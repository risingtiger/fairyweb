// Port of FairyWings/Game/Actors/Player.swift
// `PlayerState` and `FairyRig`, declared in Player.swift, have members of their own:
// actors/playerState.ts and actors/fairyRig.ts.
import * as Animator from '../../engine/anim/animator'
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import * as Damped from '../../engine/core/damped'
import { approach, clamp, f32, f32Add, f32Sub, lerp } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as Spring from '../../engine/core/spring'
import * as InputState from '../../engine/input/inputState'
import * as Reach from '../../engine/physics/reach'
import * as Terrain from '../../engine/physics/terrain'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as Controls from '../config/controls'
import * as FlightAbility from '../prizes/flightAbility'
import * as FairyRig from './fairyRig'
import * as PlayerState from './playerState'

/**
 * Things she does that the game turns into effects, sounds and Twinkle reactions (spec 10.3,
 * 12.2, 5.2). A record of functions; every one has an empty default
 * (`playerEventsWithDefaults`), so implement only what you need. Points are spelled out as x, y.
 */
export type PlayerEvents = {
  /** She jumped off the ground (DUST_PUFF at her feet, sound `jump`). */
  playerJumped: (player: Player) => void
  /** She landed; `impact` is her downward speed, units/s (a full jump ~1830, a tap ~1440). */
  playerLanded: (player: Player, impact: number) => void
  /** A footfall (walk or run contact frame). */
  playerStepped: (player: Player, running: boolean) => void
  /** The wand wave fires, at the attack frame's wand tip. */
  playerAttacked: (player: Player, tipX: number, tipY: number) => void
  /** The catch fires, at the cast frame's wand tip. */
  playerCaptured: (player: Player, tipX: number, tipY: number) => void
  /** The spell fires, at the cast frame's wand tip. */
  playerCast: (player: Player, tipX: number, tipY: number) => void
  /** She was knocked over; (headX, headY) is where the effect goes (above her head). */
  playerHurt: (player: Player, headX: number, headY: number) => void
  /** She took off with her wings. */
  playerTookOff: (player: Player) => void
  /** Her limited wings ran out mid-air. */
  playerTired: (player: Player) => void
}

/** What `playerEventsWithDefaults` takes: any of the events. */
export type PlayerEventsParts = Partial<PlayerEvents>

/** Fills the events `parts` leaves out with the Swift extension's empty defaults. Load time. */
export function playerEventsWithDefaults(parts: PlayerEventsParts): PlayerEvents {
  return {
    playerJumped: parts.playerJumped ?? ignore,
    playerLanded: parts.playerLanded ?? ignore,
    playerStepped: parts.playerStepped ?? ignore,
    playerAttacked: parts.playerAttacked ?? ignore,
    playerCaptured: parts.playerCaptured ?? ignore,
    playerCast: parts.playerCast ?? ignore,
    playerHurt: parts.playerHurt ?? ignore,
    playerTookOff: parts.playerTookOff ?? ignore,
    playerTired: parts.playerTired ?? ignore,
  }
}

/** The Swift extension's empty default for every event. */
function ignore(): void {
  // Nothing: the protocol's default.
}

/** Spec 4.1, 4.3, 4.5, 4.10. */
export const Tuning = {
  /** World units per sheet pixel. */
  scale: 1.1,
  /** Walking and running speeds, units/s. */
  walkSpeed: 290,
  runSpeed: 640,
  /** Ground speeding up, slowing to a stop, and pushing against current velocity, units/s². */
  groundAccel: 2600,
  groundDecel: 3400,
  turnAccel: 5600,
  /** Horizontal control in the air, units/s². */
  airAccel: 1800,
  /** Gravity, units/s²; ×1.5 while moving down; ×0.55 near the apex while jump is held. */
  gravity: 3300,
  fallGravity: 1.5,
  apexGravity: 0.55,
  /** "Near the apex": |vy| below this, units/s. */
  apexSpeed: 150,
  /** Terminal falling speed, units/s. */
  maxFall: 1900,
  /** Launch speed, units/s (~340 high held, ~210 for a quick ~0.1 s tap). */
  jumpSpeed: 1500,
  /** Releasing jump while rising keeps this much of the upward speed, once per jump. */
  jumpCut: 0.6,
  /** She can still jump this long after leaving the ground, seconds. */
  coyoteTime: 0.1,
  /** The jumpStart frame shows this long at take-off, seconds. */
  jumpStartTime: 0.07,
  /** Landing pose, seconds (half that when she's pushing a direction). */
  landTime: 0.09,
  /** Hurt: how long, knockback (units/s), upward hop (units/s), invulnerable after (s). */
  hurtTime: 0.6,
  hurtKnockback: 420,
  hurtHop: 560,
  invulnerableTime: 1.6,
  /** Hurt deceleration on the ground (0.4 × groundDecel), units/s². */
  hurtGroundDecel: 0.4 * 3400,
  /** Flying: horizontal target (fast with run), accel, climb, dive (units/s, /s²). */
  flySpeed: 470,
  flyFastSpeed: 820,
  flyAccel: 1900,
  flyRise: 560,
  flyDive: 760,
  flyVerticalAccel: 2600,
  /** Upward kick when taking off, units/s. */
  takeoffBoost: 520,
  /** Her feet can never go above this, world y (the meadow's; a level can raise `ceilingY`). */
  worldCeiling: -2160,
  /**
   * Lift fades out over this distance below the wings' ceiling (at most 35 % of the climb
   * to it), world units. A relative climb limit fades the same way.
   */
  ceilingSoftness: 320,
  /** Run state above this speed (walkSpeed + 40), walk above `walkThreshold`, units/s. */
  runThreshold: 330,
  walkThreshold: 12,
  /** Squash spring and its clamp; lean factors (grounded, flying, airborne). */
  squashStiffness: 260,
  squashDamping: 15,
  squashMin: -0.18,
  squashMax: 0.22,
  leanGround: 0.07,
  leanFly: 0.09,
  leanAir: 0.035,
  /** The hurt flash fades by this much per second. */
  flashDecay: 3.5,
  /** She faces a point target further than this away, world units. */
  pointFaceDistance: 50,
  /** Her chest, above her feet (reach checks), world units. */
  chestHeight: 160,
  /** Blink: 0.13 s every random 2.2–5 s; the blink RNG seed. */
  blinkTime: 0.13,
  blinkEvery: closed(2.2, 5),
  blinkSeed: 7,
  /** Shadow (spec 4.10): fades over this height, size, colour alpha. */
  shadowFade: 520,
  shadowWidth: 190,
  shadowHeight: 34,
  shadowAlpha: 0.3,
  /**
   * A cutscene's walk (`walk`) eases off over this last stretch and counts as there
   * within `walkArrive`, world units.
   */
  walkEase: 60,
  walkArrive: 6,
} as const

/** A one-shot move's timing (spec 4.3). */
export type Move = {
  readonly duration: number
  readonly firesAt: number
  /** Its wand tip comes from the cast frame (true) or the attack frame (false). */
  readonly castFrame: boolean
}

/** Wand wave 0.34 s (fires at 0.04 s), catch 0.5 s (0.1 s), spell 0.62 s (0.12 s). */
export const attackMove: Move = { duration: 0.34, firesAt: 0.04, castFrame: false }
export const captureMove: Move = { duration: 0.50, firesAt: 0.10, castFrame: true }
export const castMove: Move = { duration: 0.62, firesAt: 0.12, castFrame: true }

/** How she's drawn this frame (from `updatePose`): the body transform every attachment uses. */
export type Pose = {
  /** Feet, interpolated (minus the wing-beat bob). */
  x: number
  y: number
  /** Interpolated feet height without the bob (her shadow uses it). */
  feetY: number
  /** Signed scales (sx carries the facing), horizontal shear. */
  sx: number
  sy: number
  skew: number
  /** Toward white 0...1 (hurt), and opacity (flicker while invulnerable). */
  flash: number
  opacity: number
  /** Sheet frame and facing. */
  frame: number
  facing: number
}

/** Swift `Pose()`: at the origin, scale `Tuning.scale`, opacity 1, frame 0, facing right. Load time. */
export function createPose(): Pose {
  return { x: 0, y: 0, feetY: 0, sx: Tuning.scale, sy: Tuning.scale, skew: 0, flash: 0, opacity: 1, frame: 0, facing: 1 }
}

/**
 * Crystal, the fairy (spec 4): the movement feel, the moves, flight with worn wings, being lifted
 * by magic, and her pose for drawing.
 *
 * Flying: jump, then press jump again in the air and **keep holding it**. She flies only while
 * it's held (climbing, or diving with the stick down); the moment it's let go she drops and
 * lands, and another press on the way down does nothing until she has stood on something.
 *
 * Per step (1/120 s): `step(player, dt, now, input, terrain)`, after the course's islands have
 * moved. Per frame: `updatePose(player, alpha, bodyLift)` (bodyLift from `Wings.bodyLift`), then
 * `drawShadow`, (wings), `drawBody`.
 *
 * The tall tree (Level 2) adds a few switches that the meadow leaves alone: `ceilingY` (how high
 * the world goes), a flight's relative `climb` limit measured from `lastSurfaceY`, and
 * `ignoresPlatforms` / `ignoresControls` for the climb's fall-back tumble.
 *
 * Fields the Swift marks `private(set)` are read only outside this module; the ones noted
 * "writable" are Swift `var`s others set.
 */
export type Player = {
  // State
  /** Feet position and velocity, world units and units/s. Writable. */
  x: number
  y: number
  vx: number
  vy: number
  /** Last step's feet (interpolation, landing tests). */
  prevX: number
  prevY: number
  /** +1 right, −1 left. Writable. */
  facing: number
  grounded: boolean
  /** The island she stands on (index into `Terrain.platforms`), null on the ground or airborne. */
  supportPlatform: number | null
  flying: boolean
  /** A cutscene (gap rescue, ceremony) is carrying her. */
  levitating: boolean
  state: PlayerState.PlayerState
  /** Seconds in the current state. */
  stateTime: number
  /** Seconds without any input (Twinkle falls asleep after 8). */
  idleTime: number
  /** Seconds of flight left this time up (∞ for unlimited wings). */
  flightLeft: number
  /**
   * She let go of jump (or ran out of flight) since she last stood on something: she drops,
   * and pressing jump again does nothing until she lands.
   */
  flightSpent: boolean
  /** −1 climbing, +1 diving, 0 not flying. */
  flyEffort: number
  /** Seconds of invulnerability left after a knock. */
  invulnerable: number
  hurtFlash: number
  /** This step's input (after `still`): stick/keys axis −1...1, run, crouch, jump held. */
  axis: number
  running: boolean
  crouching: boolean
  jumpHeld: boolean
  /**
   * What the worn wings let her do (null = no wings worn). Set it every step from `Wings.flight`
   * with `setFlight` (it had a `didSet`).
   */
  readonly flight: FlightAbility.FlightAbility | null
  /** Reading: all her controls are ignored (gravity still applies); she may still point. Writable. */
  still: boolean
  /**
   * Her feet can never go above this, world y. The meadow keeps `Tuning.worldCeiling`; a taller
   * level raises it. Writable.
   */
  ceilingY: number
  /**
   * The surface she last stood on (the ground or a platform), world y. A flight's relative
   * `climb` limit measures from it, and so does the climb's fall-back.
   */
  lastSurfaceY: number
  /**
   * Platforms don't hold her: she drops through every one, landing only on the ground (the
   * climb's fall-back tumbles her this way). Off by default. Writable.
   */
  ignoresPlatforms: boolean
  /**
   * Her controls are ignored, like `still`, but nothing else about reading applies (the climb's
   * fall-back tumble). Off by default. Writable.
   */
  ignoresControls: boolean
  /**
   * Her body, shadow and wings aren't drawn by the game: the story draws her some other way
   * (the clouds draw her from behind as she flies into the distance). Off by default. Writable.
   */
  hidden: boolean
  /** The world x a cutscene walks her to (null = her own feet), see `walk`. */
  walkTarget: number | null
  /** The world x she points her wand at while reading (null = not pointing). */
  pointTarget: number | null
  /** Body settle: squash spring (+ squashed, − stretched) and lean (shear). */
  readonly squash: Spring.Spring
  lean: number
  /** Seconds since she was made (breathing). */
  time: number
  // Look
  readonly rig: FairyRig.FairyRig
  /** The sheet she's drawn from (null in tests; nothing is drawn then). */
  readonly sheet: SpriteSheet.SpriteSheet | null
  /** The pose `updatePose` computed for this frame (updated in place). */
  readonly pose: Pose
  /** Writable; set once at load. */
  events: PlayerEvents | null
  // Private state (this module only).
  coyote: number
  jumpCutDone: boolean
  moveFired: boolean
  flightChanged: boolean
  readonly levX: Damped.Damped
  readonly levY: Damped.Damped
  levTargetX: number | null
  levTargetY: number
  readonly clipIdle: SpriteSheet.Clip
  readonly clipBlink: SpriteSheet.Clip
  readonly clipWalk: SpriteSheet.Clip
  readonly clipRun: SpriteSheet.Clip
  readonly clipCrouch: SpriteSheet.Clip
  readonly clipJumpStart: SpriteSheet.Clip
  readonly clipJumpUp: SpriteSheet.Clip
  readonly clipFall: SpriteSheet.Clip
  readonly clipAttack: SpriteSheet.Clip
  readonly clipCast: SpriteSheet.Clip
  readonly clipHurt: SpriteSheet.Clip
  readonly anim: Animator.Animator
  readonly rng: Rng.Rng
  blinkIn: number
  blinkLeft: number
  lastFootIndex: number
}

/** `Player` with `flight` writable: only `setFlight` writes it. */
type Writable = { -readonly [K in keyof Player]: Player[K] }

/**
 * A fairy using `rig` (default: the spec's) and optionally drawn from `sheet`.
 *
 * Defaults: x, y, vx, vy, prevX, prevY 0; facing 1; grounded true; supportPlatform null; flying,
 * levitating false; state 'idle'; stateTime, idleTime, flightLeft 0; flightSpent false; flyEffort,
 * invulnerable, hurtFlash, axis 0; running, crouching, jumpHeld false; flight null; still false;
 * ceilingY `Tuning.worldCeiling`; lastSurfaceY 0; ignoresPlatforms, ignoresControls, hidden false;
 * walkTarget, pointTarget null; squash a `Spring(Tuning.squashStiffness, Tuning.squashDamping)`; lean,
 * time 0; pose `createPose()`; events null.
 */
export function create(rig: FairyRig.FairyRig = FairyRig.spec, sheet: SpriteSheet.SpriteSheet | null = null): Player {
  const clipIdle = SpriteSheet.makeClip('idle', [rig.idle], 1, true)
  const rng = Rng.create(Tuning.blinkSeed)
  const player: Player = {
    x: 0, y: 0, vx: 0, vy: 0, prevX: 0, prevY: 0, facing: 1, grounded: true, supportPlatform: null, flying: false,
    levitating: false, state: 'idle', stateTime: 0, idleTime: 0, flightLeft: 0, flightSpent: false, flyEffort: 0,
    invulnerable: 0, hurtFlash: 0, axis: 0, running: false, crouching: false, jumpHeld: false, flight: null,
    still: false, ceilingY: Tuning.worldCeiling, lastSurfaceY: 0, ignoresPlatforms: false, ignoresControls: false,
    hidden: false, walkTarget: null, pointTarget: null,
    squash: Spring.create(Tuning.squashStiffness, Tuning.squashDamping), lean: 0, time: 0,
    rig, sheet, pose: createPose(), events: null,
    coyote: 0, jumpCutDone: false, moveFired: false, flightChanged: true,
    levX: Damped.create(), levY: Damped.create(), levTargetX: null, levTargetY: 0,
    clipIdle,
    clipBlink: SpriteSheet.makeClip('blink', [rig.blink], 8),
    clipWalk: SpriteSheet.makeClip('walk', [...rig.walk], 8, true),
    clipRun: SpriteSheet.makeClip('run', [...rig.run], 12, true),
    clipCrouch: SpriteSheet.makeClip('crouch', [rig.crouch], 1, true),
    clipJumpStart: SpriteSheet.makeClip('jumpStart', [rig.jumpStart], 12),
    clipJumpUp: SpriteSheet.makeClip('jumpUp', [rig.jumpUp], 1, true),
    clipFall: SpriteSheet.makeClip('fall', [rig.fall], 1, true),
    clipAttack: SpriteSheet.makeClip('attack', [rig.attack], 12),
    clipCast: SpriteSheet.makeClip('cast', [rig.cast], 12),
    clipHurt: SpriteSheet.makeClip('hurt', [rig.hurt], 12),
    anim: Animator.create(clipIdle),
    rng,
    blinkIn: 3, blinkLeft: 0, lastFootIndex: -1,
  }
  player.blinkIn = Rng.range(rng, Tuning.blinkEvery.lowerBound, Tuning.blinkEvery.upperBound)
  return player
}

/** A fairy drawn from the loaded sheet, its rig read from it. Swift `Player(sheet:)`. */
export function createSheet(sheet: SpriteSheet.SpriteSheet): Player {
  return create(FairyRig.createSheet(sheet), sheet)
}

/** Sets `flight` (the Swift `didSet`: a change re-arms the flight bookkeeping). Call every step. */
export function setFlight(player: Player, flight: FlightAbility.FlightAbility | null): void {
  const old = player.flight
  ;(player as Writable).flight = flight
  if (!FlightAbility.equals(old, flight)) player.flightChanged = true
}

/** Puts her at (x, y) at rest, on the ground if y is 0. */
export function reset(player: Player, x: number, y: number, facing: number): void {
  player.x = x
  player.y = y
  player.prevX = x
  player.prevY = y
  player.vx = 0
  player.vy = 0
  player.facing = facing
  player.grounded = y >= 0
  player.supportPlatform = null
  player.lastSurfaceY = y
  player.flightSpent = false
  player.ignoresPlatforms = false
  player.ignoresControls = false
  player.flying = false
  player.levitating = false
  player.walkTarget = null
  player.state = 'idle'
  player.stateTime = 0
  player.idleTime = 0
  player.coyote = 0
  player.invulnerable = 0
  player.hurtFlash = 0
  player.squash.value = 0
  player.squash.velocity = 0
  player.lean = 0
  player.flightChanged = true
  Animator.play(player.anim, player.clipIdle, true)
  updatePose(player, 1, 0)
}

// Step (spec 4.2)

// Timers count in 32 bits (docs/PORTING.md §5): stateTime, idleTime, flightLeft, coyote and
// invulnerable, and her horizontal speed under a constant acceleration (`approach32`). On iOS
// 3 s of flight lasts 360 steps (361 in doubles), a hurt settles on step 73 (72), the catch fires
// on step 12 (13) and ends on 61 (60), and Twinkle falls asleep on her idle step 961 (960); a knock
// on flat ground slows from 420 to exactly the walk threshold (12) on the step the hurt ends, which
// settles to idle in `Float` and to walk in doubles. Coyote time (13 steps) and invulnerability
// (193 steps) end on the same step either way; they count in 32 bits because the rule says so.

/** Scratch records for the frame path. */
const carried: Vec2 = { x: 0, y: 0 }
const support = Terrain.makeSupport()
const tip: Vec2 = { x: 0, y: 0 }

/** One fixed step (`now` the sim clock, seconds). `input` may be null (no controls at all, e.g. tests of physics alone). */
export function step(player: Player, dt: number, now: number, input: InputState.InputState | null, terrain: Terrain.Terrain): void {
  // 1. Remember, advance timers.
  player.prevX = player.x
  player.prevY = player.y
  player.time += dt
  player.stateTime = f32Add(player.stateTime, dt)
  player.invulnerable = Math.max(0, f32Sub(player.invulnerable, dt))

  // 2. The flight tank (and a fresh take-off once she stands on something).
  stepFlightTank(player)

  // 3. A cutscene is carrying her.
  if (player.levitating) {
    levitateStep(player, dt)
    return
  }

  // 4. Ride the island (or perch) she stands on, sideways and up and down.
  if (player.grounded) {
    Terrain.ride(terrain, player.x, player.y, !player.ignoresPlatforms, carried)
    player.x += carried.x
    player.y += carried.y
  }

  // 5. Input (or a cutscene's walk).
  const heeds = !player.still && !player.ignoresControls
  readInput(player, heeds, input)
  const anyInput = player.axis !== 0 || player.running || player.crouching || player.jumpHeld ||
    (heeds && input !== null && (InputState.isDown(input, Controls.Action.attack) ||
      InputState.isDown(input, Controls.Action.capture) || InputState.isDown(input, Controls.Action.cast)))
  if (anyInput || player.pointTarget !== null) {
    player.idleTime = 0
  } else {
    player.idleTime = f32Add(player.idleTime, dt)
  }

  // 6. One-shot moves.
  const free = heeds && player.walkTarget === null
  if (input !== null && free) takeMove(player, now, input)

  // 7. Horizontal.
  const rooted = player.state === 'hurt' || (player.grounded && PlayerState.isMove(player.state))
  stepHorizontal(player, dt, rooted)

  // 8. Jumping and taking off.
  if (player.grounded) {
    player.coyote = f32(Tuning.coyoteTime)
  } else {
    player.coyote = f32Sub(player.coyote, dt)
  }
  if (input !== null && free) takeJump(player, now, input, rooted)

  // 9. Jump cut.
  if (player.state === 'jump' && player.vy < 0 && !player.jumpCutDone && !player.jumpHeld) {
    player.vy *= Tuning.jumpCut
    player.jumpCutDone = true
  }

  // 10. Flight lasts only while jump is held: letting go drops her. Then the flight time.
  if (player.flying && !player.jumpHeld) {
    player.flying = false
    player.flightSpent = true
  }
  if (player.flying && player.flight !== null && player.flight.duration !== null) burnFlight(player, dt)

  // 11. Vertical: climbing (lift fading under the ceilings), or diving with the stick down.
  stepVertical(player, dt)

  // 12. Integrate; the world's ceiling.
  player.x += player.vx * dt
  player.y += player.vy * dt
  if (player.y < player.ceilingY) {
    player.y = player.ceilingY
    if (player.vy < 0) player.vy = 0
  }

  // 13. A gap's sides are walls once her feet are below the lip.
  if (player.prevY > Terrain.Tuning.lip) holdToGapWalls(player, terrain)

  // 14. Landing, or walking off (a platform taken away under her drops her here too).
  stepSupport(player, terrain)
  if (player.grounded) player.lastSurfaceY = player.y

  // 15. State, animation, body.
  updateState(player)
  updateAnimation(player, dt)
  settleBody(player, dt)
}

/** Step 2: refills the tank on the ground or when the wings changed; no wings, no flight. */
function stepFlightTank(player: Player): void {
  if (player.grounded) player.flightSpent = false
  const f = player.flight
  if (f === null) {
    player.flying = false
    player.flightLeft = 0
  } else if (player.grounded || player.flightChanged) {
    if (f.duration === null) {
      player.flightLeft = Infinity
    } else {
      const d = f32(f.duration)
      player.flightLeft = player.grounded ? d : Math.min(player.flightLeft, d)
    }
  }
  player.flightChanged = false
}

/** Step 5: this step's axis, run, crouch and jump: a cutscene's walk, nothing, or the controls. */
function readInput(player: Player, heeds: boolean, input: InputState.InputState | null): void {
  const tx = player.walkTarget
  if (tx !== null) {
    const d = tx - player.x
    player.axis = Math.abs(d) > Tuning.walkArrive ? clamp(d / Tuning.walkEase, -1, 1) : 0
    clearButtons(player)
    return
  }
  if (!heeds || input === null) {
    player.axis = 0
    clearButtons(player)
    return
  }
  const right = InputState.isDown(input, Controls.Action.right) ? InputState.strength(input, Controls.Action.right) : 0
  const left = InputState.isDown(input, Controls.Action.left) ? InputState.strength(input, Controls.Action.left) : 0
  player.axis = right - left
  player.running = InputState.isDown(input, Controls.Action.run)
  player.crouching = InputState.isDown(input, Controls.Action.down)
  player.jumpHeld = InputState.isDown(input, Controls.Action.jump)
}

function clearButtons(player: Player): void {
  player.running = false
  player.crouching = false
  player.jumpHeld = false
}

/** Step 6: a buffered tumble, wand wave, catch or spell starts. */
function takeMove(player: Player, now: number, input: InputState.InputState): void {
  if (player.state === 'hurt') return
  if (InputState.take(input, Controls.Action.hurt, now, Controls.Buffer.action)) {
    hurt(player, -player.facing)
    return
  }
  if (PlayerState.isMove(player.state)) return
  if (InputState.take(input, Controls.Action.attack, now, Controls.Buffer.action)) {
    enter(player, 'attack')
  } else if (InputState.take(input, Controls.Action.capture, now, Controls.Buffer.action)) {
    enter(player, 'capture')
  } else if (InputState.take(input, Controls.Action.cast, now, Controls.Buffer.action)) {
    enter(player, 'cast')
  }
}

/** Step 7: horizontal speed toward the target (flying, rooted, crouched, walking, running), and facing. */
function stepHorizontal(player: Player, dt: number, rooted: boolean): void {
  let target: number
  let accel: number
  if (player.flying) {
    target = player.axis * (player.running ? Tuning.flyFastSpeed : Tuning.flySpeed)
    accel = Tuning.flyAccel
  } else {
    target = (rooted || (player.grounded && player.crouching))
      ? 0
      : player.axis * (player.running ? Tuning.runSpeed : Tuning.walkSpeed)
    accel = groundOrAirAccel(player, target)
  }
  player.vx = approach32(player.vx, target, accel, dt)
  if (!rooted && player.axis !== 0) player.facing = player.axis > 0 ? 1 : -1
  const p = player.pointTarget
  if (player.state === 'point' && p !== null && Math.abs(p - player.x) > Tuning.pointFaceDistance) {
    player.facing = p > player.x ? 1 : -1
  }
}

/**
 * Swift's `approach(vx, target, accel * dt)` in `Float`: a constant-rate ramp whose crossing of
 * the walk threshold changes her state (see the 32-bit note above). `accel × dt` is a `Float`
 * product, so dt is rounded before multiplying; `f32Add`/`f32Sub` only cover a rate of 1.
 */
function approach32(v: number, target: number, accel: number, dt: number): number {
  return f32(approach(v, target, f32(accel * f32(dt))))
}

/** The horizontal acceleration when not flying: hurt, slowing, turning, speeding up, or in the air. */
function groundOrAirAccel(player: Player, target: number): number {
  if (player.state === 'hurt') return player.grounded ? Tuning.hurtGroundDecel : 0
  if (!player.grounded) return Tuning.airAccel
  if (target === 0) return Tuning.groundDecel
  if (player.vx !== 0 && (target > 0) !== (player.vx > 0)) return Tuning.turnAccel
  return Tuning.groundAccel
}

/** Step 8: a buffered jump off the ground (or within coyote time), or a take-off in the air. */
function takeJump(player: Player, now: number, input: InputState.InputState, rooted: boolean): void {
  if (player.coyote > 0 && !rooted && InputState.take(input, Controls.Action.jump, now, Controls.Buffer.jump)) {
    player.vy = -Tuning.jumpSpeed
    player.grounded = false
    player.supportPlatform = null
    player.coyote = 0
    player.jumpCutDone = false
    enter(player, 'jump')
    Spring.kick(player.squash, -1.6)
    if (player.events !== null) player.events.playerJumped(player)
    return
  }
  if (
    !player.grounded && !player.flying && !player.flightSpent && player.flight !== null && player.flightLeft > 0 &&
    player.state !== 'hurt' && InputState.take(input, Controls.Action.jump, now, Controls.Buffer.jump)
  ) {
    player.flying = true
    player.vy = Math.min(player.vy, 0) - Tuning.takeoffBoost
    if (!PlayerState.isMove(player.state)) enter(player, 'fly')
    Spring.kick(player.squash, -1.2)
    if (player.events !== null) player.events.playerTookOff(player)
  }
}

/** Step 10: limited wings run down; empty, she drops (tired). */
function burnFlight(player: Player, dt: number): void {
  player.flightLeft = f32Sub(player.flightLeft, dt)
  if (player.flightLeft > 0) return
  player.flightLeft = 0
  player.flying = false
  player.flightSpent = true
  if (player.events !== null) player.events.playerTired(player)
}

/** Step 11: flying climbs (lift fading under the ceilings) or dives; otherwise gravity. */
function stepVertical(player: Player, dt: number): void {
  const f = player.flight
  if (player.flying && f !== null) {
    let lift = clamp((player.y - f.ceiling) / Math.min(Tuning.ceilingSoftness, -f.ceiling * 0.35), 0, 1)
    const climb = f.climb
    if (climb !== null) {
      const top = player.lastSurfaceY - climb
      lift = Math.min(lift, clamp((player.y - top) / Math.min(Tuning.ceilingSoftness, climb * 0.35), 0, 1))
    }
    const targetVy = player.crouching ? Tuning.flyDive : -Tuning.flyRise * lift
    player.vy = approach(player.vy, targetVy, Tuning.flyVerticalAccel * dt)
    player.flyEffort = player.crouching ? 1 : -1
    return
  }
  player.flyEffort = 0
  if (player.grounded) return
  let g: number = Tuning.gravity
  if (player.vy > 0) {
    g *= Tuning.fallGravity
  } else if (Math.abs(player.vy) < Tuning.apexSpeed && player.jumpHeld) {
    g *= Tuning.apexGravity
  }
  player.vy = Math.min(Tuning.maxFall, player.vy + g * dt)
}

/** Step 13: inside a gap (where she was last step), its sides hold her in. */
function holdToGapWalls(player: Player, terrain: Terrain.Terrain): void {
  const g = Terrain.gapAt(terrain, player.prevX)
  if (g === null) return
  const gap = terrain.gaps[g]
  if (player.x < gap.left + 1) {
    player.x = gap.left + 1
    player.vx = 0
  } else if (player.x > gap.right - 1) {
    player.x = gap.right - 1
    player.vx = 0
  }
}

/** Step 14: lands on what she crossed, stays on what holds her, or walks off. */
function stepSupport(player: Player, terrain: Terrain.Terrain): void {
  const usePlatforms = !player.ignoresPlatforms
  if (!player.grounded) {
    if (!Terrain.landing(terrain, player.x, player.prevY, player.y, usePlatforms, support)) return
    const impact = player.vy
    player.y = support.y
    player.vy = 0
    player.grounded = true
    player.supportPlatform = support.platform
    player.flying = false
    Spring.kick(player.squash, clamp(impact / 700, 0.6, 2.4))
    if (player.events !== null) player.events.playerLanded(player, impact)
    if (player.state === 'jump' || player.state === 'fall' || player.state === 'fly') enter(player, 'land')
    return
  }
  if (Terrain.supportAt(terrain, player.x, player.y, player.vy, usePlatforms, support)) {
    player.supportPlatform = support.platform
    // A platform that bobs up and down: stay exactly on its surface (a no-op on level ones).
    if (support.platform !== null) player.y = support.y
    return
  }
  player.grounded = false
  player.supportPlatform = null
}

// Moves and cutscenes

/**
 * Knocks her over (spec 4.5): she hops up and away from the hit, flashes and is safe for a
 * while. `knock` is the direction she's thrown (±1); she turns to face the other way (toward
 * the hit). Ignored while invulnerable, already hurt, or levitating. Swift `hurt(knock:)`.
 */
export function hurt(player: Player, knock: number): void {
  if (!(player.invulnerable <= 0 && player.state !== 'hurt' && !player.levitating)) return
  const dir = knock >= 0 ? 1 : -1
  enter(player, 'hurt')
  player.vy = -Tuning.hurtHop
  player.grounded = false
  player.supportPlatform = null
  player.flying = false
  player.invulnerable = f32(Tuning.invulnerableTime)
  player.facing = -dir
  player.vx = dir * Tuning.hurtKnockback
  player.hurtFlash = 1
  const head = player.rig.head[player.rig.hurt]
  if (player.events === null) return
  player.events.playerHurt(player, player.x + head.x * Tuning.scale * player.facing, player.y + head.y * Tuning.scale - 60)
}

/** Knocks her away from a thing at `fromX`. Swift `hurt(from:)`. */
export function hurtFrom(player: Player, fromX: number): void {
  hurt(player, fromX > player.x ? -1 : 1)
}

/**
 * Magic carries her (spec 4.8): her feet glide to `toY` (0.45 s smoothing) and, with an `x`,
 * over to it (0.5 s); without one (null) she drifts to a stop. Calling again changes the targets.
 */
export function levitate(player: Player, toY: number, x: number | null): void {
  if (!player.levitating) {
    player.levY.value = player.y
    player.levY.velocity = player.vy
    player.levX.value = player.x
    player.levX.velocity = player.vx
    Spring.kick(player.squash, -1.4)
    player.flying = false
    player.grounded = false
    player.supportPlatform = null
    player.levitating = true
    enter(player, 'fly')
  }
  if (player.levTargetX === null && x !== null) {
    player.levX.value = player.x
    player.levX.velocity = player.vx
  }
  player.levTargetY = toY
  player.levTargetX = x
}

/**
 * A cutscene puts her feet exactly at (toX, y) this step, moving at (vx, vy) (she's levitating:
 * it starts that if she wasn't). Call it every step, before she steps, to carry her along a
 * path with no lag (`levitate` eases toward its target instead).
 */
export function carry(player: Player, toX: number, y: number, vx = 0, vy = 0): void {
  if (!player.levitating) levitate(player, y, toX)
  player.levTargetX = toX
  player.levTargetY = y
  Damped.reset(player.levX, toX)
  Damped.reset(player.levY, y)
  player.x = toX
  player.y = y
  player.vx = vx
  player.vy = vy
  if (Math.abs(vx) > 1) player.facing = vx > 0 ? 1 : -1
}

/**
 * While a cutscene carries her (the dragon fights), shows a pose: 'attack' waves her wand
 * (the attack fires as usual: `PlayerEvents.playerAttacked`, then the story's `attacked`),
 * 'hurt' knocks her about, flashing, until 'fly' settles her again.
 */
export function perform(player: Player, state: PlayerState.PlayerState): void {
  if (!player.levitating) return
  if (state === 'fly') {
    settle(player)
    return
  }
  if (state === 'attack' && PlayerState.isMove(player.state)) return
  enter(player, state)
  if (state === 'hurt') player.hurtFlash = 1
}

/** Hands control back; in the air she falls (or flies) from where she is. */
export function release(player: Player): void {
  player.levitating = false
  player.levTargetX = null
}

/**
 * A cutscene walks her to world x at her walking pace, whatever the controls say (she
 * can't jump or use her wand meanwhile); null hands her feet back. Call again each step to
 * follow a moving x. Swift `walk(to:)`.
 */
export function walk(player: Player, tx: number | null): void {
  player.walkTarget = tx
}

/** Points her wand at world x while reading (null = stop pointing). */
export function pointAt(player: Player, x: number | null): void {
  player.pointTarget = x
}

/** Takes her straight off the wings (the wings were put away mid-air). */
export function stopFlying(player: Player): void {
  player.flying = false
  player.flightSpent = true
}

/** Keeps her right of the left wall (spec 2.1): clamps x and kills leftward speed. */
export function clampLeft(player: Player, wallX: number): void {
  if (player.x >= wallX) return
  player.x = wallX
  if (player.vx < 0) player.vx = 0
}

/**
 * Keeps her left of a right-hand wall (the tall tree's playfield edge): clamps x and kills
 * rightward speed.
 */
export function clampRight(player: Player, wallX: number): void {
  if (player.x <= wallX) return
  player.x = wallX
  if (player.vx > 0) player.vx = 0
}

/**
 * The wand tip of a sheet frame (not the animated pose): (x + wandX × 1.1 × facing,
 * y + wandY × 1.1), into `out`. The cast frame's tip is 156 ahead and 266 up. Frame path.
 */
export function wandTip(player: Player, frame: number, out: Vec2): Vec2 {
  const w = frame >= 0 && frame < player.rig.wand.length ? player.rig.wand[frame] : FairyRig.wandFallback
  out.x = player.x + w.x * Tuning.scale * player.facing
  out.y = player.y + w.y * Tuning.scale
  return out
}

/** Her chest, where reach checks start, into `out`. Frame path. */
export function chest(player: Player, out: Vec2): Vec2 {
  out.x = player.x
  out.y = player.y - Tuning.chestHeight
  return out
}

/**
 * The nearest target in front of her chest (spec 4.9; clue things use these defaults): its index
 * in `targets`, or null. Frame path.
 */
export function nearestInFront(
  player: Player, targets: readonly Terrain.Reachable[], reach = 220, behind = 50, height = 200, heightPerWidth = 0.4,
): number | null {
  return Reach.nearestInFront(targets, player.x, player.y - Tuning.chestHeight, player.facing, reach, behind, height,
    heightPerWidth)
}

/** Fraction of flight time left (1 for unlimited or no wings), for the HUD meter. */
export function flightFraction(player: Player): number {
  const d = player.flight === null ? null : player.flight.duration
  if (d === null || !(d > 0)) return 1
  return clamp(player.flightLeft / f32(d), 0, 1)
}

/** Feet height above the ground, world units (for the stats overlay). */
export function height(player: Player): number {
  return -player.y
}

// Internals

function moveFor(state: PlayerState.PlayerState): Move {
  if (state === 'attack') return attackMove
  if (state === 'capture') return captureMove
  return castMove
}

function enter(player: Player, state: PlayerState.PlayerState): void {
  if (state === player.state) return
  if (state === 'point') Spring.kick(player.squash, -0.9)
  player.state = state
  player.stateTime = 0
  player.moveFired = false
}

function settle(player: Player): void {
  if (!player.grounded) {
    enter(player, player.flying || player.levitating ? 'fly' : player.vy < 0 ? 'jump' : 'fall')
  } else if (player.pointTarget !== null) {
    enter(player, 'point')
  } else if (player.crouching) {
    enter(player, 'crouch')
  } else if (Math.abs(player.vx) > Tuning.runThreshold) {
    enter(player, 'run')
  } else if (Math.abs(player.vx) > Tuning.walkThreshold) {
    enter(player, 'walk')
  } else {
    enter(player, 'idle')
  }
}

function updateState(player: Player): void {
  switch (player.state) {
    case 'attack':
    case 'capture':
    case 'cast':
      updateMove(player)
      return
    case 'hurt':
      if (player.stateTime >= f32(Tuning.hurtTime) && player.grounded) settle(player)
      return
    case 'land':
      if (player.stateTime >= f32(player.axis !== 0 ? f32(Tuning.landTime) / 2 : Tuning.landTime)) settle(player)
      return
    case 'jump':
      if (player.flying || player.levitating) {
        enter(player, 'fly')
      } else if (player.vy > 0) {
        enter(player, 'fall')
      }
      return
    case 'fall':
      if (player.flying || player.levitating) {
        enter(player, 'fly')
      } else if (player.grounded) {
        settle(player)
      }
      return
    case 'fly':
      if (!player.flying && !player.levitating) settle(player)
      return
    default:
      settle(player)
  }
}

/** A one-shot move fires at its moment (at the wand tip of its frame) and settles when done. */
function updateMove(player: Player): void {
  const m = moveFor(player.state)
  if (!player.moveFired && player.stateTime >= f32(m.firesAt)) {
    player.moveFired = true
    wandTip(player, m.castFrame ? player.rig.cast : player.rig.attack, tip)
    fireMove(player)
  }
  if (player.stateTime >= f32(m.duration)) settle(player)
}

function fireMove(player: Player): void {
  const events = player.events
  if (events === null) return
  if (player.state === 'attack') {
    events.playerAttacked(player, tip.x, tip.y)
  } else if (player.state === 'capture') {
    events.playerCaptured(player, tip.x, tip.y)
  } else {
    events.playerCast(player, tip.x, tip.y)
  }
}

function updateAnimation(player: Player, dt: number): void {
  const anim = player.anim
  let rate = 1
  switch (player.state) {
    case 'idle':
      animateIdle(player, dt)
      break
    case 'walk':
      Animator.play(anim, player.clipWalk)
      rate = clamp(Math.abs(player.vx) / Tuning.walkSpeed, 0.6, 1.6)
      break
    case 'run':
      Animator.play(anim, player.clipRun)
      rate = clamp(Math.abs(player.vx) / Tuning.runSpeed, 0.75, 1.3)
      break
    case 'jump':
      Animator.play(anim, player.stateTime < f32(Tuning.jumpStartTime) ? player.clipJumpStart : player.clipJumpUp)
      break
    case 'fly':
      Animator.play(anim, player.vy > 380 ? player.clipFall : player.clipJumpUp)
      break
    case 'land':
      Animator.play(anim, player.clipJumpStart)
      break
    case 'capture':
    case 'point':
    case 'cast':
      Animator.play(anim, player.clipCast)
      break
    case 'crouch':
      Animator.play(anim, player.clipCrouch)
      break
    case 'fall':
      Animator.play(anim, player.clipFall)
      break
    case 'attack':
      Animator.play(anim, player.clipAttack)
      break
    case 'hurt':
      Animator.play(anim, player.clipHurt)
      break
  }
  anim.rate = rate
  Animator.update(anim, dt)
  anim.flip = player.facing < 0
  stepFootfalls(player)
}

/** Idle: the blink every random 2.2–5 s, held 0.13 s. */
function animateIdle(player: Player, dt: number): void {
  if (player.blinkLeft > 0) {
    player.blinkLeft -= dt
    Animator.play(player.anim, player.blinkLeft > 0 ? player.clipBlink : player.clipIdle)
    return
  }
  player.blinkIn -= dt
  if (player.blinkIn <= 0) {
    player.blinkLeft = Tuning.blinkTime
    player.blinkIn = Rng.range(player.rng, Tuning.blinkEvery.lowerBound, Tuning.blinkEvery.upperBound)
    Animator.play(player.anim, player.clipBlink, true)
  } else {
    Animator.play(player.anim, player.clipIdle)
  }
}

/** Footsteps on the contact frames (even indices of walk and run). */
function stepFootfalls(player: Player): void {
  if (player.state !== 'walk' && player.state !== 'run') {
    player.lastFootIndex = -1
    return
  }
  const i = Animator.index(player.anim)
  if (i === player.lastFootIndex) return
  player.lastFootIndex = i
  if (i % 2 === 0 && player.events !== null) player.events.playerStepped(player, player.state === 'run')
}

function settleBody(player: Player, dt: number): void {
  const squash = player.squash
  Spring.update(squash, dt)
  squash.value = clamp(squash.value, Tuning.squashMin, Tuning.squashMax)
  const k = player.grounded ? Tuning.leanGround : player.flying ? Tuning.leanFly : Tuning.leanAir
  const target = -(player.vx / Tuning.runSpeed) * k
  player.lean += (target - player.lean) * Math.min(1, 10 * dt)
  player.hurtFlash = Math.max(0, player.hurtFlash - Tuning.flashDecay * dt)
}

function levitateStep(player: Player, dt: number): void {
  const tx = player.levTargetX
  if (tx !== null) {
    Damped.follow(player.levX, tx, 0.5, dt)
    player.x = player.levX.value
    player.vx = player.levX.velocity
  } else {
    player.vx = approach(player.vx, 0, Tuning.groundDecel * dt)
    player.x += player.vx * dt
  }
  Damped.follow(player.levY, player.levTargetY, 0.45, dt)
  player.y = player.levY.value
  player.vy = player.levY.velocity
  player.idleTime = 0
  player.axis = 0
  updateState(player)
  updateAnimation(player, dt)
  settleBody(player, dt)
}

// Drawing

/**
 * Works out this frame's pose (into `pose`): interpolated feet (lifted by the wing-beat
 * `bodyLift` while flying), squash, breathing, lean, hurt flash and the invulnerable flicker
 * (spec 3.2).
 */
export function updatePose(player: Player, alpha: number, bodyLift: number): void {
  const p = player.pose
  const squash = player.squash.value
  p.x = lerp(player.prevX, player.x, alpha)
  p.feetY = lerp(player.prevY, player.y, alpha)
  p.y = p.feetY - bodyLift
  const breathe = player.state === 'idle' ? Math.sin(2.6 * player.time) * 0.008 : 0
  p.sx = Tuning.scale * (1 + squash * 0.55) * player.facing
  p.sy = Tuning.scale * (1 - squash + breathe)
  p.skew = player.lean
  p.flash = player.state === 'hurt' ? player.hurtFlash * (0.6 + 0.4 * Math.sin(60 * player.stateTime)) : 0
  p.opacity = 1
  if (player.invulnerable > 0 && player.state !== 'hurt' && Math.floor(f32(player.invulnerable * 14)) % 2 === 0) {
    p.opacity = 0.35
  }
  p.frame = Animator.frame(player.anim)
  p.facing = player.facing
}

/**
 * World position of a sheet point (sx, sy) (a socket, relative to the pivot, sheet pixels)
 * nudged by (dx, dy) sheet pixels, on this frame's pose (spec 3.2), into `out`. Swift's defaults
 * dx = dy = 0 are kept but sit before `out`, so callers pass them. Frame path.
 */
export function socketPoint(player: Player, sx: number, sy: number, dx = 0, dy = 0, out: Vec2): Vec2 {
  const pose = player.pose
  const px = sx + dx
  const py = sy + dy
  out.x = pose.x + px * pose.sx + py * pose.sy * pose.skew
  out.y = pose.y + py * pose.sy
  return out
}

/** The back socket of the frame shown now (sheet pixels), into `out`. Frame path. */
export function backSocket(player: Player, out: Vec2): Vec2 {
  const f = player.pose.frame
  const b = f >= 0 && f < player.rig.back.length ? player.rig.back[f] : FairyRig.backFallback
  out.x = b.x
  out.y = b.y
  return out
}

/** The wand socket of the frame shown now (sheet pixels), into `out`. Frame path. */
export function wandSocket(player: Player, out: Vec2): Vec2 {
  const f = player.pose.frame
  const w = f >= 0 && f < player.rig.wand.length ? player.rig.wand[f] : FairyRig.wandFallback
  out.x = w.x
  out.y = w.y
  return out
}

/** Her back in the world on the sim state (no squash), for effects fired during a step, into `out`. Frame path. */
export function backPoint(player: Player, out: Vec2): Vec2 {
  const f = Animator.frame(player.anim)
  const b = f >= 0 && f < player.rig.back.length ? player.rig.back[f] : FairyRig.backFallback
  out.x = player.x + b.x * Tuning.scale * player.facing
  out.y = player.y + b.y * Tuning.scale
  return out
}

/** Her shadow's colour; its alpha comes from `Tuning.shadowAlpha`, the height and her opacity. */
const SHADOW = Color.rgb(52, 28, 70)

/** Her shadow on the highest floor under her (spec 4.10, 10.13). Draw before her and her wings. */
export function drawShadow(player: Player, r: Quads.Quads, terrain: Terrain.Terrain): void {
  if (player.hidden) return
  const fx = player.pose.x
  const feetY = player.pose.feetY
  const floor = Terrain.shadowFloor(terrain, fx, feetY)
  if (floor === null) return
  const lift = clamp(1 - (floor - feetY) / Tuning.shadowFade, 0, 1)
  if (!(lift > 0)) return
  const size = 0.35 + 0.65 * lift
  Quads.shape(r, Shape.disc, fx - player.facing * 8, floor + 4, Tuning.shadowWidth * size, Tuning.shadowHeight * size,
    SHADOW, Tuning.shadowAlpha * lift * player.pose.opacity, Blend.alpha, 0.1)
}

/** Her body with this frame's pose. */
export function drawBody(player: Player, r: Quads.Quads): void {
  const sheet = player.sheet
  if (player.hidden || sheet === null) return
  const pose = player.pose
  Quads.spriteScaled(r, sheet, pose.frame, pose.x, pose.y, pose.sx, pose.sy, Color.WHITE, pose.opacity, Blend.alpha, 0,
    pose.skew, pose.flash)
}
