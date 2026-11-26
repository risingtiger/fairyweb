// Port of FairyWings/Game/Battle/DragonStory.swift
// SKELETON: signatures only
import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as HudModel from '../../hud/hudModel'
import type * as Npc from '../actors/npc'
import type * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import type * as TalkRunner from '../clouds/talkRunner'
import * as CastleVisit from '../clouds/castleVisit'
import type * as TwinkleFairy from '../clouds/twinkleFairy'
import type * as AudioMix from '../config/audioMix'
import type * as PhonicsSettings from '../config/phonicsSettings'
import type * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import type * as Game from '../game'
import { notPorted } from '../notPorted'
import type * as PhraseChoice from '../pool/phraseChoice'
import type * as SkySight from '../pool/skySight'
import type * as Story from '../quest/story'
import type * as ReadingTurn from '../reading/readingTurn'
import type * as Level from '../world/level'
import type * as BattleCamera from './battleCamera'
import type * as BattleMagic from './battleMagic'
import type * as BattlePip from './battlePip'
import type * as BossScene from './bossScene'
import type * as FairylandSky from './fairylandSky'
import * as FightDragon from './fightDragon'
import type * as GemSky from './gemSky'
import type * as Potion from './potion'
import type * as SkyFall from './skyFall'

/**
 * Level 4's dragon fights (docs/level4/DESIGN.md), after the castle: high in a sunny sky over
 * fairyland, opening from white with the dragon hovering on the right and Crystal, Twinkle and
 * Pip on the left.
 *
 * **The fight.** The dragon breathes in, its throat glowing and a warning line showing where its
 * fire will go (long enough for her to fly out of the way), then blows fire along it and breathes
 * out. Anyone the fire catches tumbles down, a dandypuff catches them and carries them back, and
 * they miss their next turn. Once the flames have died away the friends take turns: Twinkle (her
 * golden star) or Pip (his magic seed) flies in and hits it — it flinches and everyone cheers,
 * but only Crystal's zaps count — then it's Crystal's turn: she flies close (a ring of sparkles
 * round its head shows how close) and presses the wand. Close enough, purple lightning crackles
 * from her wand and a dazzling burst of light explodes in the dragon's middle; too far (or too
 * soon) her wand just fizzles. Three zaps knock it out: it tumbles out of the sky in a splash of
 * light and confetti, and everyone cheers.
 *
 * **After it.** Gems float through the sky; the potion appears at the top of the screen (the
 * first time Pip explains it). Then they fly on to the right, the scene panning along, and gems
 * wait here and there across the sky. Any of them she can catch with the hand button, each
 * filling the potion a little. Full, it floats down to the bottom middle, its cork pops, and out
 * comes a reading challenge (`ReadingTurn`). Read, three things float in on dandypuffs (top,
 * middle, bottom); she flies to the one the sentence describes. The wrong one's wind blows her
 * back and she drops a moment until a dandypuff brings her up; the right one brings her a new wand
 * on a puff of its own (`WandTier`). They fly on a screen more, and the next dragon (a new colour)
 * passes in the distance, nearer each time, until it flies in from the right and the next fight
 * begins. Six times over, then the final dragon (`BossScene`), and at the end of that it fades to white.
 *
 * Phases: fadeIn → (standoff → windup → breath → cooldown → friendTurn → herTurn …) → defeat →
 * victory → shower → gems → potion → read ⇄ fill → choose → wand → (onward → approach →
 * standoff … | boss → end).
 *
 * A `Story` (Swift protocol conformance): `story(d)` wraps this record in the game's `Story.Story`.
 */
export type DragonStory = {
  // Parts (made once).
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly effects: Effects.Effects
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly terrain: Terrain.Terrain
  readonly camera: BattleCamera.BattleCamera
  readonly sky: FairylandSky.FairylandSky
  readonly dragon: FightDragon.FightDragon
  readonly twinkle: TwinkleFairy.TwinkleFairy
  readonly pip: BattlePip.BattlePip
  readonly magic: BattleMagic.BattleMagic
  readonly gems: GemSky.GemSky
  readonly potion: Potion.Potion
  readonly talk: TalkRunner.TalkRunner
  readonly turn: ReadingTurn.ReadingTurn
  readonly starOrbs: StarOrbs.StarOrbs
  /** The game, once `start` has run (Swift `weak var events`). */
  events: Story.StoryEvents | null

  // State: everything below is read only (Swift `private(set)`) unless it says otherwise.
  phase: Phase
  phaseTime: number
  /** Which dragon (0 …), and Crystal's zaps on this one. */
  cycle: number
  hits: number
  /** Her wand now (0 … `WandTier.count` − 1). */
  wandTier: number
  /** Rounds of this fight so far (the dragon's target and the friend whose turn it is follow it). */
  round: number
  /** Who the dragon is breathing at. */
  target: Target
  /** Who misses their next turn (the fire caught them). */
  herOut: boolean
  twinkleOut: boolean
  pipOut: boolean
  /** Her fall under way (null: none). */
  herFall: SkyFall.SkyFall | null
  /** Zapped this turn (it's recovering). */
  zapped: boolean
  /** The whiteout (fading in at the start, out at the end), 0 … 1. */
  whiteout: number
  /** The `now` of the latest step (the voice clock), seconds. */
  lastNow: number
  /** A friend is on their way to attack, or back (the boss scene's attacks). Read and written by `BossScene`. */
  friendAttacking: boolean
  /** The reading's phrase (each cycle's comes from the pool), and the cycles' phrases picked when the level starts. */
  clue: PhraseChoice.PhraseChoice
  picks: PhraseChoice.PhraseChoice[]
  /** The three things floating in. */
  readonly choices: Choice[]
  wrongChoices: number
  /** While the story holds her and she isn't gliding, her feet are at `herPin` if `hasHerPin`
   *  (Swift `herPin: Vec2?`): write `herPin.x`/`herPin.y` and set `hasHerPin`, never assign another
   *  record. Written by `BossFinale`. */
  readonly herPin: Vec2
  hasHerPin: boolean
  // + private state (things, battle, sightArt, Twinkle's and Crystal's fight frames and sockets,
  //   wings, game, input, the lazy boss scene, boss art, startsAtBoss, friend turn state, aspect,
  //   camX, pan, her flight and glide, blownLeft, wandShow, clock, shakeBy, shade, passes, pool,
  //   choiceTime, giftTime, lastSpeaker, rng seeded 4404, zapTime, grabTime, praised, reelStep,
  //   sparkle colours, scratch records)
}

export type Phase =
  | 'fadeIn' | 'standoff' | 'windup' | 'breath' | 'cooldown' | 'friendTurn' | 'herTurn'
  | 'defeat' | 'victory' | 'shower' | 'gems' | 'potion' | 'read' | 'fill' | 'choose' | 'wand' | 'onward' | 'approach'
  | 'boss' | 'end'

/** Swift `Phase.allCases`; also Swift's static `phaseNames` (each phase's rawValue is its name). */
export const allPhases: readonly Phase[] = [
  'fadeIn', 'standoff', 'windup', 'breath', 'cooldown', 'friendTurn', 'herTurn',
  'defeat', 'victory', 'shower', 'gems', 'potion', 'read', 'fill', 'choose', 'wand', 'onward', 'approach',
  'boss', 'end',
]

/** The fight's own phases (the dragon is there to fight). (Swift `Phase.fighting`.) */
export function fighting(_p: Phase): boolean {
  return notPorted('DragonStory.Phase.fighting')
}

/** Who the dragon is breathing at. */
export type Target = 'crystal' | 'twinkle' | 'pip'

/** One of the three things floating in (a Swift struct). */
export type Choice = {
  sight: SkySight.SkySight
  right: boolean
  /** Its row (0 top … 2 bottom). */
  slot: number
  /** Seconds since it started floating away (−1: it hasn't). */
  away: number
}

/** One of the next dragon's passes: from, to (fractions of W from the middle, of H), size, time
 *  and the pause after. */
export type Pass = {
  readonly from: Readonly<Vec2>
  readonly to: Readonly<Vec2>
  readonly size: number
  readonly time: number
  readonly pause: number
}

/** Tunables (world units: the stage's, its middle at the camera's centre; fractions of the
 *  view are of its width W or height H). */
export const Tuning = {
  /** The stage is this tall (Crystal, about 305 tall, a fifth of it), like the castle's. */
  viewHeight: CastleVisit.Tuning.viewHeight as number,
  /** How many dragons (and wands after them). */
  cycles: 6,
  /** Zaps it takes to knock a dragon out. */
  hitsToWin: 3,
  /** Each dragon's colour: how far round the colour wheel from the red original. */
  hues: [0, 0.34, 0.6, 0.76, 0.1, 0.5] as readonly number[],
  /** Fading in from white, seconds. */
  fadeIn: 2,
  /** Where everyone waits in the fight, (fraction of W from the left, fraction of H from the
   *  middle), feet; the dragon's middle and its size. */
  herSpot: { x: 0.2, y: 0.1 } as Readonly<Vec2>,
  twinkleSpot: { x: 0.1, y: -0.13 } as Readonly<Vec2>,
  pipSpot: { x: 0.11, y: 0.36 } as Readonly<Vec2>,
  dragonSpot: { x: 0.75, y: -0.06 } as Readonly<Vec2>,
  dragonSize: 0.85,
  /** Her flight: top speed (units/s) and how quickly she gets to it. */
  speed: 950,
  accel: 5200,
  /** She stays this far inside the view's left and right edges (her feet: her painted hair
   *  streams 200 behind them; her head is 305 above them), and this far left of the
   *  dragon's middle (fractions of its width). */
  marginLeft: 250,
  marginRight: 140,
  keepOff: 0.24,
  /** Her chest is this far above her feet; her wand's grip this far ahead of it. */
  chest: 160,
  grip: { x: 72, y: -6 } as Readonly<Vec2>,
  /** Her wand is drawn this many times its usual size. */
  wandSize: 1.1,
  /** A zap reaches the dragon when her chest is this close to its chest (fraction of its width). */
  zapReach: 0.6,
  /** The standoff before each fight's first breath (it roars), seconds. */
  standoffFor: 2.2,
  /** Breathing in (the warning) for this long; longer when she's the target. The fire blows
   *  for this long; breathing out lasts this long. */
  windupFor: 2.4,
  windupForHer: 2.8,
  breathFor: 1.6,
  cooldownFor: 0.9,
  /** While breathing in it turns its aim after its target for this much of the time. */
  aimFollows: 0.6,
  /** A friend's turn: flying in, throwing, flying back; the whole turn. */
  friendInFor: 0.9,
  friendThrowAt: 1.15,
  friendBackAt: 2.3,
  friendTurnFor: 3.3,
  /** Every other breath goes at a friend (Twinkle and Pip by turns), who gets out of the way
   *  only this often (they get hurt a lot: it's sad, and it's why she has to win). */
  friendDodges: 0.15,
  /** Her turn lasts at most this long (then the dragon breathes again); after a zap it
   *  recovers for this long. */
  herTurnFor: 10,
  afterZap: 1.5,
  /** Knocked out: it reels about the sky and falls away (`FightDragon.Tuning.reelFor` and
   *  `fallFor`), then this long more before the cheering. */
  defeatFor: FightDragon.Tuning.reelFor + FightDragon.Tuning.fallFor + 0.4,
  /** Twinkle says well done this long after it's gone. */
  praiseAfter: 2,
  /** The shower lasts at least this long. */
  showerFor: 5,
  /** Gems to fill the potion. */
  gemsToFill: 10,
  /** The hand button catches a gem this close to her chest (the gem glows when it's in reach);
   *  her catching pose shows this long. */
  grabReach: 250,
  grabFor: 0.4,
  /** The scene pans on this fast (units/s), easing in and out at this rate (units/s²). */
  pan: 300,
  panEase: 260,
  /** Where she waits for the reading (fraction of W, of H; feet). */
  readSpot: { x: 0.26, y: 0.16 } as Readonly<Vec2>,
  /** The three things to choose from: their column (fraction of W) and rows (fractions of H,
   *  their feet), how big, how long they take to float in; she reaches one this close. */
  thingsColumn: 0.7,
  thingRows: [-0.1, 0.13, 0.38] as readonly number[],
  /** The middle one floats this much further out (fraction of W), so the puffs clear each other. */
  thingStagger: [0, 0.13, 0] as readonly number[],
  thingScale: 0.75,
  /** Each hangs from a dandypuff drawn this big, its stalk running down behind the thing (or
   *  both things of a pair, stacked) to the middle of the lowest; the fluff floats this far
   *  above the top of it all (world units). */
  thingPuff: 0.55,
  puffClear: 30,
  thingsInFor: 1.8,
  thingReach: 190,
  /** The wrong thing's wind blows her back this fast (units/s) for this long. */
  wind: 1500,
  windFor: 0.6,
  /** The new wand floats in for this long; the ceremony lasts this long after it's hers. */
  wandInFor: 2.2,
  ceremonyFor: 3.4,
  /** After the wand they fly on this far (fraction of W). */
  onward: 1.0,
  /** The next dragon's passes: from, to (fractions of W from the middle, of H), size, time
   *  and the pause after. */
  passes: [
    { from: { x: -0.15, y: -0.3 }, to: { x: 0.62, y: -0.34 }, size: 0.15, time: 3.0, pause: 0.8 },
    { from: { x: 0.66, y: -0.2 }, to: { x: -0.66, y: -0.12 }, size: 0.3, time: 1.7, pause: 0.7 },
    { from: { x: -0.72, y: 0.04 }, to: { x: 0.76, y: -0.1 }, size: 0.55, time: 1.4, pause: 0.9 },
  ] as readonly Pass[],
  finalPassFor: 2.4,
  /** Pip and Crystal's lines start with this pass ("there's another one!"); the fight waits
   *  for them to finish. */
  talkAtPass: 1,
  /** Smaller than this, Rhonoa is far away behind the bank of cloud. */
  rhonoaFarSize: 0.2,
} as const

/** Swift `init(setup:startsAtBoss:)`. Load time. */
export function create(_setup: Story.StorySetup, _startsAtBoss = false): DragonStory {
  return notPorted('DragonStory.create')
}

/** Filled by `story`: the record it returns, looked up again by `fromStory`. */
const stories = new WeakMap<Story.Story, DragonStory>()

/** This story as the game's `Story` (Swift's protocol conformance): every hook it implements
 *  (`start`, `update`, `makeCamera`, `starSwirl`, `beforePlayer`, the four draw slots, the phase
 *  views, the talking and grown-up hooks, `readingMode`, `musicSet`, `musicHushed`, `whiteout`,
 *  `attacked`), the rest from `Story.withDefaults`. Load time: it makes closures. */
export function story(_d: DragonStory): Story.Story {
  return notPorted('DragonStory.story')
}

/** The fights behind a `Story` made by `story`, or null (Swift `story as? DragonStory`; the autopilot
 *  and the grown-ups' skip use it). */
export function fromStory(made: Story.Story): DragonStory | null {
  return stories.get(made) ?? null
}

/** The final dragon's scene (made when it's first asked for: Swift `lazy var boss`). */
export function boss(_d: DragonStory): BossScene.BossScene {
  return notPorted('DragonStory.boss')
}

// MARK: Read-only views

/** Like the clouds: the missing letters first. */
export function readingMode(_d: DragonStory): PhonicsSettings.ReadingMode {
  return notPorted('DragonStory.readingMode')
}

/** `starOrbs`. */
export function starSwirl(_d: DragonStory): StarOrbs.StarOrbs | null {
  return notPorted('DragonStory.starSwirl')
}

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

/** The phase's index in `phaseNames`. */
export function phaseIndex(_d: DragonStory): number {
  return notPorted('DragonStory.phaseIndex')
}

export function canSkipReading(_d: DragonStory): boolean {
  return notPorted('DragonStory.canSkipReading')
}

/** Its own `BattleCamera` (as a `LevelCamera`). Load time. */
export function makeCamera(_d: DragonStory, _level: Level.Level): Camera.LevelCamera | null {
  return notPorted('DragonStory.makeCamera')
}

/** The HUD (the boss scene's word and captions); null before `start` or headless. */
export function hud(_d: DragonStory): HudModel.HudModel | null {
  return notPorted('DragonStory.hud')
}

/** The music (`Story.musicSet`): the final dragon has its own. */
export function musicSet(_d: DragonStory): string | null {
  return notPorted('DragonStory.musicSet')
}

export function musicHushed(_d: DragonStory): boolean {
  return notPorted('DragonStory.musicHushed')
}

/** The stage's width now (for the boss scene). */
export function viewWide(_d: DragonStory): number {
  return notPorted('DragonStory.viewWide')
}

/** A spot (fraction of W from the view's left, fraction of H from its middle), world units, into `out`. Frame path. */
export function spot(_d: DragonStory, _fx: number, _fy: number, _out: Vec2): Vec2 {
  return notPorted('DragonStory.spot')
}

/** Her chest now, into `out`. Frame path. */
export function herChest(_d: DragonStory, _out: Vec2): Vec2 {
  return notPorted('DragonStory.herChest')
}

/** Where her magic comes from now: her wand's topper while it's out, else her hand; into `out`. Frame path. */
export function herMagicPoint(_d: DragonStory, _out: Vec2): Vec2 {
  return notPorted('DragonStory.herMagicPoint')
}

/** Her wand's topper (where the zap leaves it), now, into `out`. Frame path. */
export function wandTip(_d: DragonStory, _out: Vec2): Vec2 {
  return notPorted('DragonStory.wandTip')
}

/** She's close enough to zap the dragon. */
export function inReach(_d: DragonStory): boolean {
  return notPorted('DragonStory.inReach')
}

/** She flies where the stick says: always, unless she's carried, falling or reading (the
 *  stick is the reading's then), or the final dragon's scene holds her. */
export function herFree(_d: DragonStory): boolean {
  return notPorted('DragonStory.herFree')
}

// MARK: Story

/** Wires the story into the game and lays everyone out (straight to the boss if `startsAtBoss`). */
export function start(_d: DragonStory, _game: Game.Game): void {
  return notPorted('DragonStory.start')
}

/** Everyone in their fight places, the dragon hovering on the right (the opening, and tests). */
export function layOut(_d: DragonStory): void {
  return notPorted('DragonStory.layOut')
}

/** Before she steps: the stick (or a glide, a fall, the wind, the pin) carries her. Frame path. */
export function beforePlayer(_d: DragonStory, _dt: number): void {
  return notPorted('DragonStory.beforePlayer')
}

/** One step of the plot. `aim` is the reading finger in screen space (null when nothing points);
 *  `input` is for the grown-up's typed "ok" and her buttons. Frame path. */
export function update(
  _d: DragonStory, _dt: number, _now: number, _view: Story.QuestView, _aim: Pointer.PointerAim | null,
  _input: InputState.InputState | null,
): void {
  return notPorted('DragonStory.update')
}

// MARK: The fight

/** The boss scene sends a friend in (`stepFriendAttack` from then on). */
export function startFriendAttack(_d: DragonStory, _isTwinkle: boolean): void {
  return notPorted('DragonStory.startFriendAttack')
}

/** A friend's attack, `t` seconds in: flying in, throwing, flying back. Frame path. */
export function stepFriendAttack(_d: DragonStory, _t: number): void {
  return notPorted('DragonStory.stepFriendAttack')
}

/** She waved her wand: close enough on her turn it zaps the dragon; otherwise it fizzles. */
export function attacked(_d: DragonStory, _facing: number): void {
  return notPorted('DragonStory.attacked')
}

/** A firework somewhere in the sky. */
export function firework(_d: DragonStory): void {
  return notPorted('DragonStory.firework')
}

// MARK: The final dragon

/** Twinkle and Pip cheering, or back to waiting. */
export function friendsCheer(_d: DragonStory, _on: boolean): void {
  return notPorted('DragonStory.friendsCheer')
}

/** The friends getting ready to strike (the count). */
export function friendsReady(_d: DragonStory): void {
  return notPorted('DragonStory.friendsReady')
}

/** The friends striking. */
export function friendsStrike(_d: DragonStory): void {
  return notPorted('DragonStory.friendsStrike')
}

/** The friends knocked back (a miss). */
export function friendsKnockedBack(_d: DragonStory): void {
  return notPorted('DragonStory.friendsKnockedBack')
}

/** Twinkle's hands (where her magic leaves them), world units, into `out`. Frame path. */
export function twinkleHands(_d: DragonStory, _out: Vec2): Vec2 {
  return notPorted('DragonStory.twinkleHands')
}

/** Her wand fizzles where it is (a strike at the wrong moment). */
export function magicFizzle(_d: DragonStory): void {
  return notPorted('DragonStory.magicFizzle')
}

/** Pip faces left (in the ring round the light) or right. */
export function pipFacesLeft(_d: DragonStory, _on: boolean): void {
  return notPorted('DragonStory.pipFacesLeft')
}

/** Sends Twinkle and Pip gliding to `twinkle` and `pip` (feet), where they then wait. */
export function sendFriends(
  _d: DragonStory, _twinkleX: number, _twinkleY: number, _pipX: number, _pipY: number, _time: number,
): void {
  return notPorted('DragonStory.sendFriends')
}

/** Her wand stays out at least this long more. (Swift `showWand(for:)`.) */
export function showWand(_d: DragonStory, _seconds: number): void {
  return notPorted('DragonStory.showWand')
}

/** The screen shakes this hard (the strongest wins), dying away. */
export function shake(_d: DragonStory, _by: number): void {
  return notPorted('DragonStory.shake')
}

/** She glides to her fight place (the spell starting). */
export function bringHerToHerPlace(_d: DragonStory): void {
  return notPorted('DragonStory.bringHerToHerPlace')
}

/** She glides to `to` (feet) and stays there while the story holds her (clears the pin). */
export function glideHer(_d: DragonStory, _toX: number, _toY: number, _time: number, _arc = 0): void {
  return notPorted('DragonStory.glideHer')
}

/** She's gliding somewhere. */
export function herGliding(_d: DragonStory): boolean {
  return notPorted('DragonStory.herGliding')
}

/** Straight to the final dragon (the shortcut, tests): every dragon beaten, every wand hers. */
export function skipToTheBoss(_d: DragonStory): void {
  return notPorted('DragonStory.skipToTheBoss')
}

// MARK: Tests and the autopilot

/** Skips the first fight (`?ending`): its dragon is knocked out at once. */
export function skipToTheKnockOut(_d: DragonStory): void {
  return notPorted('DragonStory.skipToTheKnockOut')
}

/** Puts her feet at `p` at once (still flying). */
export function putHer(_d: DragonStory, _x: number, _y: number): void {
  return notPorted('DragonStory.putHer')
}

/** Where choice `i`'s thing is now (its middle, where she touches it), into `out`. Frame path. */
export function choiceMiddle(_d: DragonStory, _i: number, _out: Vec2): Vec2 {
  return notPorted('DragonStory.choiceMiddle')
}

/** The feet that put her chest at `chest`, into `out`. (Swift `feet(forChest:)`.) Frame path. */
export function feet(_d: DragonStory, _chestX: number, _chestY: number, _out: Vec2): Vec2 {
  return notPorted('DragonStory.feet')
}

// MARK: Talking and the grown-ups

/** Someone is talking (the HUD's "Skip talking" button). */
export function talking(_d: DragonStory): boolean {
  return notPorted('DragonStory.talking')
}

export function skipTalk(_d: DragonStory): void {
  return notPorted('DragonStory.skipTalk')
}

/** The grown-up's ✓: the reading's, or the boss scene's letter (or the finale's assist). */
export function grownUpOk(_d: DragonStory): void {
  return notPorted('DragonStory.grownUpOk')
}

/** The grown-up's ✗ (the boss scene's letter). */
export function grownUpNo(_d: DragonStory): void {
  return notPorted('DragonStory.grownUpNo')
}

export function skipReading(_d: DragonStory): void {
  return notPorted('DragonStory.skipReading')
}

export function confirmReading(_d: DragonStory, _what: ReadingTurn.ReadingConfirm): void {
  return notPorted('DragonStory.confirmReading')
}

// MARK: Helpers

/** A world point on the screen (screen units), into `out`. Frame path. */
export function toScreen(_d: DragonStory, _x: number, _y: number, _out: Vec2): Vec2 {
  return notPorted('DragonStory.toScreen')
}

/** A screen point in the world, into `out`. Frame path. */
export function fromScreen(_d: DragonStory, _x: number, _y: number, _out: Vec2): Vec2 {
  return notPorted('DragonStory.fromScreen')
}

/** Plays a sound effect (silent without a sound player). */
export function play(_d: DragonStory, _name: AudioMix.SoundName, _volume = 1, _rate = 1): void {
  return notPorted('DragonStory.play')
}

// MARK: Drawing

/** The sky's far layers, the dragon when it's far off, Rhonoa far off, the bank of cloud, the gloom,
 *  the dragon in the middle distance; leaves the world view set. Returns true (it replaces the
 *  parallax layers). Frame path. */
export function drawBackdrop(_d: DragonStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): boolean {
  return notPorted('DragonStory.drawBackdrop')
}

/** The dragon, the gems, the things to choose from, Twinkle and Pip (behind Crystal). Frame path. */
export function drawWorld(_d: DragonStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('DragonStory.drawWorld')
}

/** Her wand, the magic, the dragon's daze, the reach ring, the new wand, the near clouds. Frame path. */
export function drawFront(_d: DragonStory, _r: Quads.Quads, _view: Camera.CameraView, _alpha: number): void {
  return notPorted('DragonStory.drawFront')
}

/** The shade over the top while the reading's up, the potion, the reading, the boss scene's magic (screen view). Frame path. */
export function drawScreen(_d: DragonStory, _r: Quads.Quads, _alpha: number): void {
  return notPorted('DragonStory.drawScreen')
}
