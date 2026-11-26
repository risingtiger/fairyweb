// Port of FairyWings/Game/Clouds/CloudsStory.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { approach, clamp, f32, f32Add, fract, lerp, sat, smooth, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import type * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as Assets from '../assets'
import * as TreeArt from '../climb/treeArt'
import * as ReadingCast from '../climbReading/readingCast'
import * as AudioMix from '../config/audioMix'
import * as Controls from '../config/controls'
import * as PhonicsSettings from '../config/phonicsSettings'
import * as Effects from '../fx/effects'
import * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as StarOrbs from '../fx/starOrbs'
import * as Game from '../game'
import * as PhraseChoice from '../pool/phraseChoice'
import * as PhrasePool from '../pool/phrasePool'
import * as PhraseSettings from '../pool/phraseSettings'
import type * as SkySight from '../pool/skySight'
import * as SkySightArt from '../pool/skySightArt'
import * as SkySights from '../pool/skySights'
import type * as Wings from '../prizes/wings'
import * as WingStyle from '../prizes/wingStyle'
import * as Story from '../quest/story'
import type * as VoiceCues from '../quest/voiceCues'
import type * as GapSentence from '../reading/gapSentence'
import type * as PhonicsChallenge from '../reading/phonicsChallenge'
import * as ReadingTurn from '../reading/readingTurn'
import * as SentenceSign from '../reading/sentenceSign'
import type * as Level from '../world/level'
import * as CastleArt from './castleArt'
import * as CastleVisit from './castleVisit'
import * as CloudCourse from './cloudCourse'
import * as CloudPip from './cloudPip'
import * as CloudsArt from './cloudsArt'
import * as SkyAtlas from './skyAtlas'
import * as SkyCamera from './skyCamera'
import * as SkyCritters from './skyCritters'
import * as SkyDepth from './skyDepth'
import type * as SkyFrame from './skyFrame'
import * as SkyFrameView from './skyFrameView'
import * as SkyScenery from './skyScenery'
import * as SteppingCloud from './steppingCloud'
import * as WingTrophy from './wingTrophy'
import * as HudModel from '../../hud/hudModel'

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
export function atCastle(phase: Phase): boolean {
  switch (phase) {
    case 'castle': case 'meet': case 'talk': case 'land': case 'dragon': case 'charge': case 'end': return true
    default: return false
  }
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
  perches: SkyAtlas.SkyAtlas | null
  perchFrames: (SkyFrame.SkyFrame | null)[]
  /** The painted things the sentences describe (null: drawn from shapes). */
  sightArt: SkySightArt.SkySightArt | null
  things: SkyAtlas.SkyAtlas | null
  seedFrame: SkyFrame.SkyFrame | null
  back: SpriteSheet.SpriteSheet | null
  backSocket: number | null
  gripSocket: number | null
  openWings: SkyAtlas.SkyAtlas | null
  herOpen: SkyFrame.SkyFrame | null
  rainbowOpen: SkyFrame.SkyFrame | null
  fStand: number
  fStand2: number
  fFly1: number
  fFly2: number
  fLaunch: number
  fLand: number
  fCheer: number
  fHang1: number
  fHang2: number
  /** Flying diagonally away to the left and right (null until the art has them: she banks). */
  fFlyLeft: CloudsArt.FramePair | null
  fFlyRight: CloudsArt.FramePair | null
  game: Game.Game | null
  /** The clouds of her row, in the order they're in the terrain (the terrain's own list). */
  rowClouds: SteppingCloud.SteppingCloud[]
  moveFrom: Vec2
  moveTo: Vec2
  depthFrom: number
  depthTo: number
  /** The scripted move's clock and length (Swift `Float`s: she lands on their crossing). */
  moveTime: number
  moveFor: number
  moveArc: number
  target: SteppingCloud.SteppingCloud | null
  /** The dandelion seed (in her row's units, at her depth). */
  seed: Vec2
  seedFrom: Vec2
  rescueTime: number
  fallSpeed: number
  fallBrake: number
  wasGrounded: boolean
  readRows: Set<number>
  /** The thing each challenge's sentence describes, by the row of the cloud it waits on. */
  sights: Map<number, SkySight.SkySight>
  /** The challenges' clouds, in order. */
  challengeRows: readonly number[]
  /** The grown-up's say over the pool (the HUD's once started; its own until then). */
  pool: PhraseSettings.PhraseSettings
  choiceTime: number
  /** The one of the three she's flying to now (its slot; −1: none). */
  aimSlot: number
  choiceRng: Rng.Rng
  prizeBurst: boolean
  prizeAt: Vec2
  /** 0…1: the shade over the top half of the screen while sounds fly and the sentence is up. */
  shade: number
  lookingForward: boolean
  /** The landing lines have been said. */
  introSaid: boolean
  /** The view's shape the castle was laid out for (Level 4 lays it out again once the first step knows the real one). */
  castleAspect: number
  castleFramed: boolean
  flap: number
  input: InputState.InputState | null
  lastNow: number
  aspect: number
  /** Where the camera was when they flew off (it holds still while they go). */
  awayHeldX: number
  /** The order the depth painter has reached this frame (see `paint`). */
  cursorRow: number
  cursorRowEnd: number
  cursorPiece: number
  cursorSeed: number
  cursorCritter: number
  cursorPip: boolean
  /** The `Story` record, made once by `story`. */
  storyRecord: Story.Story | null
}

/** Swift's `init(setup:startsAtCastle:)`: makes the course, scenery, critters, Pip, the castle, the trophy and the reading turn. Load time. */
export function create(setup: Story.StorySetup, startsAtCastle = false): CloudsStory {
  const assets = setup.assets
  const perchAtlas = SkyAtlas.create(Assets.atlas(assets, CloudsArt.perches))
  const frames: (SkyFrame.SkyFrame | null)[] = []
  for (let i = 1; i <= 6; i++) frames.push(perchAtlas === null ? null : SkyAtlas.frame(perchAtlas, `cloud-perch-${i}`))
  const sightArt = SkySightArt.load(assets)
  const challengeRows: number[] = []
  for (let k = 0; k < Tuning.challenges; k++) challengeRows.push(Tuning.readFirst + k * Tuning.readEvery)
  const looks = frames.map((f, i) =>
    f === null ? CloudCourse.cloudLookFallback[i] : { walk: f.surfaceRight - f.surfaceLeft, surfaceY: f.surfaceY, height: f.h })
  const course = CloudCourse.create(looks, CloudCourse.Tuning.seed, CloudCourse.Tuning.rows, new Set(challengeRows))
  const picks = PhrasePool.pick(Tuning.challenges, PhraseSettings.create(), 'fillGaps', PhrasePool.moreGaps)
  const sights = new Map<number, SkySight.SkySight>()
  challengeRows.forEach((row, k) => sights.set(row + 1, PhraseChoice.sight(picks[k % picks.length])))
  const camera = SkyCamera.create(Tuning.cameraStart, Tuning.arriveFrom.x, Tuning.arriveDepth)
  const scenery = SkyScenery.create(assets, course)
  const things = scenery.things
  const critters = SkyCritters.create(things, course, Tuning.cameraStart)
  const open = SkyAtlas.create(Assets.atlas(assets, CloudsArt.wingsOpen))
  const sheet = Assets.sheet(assets, CloudsArt.crystalBack)
  const f = (n: string): number => (sheet === null ? null : SpriteSheet.frame(sheet, n)) ?? 0
  const pip = CloudPip.create(setup.elf, course, Assets.sheet(assets, CloudsArt.pipBack), Assets.sheet(assets, TreeArt.pipWings),
    Assets.sheet(assets, CloudsArt.emerald), open, Assets.sheet(assets, CastleArt.pipHover))
  const castle = CastleVisit.create(setup.player, setup.elf, setup.star, setup.effects, setup.sound, setup.voice, setup.terrain,
    camera, pip, things, assets)
  const orbs = StarOrbs.create()
  const turn = ReadingTurn.create(ReadingCast.create(setup.player, setup.star, setup.effects, setup.sound), orbs)
  turn.levelMode = 'fillGaps'
  ReadingTurn.setSideView(turn, false)
  turn.dissolves = false
  return {
    player: setup.player, elf: setup.elf, star: setup.star, wings: setup.wings, effects: setup.effects, party: setup.party,
    sound: setup.sound, voice: setup.voice, terrain: setup.terrain, camera, course, scenery, critters, pip, turn,
    trophy: WingTrophy.create(open), starOrbs: orbs, castle, startsAtCastle, events: null,
    phase: 'arrive', phaseTime: 0, clock: 0, row: 0, depth: Tuning.arriveDepth, prevDepth: Tuning.arriveDepth, lastCloud: 0,
    flight: 'arrive', rescue: 'none', lean: 0, onCourse: true, aimCloud: 0, roundsDone: 0, clue: picks[0], picks,
    prizeCloud: -1, candidates: [], choiceRow: -1, wrongChoices: 0, prizeTime: -1, orbsCollected: 0,
    perches: perchAtlas, perchFrames: frames, sightArt, things,
    seedFrame: things === null ? null : SkyAtlas.frame(things, 'dandelion-seed'),
    back: sheet, backSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'back'),
    gripSocket: sheet === null ? null : SpriteSheet.socketID(sheet, 'grip'),
    openWings: open, herOpen: open === null ? null : SkyAtlas.frame(open, 'wings-purple'),
    rainbowOpen: open === null ? null : SkyAtlas.frame(open, 'wings-rainbow'),
    fStand: f('stand'), fStand2: f('stand-2'), fFly1: f('fly-1'), fFly2: f('fly-2'), fLaunch: f('launch'), fLand: f('land'),
    fCheer: f('cheer'), fHang1: f('hang-1'), fHang2: f('hang-2'),
    fFlyLeft: sheet === null ? null : CloudsArt.framePair(sheet, 'fly-left'),
    fFlyRight: sheet === null ? null : CloudsArt.framePair(sheet, 'fly-right'),
    game: null, rowClouds: [], moveFrom: { x: 0, y: 0 }, moveTo: { x: 0, y: 0 }, depthFrom: 0, depthTo: 0, moveTime: 0,
    moveFor: 1, moveArc: 0, target: null, seed: { x: 0, y: 0 }, seedFrom: { x: 0, y: 0 }, rescueTime: 0, fallSpeed: 0,
    fallBrake: 0, wasGrounded: false, readRows: new Set(), sights, challengeRows, pool: PhraseSettings.create(),
    choiceTime: 0, aimSlot: -1, choiceRng: Rng.create(4242), prizeBurst: false, prizeAt: { x: 0, y: 0 }, shade: 0,
    lookingForward: false, introSaid: false, castleAspect: 0, castleFramed: false, flap: 0, input: null, lastNow: 0,
    aspect: 4.0 / 3.0, awayHeldX: 0, cursorRow: 0, cursorRowEnd: 0, cursorPiece: 0, cursorSeed: 0, cursorCritter: 0,
    cursorPip: false, storyRecord: null,
  }
}

/** The flying pieces. */
export function challenge(s: CloudsStory): PhonicsChallenge.PhonicsChallenge {
  return s.turn.flying
}

/** The sentence to fill in, with the tray of pieces caught for it. */
export function gaps(s: CloudsStory): GapSentence.GapSentence {
  return s.turn.gaps
}

// MARK: Read-only views

/** The clouds' own way: the missing letters first (`fillGaps`). */
export function readingMode(_s: CloudsStory): PhonicsSettings.ReadingMode {
  return 'fillGaps'
}

/** The way the challenges go now (the grown-up's pick, else the level's own). */
function mode(s: CloudsStory): PhonicsSettings.ReadingMode {
  const hud = s.game?.hud ?? null
  return hud === null ? readingMode(s) : PhonicsSettings.modeLevelDefault(hud.phonics, readingMode(s))
}

export function starSwirl(s: CloudsStory): StarOrbs.StarOrbs | null {
  return s.starOrbs
}

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

const phaseIndexes = new Map<Phase, number>(allPhases.map((p, i) => [p, i]))

/** The phase's index in `allPhases`. */
export function phaseIndex(s: CloudsStory): number {
  return phaseIndexes.get(s.phase) ?? 0
}

export function canSkipReading(s: CloudsStory): boolean {
  return (s.phase === 'read' || s.phase === 'fill') && ReadingTurn.canSkipReading(s.turn)
}

/** The three clouds are down: she may fly to one. */
export function canChoose(s: CloudsStory): boolean {
  if (s.phase !== 'choose') return false
  for (let i = 0; i < s.candidates.length; i++) if (!s.candidates[i].down) return false
  return true
}

/** The slot (0 up-left, 1 ahead, 2 up-right) of the right one, while she chooses (−1: none). */
export function rightSlot(s: CloudsStory): number {
  for (let i = 0; i < s.candidates.length; i++) if (s.candidates[i].right) return i
  return -1
}

/** Faded out to white: during the flight away (white once it's over) and at the castle. */
export function whiteout(s: CloudsStory): number {
  if (atCastle(s.phase)) return s.castle.whiteout
  if (s.phase === 'over') return 1
  return s.phase === 'away' ? sat((s.phaseTime - Tuning.awayFadeAfter) / Tuning.awayFadeFor) : 0
}

/** The cloud she stands on, if any. */
export function standingOn(s: CloudsStory): SteppingCloud.SteppingCloud | null {
  const i = s.player.supportPlatform
  if (!s.player.grounded || i === null || !(i < s.rowClouds.length)) return null
  return s.rowClouds[i]
}

/** How far ahead of the camera she is, rows. */
export function ahead(s: CloudsStory): number {
  return s.depth - s.camera.depth
}

/** The sky camera (asked once while the game is made). */
export function makeCamera(s: CloudsStory, _level: Level.Level): Camera.LevelCamera | null {
  return SkyCamera.levelCamera(s.camera)
}

// MARK: Story

/** Picks the challenges' phrases from `settings` and puts each one's thing on the cloud after its challenge's. */
function pickPhrases(s: CloudsStory): void {
  s.picks = PhrasePool.pick(Tuning.challenges, s.pool, mode(s), PhrasePool.moreGaps)
  s.clue = s.picks[0]
  s.challengeRows.forEach((row, k) => s.sights.set(row + 1, PhraseChoice.sight(s.picks[k % s.picks.length])))
}

/** Wires the story into the game and puts everyone in their opening places (or sets the castle's stage). */
export function start(s: CloudsStory, game: Game.Game): void {
  s.game = game
  s.events = Game.storyEvents(game)
  const hud = game.hud
  ReadingTurn.setSettings(s.turn, hud === null ? null : hud.phonics)
  s.turn.onPieceCaught = () => orbCollected(s)
  s.turn.onWordRead = () => {
    if (s.turn.mode !== 'fillGaps') orbCollected(s)
  }
  s.terrain.groundY = 1_000_000
  if (hud !== null) {
    s.pool = hud.pool
    pickPhrases(s)
  }
  if (s.startsAtCastle) {
    // They have their new wings on (hers are worn: `Level.castle.startWings`).
    s.herOpen = s.rainbowOpen ?? s.herOpen
    CloudPip.wearEmerald(s.pip)
    s.aspect = game.aspect
    toTheCastle(s)
    return
  }
  setRow(s, 0)
  // She flies in from just in front of the camera.
  const first = s.course.clouds[0]
  startMove(s, 'arrive', Tuning.arriveFrom.x, Tuning.arriveFrom.y, Tuning.arriveDepth, first.x - 40, first.y - 40, 0,
    Tuning.arriveFor, 120)
  CloudPip.flyIn(s.pip, Tuning.pipArriveFrom.x, Tuning.pipArriveFrom.y, Tuning.arriveDepth + 0.05,
    Math.min(1, s.course.clouds.length - 1), Tuning.pipArriveFor)
  s.player.hidden = true
  if (hud !== null) {
    hud.orbs = 0
    HudModel.setStarGoal(hud, 0)
  }
}

/** Puts her straight onto cloud `i` (tests): that row, its depth, the camera following it in, Pip on the cloud ahead. */
export function put(s: CloudsStory, i: number): void {
  const c = s.course.clouds[i]
  setRow(s, c.row)
  s.depth = c.row
  s.prevDepth = s.depth
  s.lastCloud = i
  s.aimCloud = i
  Player.reset(s.player, c.x, c.y - 30, 1)
  CloudPip.put(s.pip, Math.min(i + 1, s.course.clouds.length - 1))
}

/**
 * Skips the hopping and the sounds (`?ending`, tests): she stands on cloud `i` with Pip beside
 * her, the camera glided in, and the wings are given now (the party, then on to the castle).
 */
export function skipToTheWings(s: CloudsStory, i = 12): void {
  s.flight = 'none'
  s.player.ignoresPlatforms = false
  put(s, i)
  const c = s.course.clouds[i]
  CloudPip.put(s.pip, i, clamp(Tuning.pipBeside, -c.halfWalk, c.halfWalk))
  SkyCamera.place(s.camera, c.row - Tuning.endingAhead, c.x)
  given(s)
}

/** Her row is now `r`: its clouds are the terrain. */
function setRow(s: CloudsStory, r: number): void {
  s.row = r
  CloudCourse.row(s.course, r, rowRange)
  s.rowClouds.length = 0
  for (let i = rowRange.lowerBound; i < rowRange.upperBound; i++) s.rowClouds.push(s.course.clouds[i])
  s.terrain.platforms = s.rowClouds
}

function enter(s: CloudsStory, p: Phase): void {
  if (p === s.phase) return
  s.phase = p
  s.phaseTime = 0
}

/** Swift's `Float.rounded()`: half away from zero. */
function rounded(x: number): number {
  return x < 0 ? -Math.round(-x) : Math.round(x)
}

const rowRange: CloudCourse.RowRange = { lowerBound: 0, upperBound: 0 }

// MARK: Step hooks

/** Before she steps: the clouds and the scenery move on; a scripted flight or the dandelion carries her. */
export function beforePlayer(s: CloudsStory, dt: number): void {
  if (atCastle(s.phase)) {
    CastleVisit.beforePlayer(s.castle, dt)
    return
  }
  s.prevDepth = s.depth
  if (s.flight === 'away') {
    stepAway(s, dt)
    return
  }
  updateRow(s, s.row, dt)
  if (s.row + 1 < CloudCourse.rowCount(s.course)) updateRow(s, s.row + 1, dt)
  if (s.flight !== 'none') stepMove(s, dt)
  else if (s.rescue === 'carried') stepCarry(s, dt)
  else if (s.rescue === 'tumbling') stepTumble(s, dt)
}

function updateRow(s: CloudsStory, r: number, dt: number): void {
  CloudCourse.row(s.course, r, rowRange)
  for (let i = rowRange.lowerBound; i < rowRange.upperBound; i++) SteppingCloud.update(s.course.clouds[i], dt)
}

/** After she steps: landings, missing a cloud, taking off for the next one. */
export function afterPlayer(s: CloudsStory, _dt: number): void {
  const grounded = s.player.grounded
  if (grounded && !s.wasGrounded) {
    const c = standingOn(s)
    if (c !== null) landed(s, c)
  }
  s.wasGrounded = grounded
  const free = (s.phase === 'play' || s.phase === 'choose') && s.flight === 'none' && (s.rescue === 'none' || s.rescue === 'floatingOff')
  if (!free || grounded || s.player.levitating) return
  if (s.player.vy > 0 && fellTooFar(s)) {
    startRescue(s)
  } else if (s.input !== null && InputState.isDown(s.input, Controls.Action.forward)) {
    // Off the cloud (jumping, flying, or just stepped off) with the stick pushed forward.
    takeOff(s)
  }
}

const fallSky = SkyFrameView.create(0, 0, 0)
const fallAt = { x: 0, y: 0 }

/** She has dropped as far as she may: her feet near the bottom of the screen, or well below the cloud she left. */
function fellTooFar(s: CloudsStory): boolean {
  // (From the lower of the cloud she left and the one she flew to: a challenge's three float
  // higher than the clouds about them.)
  const below = s.player.y - Math.max(s.player.lastSurfaceY, s.course.clouds[s.aimCloud].y)
  if (below > Tuning.missedBelow) return true
  SkyCamera.skyNow(s.camera, s.aspect, fallSky)
  return below > Tuning.belowCloud && SkyFrameView.screen(fallSky, s.player.x, s.player.y, s.depth, fallAt).y > Tuning.catchAtScreenY
}

const landSky = SkyFrameView.create(0, 0, 0)

/** She landed on cloud `c`. */
function landed(s: CloudsStory, c: SteppingCloud.SteppingCloud): void {
  SteppingCloud.landed(c, Math.abs(s.player.vy) + 900)
  s.lastCloud = c.index
  s.aimCloud = c.index
  SkyCritters.herLanding(s.critters, c, s.player.x, SkyCamera.skyNow(s.camera, s.aspect, landSky))
  if (c.index === s.prizeCloud) {
    claimPrize(s, c)
  } else if (s.phase === 'play' && s.prizeCloud < 0 && c.row >= Tuning.readFirst && s.roundsDone < Tuning.challenges &&
    (c.row - Tuning.readFirst) % Tuning.readEvery === 0 && !s.readRows.has(c.row) && !WingTrophy.full(s.trophy)) {
    s.readRows.add(c.row)
    getReady(s)
  }
}

/** Swift's `Float` sum of the intro's parts, the length `introFor` is compared at. */
const INTRO_FOR = f32(f32(f32(f32(Tuning.introAfterLanding) + f32(AudioMix.Voice.crystalKingdom.seconds)) +
  f32(AudioMix.Voice.betterHurry.seconds)) + f32(Tuning.introPause))
const DELIVER_AFTER = f32(f32(f32(Tuning.prizePopFor) + f32(Tuning.prizeFlyFor)) + f32(0.3))
const PRIZE_BURST_AT = f32(f32(Tuning.prizePopFor) + f32(Tuning.prizeFlyFor))
const AWAY_OVER_AT = f32(f32(f32(Tuning.awayFadeAfter) + f32(Tuning.awayFadeFor)) + f32(Tuning.awayWhiteFor))
const SHADE_FROM = f32(f32(Tuning.readyFor) - f32(0.7))

const questView: Story.QuestView = Story.createQuestView(0, 0, 0)
const sky = SkyFrameView.create(0, 0, 0)
const picked = { x: 0, y: 0 }

/** One step of the plot (`Story.update`). */
export function update(
  s: CloudsStory, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  s.input = input
  s.lastNow = now
  s.clock += dt
  s.phaseTime = f32Add(s.phaseTime, dt)
  s.aspect = view.width / view.height
  s.flap = fract(s.flap + (s.flight === 'none' && s.rescue === 'none' ? 0.7 : 4.5) * dt)
  if (s.startsAtCastle && !s.castleFramed) {
    // The first step knows the view's real shape: lay the stage out for it.
    s.castleFramed = true
    if (Math.abs(s.aspect - s.castleAspect) > 0.001) toTheCastle(s)
  }
  if (atCastle(s.phase)) {
    updateCastle(s, dt, now, input)
    return
  }
  stepPhase(s, now, input)
  stepRescue(s, dt)
  stepCandidates(s, dt)
  stepCamera(s, dt)

  // Seen from behind: flying forward, hanging from the dandelion, looking out (the stick up, or at
  // a challenge, or at the end).
  const forward = input !== null && InputState.isDown(input, Controls.Action.forward)
  s.lookingForward = s.player.grounded && s.flight === 'none' && s.rescue === 'none' &&
    ((s.phase !== 'play' && s.phase !== 'choose' && s.phase !== 'arrive') || forward)
  s.player.hidden = s.flight !== 'none' || s.rescue === 'carried' || s.lookingForward
  s.player.still = s.phase !== 'play' && s.phase !== 'choose'

  // The rest of the world: Pip keeps a cloud ahead of where she's going (never past a challenge's
  // cloud before she has chosen the cloud after it).
  const herIndex = s.aimCloud
  const p = s.phase
  s.pip.holding = s.rescue !== 'none' || p === 'ready' || p === 'read' || p === 'fill' || p === 'choose' || p === 'deliver' ||
    p === 'gift' || p === 'wings' || p === 'celebrate' || p === 'away' || p === 'over'
  s.pip.facingAway = p === 'ready' || p === 'read' || p === 'fill' || p === 'choose' || p === 'deliver' || p === 'wings' ||
    p === 'celebrate' || p === 'away' || p === 'over'
  s.pip.limit = Number.MAX_SAFE_INTEGER
  for (let i = 0; i < s.challengeRows.length; i++) {
    if (s.challengeRows[i] >= herIndex) {
      s.pip.limit = s.challengeRows[i]
      break
    }
  }
  CloudPip.update(s.pip, dt, herIndex, s.player.x, s.depth)
  SkyScenery.update(s.scenery, dt, s.camera.depth)
  SkyCamera.skyNow(s.camera, s.aspect, sky)
  s.critters.calm = p === 'ready' || p === 'read' || p === 'fill' || p === 'deliver' || ReadingTurn.signVisible(s.turn)
  SkyCritters.update(s.critters, dt, sky)
  // The reading, in the screen view (the grown-up may switch the way, or the outlines, while it's
  // under way).
  wandTipOnScreen(s, sky, s.turn.screenTip)
  s.turn.hasScreenTip = true
  ReadingTurn.setHorizonY(s.turn, SkyFrameView.horizonY(sky))
  const readingNow = p === 'read' || p === 'fill'
  ReadingTurn.update(s.turn, dt, now, Story.setQuestView(questView, 0, 0, (view.width * 1080) / view.height),
    readingNow ? aim : null, readingNow ? input : null)
  if (s.turn.hasPickedPoint) {
    fromScreen(s, s.turn.pickedPoint.x, s.turn.pickedPoint.y, sky, picked)
    Player.pointAt(s.player, picked.x)
  } else {
    Player.pointAt(s.player, null)
  }
  // The shade over the top half while sounds fly or the sentence is up; the wings in the corner
  // fade right down under the sentence.
  const shaded = (s.phase === 'ready' && s.phaseTime > SHADE_FROM) || s.phase === 'read' || s.phase === 'fill' ||
    ReadingTurn.signVisible(s.turn)
  const full = s.phase === 'choose' || s.phase === 'deliver' ? Tuning.chooseShade : 1
  s.shade = approach(s.shade, shaded ? full : 0, (shaded ? 2 : 1.2) * dt)
  s.trophy.veil = approach(s.trophy.veil, ReadingTurn.signVisible(s.turn) ? 0.2 : 1, 1.5 * dt)
  if (s.prizeTime >= 0) stepPrize(s, dt, sky)
  StarOrbs.update(s.starOrbs, dt, s.star.x, s.star.y)
  const hud = s.game?.hud ?? null
  if (hud !== null) {
    const b = hud.wingBadgeFrame
    WingTrophy.sit(s.trophy, b.x, b.y, b.width, b.height, hud.screenSize.width, hud.screenSize.height)
  }
  WingTrophy.update(s.trophy, dt, (view.width * 1080) / view.height)
  if (s.phase === 'wings') aimTrophy(s, sky)
}

function stepPhase(s: CloudsStory, now: number, input: InputState.InputState | null): void {
  switch (s.phase) {
    case 'arrive':
      if (s.flight === 'none' && s.player.grounded) enter(s, 'intro')
      return
    case 'intro':
      if (!s.introSaid && s.phaseTime >= f32(Tuning.introAfterLanding)) sayIntro(s, now)
      if (s.phaseTime >= INTRO_FOR) enter(s, 'play')
      return
    case 'ready':
      if (s.phaseTime >= f32(Tuning.readyFor)) startReading(s)
      return
    case 'read':
      if (ReadingTurn.gapSentenceUp(s.turn)) enter(s, 'fill')
      else if (ReadingTurn.finished(s.turn)) dropCandidates(s)
      return
    case 'fill':
      if (ReadingTurn.finished(s.turn)) dropCandidates(s)
      else if (s.turn.mode === 'wholeSentence') enter(s, 'read')
      return
    case 'deliver':
      if (s.prizeBurst && !WingTrophy.busy(s.trophy) && s.phaseTime > DELIVER_AFTER) {
        if (WingTrophy.full(s.trophy)) beginGift(s)
        else resume(s)
      }
      return
    case 'gift':
      if (s.phaseTime >= f32(Tuning.giftFor) && CloudPip.standing(s.pip)) {
        WingTrophy.drift(s.trophy)
        enter(s, 'wings')
      }
      return
    case 'wings':
      if (WingTrophy.arrivedDown(s.trophy)) given(s)
      return
    case 'celebrate': {
      const go = input !== null && (InputState.isDown(input, Controls.Action.forward) || InputState.isDown(input, Controls.Action.jump))
      if (s.phaseTime >= f32(Tuning.awayFrom) && go) flyAway(s)
      return
    }
    case 'away':
      if (s.phaseTime >= AWAY_OVER_AT) {
        enter(s, 'over')
        s.events?.storyEnded()
      }
      return
    default:
      return
  }
}

/** The camera follows her in, cloud by cloud, and for the ending glides in close to the two of them. */
function stepCamera(s: CloudsStory, dt: number): void {
  const cam = s.camera
  const reading = framesReading(s)
  const behind = reading ? Tuning.readBehind : Tuning.followBehind
  let wantSpeed = clamp((s.course.clouds[s.aimCloud].row - behind - cam.depth) * Tuning.followRate, -1.6, 1.6)
  cam.liftTarget = reading ? Tuning.readLift : 0
  if (s.phase === 'gift' || s.phase === 'wings' || s.phase === 'celebrate') {
    wantSpeed = clamp((s.depth - Tuning.endingAhead - cam.depth) * 0.7, 0, 0.5)
    cam.panLimit = Tuning.playfield
    cam.riseTarget = endingRise(s)
  } else if (s.phase === 'away') {
    wantSpeed = 0
  }
  const easing = Math.abs(wantSpeed) > Math.abs(cam.speed) && wantSpeed * cam.speed >= 0
  cam.speed = easing ? approach(cam.speed, wantSpeed, Tuning.followEase * dt) : wantSpeed
  cam.focusTarget = s.depth
}

/** The camera frames a reading challenge (she and Pip low in the middle, the three clouds ahead of them). */
function framesReading(s: CloudsStory): boolean {
  return s.phase === 'ready' || s.phase === 'read' || s.phase === 'fill' || s.phase === 'choose'
}

// MARK: Moving her (flying in, flying forward)

function startMove(
  s: CloudsStory, kind: Flight, fromX: number, fromY: number, d0: number, toX: number, toY: number, d1: number, time: number,
  arc: number,
): void {
  s.flight = kind
  s.moveFrom.x = fromX
  s.moveFrom.y = fromY
  s.moveTo.x = toX
  s.moveTo.y = toY
  s.depthFrom = d0
  s.depthTo = d1
  s.moveTime = 0
  s.moveFor = f32(time)
  s.moveArc = arc
  s.depth = d0
  s.player.ignoresPlatforms = true
  Player.carry(s.player, fromX, fromY)
}

/** How far through the move she is, 0…1, as Swift's `Float` division gives it (it lands on 1). */
function moveU(s: CloudsStory): number {
  return sat(f32(s.moveTime / s.moveFor))
}

function stepMove(s: CloudsStory, dt: number): void {
  s.moveTime = f32Add(s.moveTime, dt)
  const u = moveU(s)
  const e = smooth(u)
  const x = lerp(s.moveFrom.x, s.moveTo.x, e)
  const y = lerp(s.moveFrom.y, s.moveTo.y, e) - s.moveArc * Math.sin(Math.PI * u)
  const vx = (s.moveTo.x - s.moveFrom.x) / s.moveFor
  Player.carry(s.player, x, y, Math.abs(vx) > 40 ? vx : 0)
  s.depth = lerp(s.depthFrom, s.depthTo, e)
  // Flying to a wrong one of the three: it dissipates under her as she gets there.
  if (s.flight === 'forward' && s.aimSlot >= 0 && u >= f32(Tuning.vanishAt) && s.aimSlot < s.candidates.length &&
    s.candidates[s.aimSlot].vanish < 0) {
    vanish(s, s.aimSlot, false)
  }
  if (!(u >= 1)) return
  // Arrived above the cloud: down she drops onto it.
  setRow(s, rounded(s.depthTo))
  s.depth = s.depthTo
  s.flight = 'none'
  s.player.ignoresPlatforms = false
  Player.release(s.player)
}

/** The way the stick points: −1 up-left, 0 straight up, +1 up-right. */
function pushedLean(s: CloudsStory): number {
  const l = s.input !== null && InputState.isDown(s.input, Controls.Action.left)
  const r = s.input !== null && InputState.isDown(s.input, Controls.Action.right)
  return l === r ? 0 : l ? -1 : 1
}

/**
 * Off her cloud with the stick pushed forward: she flies on into the next row, the way the stick
 * points. The way the next cloud lies, she lands on it; any other way, she flies clear of it into
 * empty sky and drops (the dandelion brings her back).
 */
function takeOff(s: CloudsStory): void {
  const here = s.course.clouds[s.lastCloud]
  const next = CloudCourse.next(s.course, s.lastCloud)
  if (!(Math.abs(s.depth - here.row) < 0.01) || next === null) return
  s.lean = pushedLean(s)
  s.onCourse = s.lean === next.lean
  s.aimSlot = -1
  let land: number
  if (s.phase === 'choose') {
    // Choosing: whichever of the three lies that way (once they're all down).
    if (!canChoose(s) || s.candidates.length !== 3) return
    const slot = s.lean + 1
    s.onCourse = s.candidates[slot].right
    if (!s.onCourse) {
      // A wrong one (or where one was): she flies onto it, and it dissipates under her.
      s.aimSlot = slot
      const c = s.candidates[slot].cloud
      const margin = Math.max(40, 0.4 * c.halfWalk)
      land = clamp(s.player.x + c.x - here.x, c.left + margin, c.right - margin)
      Effects.tookOff(s.effects, s.player.x, s.player.y)
      play(s, 'wings', 0.45, 1.15)
      startMove(s, 'forward', s.player.x, s.player.y, s.depth, land, c.y - 40, c.row,
        Tuning.forwardFor + Tuning.forwardPerUnit * Math.abs(land - s.player.x), Tuning.forwardArc)
      return
    }
  }
  if (s.onCourse) {
    // Well in from its edges: she still drifts on a little after the flight lets her go.
    const margin = Math.max(40, 0.4 * next.halfWalk)
    land = clamp(s.player.x + next.x - here.x, next.left + margin, next.right - margin)
    s.aimCloud = next.index
  } else {
    // Into the sky beside it, well clear of its edge on the side she aimed for.
    land = s.player.x + s.lean * Tuning.missAcross
    if (s.lean < next.lean || (s.lean === next.lean && land < next.x)) land = Math.min(land, next.left - Tuning.missClear)
    else land = Math.max(land, next.right + Tuning.missClear)
  }
  Effects.tookOff(s.effects, s.player.x, s.player.y)
  play(s, 'wings', 0.45, 1.15)
  // (Choosing, nobody gives the answer away.)
  if (s.onCourse && s.phase !== 'choose') Sidekick.react(s.star, StarFace.StarFace.happy, 1)
  // Off to the thing: the whole sentence stays up until she gets there.
  startMove(s, 'forward', s.player.x, s.player.y, s.depth, land, next.y - 40, next.row,
    Tuning.forwardFor + Tuning.forwardPerUnit * Math.abs(land - s.player.x), Tuning.forwardArc)
}

// MARK: The dandelion

/**
 * She missed the next cloud: she drops a little way, her fall slows, a dandelion seed swoops in,
 * she grabs it and it carries her back to the cloud she left.
 */
function startRescue(s: CloudsStory): void {
  const to = s.course.clouds[s.lastCloud]
  s.target = to
  s.aimCloud = s.lastCloud
  s.aimSlot = -1
  s.rescue = 'tumbling'
  s.rescueTime = 0
  s.fallSpeed = Math.max(0, s.player.vy)
  s.fallBrake = Math.max(1000, (s.fallSpeed * s.fallSpeed) / (2 * Tuning.brakeWithin))
  s.player.ignoresPlatforms = true
  s.player.ignoresControls = true
  Player.stopFlying(s.player)
  Player.carry(s.player, s.player.x, s.player.y)
  const side = s.player.x > to.x ? -1 : 1
  s.seedFrom.x = s.player.x + side * 520
  s.seedFrom.y = s.player.y - 700
  s.seed.x = s.seedFrom.x
  s.seed.y = s.seedFrom.y
  Sidekick.react(s.star, StarFace.StarFace.ouch, 1)
  play(s, 'toss', 0.6, 0.85)
}

/** Tumbling: her fall eases to a hover while the seed swoops down to her hands. */
function stepTumble(s: CloudsStory, dt: number): void {
  s.fallSpeed = approach(s.fallSpeed, -30, s.fallBrake * dt)
  Player.carry(s.player, s.player.x, s.player.y + s.fallSpeed * dt, 0, s.fallSpeed)
}

const hands = { x: 0, y: 0 }

function stepRescue(s: CloudsStory, dt: number): void {
  if (s.rescue === 'none') return
  s.rescueTime = f32Add(s.rescueTime, dt)
  if (s.rescue === 'tumbling') {
    // The seed swoops down to her hands.
    const u = smooth(sat(s.rescueTime / Tuning.tumbleFor))
    handsPoint(s, hands)
    s.seed.x = lerp(s.seedFrom.x, hands.x, u)
    s.seed.y = lerp(s.seedFrom.y, hands.y, u)
    const t = s.target
    if (s.rescueTime >= f32(Tuning.tumbleFor) && t !== null) {
      s.lean = 0
      s.rescue = 'carried'
      s.rescueTime = 0
      const rows = Math.abs(t.row - s.depth)
      startCarry(s, clamp(s.player.x, t.left + 40, t.right - 40), t.y - Tuning.dropAbove, t.row,
        Tuning.carryFor + Tuning.carryPerRow * rows)
      Effects.poof(s.effects, s.player.x, s.player.y - 200)
      play(s, 'wings', 0.35, 1.3)
      Sidekick.react(s.star, StarFace.StarFace.happy, 1)
    }
  } else if (s.rescue === 'carried') {
    handsPoint(s, s.seed)
  } else {
    s.seed.y -= 160 * dt
    s.seed.x += 40 * Math.sin(2 * s.rescueTime) * dt
    if (s.rescueTime >= f32(Tuning.floatOffFor)) s.rescue = 'none'
  }
}

function startCarry(s: CloudsStory, toX: number, toY: number, d1: number, time: number): void {
  s.moveFrom.x = s.player.x
  s.moveFrom.y = s.player.y
  s.moveTo.x = toX
  s.moveTo.y = toY
  s.depthFrom = s.depth
  s.depthTo = d1
  s.moveTime = 0
  s.moveFor = f32(time)
  s.moveArc = 140
}

function stepCarry(s: CloudsStory, dt: number): void {
  s.moveTime = f32Add(s.moveTime, dt)
  const u = moveU(s)
  const e = smooth(u)
  const sway = 60 * Math.sin(2.2 * s.moveTime) * Math.sin(Math.PI * u)
  Player.carry(s.player, lerp(s.moveFrom.x, s.moveTo.x, e) + sway,
    lerp(s.moveFrom.y, s.moveTo.y, e) - s.moveArc * Math.sin(Math.PI * u))
  s.depth = lerp(s.depthFrom, s.depthTo, e)
  if (!(u >= 1)) return
  setRow(s, rounded(s.depthTo))
  s.depth = s.depthTo
  s.rescue = 'floatingOff'
  s.rescueTime = 0
  Player.release(s.player)
  s.player.ignoresPlatforms = false
  s.player.ignoresControls = false
}

const grip = { x: 0, y: 0 }

/** Where her hands hold the seed's stalk (her row's units), into `out`. */
function handsPoint(s: CloudsStory, out: Vec2): Vec2 {
  if (s.back === null || s.gripSocket === null || !SpriteSheet.socket(s.back, s.gripSocket, s.fHang1, grip)) {
    out.x = s.player.x
    out.y = s.player.y - 300
    return out
  }
  out.x = s.player.x + grip.x * Tuning.backScale
  out.y = s.player.y + grip.y * Tuning.backScale
  return out
}

// MARK: Reading challenges

/**
 * She has landed on a challenge's cloud: the camera stops and frames it, Pip comes over beside
 * her, a ring of light swells from the horizon.
 */
function getReady(s: CloudsStory): void {
  enter(s, 'ready')
  Sidekick.react(s.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 1.2)
  play(s, 'star', 0.7)
  play(s, 'toss', 0.6, 0.9)
  const c = s.course.clouds[s.lastCloud]
  // Beside her on the left (on the right if she's at the cloud's left edge).
  let at = s.player.x - Tuning.pipBesideReading
  if (at < c.left + 10) at = Math.min(s.player.x + Tuning.pipBesideReading, c.right - 10)
  CloudPip.come(s.pip, s.lastCloud, at - c.x)
}

/**
 * The challenge begins: the sentence's missing pieces start flying at her from the horizon (or,
 * the whole sentence's way, it comes up from there).
 */
function startReading(s: CloudsStory): void {
  const round = Math.min(s.roundsDone, Tuning.challenges - 1)
  const others = new Set(s.picks.map((c) => c.phrase.id))
  s.clue = PhrasePool.refresh(s.picks[round % s.picks.length], s.pool, mode(s), PhrasePool.moreGaps, others)
  s.picks[round % s.picks.length] = s.clue
  s.sights.set(s.challengeRows[round] + 1, PhraseChoice.sight(s.clue))
  const id = PhraseChoice.id(s.clue)
  ReadingTurn.prepare(s.turn, id, s.clue.words, s.clue.pieces)
  s.events?.storySentence(id, true)
  ReadingTurn.tossFrom(s.turn, 0, ReadingTurn.horizonY(s.turn), Story.createQuestView(0, 0, 1080 * s.aspect))
  enter(s, 'read')
}

/**
 * The sentence is whole, she has read it and it has cheered: three clouds drop in ahead of her,
 * up-left, straight ahead and up-right — the path's own next cloud with the thing the sentence
 * describes, and two decoys beside it, each with a thing one part different.
 */
function dropCandidates(s: CloudsStory): void {
  const here = s.course.clouds[s.lastCloud]
  const next = CloudCourse.next(s.course, s.lastCloud)
  if (next === null) {
    resume(s)
    return
  }
  s.prizeCloud = next.index
  s.choiceRow = next.row
  s.choiceTime = 0
  s.aimSlot = -1
  const rng = s.choiceRng
  const decoys = PhraseChoice.decoys(s.clue)
  if (Rng.chance(rng, 0.5)) decoys.reverse()
  s.candidates = []
  const looks = [next.look]
  const count = s.course.looks.length
  for (let slot = 0; slot < 3; slot++) {
    const delay = f32(slot * f32(Tuning.dropStagger))
    if (slot === next.lean + 1) {
      s.candidates.push({ cloud: next, sight: PhraseChoice.sight(s.clue), right: true, delay, down: false, vanish: -1, dismissed: false })
      continue
    }
    let look = Rng.int(rng, count)
    while (looks.includes(look)) look = (look + 1) % count
    looks.push(look)
    const lo = f32(CloudCourse.Tuning.size.lowerBound)
    const size = f32(lo + f32(f32(f32(CloudCourse.Tuning.size.upperBound) - lo) * Rng.next(rng)))
    const x = f32(here.x + (slot - 1) * CloudCourse.Tuning.choiceStep)
    const y = f32(next.y + f32(f32(Rng.next(rng) * 2 - 1) * 30))
    const cloud = CloudCourse.decoy(s.course, next.row, x, y, look, size, slot - 1)
    if (decoys.length === 0) throw new Error('CloudsStory: a phrase has fewer than two decoys')
    const sight = decoys.splice(0, 1)[0]
    s.candidates.push({ cloud, sight, right: false, delay, down: false, vanish: -1, dismissed: false })
  }
  play(s, 'toss', 0.7, 0.8)
  Sidekick.react(s.star, StarFace.StarFace.curious, 1.2)
  enter(s, 'choose')
}

/**
 * The three clouds drop in and land with a soft squash; a dissipating one fades and puffs out;
 * once she's chosen and the others are gone, the choice is over.
 */
function stepCandidates(s: CloudsStory, dt: number): void {
  if (s.choiceRow < 0) return
  s.choiceTime = f32Add(s.choiceTime, dt)
  for (let i = 0; i < s.candidates.length; i++) {
    const c = s.candidates[i]
    if (!c.right) SteppingCloud.update(c.cloud, dt)
    if (!c.down && s.choiceTime >= f32(c.delay + f32(Tuning.dropFor))) {
      c.down = true
      SteppingCloud.landed(c.cloud, 1600)
      play(s, 'land', 0.5, 0.8 + 0.1 * i)
    }
    if (c.vanish >= 0) c.vanish = f32Add(c.vanish, dt)
  }
  let over = true
  for (let i = 0; i < s.candidates.length; i++) {
    const c = s.candidates[i]
    if (!(c.right || c.vanish >= f32(Tuning.dismissFor))) over = false
  }
  if (s.phase !== 'choose' && over) {
    s.candidates = []
    s.choiceRow = -1
  }
}

/** How far above its place candidate `c` is now, row units (dropping in). */
function dropOffset(s: CloudsStory, c: Candidate): number {
  const u = sat((s.choiceTime - c.delay) / Tuning.dropFor)
  return Tuning.dropFrom * (1 - u) * (1 - u)
}

/** Candidate `i` dissipates: under her (she chose it, wrongly) or harmlessly (she chose another). */
function vanish(s: CloudsStory, i: number, harmless: boolean): void {
  const cand = s.candidates[i]
  if (!(cand.vanish < 0) || cand.right) return
  cand.vanish = 0
  cand.dismissed = harmless
  const c = cand.cloud
  if (!harmless) {
    s.wrongChoices += 1
    for (let k = -1; k <= 1; k++) Effects.poof(s.effects, c.x + k * 0.6 * c.halfWalk, c.y - 30)
    play(s, 'hurt', 0.4, 1.3)
    Sidekick.react(s.star, StarFace.StarFace.curious, 1)
  }
  play(s, 'toss', harmless ? 0.3 : 0.6, 1.4)
}

const prizeSky = SkyFrameView.create(0, 0, 0)

/** She landed on the right one: the others fade away, the sentence swirls away and an orb of light pops out of the thing. */
function claimPrize(s: CloudsStory, c: SteppingCloud.SteppingCloud): void {
  s.prizeCloud = -1
  s.roundsDone += 1
  for (let i = 0; i < s.candidates.length; i++) if (!s.candidates[i].right) vanish(s, i, true)
  ReadingTurn.hide(s.turn)
  s.prizeTime = 0
  s.prizeBurst = false
  SkyCamera.skyNow(s.camera, s.aspect, prizeSky)
  if (!sightOnScreen(s, prizeSky, c.row, s.prizeAt)) {
    s.prizeAt.x = 0
    s.prizeAt.y = 0
  }
  play(s, 'star', 0.8, 1.2)
  play(s, 'toss', 0.6, 1.3)
  Sidekick.react(s.star, StarFace.StarFace.cheer, 1.5)
  enter(s, 'deliver')
}

const chest = { x: 0, y: 0 }

/** The orb pops out over the thing, flies to her and bursts into lights that fly up to the wings. */
function stepPrize(s: CloudsStory, dt: number, view: SkyFrameView.SkyFrameView): void {
  s.prizeTime = f32Add(s.prizeTime, dt)
  if (s.prizeBurst || !(s.prizeTime >= PRIZE_BURST_AT)) return
  s.prizeBurst = true
  herChestOnScreen(s, view, chest)
  for (let i = 0; i < Tuning.prizeLights; i++) {
    WingTrophy.send(s.trophy, chest.x, chest.y, fract(0.83 + i * 0.618034), 0.08 * i)
  }
  Effects.collect(s.effects, s.player.x, s.player.y - 160)
  play(s, 'collect')
  play(s, 'toss', 0.7, 1.2)
  Sidekick.react(s.star, StarFace.StarFace.cheer, 1.5)
}

/** Where the prize orb is on the screen now, into `out` (false when there's none). */
function prizePoint(s: CloudsStory, view: SkyFrameView.SkyFrameView, out: Vec2): boolean {
  if (!(s.prizeTime >= 0) || s.prizeBurst) return false
  const rise = -90 * smooth(sat(s.prizeTime / Tuning.prizePopFor))
  const u = smooth(sat((s.prizeTime - Tuning.prizePopFor) / Tuning.prizeFlyFor))
  herChestOnScreen(s, view, chest)
  out.x = lerp(s.prizeAt.x, chest.x, u)
  out.y = lerp(s.prizeAt.y + rise, chest.y, u)
  return true
}

const rowView = { x: 0, y: 0, width: 0, height: 0 }

/** Her chest on the screen, into `out`. */
function herChestOnScreen(s: CloudsStory, view: SkyFrameView.SkyFrameView, out: Vec2): Vec2 {
  const v = SkyFrameView.view(view, s.depth, rowView)
  const k = 1080 / v.height
  out.x = (s.player.x - v.x) * k
  out.y = (s.player.y - 170 - v.y) * k
  return out
}

/** The middle of the thing on row `r`'s cloud on the screen, into `out` (false: there's none). */
function sightOnScreen(s: CloudsStory, view: SkyFrameView.SkyFrameView, r: number, out: Vec2): boolean {
  if (!s.sights.has(r)) return false
  const c = CloudCourse.first(s.course, r)
  if (c === null) return false
  SkyFrameView.screen(view, c.x + Tuning.sightOffset, c.y - 150, r, out)
  return true
}

/** Back to hopping. */
function resume(s: CloudsStory): void {
  enter(s, 'play')
}

/** She said a piece and the grown-up confirmed it (or, the whole sentence's way, read a word): one more orb of light by the ✓. */
function orbCollected(s: CloudsStory): void {
  s.orbsCollected += 1
  const hud = s.game?.hud ?? null
  if (hud !== null) hud.orbs = s.orbsCollected
}

// MARK: The ending

function beginGift(s: CloudsStory): void {
  enter(s, 'gift')
  WingTrophy.glow(s.trophy)
  play(s, 'star')
  Sidekick.react(s.star, StarFace.StarFace.spin, 1.5, StarFace.StarFace.cheer, 2)
  // Pip flies over to her cloud.
  const c = s.course.clouds[s.lastCloud]
  const side = s.player.x - c.x > 0 ? -1 : 1
  const at = clamp(s.player.x + side * Tuning.pipBeside, c.left + 10, c.right - 10)
  CloudPip.come(s.pip, s.lastCloud, at - c.x)
}

/**
 * How far the camera rises for the ending so her cloud drifts down the screen, low, with the
 * castles clear above (0: it's low already). It stays risen as they fly away.
 */
function endingRise(s: CloudsStory): number {
  const k = SkyDepth.scale(Tuning.endingAhead)
  return Math.max(0, (Tuning.endingFeetY - SkyDepth.Tuning.horizonY) / k - (s.course.clouds[s.lastCloud].y - SkyDepth.Tuning.eyeY))
}

const sock = { x: 0, y: 0 }
const pipView = { x: 0, y: 0, width: 0, height: 0 }

/** Where the drifting wings should end up: on their backs, at their size (screen units). */
function aimTrophy(s: CloudsStory, view: SkyFrameView.SkyFrameView): void {
  const v = SkyFrameView.view(view, s.depth, rowView)
  const k = 1080 / v.height
  if (s.back !== null && s.backSocket !== null && SpriteSheet.socket(s.back, s.backSocket, s.fStand, sock)) {
    const bx = s.player.x + sock.x * Tuning.backScale
    const by = s.player.y + sock.y * Tuning.backScale
    s.trophy.rainbowTarget.x = (bx - v.x) * k
    s.trophy.rainbowTarget.y = (by - v.y) * k
    s.trophy.rainbowEndWidth = (s.rainbowOpen?.w ?? 690) * Tuning.openWingsScale * k
  }
  const pv = SkyFrameView.view(view, s.pip.depth, pipView)
  const pk = 1080 / pv.height
  const pbx = s.elf.x
  const pby = s.elf.y - 0.6 * 473 * CloudPip.Tuning.backScale
  s.trophy.emeraldTarget.x = (pbx - pv.x) * pk
  s.trophy.emeraldTarget.y = (pby - pv.y) * pk
  s.trophy.emeraldEndWidth = 676 * CloudPip.Tuning.openWingsScale * pk
}

const EARN_BURST = Color.rgb(255, 170, 240)
const backAt = { x: 0, y: 0 }

/** The wings are theirs. */
function given(s: CloudsStory): void {
  WingTrophy.given(s.trophy)
  if (s.game !== null) Game.earnWings(s.game, WingStyle.rainbow.id)
  s.herOpen = s.rainbowOpen ?? s.herOpen
  CloudPip.wearEmerald(s.pip)
  s.pip.cheering = true
  Player.backPoint(s.player, backAt)
  Effects.earnBurst(s.effects, backAt.x, backAt.y, EARN_BURST)
  Party.start(s.party)
  play(s, 'wings')
  play(s, 'star', 0.8)
  Sidekick.react(s.star, StarFace.StarFace.spin, 1.5, StarFace.StarFace.cheer, 3)
  enter(s, 'celebrate')
}

// MARK: Away to the castle

const awaySky = SkyFrameView.create(0, 0, 0)
const awayTo = { x: 0, y: 0 }

/**
 * Off they go toward the castles on the horizon, straight on into the distance, seen from behind
 * and shrinking as they go; the camera holds still.
 */
function flyAway(s: CloudsStory): void {
  s.pip.cheering = false
  SkyCamera.skyNow(s.camera, s.aspect, awaySky)
  const aim = SkyScenery.castlesOnScreen(s.scenery, awaySky)
  const d1 = s.depth + Tuning.awayRows
  // Her feet a little below and left of the towers; Pip's a little right of hers.
  SkyFrameView.row(awaySky, aim.x - 40, aim.y + 40, d1, awayTo)
  startMove(s, 'away', s.player.x, s.player.y, s.depth, awayTo.x, awayTo.y, d1, Tuning.awayFor, 0)
  const pd = s.pip.depth + Tuning.awayRows + 0.15
  SkyFrameView.row(awaySky, aim.x + 50, aim.y + 50, pd, awayTo)
  CloudPip.flyAway(s.pip, awayTo.x, awayTo.y, pd, Tuning.awayFor + 0.3)
  s.awayHeldX = s.camera.x
  Effects.tookOff(s.effects, s.player.x, s.player.y)
  play(s, 'wings', 0.6)
  Sidekick.react(s.star, StarFace.StarFace.cheer, 1.5)
  enter(s, 'away')
}

/** Flying away: faster and faster, on into the distance. */
function stepAway(s: CloudsStory, dt: number): void {
  s.moveTime = f32Add(s.moveTime, dt)
  const u = moveU(s)
  const e = u * u * (1.6 - 0.6 * u)
  Player.carry(s.player, lerp(s.moveFrom.x, s.moveTo.x, e), lerp(s.moveFrom.y, s.moveTo.y, e))
  s.depth = lerp(s.depthFrom, s.depthTo, e)
}

/**
 * The camera holds still while they fly away; at a reading challenge it frames her cloud in the
 * middle, so the three clouds that drop in lie evenly up-left, ahead and up-right. `base` copied
 * into `out` and changed there (`out` may be `base`). Frame path.
 */
export function cameraTarget(s: CloudsStory, base: Camera.CameraTarget, out: Camera.CameraTarget): Camera.CameraTarget {
  out.x = base.x
  out.y = base.y
  out.vx = base.vx
  out.facing = base.facing
  out.frozen = base.frozen
  out.flying = base.flying
  out.ceremonyY = base.ceremonyY
  if (s.phase === 'away') {
    out.x = s.awayHeldX
    out.vx = 0
  } else if (framesReading(s)) {
    out.x = s.course.clouds[s.lastCloud].x
    out.vx = 0
  }
  return out
}

/** Level 4 begins: the castle scene, fading in from white (its own stage). */
function toTheCastle(s: CloudsStory): void {
  s.flight = 'none'
  s.camera.speed = 0
  s.castleAspect = s.aspect
  CastleVisit.begin(s.castle, s.aspect, s.lastNow)
  s.phase = 'castle'
  s.phaseTime = 0
}

/** They've landed on the clouds: she marvels at the kingdom, then Pip says to hurry (queued one after the other). */
function sayIntro(s: CloudsStory, now: number): void {
  s.introSaid = true
  s.voice?.say(AudioMix.Voice.crystalKingdom.file, now)
  s.voice?.say(AudioMix.Voice.betterHurry.file, now)
  Sidekick.react(s.star, StarFace.StarFace.happy, 1.2)
}

/**
 * She's `still` for all of these, but the stick is what sets her off after the party, and what
 * flies her about at the castle until the meeting's over.
 */
export function wantsPad(s: CloudsStory): boolean {
  return s.phase === 'celebrate' || (atCastle(s.phase) && s.castle.herMode === 'free')
}

/** At the castle: it runs the scene; its beats are the story's phases. When it has faded out to white the level is over. */
function updateCastle(s: CloudsStory, dt: number, now: number, input: InputState.InputState | null): void {
  s.player.hidden = false
  s.player.still = true
  CastleVisit.update(s.castle, dt, now, s.aspect, input)
  const p = castlePhase(s.castle.beat)
  if (p !== s.phase) {
    enter(s, p)
    if (p === 'end') s.events?.storyEnded()
  }
  StarOrbs.update(s.starOrbs, dt, s.star.x, s.star.y)
}

function castlePhase(b: CastleVisit.Beat): Phase {
  switch (b) {
    case 'arrive': return 'castle'
    case 'meet': return 'meet'
    case 'talk': return 'talk'
    case 'land': return 'land'
    case 'dragon': return 'dragon'
    case 'charge': return 'charge'
    case 'done': return 'end'
  }
}

// MARK: Talking and the grown-ups

export function talking(s: CloudsStory): boolean {
  return s.phase === 'intro' || (atCastle(s.phase) && CastleVisit.talking(s.castle))
}

export function skipTalk(s: CloudsStory): void {
  if (s.phase === 'intro') {
    s.introSaid = true
    s.voice?.skip()
    enter(s, 'play')
  } else if (atCastle(s.phase)) {
    CastleVisit.skipTalk(s.castle)
  }
}

export function grownUpOk(s: CloudsStory): void {
  if (s.phase === 'read' || s.phase === 'fill') ReadingTurn.grownUpOk(s.turn)
}

export function skipReading(s: CloudsStory): void {
  if (s.phase === 'read' || s.phase === 'fill') ReadingTurn.skipReading(s.turn)
}

export function confirmReading(s: CloudsStory, what: ReadingTurn.ReadingConfirm): void {
  if (s.phase === 'read' || s.phase === 'fill') ReadingTurn.confirm(s.turn, what)
}

// MARK: Helpers

/** A screen point (screen units) in her row's units, into `out`. */
function fromScreen(s: CloudsStory, px: number, py: number, view: SkyFrameView.SkyFrameView, out: Vec2): Vec2 {
  const v = SkyFrameView.view(view, s.depth, rowView)
  out.x = v.x + (px * v.height) / 1080
  out.y = v.y + (py * v.height) / 1080
  return out
}

/** Her wand tip on the screen (the wand stream starts there), into `out`. */
function wandTipOnScreen(s: CloudsStory, view: SkyFrameView.SkyFrameView, out: Vec2): Vec2 {
  const v = SkyFrameView.view(view, s.depth, rowView)
  const k = 1080 / v.height
  const tip = s.turn.hasPickedPoint ? Tuning.wandRaised : Tuning.wandStand
  const wx = s.player.x + tip.x * Tuning.backScale
  const wy = s.player.y + tip.y * Tuning.backScale
  out.x = (wx - v.x) * k
  out.y = (wy - v.y) * k
  return out
}

function play(s: CloudsStory, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  s.sound?.play(name, volume, rate)
}

// MARK: Drawing

const drawSky = SkyFrameView.create(0, 0, 0)

/** The sky, then everything deeper than her, far to near (or the castle's stage). Always true. Frame path. */
export function drawBackdrop(s: CloudsStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): boolean {
  s.aspect = Quads.screenWidth(r) / 1080
  if (atCastle(s.phase)) {
    CastleVisit.drawBackdrop(s.castle, r, view, alpha)
    return true
  }
  SkyCamera.sky(s.camera, alpha, s.aspect, drawSky)
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
  SkyScenery.drawHorizon(s.scenery, r, drawSky)
  resetPainter(s, drawSky)
  paint(s, r, drawSky, alpha, lerp(s.prevDepth, s.depth, alpha), false)
  return true
}

/** Her row (and whatever's on it), just behind her. Frame path. */
export function drawWorld(s: CloudsStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  if (atCastle(s.phase)) {
    CastleVisit.drawWorld(s.castle, r, view, alpha)
    return
  }
  SkyCamera.sky(s.camera, alpha, s.aspect, drawSky)
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
  paint(s, r, drawSky, alpha, lerp(s.prevDepth, s.depth, alpha), true)
  Quads.setViewCamera(r, view)
}

/**
 * Her from behind or hanging (when the game doesn't draw her), the front of her cloud over her
 * feet, then everything nearer than her. Frame path.
 */
export function drawFront(s: CloudsStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  if (atCastle(s.phase)) {
    CastleVisit.drawFront(s.castle, r, view, alpha)
    Quads.setViewCamera(r, view)
    return
  }
  SkyCamera.sky(s.camera, alpha, s.aspect, drawSky)
  Quads.setViewCamera(r, view)
  drawHer(s, r, alpha)
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
  const c = standingOn(s)
  if (c !== null) drawCloud(s, r, c, drawSky, true)
  paint(s, r, drawSky, alpha, -Infinity, true)
  Quads.setViewCamera(r, view)
}

const RING = Color.rgb(255, 230, 150)
const READY_GLOW = Color.rgb(255, 220, 160)
const HINT_GLOW = Color.rgb(255, 220, 120)
const HINT_ARROW = Color.rgb(255, 211, 110)
const orbColor = Color.rgba(0, 0, 0, 1)
const orbCore = Color.rgba(0, 0, 0, 1)
const hintAt = { x: 0, y: 0 }
const prizeAt = { x: 0, y: 0 }

/**
 * The shade over the top half, the challenge's ring of light, the wings in the corner, the flying
 * sounds, the sentence and its tray, and the thing's orb of light. Frame path.
 */
export function drawScreen(s: CloudsStory, r: Quads.Quads, alpha: number): void {
  if (atCastle(s.phase)) return
  SentenceSign.drawShade(r, s.shade)
  SkyCamera.sky(s.camera, alpha, s.aspect, drawSky)
  const hy = SkyFrameView.horizonY(drawSky)
  if (s.phase === 'ready') {
    const u = s.phaseTime / Tuning.readyFor
    for (let k = 0; k < 3; k++) {
      const v = fract(u * 1.6 + k / 3)
      const size = lerp(60, 1500, smooth(v))
      Quads.shape(r, Shape.ring, 0, hy, size, size * 0.55, RING, 0.8 * (1 - v), Blend.alpha, 0.08)
    }
    Quads.shape(r, Shape.glow, 0, hy, 900, 500, READY_GLOW, 0.5 * Math.sin(Math.PI * sat(u)), Blend.additive, 0.3)
  }
  // The party's gone on a while and she hasn't set off: an arrow over her head shows the way.
  if (s.phase === 'celebrate' && s.phaseTime >= f32(Tuning.celebrateFor)) {
    const o = sat((s.phaseTime - Tuning.celebrateFor) / 0.4)
    SkyFrameView.screen(drawSky, s.player.x, s.player.y - 420, s.depth, hintAt)
    const y = hintAt.y - Tuning.awayHintBounce * Math.abs(Math.sin(4 * s.clock))
    Quads.shape(r, Shape.glow, hintAt.x, y, 210, 210, HINT_GLOW, 0.6 * o, Blend.additive)
    Quads.shape(r, Shape.arrow, hintAt.x, y, 110, 110, HINT_ARROW, o)
  }
  // The wings in the corner under the sounds, so nothing ever covers a letter.
  WingTrophy.draw(s.trophy, r, alpha)
  ReadingTurn.drawScreen(s.turn, r, alpha)
  if (!prizePoint(s, drawSky, prizeAt)) return
  const pop = smooth(sat(s.prizeTime / (0.6 * Tuning.prizePopFor)))
  Color.hslInto(orbColor, fract(0.4 * s.clock), 0.95, 0.66)
  Color.whitenedInto(orbCore, orbColor, 0.6)
  const size = 150 * pop
  Quads.shape(r, Shape.glow, prizeAt.x, prizeAt.y, 3 * size, 3 * size, orbColor, 0.55, Blend.additive, 0.3)
  Quads.orb(r, prizeAt.x, prizeAt.y, size, orbColor, 0.85, orbCore, 1, 0.5)
  Quads.shape(r, Shape.sparkle, prizeAt.x, prizeAt.y, 1.6 * size, 1.6 * size, Color.WHITE, 0.8, Blend.additive, 0, 3 * s.clock)
}

const SEED_GLOW = Color.rgb(255, 255, 240)
const seedAt = { x: 0, y: 0 }
const wingRoot = { x: 0, y: 0 }

/**
 * Crystal, when the game isn't drawing her: from behind (flying forward, standing looking out,
 * cheering) or hanging from the dandelion seed; with her open wings on her back.
 */
function drawHer(s: CloudsStory, r: Quads.Quads, _alpha: number): void {
  const p = s.player.pose
  // The dandelion seed (behind her, its stalk in her hands).
  const tex = s.things === null ? null : s.things.texture
  if (s.rescue !== 'none' && tex !== null && s.seedFrame !== null) {
    if (s.rescue === 'carried') {
      handsPoint(s, hands)
      seedAt.x = p.x + (hands.x - s.player.x)
      seedAt.y = p.feetY + (hands.y - s.player.y)
    } else {
      seedAt.x = s.seed.x
      seedAt.y = s.seed.y
    }
    const fade = s.rescue === 'floatingOff' ? 1 - sat(s.rescueTime / Tuning.floatOffFor) : 1
    Quads.shape(r, Shape.glow, seedAt.x, seedAt.y - 120, 520, 420, SEED_GLOW, 0.35 * fade, Blend.additive, 0.4)
    CloudsArt.skyFrame(r, tex, s.seedFrame, seedAt.x, seedAt.y, Tuning.seedScale, Color.WHITE, fade, 0, 0.12 * Math.sin(2.2 * s.clock))
  }
  const back = s.back
  if (!s.player.hidden || back === null) return
  let frame: number
  let wingsOn = true
  let bank = 0
  if (s.rescue === 'carried') {
    frame = Math.sin(3 * s.clock) > 0 ? s.fHang1 : s.fHang2
    wingsOn = false
  } else if ((s.flight === 'forward' || s.flight === 'away') && s.moveTime < f32(Tuning.launchFor)) {
    frame = s.fLaunch
  } else if (s.flight !== 'none') {
    // Diagonally away to the side she's flying (banking into it without those frames).
    frame = s.flap < 0.5 ? s.fFly1 : s.fFly2
    const pair = s.lean < 0 ? s.fFlyLeft : s.lean > 0 ? s.fFlyRight : null
    if (pair !== null) frame = s.flap < 0.5 ? pair.first : pair.second
    else if (s.flight === 'forward') bank = s.lean * Tuning.bank * Math.sin(Math.PI * sat(s.moveTime / s.moveFor))
  } else if (s.phase === 'celebrate') {
    frame = s.fCheer
  } else if (s.turn.hasPickedPoint) {
    frame = s.fLand
  } else {
    frame = Math.sin(1.3 * s.clock) > 0 ? s.fStand : s.fStand2
  }
  Quads.sprite(r, back, frame, p.x, p.feetY, Tuning.backScale, false, Color.WHITE, 1, Blend.alpha, bank)
  const atlas = s.openWings
  const f = s.herOpen
  if (!wingsOn || !(s.wings.worn || s.phase === 'celebrate') || atlas === null || f === null || s.backSocket === null) return
  if (!SpriteSheet.socket(back, s.backSocket, frame, sock)) return
  // Banking, the wings tilt with her.
  CloudPip.rotate(sock.x * Tuning.backScale, sock.y * Tuning.backScale, bank, wingRoot)
  const k = 0.5 + 0.5 * Math.sin(TAU * s.flap)
  const fold = 1 - (s.flight !== 'none' ? 0.35 : 0.12) * k
  CloudPip.drawOpenWings(r, atlas.texture, f, p.x + wingRoot.x, p.feetY + wingRoot.y, Tuning.openWingsScale, fold, 1, 0, bank)
}

// MARK: The depth painter

/** Starts this frame's far-to-near walk over the rows, the scenery, the seeds, the critters and Pip. */
function resetPainter(s: CloudsStory, view: SkyFrameView.SkyFrameView): void {
  const far = view.depth + SkyScenery.Tuning.farthest
  s.cursorRow = Math.min(CloudCourse.rowCount(s.course) - 1, Math.floor(far))
  s.cursorRowEnd = Math.max(0, Math.ceil(view.depth + 0.05))
  s.cursorPiece = 0
  const pieces = s.scenery.pieces
  while (s.cursorPiece < pieces.length && pieces[s.cursorPiece].depth > far) s.cursorPiece += 1
  s.cursorSeed = 0
  s.cursorCritter = 0
  s.cursorPip = false
}

/**
 * Draws everything still to come deeper than `limit` (or as deep, `inclusive`), deepest first; at
 * the same depth a row goes before what's on it. Screen view.
 */
function paint(s: CloudsStory, r: Quads.Quads, view: SkyFrameView.SkyFrameView, alpha: number, limit: number, inclusive: boolean): void {
  const pipDepth = lerp(s.pip.prevDepth, s.pip.depth, alpha)
  const scenery = s.scenery
  const critters = s.critters
  for (;;) {
    let kind = -1
    let best = -Infinity
    if (s.cursorRow >= s.cursorRowEnd) {
      kind = 0
      best = s.cursorRow
    }
    if (s.cursorPiece < scenery.pieces.length && scenery.pieces[s.cursorPiece].depth > best) {
      kind = 1
      best = scenery.pieces[s.cursorPiece].depth
    }
    if (s.cursorSeed < scenery.seedOrder.length) {
      const d = scenery.seeds[scenery.seedOrder[s.cursorSeed]].depth
      if (d > best) {
        kind = 2
        best = d
      }
    }
    if (s.cursorCritter < critters.order.length) {
      const d = critters.critters[critters.order[s.cursorCritter]].depth
      if (d > best) {
        kind = 3
        best = d
      }
    }
    if (!s.cursorPip && pipDepth > best) {
      kind = 4
      best = pipDepth
    }
    if (kind < 0) return
    if (inclusive ? best < limit - 0.0005 : best <= limit + 0.0005) return
    paintOne(s, r, view, alpha, kind)
  }
}

function paintOne(s: CloudsStory, r: Quads.Quads, view: SkyFrameView.SkyFrameView, alpha: number, kind: number): void {
  switch (kind) {
    case 0:
      drawRow(s, r, s.cursorRow, view)
      s.cursorRow -= 1
      return
    case 1:
      SkyScenery.drawPiece(s.scenery, r, s.cursorPiece, view)
      s.cursorPiece += 1
      return
    case 2:
      SkyScenery.drawSeed(s.scenery, r, s.scenery.seedOrder[s.cursorSeed], view)
      s.cursorSeed += 1
      return
    case 3:
      SkyCritters.draw(s.critters, r, s.critters.order[s.cursorCritter], view, alpha)
      s.cursorCritter += 1
      return
    default:
      s.cursorPip = true
      CloudPip.draw(s.pip, r, view, alpha)
      if (CloudPip.standing(s.pip)) drawCloud(s, r, CloudPip.cloud(s.pip), view, true)
  }
}

const HINT = Color.rgb(255, 236, 150)
const drawRange: CloudCourse.RowRange = { lowerBound: 0, upperBound: 0 }
const at = { x: 0, y: 0 }

/**
 * One row's stepping cloud (with a glow under it when it's the next one, from where she stands),
 * or the three she chooses from. The cloud after a challenge's stays hidden until it drops in with
 * the other two.
 */
function drawRow(s: CloudsStory, r: Quads.Quads, k: number, view: SkyFrameView.SkyFrameView): void {
  if (k === s.choiceRow) {
    drawCandidates(s, r, view)
    return
  }
  if (s.challengeRows.includes(k - 1) && s.aimCloud < k) return
  const hint = s.phase === 'play' && s.flight === 'none' && s.rescue !== 'tumbling' && s.rescue !== 'carried' &&
    standingOn(s) !== null && k === s.row + 1
  CloudCourse.row(s.course, k, drawRange)
  for (let i = drawRange.lowerBound; i < drawRange.upperBound; i++) {
    const c = s.course.clouds[i]
    if (hint) {
      const sc = SkyFrameView.scale(view, k)
      SkyFrameView.screen(view, c.x, c.y, k, at)
      const pulse = 0.55 + 0.45 * Math.sin(5 * s.clock)
      Quads.shape(r, Shape.glow, at.x, at.y - 20 * sc, 2.4 * c.halfWalk * sc, 0.9 * c.halfWalk * sc, HINT, 0.6 * pulse,
        Blend.additive, 0.35)
    }
    drawCloud(s, r, c, view, false)
    const sight = s.sights.get(k) ?? null
    if (sight === null) continue
    const show = SkyScenery.presence(k - view.depth)
    const sc = SkyFrameView.scale(view, k)
    SkyFrameView.screen(view, c.x + Tuning.sightOffset, c.y - c.standIn * 0.6, k, at)
    SkySights.draw(r, sight, at.x, at.y, sc, show, s.clock, s.sightArt)
  }
}

/** The three clouds she chooses from, each with its thing: dropping in, resting, or dissipating (spreading and fading). */
function drawCandidates(s: CloudsStory, r: Quads.Quads, view: SkyFrameView.SkyFrameView): void {
  const d = s.choiceRow
  const show = SkyScenery.presence(d - view.depth)
  const sc = SkyFrameView.scale(view, d)
  for (let i = 0; i < s.candidates.length; i++) {
    const cand = s.candidates[i]
    if (!(s.choiceTime >= cand.delay)) continue
    const c = cand.cloud
    const lift = dropOffset(s, cand)
    const v = cand.vanish < 0 ? 0 : sat(cand.vanish / (cand.dismissed ? Tuning.dismissFor : Tuning.vanishFor))
    if (!(v < 1)) continue
    const fade = 1 - v
    drawCloud(s, r, c, view, false, lift, fade * fade, 1 + 0.35 * v)
    SkyFrameView.screen(view, c.x + Tuning.sightOffset, c.y - c.standIn * 0.6 - lift + 120 * v, d, at)
    SkySights.draw(r, cand.sight, at.x, at.y, sc, show * fade * fade, s.clock, s.sightArt)
  }
}

const cloudAt = { x: 0, y: 0 }

/**
 * A stepping cloud (screen view); `coverFeet` draws only its front below the feet of whoever
 * stands on it (her, or Pip), so they sink into its top. `lift` raises it (row units), `alpha`
 * fades it and `grow` spreads it (dissipating).
 */
function drawCloud(
  s: CloudsStory, r: Quads.Quads, c: SteppingCloud.SteppingCloud, view: SkyFrameView.SkyFrameView, coverFeet: boolean, lift = 0,
  alpha = 1, grow = 1,
): void {
  const tex = s.perches === null ? null : s.perches.texture
  if (tex === null || !(c.look < s.perchFrames.length)) return
  const f = s.perchFrames[c.look]
  if (f === null) return
  const d = c.row
  const delta = d - view.depth
  const show = SkyScenery.presence(delta) * alpha
  if (!(show > 0.01)) return
  const sc = SkyFrameView.scale(view, d)
  const dip = (26 * SteppingCloud.squash(c)) / 0.06
  SkyFrameView.screen(view, c.x, c.y - c.standIn + dip - lift, d, cloudAt)
  const from = coverFeet ? f.surfaceY + c.standIn / c.artScale - Tuning.footCover : 0
  CloudsArt.skyFrame(r, tex, f, cloudAt.x, cloudAt.y, c.artScale * sc * grow, Color.WHITE, show, from, 0, SkyScenery.haze(delta) * 0.6)
}

/** Filled by `story`: the record it returns, looked up again by `fromStory`. */
const stories = new WeakMap<Story.Story, CloudsStory>()

/** The story as the game's `Story` record (`Story.withDefaults` over the functions above). Load time. */
export function story(s: CloudsStory): Story.Story {
  if (s.storyRecord !== null) return s.storyRecord
  const made = Story.withDefaults({
    start: (game) => start(s, game),
    update: (dt, now, view, aim, input) => update(s, dt, now, view, aim, input),
    makeCamera: (level) => makeCamera(s, level),
    starSwirl: () => starSwirl(s),
    beforePlayer: (dt) => beforePlayer(s, dt),
    afterPlayer: (dt) => afterPlayer(s, dt),
    cameraTarget: (base, out) => cameraTarget(s, base, out),
    drawBackdrop: (r, view, alpha) => drawBackdrop(s, r, view, alpha),
    drawWorld: (r, view, alpha) => drawWorld(s, r, view, alpha),
    drawFront: (r, view, alpha) => drawFront(s, r, view, alpha),
    drawScreen: (r, alpha) => drawScreen(s, r, alpha),
    phaseNames: () => phaseNames,
    phaseIndex: () => phaseIndex(s),
    phaseTime: () => s.phaseTime,
    talking: () => talking(s),
    skipTalk: () => skipTalk(s),
    grownUpOk: () => grownUpOk(s),
    canSkipReading: () => canSkipReading(s),
    skipReading: () => skipReading(s),
    confirmReading: (what) => confirmReading(s, what),
    readingMode: () => readingMode(s),
    wantsPad: () => wantsPad(s),
    whiteout: () => whiteout(s),
  })
  s.storyRecord = made
  stories.set(made, s)
  return made
}

/**
 * The clouds' story behind a `Story` made by `story`, or null (Swift `story as? CloudsStory` and
 * `story is CloudsStory`; the autopilot, the grown-ups' skip and the play scene use it).
 */
export function fromStory(made: Story.Story): CloudsStory | null {
  return stories.get(made) ?? null
}
