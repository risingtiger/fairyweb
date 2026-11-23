// Port of FairyWings/Game/Game.swift
// SKELETON: signatures only
import type * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import type * as Terrain from '../engine/physics/terrain'
import type * as Camera from '../engine/render/camera'
import type * as ParallaxBackground from '../engine/render/parallaxBackground'
import type * as Quads from '../engine/render/quads'
import type * as HudModel from '../hud/hudModel'
import type * as Npc from './actors/npc'
import type * as Player from './actors/player'
import type * as Sidekick from './actors/sidekick'
import type * as CeremonyFairy from './adapters/ceremonyFairy'
import type * as CeremonyWardrobe from './adapters/ceremonyWardrobe'
import type * as CeremonyWingCharm from './adapters/ceremonyWingCharm'
import type * as TwinkleReactor from './adapters/twinkleReactor'
import type * as Assets from './assets'
import type * as Ceremony from './fx/ceremony'
import type * as Effects from './fx/effects'
import type * as ObjectArt from './fx/objectArt'
import type * as Party from './fx/party'
import type * as SpectacleProtocols from './fx/spectacleProtocols'
import type * as GameAudio from './gameAudio'
import { notPorted } from './notPorted'
import type * as SkySightArt from './pool/skySightArt'
import type * as FlightAbility from './prizes/flightAbility'
import type * as WingCharm from './prizes/wingCharm'
import type * as Wings from './prizes/wings'
import type * as ReadingQuest from './quest/readingQuest'
import type * as Story from './quest/story'
import type * as VoiceCues from './quest/voiceCues'
import type * as LeftWall from './world/leftWall'
import type * as Level from './world/level'
import type * as LevelExit from './world/levelExit'
import type * as ObstacleCourse from './world/obstacleCourse'
import type * as SideWalls from './world/sideWalls'
import type * as PhraseChoice from './pool/phraseChoice'

/** Tunables. */
export const Tuning = {
  /** The wings button's poof shows this far behind and above her feet, world units. */
  poofBehind: 40,
  poofAbove: 150,
  /** The gap rescue's poof shows this far above her feet; its sound's volume and rate. */
  rescuePoofAbove: 120,
  /** A landing's hardness: (impact − 150) / 2100, clamped (spec 12.2). */
  landSoft: 150,
  landRange: 2100,
  /** Wings fluttering off to hide shed a trail sparkle this often, seconds. */
  charmTrailEvery: 0.05,
  /** Until the first frame says otherwise, the view is 4:3. */
  defaultAspect: 4.0 / 3.0,
  /**
   * With less than this much flight left, lights pulse round her to say she's about to
   * drop, seconds; they pulse this often a second at first, `warnRateRise` more at the end.
   */
  warnBelow: 0.8,
  warnRate: 2.5,
  warnRateRise: 3,
  /** The warning centres this far above her feet (her middle), world units. */
  warnHeight: 190,
} as const

/**
 * One level of the game, composed (ARCHITECTURE "Game"): the level's world (the meadow and
 * its obstacle course, or whatever its story builds), the fairy, the elf, Twinkle, her wings and
 * the floating wing charms, the walls, the camera, the effects, the party, the wing ceremony, the
 * story that directs them and the door out at the end (the same in every level).
 *
 * The level says what's there (`Level`: course, charms, elf, playfield walls, starting wings,
 * flight); the story (`Story`, made by `Level.makeStory`) brings the plot and anything else the
 * level needs, through the hooks documented on `Story` and in docs/level2/SEAM.md.
 *
 * Per simulation step (`step`): story world → course → exit island → player → course rescue →
 * story after-player → walls → wings → star → charms → story (which drives the elf's
 * behaviours) → exit (walks her in) → elf → effects → camera → motes → ceremony → party.
 * Per frame (`render`): the fixed draw order from ARCHITECTURE "Draw order" with the story's
 * slots (see `Story`), ending in the screen view (the app draws the touch pad last). Her moves
 * become effects, sounds and Twinkle's reactions here (spec 10.3, 12.2, 5.2).
 *
 * The game is its player's `PlayerEvents`, its course's `CourseEvents` and its story's
 * `StoryEvents` (Swift conformances): the functions below, wrapped by `playerEvents`,
 * `courseEvents` and `storyEvents`. Fields the Swift marks `private(set)` are read only outside
 * this module.
 */
export type Game = {
  readonly level: Level.Level
  /** The HUD the game patches (null in some tests). */
  readonly hud: HudModel.HudModel | null
  // The world.
  readonly terrain: Terrain.Terrain
  /** The obstacle course (stepped and drawn only when the level has one, `Level.hasCourse`). */
  readonly course: ObstacleCourse.ObstacleCourse
  /** The meadow's left wall that follows her (used when the level has no `playfield`). */
  readonly wall: LeftWall.LeftWall
  /** The playfield's walls at both edges (a level with a `playfield`), or null. */
  readonly sideWalls: SideWalls.SideWalls | null
  /** The floating island and its orb door at the end, and the space between worlds beyond. */
  readonly exit: LevelExit.LevelExit
  /**
   * The painted objects every level shares (the door, the touch pad's icons, the heart); null
   * draws the shader shapes.
   */
  readonly objectArt: ObjectArt.ObjectArt | null
  /** The level's camera: the story's own (`Story.makeCamera`) or the side-scrolling `Camera`. */
  readonly camera: Camera.LevelCamera
  readonly background: ParallaxBackground.ParallaxBackground
  // The cast.
  readonly player: Player.Player
  /** The elf (stepped and drawn only when the level has him, `Level.hasElf`). */
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly wings: Wings.Wings
  /** The wing charms floating over the start (the meadow: purple, rainbow). */
  readonly charms: readonly WingCharm.WingCharm[]
  // Spectacle.
  readonly effects: Effects.Effects
  readonly party: Party.Party
  readonly ceremony: Ceremony.Ceremony
  // The story.
  /** The level's story (the meadow's is the reading quest). */
  readonly story: Story.Story
  /** The meadow's reading quest, for code that only makes sense there (null in other levels). */
  readonly readingQuest: ReadingQuest.ReadingQuest | null
  // Sound.
  readonly audio: GameAudio.GameAudio | null
  readonly sound: SpectacleProtocols.SoundPlayer | null
  // The ceremony's views of the cast.
  readonly ceremonyFairy: CeremonyFairy.CeremonyFairy
  readonly wardrobe: CeremonyWardrobe.CeremonyWardrobe
  readonly twinkle: TwinkleReactor.TwinkleReactor
  /** The charm being given while the ceremony runs. */
  featuredCharm: CeremonyWingCharm.CeremonyWingCharm | null
  /**
   * Called when the level is over: the app moves on to the next level once she has floated
   * between worlds a moment. Writable.
   */
  onOutcome: ((outcome: Story.LevelOutcome) => void) | null
  /** How the level ended, once it has. */
  outcome: Story.LevelOutcome | null
  /** The view's width / height (kept from the last frame drawn). */
  aspect: number
  /** Seconds of play. */
  time: number
  /**
   * Seconds she has done nothing: no controls and no reading finger (the elf waits on her,
   * reading his book, once it's long enough).
   */
  quietTime: number
  /** The reading pool's pictures' art, for the `?pictures` gallery (null: drawn from shapes). */
  readonly pictureArt: SkySightArt.SkySightArt | null
  // + private state
}

/**
 * Lays the level out with its cast in their opening places (spec 2.7) and makes its story.
 * `phrase` is the meadow's phrase when it's given (null: the reading pool picks). `sound` and
 * `voice` replace the assets' audio (tests). `makeStory` makes the story instead of
 * `level.makeStory` (tests). Load time.
 *
 * Defaults: featuredCharm null; onOutcome null; outcome null; aspect `Tuning.defaultAspect`; time,
 * quietTime 0.
 */
export function create(
  level: Level.Level, assets: Assets.Assets, hud: HudModel.HudModel | null, phrase: PhraseChoice.PhraseChoice | null = null,
  sound: SpectacleProtocols.SoundPlayer | null = null, voice: VoiceCues.VoicePlayer | null = null,
  makeStory: ((setup: Story.StorySetup) => Story.Story) | null = null,
): Game {
  void [level, assets, hud, phrase, sound, voice, makeStory]
  return notPorted('Game.init')
}

/** The view the camera shows now (latest step), world units, into `out`. Frame path. */
export function view(game: Game, out: Camera.CameraView): Camera.CameraView {
  void [game, out]
  return notPorted('Game.view')
}

/** The touch controls are up. */
export function padShown(game: Game): boolean {
  void game
  return notPorted('Game.padShown')
}

/** Width of the view, world units. */
export function viewWidth(game: Game): number {
  void game
  return notPorted('Game.viewWidth')
}

/**
 * What her worn wings let her do in this level: the level's `flight` while she wears any
 * (when it has one), else the pair's own; null with none worn.
 */
export function flight(game: Game): FlightAbility.FlightAbility | null {
  void game
  return notPorted('Game.flight')
}

// Step

/**
 * One fixed step (`now` the sim clock, seconds). `input` is the action state (null: no controls,
 * e.g. physics tests); `aim` the reading finger in screen space (null: nothing points).
 */
export function step(
  game: Game, dt: number, now: number, input: InputState.InputState | null, aim: Pointer.PointerAim | null,
): void {
  void [game, dt, now, input, aim]
  return notPorted('Game.step')
}

// Render

/**
 * Draws the frame back to front (ARCHITECTURE "Draw order", spec 11.6, with the story's
 * slots). Ends in the screen view; the app draws the touch pad after. Keeps the view's aspect.
 */
export function render(game: Game, r: Quads.Quads, alpha: number): void {
  void [game, r, alpha]
  return notPorted('Game.render')
}

// About to drop

/**
 * 0 normally; while she flies on limited wings with less than `Tuning.warnBelow` seconds
 * left, rises from just above 0 to 1 as the flight runs out.
 */
export function flightWarning(game: Game): number {
  void game
  return notPorted('Game.flightWarning')
}

// Wings

/**
 * The wings button / E (spec 10.10): the next pair she owns, then put away, then round
 * again, with a poof. Ignored during the ceremony.
 */
export function cycleWings(game: Game): void {
  void game
  return notPorted('Game.cycleWings')
}

/** She earns a pair of wings: into the wardrobe and on, and the HUD badge shows it. */
export function earnWings(game: Game, id: string): void {
  void [game, id]
  return notPorted('Game.earnWings')
}

/** Puts the wing badge in step with the wardrobe. */
export function syncWingBadge(game: Game): void {
  void game
  return notPorted('Game.syncWingBadge')
}

/** The flight meter for limited wings while worn (−1 hides it). Call every frame. */
export function flightGauge(game: Game): number {
  void game
  return notPorted('Game.flightGauge')
}

/**
 * Patches the HUD with what changes frame to frame (talking, whether the reading can be
 * skipped, the flight meter, the ending's fade). Call once per displayed frame.
 */
export function syncHud(game: Game): void {
  void game
  return notPorted('Game.syncHud')
}

// StoryEvents

export function storyStars(game: Game, count: number, goal: number): void {
  void [game, count, goal]
  return notPorted('Game.storyStars')
}

export function storySentence(game: Game, id: string, locked: boolean): void {
  void [game, id, locked]
  return notPorted('Game.storySentence')
}

/** The purple charm emerges at (x, y) and the ceremony gives it to her; `done` once it's over. */
export function storyWingsFound(game: Game, x: number, y: number, done: () => void): void {
  void [game, x, y, done]
  return notPorted('Game.storyWingsFound')
}

/** The exit appears ahead of her (the level's exit placement must be 'ahead'). */
export function storyShowExit(game: Game): void {
  void game
  return notPorted('Game.storyShowExit')
}

/** The exit appears at (x, y) (the level's exit placement must be 'story'). Swift `storyShowExit(at:)`. */
export function storyShowExitAt(game: Game, x: number, y: number): void {
  void [game, x, y]
  return notPorted('Game.storyShowExitAt')
}

export function storyEnded(game: Game): void {
  void game
  return notPorted('Game.storyEnded')
}

/** The game as its story's `StoryEvents` (the conformance; a story's `start` keeps it). Event time. */
export function storyEvents(game: Game): Story.StoryEvents {
  void game
  return notPorted('Game.storyEvents')
}

// PlayerEvents (spec 10.3, 12.2, 5.2)

export function playerJumped(game: Game, player: Player.Player): void {
  void [game, player]
  return notPorted('Game.playerJumped')
}

export function playerLanded(game: Game, player: Player.Player, impact: number): void {
  void [game, player, impact]
  return notPorted('Game.playerLanded')
}

export function playerStepped(game: Game, player: Player.Player, running: boolean): void {
  void [game, player, running]
  return notPorted('Game.playerStepped')
}

export function playerAttacked(game: Game, player: Player.Player, tipX: number, tipY: number): void {
  void [game, player, tipX, tipY]
  return notPorted('Game.playerAttacked')
}

export function playerCaptured(game: Game, player: Player.Player, tipX: number, tipY: number): void {
  void [game, player, tipX, tipY]
  return notPorted('Game.playerCaptured')
}

export function playerCast(game: Game, player: Player.Player, tipX: number, tipY: number): void {
  void [game, player, tipX, tipY]
  return notPorted('Game.playerCast')
}

export function playerHurt(game: Game, player: Player.Player, headX: number, headY: number): void {
  void [game, player, headX, headY]
  return notPorted('Game.playerHurt')
}

export function playerTookOff(game: Game, player: Player.Player): void {
  void [game, player]
  return notPorted('Game.playerTookOff')
}

export function playerTired(game: Game, player: Player.Player): void {
  void [game, player]
  return notPorted('Game.playerTired')
}

/** The game as its player's `PlayerEvents` (the conformance). Load time. */
export function playerEvents(game: Game): Player.PlayerEvents {
  void game
  return notPorted('Game.playerEvents')
}

// CourseEvents (spec 2.6)

export function courseCaught(game: Game, x: number, y: number): void {
  void [game, x, y]
  return notPorted('Game.courseCaught')
}

export function courseRescueTrail(game: Game, x: number, y: number): void {
  void [game, x, y]
  return notPorted('Game.courseRescueTrail')
}

/** The game as its course's `CourseEvents` (the conformance). Load time. */
export function courseEvents(game: Game): ObstacleCourse.CourseEvents {
  void game
  return notPorted('Game.courseEvents')
}
