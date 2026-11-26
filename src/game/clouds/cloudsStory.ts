// Port of FairyWings/Game/Clouds/CloudsStory.swift
// SKELETON: signatures only
import type * as Pointer from '../../engine/input/pointer'
import type * as InputState from '../../engine/input/inputState'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Npc from '../actors/npc'
import type * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import * as AudioMix from '../config/audioMix'
import type * as PhonicsSettings from '../config/phonicsSettings'
import type * as Effects from '../fx/effects'
import type * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import type * as Game from '../game'
import { notPorted } from '../notPorted'
import type * as PhraseChoice from '../pool/phraseChoice'
import type * as Wings from '../prizes/wings'
import type * as Story from '../quest/story'
import type * as VoiceCues from '../quest/voiceCues'
import type * as GapSentence from '../reading/gapSentence'
import type * as PhonicsChallenge from '../reading/phonicsChallenge'
import type * as ReadingTurn from '../reading/readingTurn'
import type * as Level from '../world/level'
import type * as CastleVisit from './castleVisit'
import type * as CloudCourse from './cloudCourse'
import type * as CloudPip from './cloudPip'
import type * as SkyCamera from './skyCamera'
import type * as SkyCritters from './skyCritters'
import type * as SkyScenery from './skyScenery'
import type * as SteppingCloud from './steppingCloud'
import * as WingTrophy from './wingTrophy'
import type * as SkySight from '../pool/skySight'

// Level 3's story: across the clouds (docs/level3/DESIGN.md).
//
// Crystal and Pip fly in out of the foreground and land on the first clouds; she gasps at
// Twinkle's kingdom on the horizon and Pip says they'd better hurry. From then on the clouds are
// stepping stones leading into the distance, one a row: the next is always further away, straight
// ahead or diagonally ahead to the left or right. She jumps with the stick pushed the way it lies
// (up, up-left or up-right) and flies on to it, seen from behind and shrinking as she goes, while
// the camera follows her in. Pip always waits on the cloud ahead of hers, showing her the way.
// Pushed the wrong way (or walking off), she misses: she drops a little way, and a dandelion
// catches her and carries her back to the cloud she left.
//
// Every few rows the camera stops for a reading challenge: Pip comes over beside her and the
// camera frames the two of them low in the middle. The challenge is a `ReadingTurn`, the clouds'
// own way unless the grown-up picks the other: the sentence's missing pieces fly at her
// (`PhonicsChallenge`); each one she says (and the grown-up confirms) whooshes off the screen.
// With them all caught the sentence comes up, gaps and all (`GapSentence`), the pieces come back
// into a tray just above the middle of the screen, and she drags them into their gaps one by one.
// Whole, she reads it and the grown-up confirms. (The other way, the whole sentence comes up from
// the horizon and she reads it word by word.) Then three clouds drop in ahead of her, up-left,
// straight ahead and up-right, each with a thing on it, only one of them the thing the sentence
// describes. She flies to the one she thinks it is: a wrong one dissipates under her and she falls
// (the dandelion brings her back); on the right one an orb of light comes out of the thing, she
// catches it and it flies up to fill the wings waiting in the corner a little more
// (`WingTrophy`). When they're full the wings glow and drift down: rainbow wings for her, emerald
// wings for Pip. Then the two of them fly off toward the castles on the horizon, shrinking into
// the distance, and the scene blurs and fades out to white. That's the end of Level 3.
//
// Level 4 runs this story from Twinkle's castle (`startsAtCastle`, `CastleVisit`): fading in from
// white, Twinkle flies up to meet them, they talk, all three land on her balcony, a dragon flies
// in, and all three fly off the balcony at it as the scene fades out to white again.
//
// Phases: arrive → intro → play ⇄ (ready → read → fill → choose → deliver) … → gift → wings →
// celebrate → away → over; at the castle: castle → meet → talk → land → dragon → charge → end.

/**
 * The story's phases (the raw values are the names):
 * - `arrive`: they fly in out of the foreground and land on the first clouds;
 * - `intro`: landed, Crystal marvels at the kingdom, Pip says to hurry;
 * - `play`: cloud hopping;
 * - `ready`: the camera stops, a reading challenge is coming;
 * - `read`: the sentence's missing pieces fly at her (or, the whole sentence's way, she reads it);
 * - `fill`: the sentence is up, gaps and all: she fills it in, then reads it all;
 * - `choose`: three clouds drop in ahead of her: she flies to the one with the thing the sentence describes;
 * - `deliver`: she has reached the thing: its orb of light flies up to the wings in the corner;
 * - `gift`: the wings are full: Pip comes over and the wings glow;
 * - `wings`: the wings drift down to them;
 * - `celebrate`: they have their wings: a party, until she sets off for the castle herself (the stick up or the jump button);
 * - `away`: they fly off toward the castles, into the distance, and it all fades out to white;
 * - `over`: all white, Level 3 is over (the castle level comes next);
 * - `castle`: at the castle (`CastleVisit`), fading in, Crystal and Pip glide in beside the balcony;
 * - `meet`: Twinkle flies up to meet them;
 * - `talk`: they talk, up in the air;
 * - `land`: all three fly down onto the balcony;
 * - `dragon`: the dragon flies in;
 * - `charge`: they fly off the balcony at it; it all fades out to white;
 * - `end`: the level is over.
 */
export type Phase =
  | 'arrive' | 'intro' | 'play' | 'ready' | 'read' | 'fill' | 'choose' | 'deliver' | 'gift' | 'wings' | 'celebrate'
  | 'away' | 'over' | 'castle' | 'meet' | 'talk' | 'land' | 'dragon' | 'charge' | 'end'

/**
 * Every phase in order (Swift's `Phase.allCases`; also its static `phaseNames`, which are the
 * same strings).
 */
export const allPhases: readonly Phase[] = [
  'arrive', 'intro', 'play', 'ready', 'read', 'fill', 'choose', 'deliver', 'gift', 'wings', 'celebrate', 'away', 'over',
  'castle', 'meet', 'talk', 'land', 'dragon', 'charge', 'end',
]

/** At the castle (its own stage). */
export function atCastle(_phase: Phase): boolean {
  return notPorted('CloudsStory.atCastle')
}

const challenges = 5
const introAfterLanding = 0.4
const introPause = 0.5

/** Tunables (row units unless noted; `SkyDepth`). */
export const Tuning = {
  /**
   * The camera starts this deep, she and Pip fly in from these points (just in front of it) and
   * the first clouds, over these many seconds.
   */
  cameraStart: -1.5,
  arriveFrom: { x: -1160, y: -320 },
  arriveDepth: -1.25,
  arriveFor: 3.0,
  pipArriveFrom: { x: -700, y: -380 },
  pipArriveFor: 3.4,
  /**
   * The camera follows her this many rows behind the cloud she's on (or flying to), closing the
   * distance at this rate (per second), its speed easing up at this rate (rows/s²; it slows at
   * once, so it never overshoots).
   */
  followBehind: 1.2,
  followRate: 1.8,
  followEase: 3,
  /** Walls keep her this far either side of the middle (well beyond the clouds: their light never shows). */
  playfield: 2600,
  /**
   * Flying on to the next cloud takes this long plus this per unit across, and arcs this high.
   * Pushed the wrong way, she flies this far to the side (diagonally) and lands at least this far
   * clear of the cloud.
   */
  forwardFor: 1.3,
  forwardPerUnit: 1.0 / 2400,
  forwardArc: 230,
  missAcross: 560,
  missClear: 170,
  /** She's shown springing off (from behind) for this long first, seconds. */
  launchFor: 0.18,
  /** Seen from behind, she banks this much into a diagonal flight (radians) when there are no diagonal frames. */
  bank: 0.26,
  /**
   * She missed: the dandelion catches her once her feet are this low on the screen (screen units,
   * y down from the middle; the bottom edge is 540) and at least `belowCloud` below where she last
   * stood, or `missedBelow` below it, whichever comes first; her fall then eases to a hover within
   * `brakeWithin`, so she never drops out of sight.
   */
  catchAtScreenY: 380,
  belowCloud: 90,
  missedBelow: 220,
  brakeWithin: 100,
  /**
   * The dandelion swoops in for this long; it carries her this long (plus this per row it
   * crosses), drops her this far above the cloud, then floats off for this long.
   */
  tumbleFor: 0.5,
  carryFor: 2.2,
  carryPerRow: 0.6,
  dropAbove: 150,
  floatOffFor: 1.8,
  /**
   * A reading challenge begins on landing on these clouds (every sixth), `challenges` of them,
   * each reading a phrase from the pool (`PhrasePool`).
   */
  readEvery: 6,
  readFirst: 3,
  challenges,
  /** The camera stops, a ring of light swells from the horizon, then the sounds fly, seconds. */
  readyFor: 2.6,
  /**
   * For a challenge the camera sits this many rows behind her cloud and lowers the picture this
   * far (screen units), so she and Pip stand low in the middle, wholly below the shaded top half,
   * with the three clouds ahead of them just below the middle; Pip stands this far from her.
   */
  readBehind: 1.3,
  readLift: 165,
  pipBesideReading: 240,
  /** The thing stands this far into its cloud from the middle (toward the left: Pip waits on the right), row units. */
  sightOffset: -30,
  /**
   * The three clouds drop in from this far above (row units), each over this long, one after
   * another this far apart, seconds. She can fly to one once they're all down.
   */
  dropFrom: 1700,
  dropFor: 0.9,
  dropStagger: 0.25,
  /**
   * Flying to a wrong one, it starts to dissipate this far through her flight and is gone in this
   * long; once she's on the right one the others fade away in this long, seconds.
   */
  vanishAt: 0.8,
  vanishFor: 0.45,
  dismissFor: 0.7,
  /** The shade over the top half while she chooses (lighter, so the things show well). */
  chooseShade: 0.7,
  /**
   * The thing's orb: it pops out over it for this long, flies to her for this long, then bursts
   * into this many lights that fly up to the wings (an equal share of them for every clue),
   * seconds.
   */
  prizePopFor: 0.6,
  prizeFlyFor: 0.6,
  prizeLights: Math.trunc(WingTrophy.Tuning.goal / Math.max(1, challenges)),
  /** The ending: Pip flies over, the wings glow, then they drift down, then the party. */
  giftFor: 2.6,
  /**
   * The stick up or jump sets them off for the castle once the party has run this long; after
   * this long an arrow over her head shows the way, bouncing this far.
   */
  awayFrom: 1.5,
  celebrateFor: 4,
  awayHintBounce: 26,
  /** For the ending the camera glides in to this many rows behind her, and Pip stands this far beside her. */
  endingAhead: 0.95,
  /**
   * For the ending the camera also rises until her cloud's top is this low on the screen (screen
   * units, y down from the middle), so the castles show clear above the two of them (the cloud
   * after the last challenge lies high up).
   */
  endingFeetY: 210,
  pipBeside: 250,
  /** Seen from behind: her sheet scale and her open wings' scale (world units per pixel). */
  backScale: 0.66,
  openWingsScale: 0.45,
  /** The dandelion seed she hangs from, world units per atlas pixel. */
  seedScale: 0.62,
  /** Her wand tip in her back-view frames (sheet pixels from the pivot): standing, raised. */
  wandStand: { x: 178, y: -78 },
  wandRaised: { x: 279, y: -309 },
  /** The front of a cloud is drawn again over feet from this many atlas pixels above them. */
  footCover: 22,
  /**
   * The flight away: they fly this many rows on into the distance toward the castles over this
   * long; the scene starts fading out to white this long in and takes this long, then stays white
   * this long before the castle.
   */
  awayRows: 7,
  awayFor: 5,
  awayFadeAfter: 2.2,
  awayFadeFor: 2.2,
  awayWhiteFor: 0.5,
  /**
   * Once they've landed, her line starts this long after, Pip's follows it, and the hopping starts
   * this long after his, seconds.
   */
  introAfterLanding,
  introPause,
  introFor: introAfterLanding + AudioMix.Voice.crystalKingdom.seconds + AudioMix.Voice.betterHurry.seconds + introPause,
} as const

/** Her scripted flight: none, flying in, flying on to the next row, flying away to the castle. */
export type Flight = 'none' | 'arrive' | 'forward' | 'away'
/** The dandelion: none, swooping in to her, carrying her back, floating off. */
export type Rescue = 'none' | 'tumbling' | 'carried' | 'floatingOff'

/**
 * One of the three clouds that drop in once a challenge's sentence is whole: the path's own next
 * cloud with the thing the sentence describes, or a decoy beside it.
 */
export type Candidate = {
  readonly cloud: SteppingCloud.SteppingCloud
  readonly sight: SkySight.SkySight
  readonly right: boolean
  /** It starts dropping this long after the others began, seconds. */
  readonly delay: number
  /** It has landed. */
  down: boolean
  /**
   * Seconds since it began to dissipate (−1: it hasn't), and whether harmlessly (she chose the
   * right one) rather than under her.
   */
  vanish: number
  dismissed: boolean
}

/** Level 3's story (and Level 4's opening at the castle). See the module comment. */
export type CloudsStory = {
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly wings: Wings.Wings
  readonly effects: Effects.Effects
  readonly party: Party.Party
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly voice: VoiceCues.VoicePlayer | null
  readonly terrain: Terrain.Terrain
  readonly camera: SkyCamera.SkyCamera
  readonly course: CloudCourse.CloudCourse
  readonly scenery: SkyScenery.SkyScenery
  readonly critters: SkyCritters.SkyCritters
  readonly pip: CloudPip.CloudPip
  /** The reading challenge under way (either way; kept up while she chooses). */
  readonly turn: ReadingTurn.ReadingTurn
  readonly trophy: WingTrophy.WingTrophy
  readonly starOrbs: StarOrbs.StarOrbs
  /** Twinkle's castle (Level 4). */
  readonly castle: CastleVisit.CastleVisit
  /** Level 4: the story starts at the castle instead of over the clouds. */
  readonly startsAtCastle: boolean
  /** The game, once started (Swift's weak `events`; null until `start`). */
  events: Story.StoryEvents | null
  // Read only from here down (Swift's private(set)).
  /** Starts 'arrive'; `phaseTime` and `clock` start 0. */
  phase: Phase
  phaseTime: number
  clock: number
  /** Her row and depth (now and a step ago). Start 0, `Tuning.arriveDepth`, `Tuning.arriveDepth`. */
  row: number
  depth: number
  prevDepth: number
  /** The cloud she last stood on. Starts 0. */
  lastCloud: number
  /** Starts 'arrive'. */
  flight: Flight
  /** Starts 'none'. */
  rescue: Rescue
  /**
   * The way she's flying (−1 diagonally left, 0 straight ahead, +1 diagonally right), and whether
   * it's the way to the next cloud. Start 0, true.
   */
  lean: number
  onCourse: boolean
  /** The cloud she stands on or is flying to (the camera follows it in). Starts 0. */
  aimCloud: number
  /** Starts 0. */
  roundsDone: number
  /**
   * The phrase of the challenge going on now (or the last one), as it was picked when the
   * challenge began (the grown-up's changes count from the next).
   */
  clue: PhraseChoice.PhraseChoice
  /**
   * The phrases the challenges read, in order: picked from the pool at random when the level
   * starts, each looked at again as its challenge begins (`PhrasePool.refresh`).
   */
  picks: PhraseChoice.PhraseChoice[]
  /** The cloud with the thing she has just read about, the right one to fly to (−1: none, the start). */
  prizeCloud: number
  /**
   * The three clouds she chooses from (up-left, ahead, up-right; empty when there's no choice),
   * and their row (−1: none). Start [], −1.
   */
  candidates: Candidate[]
  choiceRow: number
  /** Wrong clouds she has flown to. Starts 0. */
  wrongChoices: number
  /** Seconds since the thing's orb of light popped (−1: none, the start). */
  prizeTime: number
  /** Sounds caught in all. Starts 0. */
  orbsCollected: number
  // + private state (art, frames, sockets, game, row clouds, moves, seed, rescue timing, read rows,
  //   sights by row, challenge rows, pool settings, choice timing and rng, prize, shade, flags,
  //   castle framing, flap, input, lastNow, aspect, awayHeldX, the depth painter's cursors)
}

/** Swift's `init(setup:startsAtCastle:)`: makes the course, scenery, critters, Pip, the castle, the trophy and the reading turn. Load time. */
export function create(_setup: Story.StorySetup, _startsAtCastle = false): CloudsStory {
  return notPorted('CloudsStory.create')
}

/** The flying pieces. */
export function challenge(_s: CloudsStory): PhonicsChallenge.PhonicsChallenge {
  return notPorted('CloudsStory.challenge')
}

/** The sentence to fill in, with the tray of pieces caught for it. */
export function gaps(_s: CloudsStory): GapSentence.GapSentence {
  return notPorted('CloudsStory.gaps')
}

/** The clouds' own way: the missing letters first (`fillGaps`). */
export function readingMode(_s: CloudsStory): PhonicsSettings.ReadingMode {
  return notPorted('CloudsStory.readingMode')
}

export function starSwirl(_s: CloudsStory): StarOrbs.StarOrbs | null {
  return notPorted('CloudsStory.starSwirl')
}

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

/** The phase's index in `allPhases`. */
export function phaseIndex(_s: CloudsStory): number {
  return notPorted('CloudsStory.phaseIndex')
}

export function canSkipReading(_s: CloudsStory): boolean {
  return notPorted('CloudsStory.canSkipReading')
}

/** The three clouds are down: she may fly to one. */
export function canChoose(_s: CloudsStory): boolean {
  return notPorted('CloudsStory.canChoose')
}

/** The slot (0 up-left, 1 ahead, 2 up-right) of the right one, while she chooses (−1: none). */
export function rightSlot(_s: CloudsStory): number {
  return notPorted('CloudsStory.rightSlot')
}

/** Faded out to white: during the flight away (white once it's over) and at the castle. */
export function whiteout(_s: CloudsStory): number {
  return notPorted('CloudsStory.whiteout')
}

/** The cloud she stands on, if any. */
export function standingOn(_s: CloudsStory): SteppingCloud.SteppingCloud | null {
  return notPorted('CloudsStory.standingOn')
}

/** How far ahead of the camera she is, rows. */
export function ahead(_s: CloudsStory): number {
  return notPorted('CloudsStory.ahead')
}

/** The sky camera (asked once while the game is made). */
export function makeCamera(_s: CloudsStory, _level: Level.Level): Camera.LevelCamera | null {
  return notPorted('CloudsStory.makeCamera')
}

/** Wires the story into the game and puts everyone in their opening places (or sets the castle's stage). */
export function start(_s: CloudsStory, _game: Game.Game): void {
  return notPorted('CloudsStory.start')
}

/** Puts her straight onto cloud `i` (tests): that row, its depth, the camera following it in, Pip on the cloud ahead. */
export function put(_s: CloudsStory, _i: number): void {
  return notPorted('CloudsStory.put')
}

/**
 * Skips the hopping and the sounds (`?ending`, tests): she stands on cloud `i` with Pip beside
 * her, the camera glided in, and the wings are given now (the party, then on to the castle).
 */
export function skipToTheWings(_s: CloudsStory, _i = 12): void {
  return notPorted('CloudsStory.skipToTheWings')
}

/** Before she steps: the clouds and the scenery move on; a scripted flight or the dandelion carries her. */
export function beforePlayer(_s: CloudsStory, _dt: number): void {
  return notPorted('CloudsStory.beforePlayer')
}

/** After she steps: landings, missing a cloud, taking off for the next one. */
export function afterPlayer(_s: CloudsStory, _dt: number): void {
  return notPorted('CloudsStory.afterPlayer')
}

/** One step of the plot (`Story.update`). */
export function update(
  _s: CloudsStory, _dt: number, _now: number, _view: Story.QuestView, _aim: Pointer.PointerAim | null,
  _input: InputState.InputState | null,
): void {
  return notPorted('CloudsStory.update')
}

/**
 * The camera holds still while they fly away; at a reading challenge it frames her cloud in the
 * middle, so the three clouds that drop in lie evenly up-left, ahead and up-right. `base` copied
 * into `out` and changed there (`out` may be `base`). Frame path.
 */
export function cameraTarget(_s: CloudsStory, _base: Camera.CameraTarget, _out: Camera.CameraTarget): Camera.CameraTarget {
  return notPorted('CloudsStory.cameraTarget')
}

/**
 * She's `still` for all of these, but the stick is what sets her off after the party, and what
 * flies her about at the castle until the meeting's over.
 */
export function wantsPad(_s: CloudsStory): boolean {
  return notPorted('CloudsStory.wantsPad')
}

export function talking(_s: CloudsStory): boolean {
  return notPorted('CloudsStory.talking')
}

export function skipTalk(_s: CloudsStory): void {
  return notPorted('CloudsStory.skipTalk')
}

export function grownUpOk(_s: CloudsStory): void {
  return notPorted('CloudsStory.grownUpOk')
}

export function skipReading(_s: CloudsStory): void {
  return notPorted('CloudsStory.skipReading')
}

export function confirmReading(_s: CloudsStory, _what: ReadingTurn.ReadingConfirm): void {
  return notPorted('CloudsStory.confirmReading')
}

/** The sky, then everything deeper than her, far to near (or the castle's stage). Always true. Frame path. */
export function drawBackdrop(_s: CloudsStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): boolean {
  return notPorted('CloudsStory.drawBackdrop')
}

/** Her row (and whatever's on it), just behind her. Frame path. */
export function drawWorld(_s: CloudsStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('CloudsStory.drawWorld')
}

/**
 * Her from behind or hanging (when the game doesn't draw her), the front of her cloud over her
 * feet, then everything nearer than her. Frame path.
 */
export function drawFront(_s: CloudsStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('CloudsStory.drawFront')
}

/**
 * The shade over the top half, the challenge's ring of light, the wings in the corner, the flying
 * sounds, the sentence and its tray, and the thing's orb of light. Frame path.
 */
export function drawScreen(_s: CloudsStory, _r: Quads.Quads, _alpha: number): void {
  return notPorted('CloudsStory.drawScreen')
}

/** Filled by `story`: the record it returns, looked up again by `fromStory`. */
const stories = new WeakMap<Story.Story, CloudsStory>()

/** The story as the game's `Story` record (`Story.withDefaults` over the functions above). Load time. */
export function story(_s: CloudsStory): Story.Story {
  return notPorted('CloudsStory.story')
}

/**
 * The clouds' story behind a `Story` made by `story`, or null (Swift `story as? CloudsStory` and
 * `story is CloudsStory`; the autopilot, the grown-ups' skip and the play scene use it).
 */
export function fromStory(made: Story.Story): CloudsStory | null {
  return stories.get(made) ?? null
}
