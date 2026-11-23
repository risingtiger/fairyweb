// Port of FairyWings/Game/Actors/Player.swift
// SKELETON: signatures only
// `PlayerState` and `FairyRig`, declared in Player.swift, have members of their own:
// actors/playerState.ts and actors/fairyRig.ts.
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import type { Vec2 } from '../../engine/core/math'
import type * as Spring from '../../engine/core/spring'
import type * as InputState from '../../engine/input/inputState'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as FlightAbility from '../prizes/flightAbility'
import * as FairyRig from './fairyRig'
import type * as PlayerState from './playerState'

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
  void parts
  return notPorted('PlayerEvents.withDefaults')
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
  // + private state
}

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
  void [rig, sheet]
  return notPorted('Player.init')
}

/** A fairy drawn from the loaded sheet, its rig read from it. Swift `Player(sheet:)`. */
export function createSheet(sheet: SpriteSheet.SpriteSheet): Player {
  void sheet
  return notPorted('Player.initSheet')
}

/** Sets `flight` (the Swift `didSet`: a change re-arms the flight bookkeeping). Call every step. */
export function setFlight(player: Player, flight: FlightAbility.FlightAbility | null): void {
  void [player, flight]
  return notPorted('Player.setFlight')
}

/** Puts her at (x, y) at rest, on the ground if y is 0. */
export function reset(player: Player, x: number, y: number, facing: number): void {
  void [player, x, y, facing]
  return notPorted('Player.reset')
}

// Step (spec 4.2)

/** One fixed step (`now` the sim clock, seconds). `input` may be null (no controls at all, e.g. tests of physics alone). */
export function step(player: Player, dt: number, now: number, input: InputState.InputState | null, terrain: Terrain.Terrain): void {
  void [player, dt, now, input, terrain]
  return notPorted('Player.step')
}

// Moves and cutscenes

/**
 * Knocks her over (spec 4.5): she hops up and away from the hit, flashes and is safe for a
 * while. `knock` is the direction she's thrown (±1); she turns to face the other way (toward
 * the hit). Ignored while invulnerable, already hurt, or levitating. Swift `hurt(knock:)`.
 */
export function hurt(player: Player, knock: number): void {
  void [player, knock]
  return notPorted('Player.hurt')
}

/** Knocks her away from a thing at `fromX`. Swift `hurt(from:)`. */
export function hurtFrom(player: Player, fromX: number): void {
  void [player, fromX]
  return notPorted('Player.hurtFrom')
}

/**
 * Magic carries her (spec 4.8): her feet glide to `toY` (0.45 s smoothing) and, with an `x`,
 * over to it (0.5 s); without one (null) she drifts to a stop. Calling again changes the targets.
 */
export function levitate(player: Player, toY: number, x: number | null): void {
  void [player, toY, x]
  return notPorted('Player.levitate')
}

/**
 * A cutscene puts her feet exactly at (toX, y) this step, moving at (vx, vy) (she's levitating:
 * it starts that if she wasn't). Call it every step, before she steps, to carry her along a
 * path with no lag (`levitate` eases toward its target instead).
 */
export function carry(player: Player, toX: number, y: number, vx = 0, vy = 0): void {
  void [player, toX, y, vx, vy]
  return notPorted('Player.carry')
}

/**
 * While a cutscene carries her (the dragon fights), shows a pose: 'attack' waves her wand
 * (the attack fires as usual: `PlayerEvents.playerAttacked`, then the story's `attacked`),
 * 'hurt' knocks her about, flashing, until 'fly' settles her again.
 */
export function perform(player: Player, state: PlayerState.PlayerState): void {
  void [player, state]
  return notPorted('Player.perform')
}

/** Hands control back; in the air she falls (or flies) from where she is. */
export function release(player: Player): void {
  void player
  return notPorted('Player.release')
}

/**
 * A cutscene walks her to world x at her walking pace, whatever the controls say (she
 * can't jump or use her wand meanwhile); null hands her feet back. Call again each step to
 * follow a moving x. Swift `walk(to:)`.
 */
export function walk(player: Player, tx: number | null): void {
  void [player, tx]
  return notPorted('Player.walk')
}

/** Points her wand at world x while reading (null = stop pointing). */
export function pointAt(player: Player, x: number | null): void {
  void [player, x]
  return notPorted('Player.pointAt')
}

/** Takes her straight off the wings (the wings were put away mid-air). */
export function stopFlying(player: Player): void {
  void player
  return notPorted('Player.stopFlying')
}

/** Keeps her right of the left wall (spec 2.1): clamps x and kills leftward speed. */
export function clampLeft(player: Player, wallX: number): void {
  void [player, wallX]
  return notPorted('Player.clampLeft')
}

/**
 * Keeps her left of a right-hand wall (the tall tree's playfield edge): clamps x and kills
 * rightward speed.
 */
export function clampRight(player: Player, wallX: number): void {
  void [player, wallX]
  return notPorted('Player.clampRight')
}

/**
 * The wand tip of a sheet frame (not the animated pose): (x + wandX × 1.1 × facing,
 * y + wandY × 1.1), into `out`. The cast frame's tip is 156 ahead and 266 up. Frame path.
 */
export function wandTip(player: Player, frame: number, out: Vec2): Vec2 {
  void [player, frame, out]
  return notPorted('Player.wandTip')
}

/** Her chest, where reach checks start, into `out`. Frame path. */
export function chest(player: Player, out: Vec2): Vec2 {
  void [player, out]
  return notPorted('Player.chest')
}

/**
 * The nearest target in front of her chest (spec 4.9; clue things use these defaults): its index
 * in `targets`, or null. Frame path.
 */
export function nearestInFront(
  player: Player, targets: readonly Terrain.Reachable[], reach = 220, behind = 50, height = 200, heightPerWidth = 0.4,
): number | null {
  void [player, targets, reach, behind, height, heightPerWidth]
  return notPorted('Player.nearestInFront')
}

/** Fraction of flight time left (1 for unlimited or no wings), for the HUD meter. */
export function flightFraction(player: Player): number {
  void player
  return notPorted('Player.flightFraction')
}

/** Feet height above the ground, world units (for the stats overlay). */
export function height(player: Player): number {
  void player
  return notPorted('Player.height')
}

// Drawing

/**
 * Works out this frame's pose (into `pose`): interpolated feet (lifted by the wing-beat
 * `bodyLift` while flying), squash, breathing, lean, hurt flash and the invulnerable flicker
 * (spec 3.2).
 */
export function updatePose(player: Player, alpha: number, bodyLift: number): void {
  void [player, alpha, bodyLift]
  return notPorted('Player.updatePose')
}

/**
 * World position of a sheet point (sx, sy) (a socket, relative to the pivot, sheet pixels)
 * nudged by (dx, dy) sheet pixels, on this frame's pose (spec 3.2), into `out`. Swift's defaults
 * dx = dy = 0 are kept but sit before `out`, so callers pass them. Frame path.
 */
export function socketPoint(player: Player, sx: number, sy: number, dx = 0, dy = 0, out: Vec2): Vec2 {
  void [player, sx, sy, dx, dy, out]
  return notPorted('Player.socketPoint')
}

/** The back socket of the frame shown now (sheet pixels), into `out`. Frame path. */
export function backSocket(player: Player, out: Vec2): Vec2 {
  void [player, out]
  return notPorted('Player.backSocket')
}

/** The wand socket of the frame shown now (sheet pixels), into `out`. Frame path. */
export function wandSocket(player: Player, out: Vec2): Vec2 {
  void [player, out]
  return notPorted('Player.wandSocket')
}

/** Her back in the world on the sim state (no squash), for effects fired during a step, into `out`. Frame path. */
export function backPoint(player: Player, out: Vec2): Vec2 {
  void [player, out]
  return notPorted('Player.backPoint')
}

/** Her shadow on the highest floor under her (spec 4.10, 10.13). Draw before her and her wings. */
export function drawShadow(player: Player, r: Quads.Quads, terrain: Terrain.Terrain): void {
  void [player, r, terrain]
  return notPorted('Player.drawShadow')
}

/** Her body with this frame's pose. */
export function drawBody(player: Player, r: Quads.Quads): void {
  void [player, r]
  return notPorted('Player.drawBody')
}
