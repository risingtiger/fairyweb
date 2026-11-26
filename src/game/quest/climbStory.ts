// Port of FairyWings/Game/Quest/ClimbStory.swift
// SKELETON: signatures only
// The story record is wrapped into the game's protocols once, at load: `story` (`Story`),
// `clueStage`, `climbReadingEvents`, `climbEvents` and `exitPlatformDrawer`. `create` makes those it
// wires itself (the course's events, the reading's stage and events); `start` sets the exit's
// platform drawer.
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import type * as CeremonyKeepsake from '../adapters/ceremonyKeepsake'
import type * as ClimbCamera from '../climb/climbCamera'
import type * as ClimbCourse from '../climb/climbCourse'
import type * as ClimbEvents from '../climb/climbEvents'
import type * as ClimbLayout from '../climb/climbLayout'
import * as ClimbPlayfield from '../climb/climbPlayfield'
import type * as Perch from '../climb/perch'
import type * as PerchLook from '../climb/perchLook'
import type * as PipWings from '../climb/pipWings'
import type * as TreeBackdrop from '../climb/treeBackdrop'
import type * as ClimbReading from '../climbReading/climbReading'
import type * as ClueChallenge from '../climbReading/clueChallenge'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import type * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import type * as Game from '../game'
import type * as ReadingTurn from '../reading/readingTurn'
import type * as LevelExit from '../world/levelExit'
import type * as Level from '../world/level'
import * as Tree from '../world/tree'
import type * as Story from './story'
import type * as VoiceCues from './voiceCues'
import { notPorted } from '../notPorted'
import type * as SkySight from '../pool/skySight'

/**
 * Where the story is (for the stats, the logs and the autopilot).
 * - `intro`: she and Pip walk in from the left; he says his wings are up at the top; she listens.
 * - `climb`: climbing between reading stops.
 * - `stop`: she's landed on a reading stop: held, Twinkle gets ready and tosses the sentence.
 * - `read`: reading the sentence (and the cheers).
 * - `dissolve`: the words swirl apart.
 * - `pick`: the candidates are in (or coming): she picks one, from what she read.
 * - `confirm`: she picked the right one: the confirmation plays.
 * - `wingsArrive`: after the last stop: the golden flower with Pip's wings drifts in.
 * - `wings`: she flies to Pip's wings and catches them.
 * - `ceremony`: the wing ceremony.
 * - `door`: the door out drifts in on its leaf and waits for her.
 * - `through`: the door is open: she walks through, into the space between worlds.
 */
export type Phase =
  | 'intro'
  | 'climb'
  | 'stop'
  | 'read'
  | 'dissolve'
  | 'pick'
  | 'confirm'
  | 'wingsArrive'
  | 'wings'
  | 'ceremony'
  | 'door'
  | 'through'

/** Every phase, in order (`Phase.allCases`). */
export const allPhases: readonly Phase[] = [
  'intro',
  'climb',
  'stop',
  'read',
  'dissolve',
  'pick',
  'confirm',
  'wingsArrive',
  'wings',
  'ceremony',
  'door',
  'through',
]

/** Its place in `phaseNames` (the extension's `Phase.index`). */
export function index(_phase: Phase): number {
  return notPorted('ClimbStory.index')
}

/** Tunables. */
export const Tuning = {
  /**
   * Pip walks in from this far beyond the left edge of the view (well off screen) to his spot,
   * Crystal behind him to hers, as far each (so they stop together), world units; the view holds
   * still on the middle between their spots meanwhile.
   */
  walkInFrom: 260,
  /** Pip walks in at her walking pace, units/s. */
  pipWalkSpeed: Player.Tuning.walkSpeed,
  /** The scene clears from the meadow's blur over this long as it starts, seconds. */
  unblurFor: 1.4,
  /** She has stopped once within this far of her start, moving slower than this, world units and units/s. */
  walkInNear: 8,
  walkInSlow: 20,
  /**
   * Pip starts his line this long after she has walked in, seconds; she listens until it's over plus
   * `introAfter`, while he waves.
   */
  introLineAfter: 0.3,
  introAfter: 0.8,
  /** He waves this long more once his line is over, and waves goodbye this long when she first leaves the ground, seconds. */
  introWave: 3,
  goodbyeWave: 4.5,
  /**
   * The camera looks this far above the normal framing while the wings perch comes in and she flies
   * to it (the crown in view), and while the door comes in, world units.
   */
  wingsLookUp: 110,
  doorLookUp: 120,
  /** While the wings perch or the door is on its way, the camera's target moves this share of the way toward it, so she sees it arrive. */
  wingsPan: 0.35,
  doorPan: 0.45,
  /** A catch takes Pip's wings within this far of them (sideways, and up or down), world units. */
  catchReachX: 280,
  catchReachY: 330,
  /**
   * Sounds (DESIGN §10): a perch breaking (`stomp` at 0.8 + `toss` at 0.6), shaking, a trap
   * regrowing, the fall-back's puff catching her (`wings`, soft).
   */
  breakVolume: 0.9,
  shakeVolume: 0.35,
  regrowVolume: 0.5,
  caughtVolume: 0.45,
} as const

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

/** Where the view holds while they walk in: the middle between her start and Pip's spot, at the foot of the trunk. */
export const walkInCentre: number = (ClimbPlayfield.start.x + ClimbPlayfield.pipStart.x) / 2

/**
 * Level 2's story, "the tall tree" (docs/level2/DESIGN.md §1): the scene clears from the meadow's
 * blur as Crystal and Pip walk in together from the left and stop in the middle of the screen at the
 * foot of a giant tree; Pip says his wings are up at the very top; Crystal climbs, hopping from perch
 * to perch with her purple wings (missing a hop floats her back a couple of perches). Five times on
 * the way up she lands on a reading stop, Twinkle tosses a sentence up and she reads it; for the
 * first four the candidate perches drift in and she picks the one the sentence names (a wrong one
 * crumbles and drops her back; the right one gets the color orb). The fifth sends her to Pip's wings
 * on a golden flower near the crown: she catches them, the wing ceremony turns them into a keepsake
 * beside Twinkle, and a big leaf drifts in with the door out.
 *
 * It assembles the climb package (`ClimbCourse`: perches, the fall-back, `ClimbCamera`), the reading
 * package (`ClimbReading`: the five stops, the orb, the confirmation) and the level seam:
 * - **ClueStage** for the reading: candidates come in at the layout's fork slots (the reading counts
 *   stops from 0, the climb from 1: `stop + 1` here, and `landedOnStop(n - 1)` when she lands on a
 *   `stop` perch n), the camera looks up and frames her for reading, she's held still. While she
 *   picks, the camera centres on the fork and eases out until every candidate in play is on screen
 *   (`ClimbCamera.show`).
 * - **ClimbEvents** from the course: landings go to the reading (stop perches, candidates), breaks
 *   and the fall-back become sounds and Twinkle's reactions.
 * - **ClimbReadingEvents**: the stars and the sentence go to the HUD; the last stop brings the wings
 *   perch in.
 * - **ExitPlatformDrawer**: the door's platform is a big green leaf drawn by the perch painter.
 *
 * Per step: `beforePlayer` moves the perches; `afterPlayer` watches her landings and runs the
 * fall-back; `update` steps the reading (after her and Twinkle), Pip, Pip's wings and the finale.
 * Per frame: the backdrop, the perches (behind the cast), the orb, the pulse, the fall-back's puff
 * and Pip's wings once awake (in front), the sentence (screen).
 */
export type ClimbStory = {
  readonly layout: ClimbLayout.ClimbLayout
  /** The perches, the fall-back, the debris. */
  readonly course: ClimbCourse.ClimbCourse
  /** The five reading stops and their shared reading parts. */
  readonly reading: ClimbReading.ClimbReading
  /** The level's camera. */
  readonly camera: ClimbCamera.ClimbCamera
  /** The tree behind it all. */
  readonly backdrop: TreeBackdrop.TreeBackdrop
  /** Pip's wings at the top, and the keepsake they become. */
  readonly pipWings: PipWings.PipWings
  /** Pip's wings as the ceremony gives them. */
  readonly keepsake: CeremonyKeepsake.CeremonyKeepsake
  /** The big leaf the door stands on (display only: drawn where the exit's platform is). */
  readonly exitLeaf: Perch.Perch

  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly effects: Effects.Effects
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly voice: VoiceCues.VoicePlayer | null
  readonly exit: LevelExit.LevelExit
  /** Where the story reports to (the game; Swift `weak`). */
  events: Story.StoryEvents | null

  phase: Phase
  /** Seconds in the current phase (the `Story` protocol's `phaseTime`). */
  phaseTime: number
  /** Seconds since the story started. */
  clock: number
  /** She has walked in to her start. */
  walkedIn: boolean
  /** Pip has finished (or been skipped) and she can climb. */
  introDone: boolean
  /** She's held still for reading (the reading stage asked). */
  holdingForReading: boolean
  /** Reading stops finished (0…5), right and wrong candidates landed on. */
  stopsFinished: number
  rightPicks: number
  wrongPicks: number
  /** She caught Pip's wings (the ceremony began) / the ceremony is over. */
  wingsCaught: boolean
  ceremonyFinished: boolean
  // + private state
}

/**
 * Builds the tree from `layout` with the level's art (the atlas painter and the stacked backdrop;
 * throws if the tree's art is missing: it is required on the web). Load time.
 */
export function create(_setup: Story.StorySetup, _layout: ClimbLayout.ClimbLayout = Tree.climbLayoutTree()): ClimbStory {
  return notPorted('ClimbStory.create')
}

// MARK: The protocol records (made once, at load: they make closures)

/** Filled by `story`: the record it returns, looked up again by `fromStory`. */
const stories = new WeakMap<Story.Story, ClimbStory>()

/** This story as the game's `Story`: every hook it implements, the `Story.withDefaults` rest. */
export function story(_climb: ClimbStory): Story.Story {
  return notPorted('ClimbStory.story')
}

/** The climb behind a `Story` made by `story`, or null (Swift `story as? ClimbStory`; the autopilot uses it). */
export function fromStory(made: Story.Story): ClimbStory | null {
  return stories.get(made) ?? null
}

/** This story as the reading's `ClueStage`. */
export function clueStage(_climb: ClimbStory): ClueProtocols.ClueStage {
  return notPorted('ClimbStory.clueStage')
}

/** This story as the reading's `ClimbReadingEvents`. */
export function climbReadingEvents(_climb: ClimbStory): ClueProtocols.ClimbReadingEvents {
  return notPorted('ClimbStory.climbReadingEvents')
}

/** This story as the course's `ClimbEvents`. */
export function climbEvents(_climb: ClimbStory): ClimbEvents.ClimbEvents {
  return notPorted('ClimbStory.climbEvents')
}

/** This story as the exit's `ExitPlatformDrawer`. */
export function exitPlatformDrawer(_climb: ClimbStory): LevelExit.ExitPlatformDrawer {
  return notPorted('ClimbStory.exitPlatformDrawer')
}

// MARK: Read-only views

/** True while Pip talks (the HUD's Skip button). */
export function talking(_climb: ClimbStory): boolean {
  return notPorted('ClimbStory.talking')
}

export function canSkipReading(_climb: ClimbStory): boolean {
  return notPorted('ClimbStory.canSkipReading')
}

/** The stars she earns swirl round Twinkle (the game draws them, the ceremony flings them). */
export function starSwirl(_climb: ClimbStory): StarOrbs.StarOrbs | null {
  return notPorted('ClimbStory.starSwirl')
}

/** Into `phaseNames`. */
export function phaseIndex(_climb: ClimbStory): number {
  return notPorted('ClimbStory.phaseIndex')
}

/** True while Pip's line plays (his mouth moves). */
export function pipSpeaking(_climb: ClimbStory): boolean {
  return notPorted('ClimbStory.pipSpeaking')
}

/** The scene clears from the meadow's blur as it starts: 1 … 0 (the HUD draws it). */
export function ending(_climb: ClimbStory): number {
  return notPorted('ClimbStory.ending')
}

// MARK: Story

/** The level's camera (`ClimbCamera.levelCamera`). Load time. */
export function makeCamera(_climb: ClimbStory, _level: Level.Level): Camera.LevelCamera | null {
  return notPorted('ClimbStory.makeCamera')
}

/** Wires the story into the game and puts everyone in their opening places. Load time. */
export function start(_climb: ClimbStory, _game: Game.Game): void {
  return notPorted('ClimbStory.start')
}

/** Moves the perches and the backdrop's clouds. Frame path. */
export function beforePlayer(_climb: ClimbStory, _dt: number): void {
  return notPorted('ClimbStory.beforePlayer')
}

/** Her landings, the breaks and the fall-back. Frame path. */
export function afterPlayer(_climb: ClimbStory, _dt: number): void {
  return notPorted('ClimbStory.afterPlayer')
}

/**
 * One step: the reading, Pip's wings, Pip, the phase; while she picks, `camera.show` is the
 * candidates' span (`ClimbCourse.candidateSpan(course, activeStop + 1, camera.show)` → `hasShow`).
 * Frame path.
 */
export function update(
  _climb: ClimbStory,
  _dt: number,
  _now: number,
  _view: Story.QuestView,
  _aim: Pointer.PointerAim | null,
  _input: InputState.InputState | null,
): void {
  return notPorted('ClimbStory.update')
}

/** The story's phase for a reading stop's phase. (Swift's static `phase(for:)`.) */
export function phaseFor(_p: ClueChallenge.Phase): Phase {
  return notPorted('ClimbStory.phase')
}

/**
 * What the camera follows this step: `base` (the game's target) held still on `walkInCentre` during
 * the intro, panned toward the wings slot or the door while they arrive. Into `out` (may be `base`).
 * Frame path.
 */
export function cameraTarget(_climb: ClimbStory, _base: Readonly<Camera.CameraTarget>, _out: Camera.CameraTarget): Camera.CameraTarget {
  return notPorted('ClimbStory.cameraTarget')
}

// MARK: Talking and the grown-ups

export function skipTalk(_climb: ClimbStory): void {
  return notPorted('ClimbStory.skipTalk')
}

export function grownUpOk(_climb: ClimbStory): void {
  return notPorted('ClimbStory.grownUpOk')
}

export function skipReading(_climb: ClimbStory): void {
  return notPorted('ClimbStory.skipReading')
}

export function confirmReading(_climb: ClimbStory, _what: ReadingTurn.ReadingConfirm): void {
  return notPorted('ClimbStory.confirmReading')
}

// MARK: Her moves

/** A catch by Pip's wings (once they're in place) takes them: the ceremony begins. */
export function captured(_climb: ClimbStory, _facing: number): void {
  return notPorted('ClimbStory.captured')
}

// MARK: ClueStage (the reading counts stops from 0, the climb from 1)

/** The course's candidates for climb stop `stop + 1`, as their `Perch.clue` records. Event time. */
export function bringCandidates(
  _climb: ClimbStory,
  _stop: number,
  _looks: readonly PerchLook.PerchLook[],
  _target: number,
  _pictures: readonly SkySight.SkySight[],
): ClueProtocols.ClueCandidate[] {
  return notPorted('ClimbStory.bringCandidates')
}

export function dismissDecoys(_climb: ClimbStory, _stop: number): void {
  return notPorted('ClimbStory.dismissDecoys')
}

export function lookUp(_climb: ClimbStory, _amount: number): void {
  return notPorted('ClimbStory.lookUp')
}

export function holdForReading(_climb: ClimbStory, _on: boolean): void {
  return notPorted('ClimbStory.holdForReading')
}

// MARK: ClimbReadingEvents

export function readingStars(_climb: ClimbStory, _count: number, _goal: number): void {
  return notPorted('ClimbStory.readingStars')
}

export function readingSentence(_climb: ClimbStory, _id: string, _locked: boolean): void {
  return notPorted('ClimbStory.readingSentence')
}

/** A stop is over; after the last one the golden flower with Pip's wings drifts down near the crown. */
export function readingFinished(_climb: ClimbStory, _stop: number): void {
  return notPorted('ClimbStory.readingFinished')
}

// MARK: ClimbEvents

export function climbLanded(_climb: ClimbStory, _perch: Perch.Perch | null, _impact: number): void {
  return notPorted('ClimbStory.climbLanded')
}

export function climbPerchShakes(_climb: ClimbStory, _perch: Perch.Perch): void {
  return notPorted('ClimbStory.climbPerchShakes')
}

export function climbPerchBroke(_climb: ClimbStory, _perch: Perch.Perch): void {
  return notPorted('ClimbStory.climbPerchBroke')
}

export function climbPerchRegrew(_climb: ClimbStory, _perch: Perch.Perch): void {
  return notPorted('ClimbStory.climbPerchRegrew')
}

export function climbFellOff(_climb: ClimbStory, _x: number, _y: number, _broke: boolean): void {
  return notPorted('ClimbStory.climbFellOff')
}

export function climbCaught(_climb: ClimbStory, _x: number, _y: number): void {
  return notPorted('ClimbStory.climbCaught')
}

export function climbSettled(_climb: ClimbStory, _perch: Perch.Perch | null): void {
  return notPorted('ClimbStory.climbSettled')
}

// MARK: ExitPlatformDrawer

/** The door's platform: the big green leaf, through the perch painter. Frame path. */
export function drawExitPlatform(
  _climb: ClimbStory,
  _r: Quads.Quads,
  _x: number,
  _surfaceY: number,
  _reach: number,
  _alpha: number,
): void {
  return notPorted('ClimbStory.drawExitPlatform')
}

// MARK: Drawing

/** The tree (instead of the parallax layers): returns true. Frame path. */
export function drawBackdrop(_climb: ClimbStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): boolean {
  return notPorted('ClimbStory.drawBackdrop')
}

/** The perches, and Pip's wings while they rest (behind the cast). Frame path. */
export function drawWorld(_climb: ClimbStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('ClimbStory.drawWorld')
}

/** The orb, the pulse, the fall-back's puff and Pip's wings once awake (in front of her). Frame path. */
export function drawFront(_climb: ClimbStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('ClimbStory.drawFront')
}

/** The sentence (screen view). Frame path. */
export function drawScreen(_climb: ClimbStory, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ClimbStory.drawScreen')
}
