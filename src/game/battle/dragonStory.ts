// Port of FairyWings/Game/Battle/DragonStory.swift
import * as SpriteSheet from '../../engine/anim/spriteSheet'
import { approach, f32, f32Add, f32Sub, fract, lerp, sat, smooth, TAU } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Terrain from '../../engine/physics/terrain'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as HudModel from '../../hud/hudModel'
import * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as Assets from '../assets'
import * as ReadingCast from '../climbReading/readingCast'
import * as CastleArt from '../clouds/castleArt'
import type * as CastleTalk from '../clouds/castleTalk'
import * as CastleVisit from '../clouds/castleVisit'
import * as CloudsArt from '../clouds/cloudsArt'
import * as FreeFlight from '../clouds/freeFlight'
import * as Glide from '../clouds/glide'
import * as SkyAtlas from '../clouds/skyAtlas'
import * as TalkRunner from '../clouds/talkRunner'
import * as TwinkleFairy from '../clouds/twinkleFairy'
import type * as AudioMix from '../config/audioMix'
import * as Controls from '../config/controls'
import * as PhonicsSettings from '../config/phonicsSettings'
import * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as StarOrbs from '../fx/starOrbs'
import * as Game from '../game'
import * as PhraseChoice from '../pool/phraseChoice'
import * as PhrasePool from '../pool/phrasePool'
import * as PhraseSettings from '../pool/phraseSettings'
import * as SkySightArt from '../pool/skySightArt'
import * as SkySights from '../pool/skySights'
import type * as SkySight from '../pool/skySight'
import * as Wings from '../prizes/wings'
import * as Story from '../quest/story'
import * as ReadingTurn from '../reading/readingTurn'
import * as SentenceSign from '../reading/sentenceSign'
import type * as Level from '../world/level'
import * as BattleArt from './battleArt'
import * as BattleCamera from './battleCamera'
import * as BattleFriends from './battleFriends'
import * as BattleMagic from './battleMagic'
import * as BattlePip from './battlePip'
import * as BattleTalk from './battleTalk'
import * as BossFinale from './bossFinale'
import * as BossScene from './bossScene'
import * as FairylandSky from './fairylandSky'
import * as FightDragon from './fightDragon'
import * as GemSky from './gemSky'
import * as Potion from './potion'
import * as Rhonoa from './rhonoa'
import * as SkyFall from './skyFall'
import * as WandTier from './wandTier'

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

  // Private state.
  readonly things: SkyAtlas.SkyAtlas | null
  readonly battle: BattleArt.BattleThings | null
  readonly sightArt: SkySightArt.SkySightArt | null
  readonly fReady: number | null
  readonly fDash1: number | null
  readonly fDash2: number | null
  readonly fCheer: number | null
  readonly fDodge: number | null
  readonly fCast: readonly number[]
  readonly fHurt: number | null
  readonly fTumble: readonly number[]
  readonly crystal: SpriteSheet.SpriteSheet | null
  readonly wings: Wings.Wings
  readonly cFly: readonly number[]
  readonly cZap: readonly number[]
  readonly cTumble: readonly number[]
  readonly cHurt: number | null
  readonly cCheer: number | null
  readonly cReceive: number | null
  readonly cBack: number | null
  readonly cSpine: number | null
  readonly cGrip: number | null
  readonly cAim: number | null
  /** Crystal's spell frames (optional; her zap frames until they're painted). */
  readonly cCast: readonly number[]
  readonly cRelease: number | null
  readonly bossThings: BattleArt.BossThings | null
  readonly finaleThings: BattleArt.FinaleThings | null
  readonly bossDragonSheet: SpriteSheet.SpriteSheet | null
  readonly rhonoaSheet: SpriteSheet.SpriteSheet | null
  /** Level 4's shortcut: straight to the final dragon, from the grown-ups panel. */
  readonly startsAtBoss: boolean
  /** The final dragon's scene, made when first asked for (`boss`). */
  bossScene: BossScene.BossScene | null
  game: Game.Game | null
  input: InputState.InputState | null
  twinkleFall: SkyFall.SkyFall | null
  pipFall: SkyFall.SkyFall | null
  /** The friend in this turn, and whether a friend dodges this breath. */
  friend: Target
  friendDodging: boolean
  friendThrew: boolean
  /** The view's shape and where the camera is. */
  aspect: number
  camX: number
  panSpeed: number
  panTo: number | null
  panSpeedTarget: number
  /** Her flight. */
  readonly herFlight: FreeFlight.FreeFlight
  herGlide: Glide.Glide | null
  blownLeft: number
  /** Her wand shows (after a press) for this long more, seconds. */
  wandShow: number
  clock: number
  /** The screen shaking now, world units. */
  shakeBy: number
  shade: number
  /** Dragon passes made so far in this approach. */
  pass: number
  passTime: number
  pool: PhraseSettings.PhraseSettings
  choiceTime: number
  /** The new wand on its puff: seconds since it set off (−1: none). */
  giftTime: number
  lastSpeaker: CastleTalk.Speaker | null
  readonly rng: Rng.Rng
  /** Seconds since she last pressed the wand (her zap frames play through), and the hand button. */
  zapTime: number
  grabTime: number
  /** Twinkle's well done has started (after each dragon). */
  praised: boolean
  /** The knock-out's reeling frame last time (a new one bursts). */
  reelStep: number
  /** Sparkle colours (kept, so a frame's sparkles don't allocate). */
  readonly sparkleColors: Color.Color[]
  readonly reelColors: Color.Color[]
  /** The `Story` record made by `story` (made once). */
  storyRecord: Story.Story | null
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


/** The fight's own phases (the dragon is there to fight). (Swift `Phase.fighting`.) */
export function fighting(p: Phase): boolean {
  switch (p) {
    case 'standoff': case 'windup': case 'breath': case 'cooldown': case 'friendTurn': case 'herTurn': return true
    default: return false
  }
}

/** Frames `<prefix>-1` … `<prefix>-n` that are there (Swift's `compactMap`). Load time. */
function run(sheet: SpriteSheet.SpriteSheet | null, prefix: string, n: number): number[] {
  const out: number[] = []
  if (sheet === null) return out
  for (let i = 1; i <= n; i++) {
    const f = SpriteSheet.frame(sheet, `${prefix}-${i}`)
    if (f !== null) out.push(f)
  }
  return out
}

function frameOf(sheet: SpriteSheet.SpriteSheet | null, name: string): number | null {
  return sheet === null ? null : SpriteSheet.frame(sheet, name)
}

function socketOf(sheet: SpriteSheet.SpriteSheet | null, name: string): number | null {
  return sheet === null ? null : SpriteSheet.socketID(sheet, name)
}

/** Swift `init(setup:startsAtBoss:)`. Load time. */
export function create(setup: Story.StorySetup, startsAtBoss = false): DragonStory {
  const assets = setup.assets
  const things = SkyAtlas.create(Assets.atlas(assets, CloudsArt.things))
  const battle = BattleArt.createBattleThings(SkyAtlas.create(Assets.atlas(assets, BattleArt.things)))
  const picks = PhrasePool.pick(Tuning.cycles, PhraseSettings.create(), 'fillGaps', PhrasePool.moreGaps)
  const fight = Assets.sheet(assets, BattleArt.twinkleFight)
  const fDodge = frameOf(fight, 'dodge')
  const c = Assets.sheet(assets, BattleArt.crystalFight)
  const effects = setup.effects
  const orbs = StarOrbs.create()
  const turn = ReadingTurn.create(ReadingCast.create(setup.player, setup.star, effects, setup.sound), orbs)
  turn.levelMode = 'fillGaps'
  ReadingTurn.setSideView(turn, false)
  turn.dissolves = false
  return {
    player: setup.player, elf: setup.elf, star: setup.star, effects, sound: setup.sound, terrain: setup.terrain,
    camera: BattleCamera.create(Tuning.viewHeight),
    sky: FairylandSky.create(assets, things),
    dragon: FightDragon.create(Assets.sheet(assets, BattleArt.dragonFight), Assets.sheet(assets, BattleArt.fire)),
    twinkle: TwinkleFairy.create(Assets.sheet(assets, CastleArt.twinkle), Assets.sheet(assets, CastleArt.twinkleWings), fight),
    pip: BattlePip.create(setup.elf, Assets.sheet(assets, CloudsArt.emerald), Assets.sheet(assets, CastleArt.pipHover),
      Assets.sheet(assets, BattleArt.pipFight)),
    magic: BattleMagic.create(effects, battle, Assets.sheet(assets, BattleArt.magic), Assets.sheet(assets, BattleArt.magicStar)),
    gems: GemSky.create(effects, battle),
    potion: Potion.create(battle),
    talk: TalkRunner.create(setup.voice),
    turn, starOrbs: orbs, events: null,
    phase: 'fadeIn', phaseTime: 0, cycle: 0, hits: 0, wandTier: 0, round: 0, target: 'crystal', herOut: false,
    twinkleOut: false, pipOut: false, herFall: null, zapped: false, whiteout: 1, lastNow: 0, friendAttacking: false,
    clue: picks[0], picks, choices: [], wrongChoices: 0, herPin: { x: 0, y: 0 }, hasHerPin: false,
    things, battle, sightArt: SkySightArt.load(assets),
    fReady: frameOf(fight, 'ready'), fDash1: frameOf(fight, 'dash-1'), fDash2: frameOf(fight, 'dash-2'),
    fCheer: frameOf(fight, 'cheer'), fDodge, fCast: run(fight, 'cast', 4), fHurt: frameOf(fight, 'hurt') ?? fDodge,
    fTumble: run(fight, 'tumble', 2),
    crystal: c, wings: setup.wings, cFly: run(c, 'fly', 2), cZap: run(c, 'zap', 3), cTumble: run(c, 'tumble', 2),
    cHurt: frameOf(c, 'hurt'), cCheer: frameOf(c, 'cheer'), cReceive: frameOf(c, 'receive'),
    cBack: socketOf(c, 'back'), cSpine: socketOf(c, 'spine'), cGrip: socketOf(c, 'grip'), cAim: socketOf(c, 'aim'),
    cCast: run(c, 'cast', 2), cRelease: frameOf(c, 'release'),
    bossThings: BattleArt.createBossThings(SkyAtlas.create(Assets.atlas(assets, BattleArt.bossThings))),
    bossDragonSheet: Assets.sheet(assets, BattleArt.bossDragon),
    rhonoaSheet: Assets.sheet(assets, BattleArt.rhonoa),
    finaleThings: BattleArt.createFinaleThings(SkyAtlas.create(Assets.atlas(assets, BattleArt.finaleThings))),
    startsAtBoss, bossScene: null, game: null, input: null, twinkleFall: null, pipFall: null, friend: 'twinkle',
    friendDodging: false, friendThrew: false, aspect: 4.0 / 3.0, camX: 0, panSpeed: 0, panTo: null, panSpeedTarget: 0,
    herFlight: FreeFlight.create(Tuning.speed, Tuning.accel), herGlide: null, blownLeft: 0, wandShow: 0, clock: 0,
    shakeBy: 0, shade: 0, pass: 0, passTime: 0, pool: PhraseSettings.create(), choiceTime: 0, giftTime: -1,
    lastSpeaker: null, rng: Rng.create(4404), zapTime: 10, grabTime: 10, praised: false, reelStep: -1,
    sparkleColors: [Color.WHITE, Color.WHITE], reelColors: [Color.WHITE, Color.rgb(255, 250, 200), Color.WHITE],
    storyRecord: null,
  }
}

/** Filled by `story`: the record it returns, looked up again by `fromStory`. */
const stories = new WeakMap<Story.Story, DragonStory>()

/** This story as the game's `Story` (Swift's protocol conformance): every hook it implements
 *  (`start`, `update`, `makeCamera`, `starSwirl`, `beforePlayer`, the four draw slots, the phase
 *  views, the talking and grown-up hooks, `readingMode`, `musicSet`, `musicHushed`, `whiteout`,
 *  `attacked`), the rest from `Story.withDefaults`. Load time: it makes closures. */
export function story(d: DragonStory): Story.Story {
  if (d.storyRecord !== null) return d.storyRecord
  const made = Story.withDefaults({
    start: (game) => start(d, game),
    update: (dt, now, view, aim, input) => update(d, dt, now, view, aim, input),
    makeCamera: (level) => makeCamera(d, level),
    starSwirl: () => starSwirl(d),
    beforePlayer: (dt) => beforePlayer(d, dt),
    drawBackdrop: (r, view, alpha) => drawBackdrop(d, r, view, alpha),
    drawWorld: (r, view, alpha) => drawWorld(d, r, view, alpha),
    drawFront: (r, view, alpha) => drawFront(d, r, view, alpha),
    drawScreen: (r, alpha) => drawScreen(d, r, alpha),
    phaseNames: () => phaseNames,
    phaseIndex: () => phaseIndex(d),
    phaseTime: () => d.phaseTime,
    talking: () => talking(d),
    skipTalk: () => skipTalk(d),
    grownUpOk: () => grownUpOk(d),
    grownUpNo: () => grownUpNo(d),
    canSkipReading: () => canSkipReading(d),
    skipReading: () => skipReading(d),
    confirmReading: (what) => confirmReading(d, what),
    readingMode: () => readingMode(d),
    musicSet: () => musicSet(d),
    musicHushed: () => musicHushed(d),
    whiteout: () => d.whiteout,
    attacked: (facing) => attacked(d, facing),
  })
  d.storyRecord = made
  stories.set(made, d)
  return made
}

/** The fights behind a `Story` made by `story`, or null (Swift `story as? DragonStory`; the autopilot
 *  and the grown-ups' skip use it). */
export function fromStory(made: Story.Story): DragonStory | null {
  return stories.get(made) ?? null
}

/** The final dragon's scene (made when it's first asked for: Swift `lazy var boss`). */
export function boss(d: DragonStory): BossScene.BossScene {
  if (d.bossScene === null) d.bossScene = BossScene.create(d, d.bossThings, d.bossDragonSheet, d.rhonoaSheet, d.finaleThings)
  return d.bossScene
}

// MARK: Read-only views

/** Like the clouds: the missing letters first. */
export function readingMode(_d: DragonStory): PhonicsSettings.ReadingMode {
  return 'fillGaps'
}

/** The way the challenges go now (the grown-up's pick, else the level's own). */
function mode(d: DragonStory): PhonicsSettings.ReadingMode {
  const h = hud(d)
  return h === null ? readingMode(d) : PhonicsSettings.modeLevelDefault(h.phonics, readingMode(d))
}

/** `starOrbs`. */
export function starSwirl(d: DragonStory): StarOrbs.StarOrbs | null {
  return d.starOrbs
}

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

/** The phase's index in `phaseNames`. */
export function phaseIndex(d: DragonStory): number {
  return allPhases.indexOf(d.phase)
}

export function canSkipReading(d: DragonStory): boolean {
  return (d.phase === 'read' || d.phase === 'fill') && ReadingTurn.canSkipReading(d.turn)
}

/** Its own `BattleCamera` (as a `LevelCamera`). Load time. */
export function makeCamera(d: DragonStory, _level: Level.Level): Camera.LevelCamera | null {
  return BattleCamera.levelCamera(d.camera)
}

/** The HUD (the boss scene's word and captions); null before `start` or headless. */
export function hud(d: DragonStory): HudModel.HudModel | null {
  return d.game === null ? null : d.game.hud
}

/** How many minor dragons come before the boss (the grown-up's pick, else `Tuning.cycles`). */
export function minorDragonCount(d: DragonStory): number {
  const h = hud(d)
  return h === null ? Tuning.cycles : h.battle.minorDragons
}

/** The music (`Story.musicSet`): the final dragon has its own. */
export function musicSet(d: DragonStory): string | null {
  return d.phase === 'boss' || d.phase === 'end' ? BossScene.musicSet(boss(d)) : null
}

export function musicHushed(d: DragonStory): boolean {
  return d.phase === 'boss' && BossScene.musicHushed(boss(d))
}

/** The stage's width now (for the boss scene). */
export function viewWide(d: DragonStory): number {
  return Tuning.viewHeight * d.aspect
}

/** A spot (fraction of W from the view's left, fraction of H from its middle), world units, into `out`. Frame path. */
export function spot(d: DragonStory, fx: number, fy: number, out: Vec2): Vec2 {
  const width = viewWide(d)
  out.x = d.camX - width / 2 + fx * width
  out.y = fy * Tuning.viewHeight
  return out
}

/** Her chest now, into `out`. Frame path. */
export function herChest(d: DragonStory, out: Vec2): Vec2 {
  out.x = d.player.x
  out.y = d.player.y - Tuning.chest
  return out
}

/** Her wand's grip (`wandGripX`, `wandGripY`) and its angle (`wandAngle`, radians, clockwise on the
 *  screen from pointing right) for her feet at (fx, fy): from her fight frame's sockets, else a hand
 *  held out in front. (Swift's private `herWand(at:frame:)`.) */
let wandGripX = 0
let wandGripY = 0
let wandAngle = 0
const gripAt: Vec2 = { x: 0, y: 0 }
const aimAt: Vec2 = { x: 0, y: 0 }

function herWand(d: DragonStory, fx: number, fy: number): void {
  const f = crystalFrame(d)
  const sheet = d.crystal
  const player = d.player
  if (sheet !== null && f !== null && d.cGrip !== null && d.cAim !== null && SpriteSheet.socket(sheet, d.cGrip, f, gripAt) &&
    SpriteSheet.socket(sheet, d.cAim, f, aimAt)) {
    const k = BattleArt.crystalScale * player.facing
    wandGripX = fx + gripAt.x * k
    wandGripY = fy + gripAt.y * BattleArt.crystalScale
    const aimed = d.phase === 'boss' ? BossScene.wandAngle(boss(d), wandGripX, wandGripY) : null
    wandAngle = aimed ?? Math.atan2(aimAt.y - gripAt.y, (aimAt.x - gripAt.x) * player.facing)
    return
  }
  const swing = d.zapTime < f32(0.45) ? -0.5 + Math.min(1, d.zapTime * 6) * 0.5 : -0.3
  wandGripX = fx + Tuning.grip.x * player.facing
  wandGripY = fy - Tuning.chest + Tuning.grip.y
  wandAngle = swing * player.facing
}

/** Where her magic comes from now: her wand's topper while it's out, else her hand; into `out`. Frame path. */
export function herMagicPoint(d: DragonStory, out: Vec2): Vec2 {
  if (d.wandShow > 0) return wandTip(d, out)
  herWand(d, d.player.x, d.player.y)
  out.x = wandGripX
  out.y = wandGripY
  return out
}

/** Her wand's topper (where the zap leaves it), now, into `out`. Frame path. */
export function wandTip(d: DragonStory, out: Vec2): Vec2 {
  herWand(d, d.player.x, d.player.y)
  const painted = d.battle !== null && d.battle.wands[d.wandTier] !== null
  const length = BattleMagic.wandLength(painted, Tuning.wandSize)
  out.x = wandGripX + Math.cos(wandAngle) * (0.78 * length)
  out.y = wandGripY + Math.sin(wandAngle) * (0.78 * length)
  return out
}

const handsAt: Vec2 = { x: 0, y: 0 }

/** Where her hands hold a dandypuff's stalk (her arms up), from her feet, into `handsAt`. */
function herHands(d: DragonStory): Vec2 {
  if (d.crystal !== null && d.cReceive !== null && d.cGrip !== null && SpriteSheet.socket(d.crystal, d.cGrip, d.cReceive, handsAt)) {
    handsAt.x *= BattleArt.crystalScale
    handsAt.y *= BattleArt.crystalScale
    return handsAt
  }
  handsAt.x = SkyFall.Tuning.hands.x
  handsAt.y = SkyFall.Tuning.hands.y
  return handsAt
}

/** The fight frame she shows now (null without them). */
function crystalFrame(d: DragonStory): number | null {
  if (d.crystal === null || d.cFly.length !== 2) return null
  const f = d.herFall
  if (f !== null) {
    if (f.stage !== 'dropping') return d.cReceive
    if (f.time < f32(0.25) || d.cTumble.length === 0) return d.cHurt
    return d.cTumble[Math.trunc(f32(f.time * 6)) % d.cTumble.length]
  }
  if (d.blownLeft > 0) return d.cHurt
  if ((d.phase === 'boss' || d.phase === 'end') && BossScene.pose(boss(d)) !== 'free') return bossFrame(d)
  if (d.grabTime < f32(Tuning.grabFor)) return d.cReceive
  if (d.cZap.length === 3 && d.zapTime < f32(0.55)) {
    return d.zapTime < f32(0.1) ? d.cZap[0] : d.zapTime < f32(0.38) ? d.cZap[1] : d.cZap[2]
  }
  if (d.phase === 'wand' && d.giftTime >= f32(f32(Tuning.wandInFor) - f32(0.5)) &&
    d.giftTime < f32(f32(Tuning.wandInFor) + f32(0.9))) return d.cReceive
  if (d.phase === 'wand' && d.giftTime >= f32(f32(Tuning.wandInFor) + f32(0.9))) return d.cCheer
  if (d.phase === 'defeat' || d.phase === 'victory') return d.cCheer
  return d.cFly[Math.trunc(f32(d.clock * 4)) % 2]
}

/** Her frame in the final dragon's scene, while its pose isn't `free`. */
function bossFrame(d: DragonStory): number | null {
  switch (BossScene.pose(boss(d))) {
    case 'cast':
      if (d.cCast.length === 0) return d.cZap.length === 3 ? d.cZap[1] : d.cFly[0]
      return d.cCast[Math.trunc(f32(d.clock * 5)) % d.cCast.length]
    case 'release':
      return d.cRelease ?? (d.cZap.length === 3 ? d.cZap[2] : d.cFly[0])
    case 'cheer':
      return d.cCheer
    case 'free':
      return null
  }
}

const chestA: Vec2 = { x: 0, y: 0 }
const chestB: Vec2 = { x: 0, y: 0 }

/** She's close enough to zap the dragon. */
export function inReach(d: DragonStory): boolean {
  herChest(d, chestA)
  FightDragon.chest(d.dragon, chestB)
  const dx = chestA.x - chestB.x
  const dy = chestA.y - chestB.y
  return Math.sqrt(dx * dx + dy * dy) < Tuning.zapReach * FightDragon.Tuning.width * d.dragon.size
}

/** She flies where the stick says: always, unless she's carried, falling or reading (the
 *  stick is the reading's then), or the final dragon's scene holds her. */
export function herFree(d: DragonStory): boolean {
  if (d.herFall !== null || d.herGlide !== null || d.blownLeft > 0) return false
  if (d.phase === 'boss' && BossScene.holdsHer(boss(d))) return false
  return d.phase !== 'read' && d.phase !== 'fill' && d.phase !== 'end'
}

/** Gems can be caught now (from the moment they start floating by until the potion's full). */
function catching(d: DragonStory): boolean {
  return (d.phase === 'shower' || d.phase === 'gems') && !Potion.full(d.potion)
}

// MARK: Story

/** Wires the story into the game and lays everyone out (straight to the boss if `startsAtBoss`). */
export function start(d: DragonStory, game: Game.Game): void {
  d.game = game
  d.events = Game.storyEvents(game)
  d.aspect = game.aspect
  const h = game.hud
  ReadingTurn.setSettings(d.turn, h === null ? null : h.phonics)
  if (h !== null) {
    d.pool = h.pool
    d.picks = PhrasePool.pick(Tuning.cycles, d.pool, mode(d), PhrasePool.moreGaps)
    d.clue = d.picks[0]
  }
  d.terrain.platforms = []
  d.terrain.groundY = 1_000_000
  if (h !== null) {
    h.orbs = 0
    HudModel.setStarGoal(h, 0)
  }
  layOut(d)
  enter(d, 'fadeIn')
  d.whiteout = 1
  if (d.startsAtBoss) skipToTheBoss(d)
}

const at: Vec2 = { x: 0, y: 0 }

/** Everyone in their fight places, the dragon hovering on the right (the opening, and tests). */
export function layOut(d: DragonStory): void {
  BattleCamera.reset(d.camera, d.camX, 0)
  spot(d, Tuning.herSpot.x, Tuning.herSpot.y, at)
  Player.reset(d.player, at.x, at.y, 1)
  d.player.ignoresControls = true
  Player.carry(d.player, at.x, at.y)
  d.player.facing = 1
  Sidekick.reset(d.star, d.player)
  spot(d, Tuning.twinkleSpot.x, Tuning.twinkleSpot.y, at)
  TwinkleFairy.put(d.twinkle, at.x, at.y, 1)
  TwinkleFairy.hover(d.twinkle, at.x, at.y)
  d.twinkle.fightFrame = d.fReady
  spot(d, Tuning.pipSpot.x, Tuning.pipSpot.y, at)
  BattlePip.put(d.pip, at.x, at.y)
  spot(d, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
  FightDragon.put(d.dragon, at.x, at.y, Tuning.dragonSize)
  d.dragon.hue = Tuning.hues[d.cycle % Tuning.hues.length]
}

function enter(d: DragonStory, p: Phase): void {
  d.phase = p
  d.phaseTime = 0
  console.log(`[dragons] ${p} (dragon ${d.cycle + 1}, zaps ${d.hits}, wand ${d.wandTier + 1})`)
}

/** Swift `Int(t × k) != Int((t − dt) × k)`: the step a 32-bit clock crosses a multiple of 1/k. */
function ticked(t: number, dt: number, k: number): boolean {
  return Math.trunc(f32(t * f32(k))) !== Math.trunc(f32(f32Sub(t, dt) * f32(k)))
}

// MARK: Step hooks

const feetAt: Vec2 = { x: 0, y: 0 }
const homeAt: Vec2 = { x: 0, y: 0 }

/** Before she steps: the stick (or a glide, a fall, the wind, the pin) carries her. Frame path. */
export function beforePlayer(d: DragonStory, dt: number): void {
  let px = d.player.x
  let py = d.player.y
  if (d.herGlide !== null) {
    const g = d.herGlide
    Glide.step(g, dt, feetAt)
    px = feetAt.x
    py = feetAt.y
    if (Glide.done(g)) d.herGlide = null
  } else if (d.herFall !== null) {
    const f = d.herFall
    herHome(d, homeAt)
    SkyFall.step(f, dt, homeAt.x, homeAt.y)
    px = f.feet.x
    py = f.feet.y
    if (SkyFall.done(f)) {
      d.herFall = null
      Player.perform(d.player, 'fly')
    }
  } else if (d.blownLeft > 0) {
    d.blownLeft = f32Sub(d.blownLeft, dt)
    px -= Tuning.wind * sat(d.blownLeft / Tuning.windFor) * dt
    if (Math.trunc(f32(d.blownLeft * 30)) !== Math.trunc(f32(f32Add(d.blownLeft, dt) * 30))) {
      ParticlePool.spray(d.effects.particles, px + 200, py - 200, Effects.Recipe.dustPuff, 1.5)
    }
    if (d.blownLeft <= 0) {
      const hands = herHands(d)
      d.herFall = SkyFall.create(px, py, hands.x, hands.y)
    }
  } else if (herFree(d)) {
    steer(d, px, py, dt, feetAt)
    px = feetAt.x
    py = feetAt.y
  } else if (d.hasHerPin) {
    px = d.herPin.x
    py = d.herPin.y
  }
  Player.carry(d.player, px, py)
  if (d.blownLeft <= 0) d.player.facing = 1
}

/** Her place to come back to (after a fall), into `out`. */
function herHome(d: DragonStory, out: Vec2): Vec2 {
  switch (d.phase) {
    case 'read': case 'fill': case 'potion': return spot(d, Tuning.readSpot.x, Tuning.readSpot.y, out)
    default: return spot(d, Tuning.herSpot.x, Tuning.herSpot.y, out)
  }
}

/** The stick moves her about the sky, within the view (and short of the dragon). She flies on
 *  with the scene as it pans, so she keeps her place on the screen when she's left alone. */
function steer(d: DragonStory, fromX: number, fromY: number, dt: number, out: Vec2): Vec2 {
  const width = viewWide(d)
  let right = d.camX + width / 2 - Tuning.marginRight
  const dr = d.dragon
  if (FightDragon.visible(dr) && dr.act !== 'fly' && dr.act !== 'defeat') {
    right = Math.min(right, dr.x - Tuning.keepOff * FightDragon.Tuning.width * dr.size)
  }
  const h = Tuning.viewHeight
  return FreeFlight.step(d.herFlight, fromX + d.panSpeed * dt, fromY, d.input, dt, d.camX - width / 2 + Tuning.marginLeft, right,
    -h / 2 + 330, h / 2 - 40, out)
}

const gemView: Camera.CameraView = { x: 0, y: 0, width: 0, height: 0 }
const turnView: Story.QuestView = Story.createQuestView(0, 0, 0)
const tipAt: Vec2 = { x: 0, y: 0 }
const mouthAt: Vec2 = { x: 0, y: 0 }

/** One step of the plot. `aim` is the reading finger in screen space (null when nothing points);
 *  `input` is for the grown-up's typed "ok" and her buttons. Frame path. */
export function update(
  d: DragonStory, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  d.input = input
  d.lastNow = now
  d.clock = f32Add(d.clock, dt)
  d.phaseTime = f32Add(d.phaseTime, dt)
  d.aspect = view.width / view.height
  TalkRunner.update(d.talk, dt, now)
  d.wandShow = Math.max(0, f32Sub(d.wandShow, dt))
  d.zapTime = f32Add(d.zapTime, dt)
  d.player.hidden = d.crystal !== null
  stepButtons(d, input, now)
  d.grabTime = f32Add(d.grabTime, dt)
  stepPhase(d, dt, aim)
  stepPan(d, dt)
  stepFriends(d, dt)
  const strokes = d.dragon.strokes
  FightDragon.update(d.dragon, dt)
  if (d.dragon.strokes !== strokes && FightDragon.visible(d.dragon) && d.dragon.act !== 'defeat') {
    play(d, 'flap', 0.15 + 0.35 * d.dragon.size, 0.8)
  }
  BattleMagic.update(d.magic, dt)
  if (d.magic.arrivals.length > 0 && (fighting(d.phase) || d.phase === 'boss')) {
    for (let i = 0; i < d.magic.arrivals.length; i++) friendHit(d)
  }
  GemSky.update(d.gems, dt, BattleCamera.frame(d.camera, 1, d.aspect, gemView))
  Potion.update(d.potion, dt)
  FairylandSky.update(d.sky, dt)
  if (d.herFall !== null && d.herFall.stage === 'dropping' && ticked(d.clock, dt, 8)) {
    Effects.trail(d.effects, d.player.x, d.player.y - 160)
  }
  stepReading(d, dt, now, aim, input)
  stepTalkers(d)
  d.shakeBy = Math.max(0, d.shakeBy - 60 * dt)
  d.camera.target.x = d.camX + Rng.spread(d.rng, d.shakeBy)
  d.camera.target.y = Rng.spread(d.rng, d.shakeBy)
}

/** Her buttons: the wand (the zap or the fizzle comes when the swing fires), the strike on three,
 *  the hand button. */
function stepButtons(d: DragonStory, input: InputState.InputState | null, now: number): void {
  if (input === null) return
  const held = d.phase === 'boss' && BossScene.holdsHer(boss(d))
  if (d.herFall === null && d.blownLeft <= 0 && !held &&
    InputState.take(input, Controls.Action.attack, now, Controls.Buffer.action)) {
    Player.perform(d.player, 'attack')
    d.wandShow = f32(0.75)
    d.zapTime = 0
  }
  // The final dragon's strike on three: the wand button (or a tap anywhere, `BossScene`).
  if (d.phase === 'boss' && BossScene.wantsStrike(boss(d)) &&
    InputState.take(input, Controls.Action.attack, now, Controls.Buffer.action)) {
    BossScene.strike(boss(d))
  }
  // The hand button: she reaches out and catches a gem in reach.
  if (InputState.take(input, Controls.Action.capture, now, Controls.Buffer.action) && d.herFall === null && d.blownLeft <= 0) {
    grab(d)
  }
}

function stepPhase(d: DragonStory, dt: number, aim: Pointer.PointerAim | null): void {
  const t = d.phaseTime
  switch (d.phase) {
    case 'fadeIn':
      d.whiteout = 1 - sat(t / Tuning.fadeIn)
      if (t >= f32(Tuning.fadeIn)) beginFight(d)
      return
    case 'standoff':
      if (t >= f32(Tuning.standoffFor)) windUp(d)
      return
    case 'windup': {
      const full = d.target === 'crystal' ? Tuning.windupForHer : Tuning.windupFor
      const aimFor = f32(f32(full) * f32(Tuning.aimFollows))
      if (t < aimFor) {
        targetChest(d, at)
        FightDragon.aimAt(d.dragon, at.x, at.y)
      }
      if (d.target !== 'crystal' && d.friendDodging && t > aimFor) dodgeFriend(d)
      if (t >= f32(full)) breathe(d)
      return
    }
    case 'breath':
      burn(d)
      if (t >= f32(Tuning.breathFor)) enter(d, 'cooldown')
      return
    case 'cooldown':
      if (t >= f32(Tuning.cooldownFor)) friendsTurn(d)
      return
    case 'friendTurn':
      stepFriendAttack(d, t)
      if (d.phaseTime >= f32(Tuning.friendTurnFor)) herTurn(d)
      return
    case 'herTurn':
      if (!d.zapped) yourTurn(d, dt)
      if (d.zapped) {
        if (d.phaseTime >= f32(Tuning.afterZap)) nextRound(d)
      } else if (d.phaseTime >= f32(Tuning.herTurnFor)) {
        nextRound(d)
      }
      return
    case 'defeat':
      stepDefeat(d, dt)
      return
    case 'victory':
      if (ticked(t, dt, 1.5)) firework(d)
      if (!d.praised && t >= f32(Tuning.praiseAfter)) {
        d.praised = true
        TalkRunner.start(d.talk, BattleTalk.praise, d.lastNow)
      }
      if (d.praised && TalkRunner.done(d.talk)) gemShower(d)
      return
    case 'shower':
      gemsCaught(d)
      if (!TalkRunner.done(d.talk)) return
      if (Potion.full(d.potion)) potionFull(d)
      else if (t >= f32(Tuning.showerFor)) flyOnForGems(d)
      return
    case 'gems':
      gemsCaught(d)
      if (Potion.full(d.potion)) potionFull(d)
      return
    case 'potion':
      if (Potion.ready(d.potion)) startReading(d)
      return
    case 'read':
      if (t > f32(1.2) && d.potion.stage === 'popped') Potion.leave(d.potion)
      if (ReadingTurn.gapSentenceUp(d.turn)) enter(d, 'fill')
      else if (ReadingTurn.finished(d.turn)) floatThingsIn(d)
      return
    case 'fill':
      if (ReadingTurn.finished(d.turn)) floatThingsIn(d)
      else if (d.turn.mode === 'wholeSentence') enter(d, 'read')
      return
    case 'choose':
      stepChoice(d, dt)
      return
    case 'wand':
      stepGift(d, dt)
      return
    case 'onward':
      if (d.panTo === null) sendNextDragon(d)
      return
    case 'approach':
      stepApproach(d, dt)
      return
    case 'boss': {
      const b = boss(d)
      BossScene.update(b, dt, aim)
      d.whiteout = BossScene.whiteout(b)
      if (!BossScene.finished(b)) return
      enter(d, 'end')
      d.events?.storyEnded()
      return
    }
    case 'end':
      return
  }
}

/** The reading, pinned to the screen; her wand points from her on the screen. */
function stepReading(d: DragonStory, dt: number, now: number, aim: Pointer.PointerAim | null, input: InputState.InputState | null): void {
  const reading = d.phase === 'read' || d.phase === 'fill'
  wandTip(d, tipAt)
  toScreen(d, tipAt.x, tipAt.y, d.turn.screenTip)
  d.turn.hasScreenTip = true
  ReadingTurn.setHorizonY(d.turn, Potion.mouth(d.potion, mouthAt).y)
  ReadingTurn.update(d.turn, dt, now, Story.setQuestView(turnView, 0, 0, 1080 * d.aspect), reading ? aim : null,
    reading ? input : null)
  d.player.still = reading || (d.phase === 'boss' && BossScene.holdsHer(boss(d)))
  d.shade = approach(d.shade, reading || ReadingTurn.signVisible(d.turn) ? 1 : 0, 1.6 * dt)
  StarOrbs.update(d.starOrbs, dt, d.star.x, d.star.y)
}

/** Who's talking: Pip's mouth, Twinkle's, the star perks up for Crystal (all of them: cheering). */
function stepTalkers(d: DragonStory): void {
  const speaker = TalkRunner.speaker(d.talk)
  d.twinkle.talking = speaker === 'twinkle' || speaker === 'everyone'
  Npc.talk(d.elf, speaker === 'pip' || speaker === 'everyone')
  if (speaker !== d.lastSpeaker && (speaker === 'crystal' || speaker === 'everyone')) Sidekick.react(d.star, StarFace.StarFace.cheer, 1.2)
  d.lastSpeaker = speaker
}

// MARK: The fight

/** A dragon is here: it roars, and the fight begins. */
function beginFight(d: DragonStory): void {
  d.hits = 0
  d.round = 0
  d.herOut = false
  d.twinkleOut = false
  d.pipOut = false
  d.dragon.hue = Tuning.hues[d.cycle % Tuning.hues.length]
  play(d, 'roar', 0.8)
  Sidekick.react(d.star, StarFace.StarFace.ouch, 1.2, StarFace.StarFace.curious, 1.5)
  enter(d, 'standoff')
}

/** The chest of whoever the dragon's breathing at, into `out`. */
function targetChest(d: DragonStory, out: Vec2): Vec2 {
  switch (d.target) {
    case 'crystal': return herChest(d, out)
    case 'twinkle':
      out.x = d.twinkle.x
      out.y = d.twinkle.y - 180
      return out
    case 'pip': return BattlePip.chest(d.pip, out)
  }
}

/** It breathes in: every other round at her, the others at Twinkle and Pip by turns (who
 *  seldom get away). */
function windUp(d: DragonStory): void {
  if (d.round % 2 === 1) {
    d.target = Math.trunc(d.round / 2) % 2 === 0 ? 'twinkle' : 'pip'
    if (d.target === 'twinkle' && d.twinkleFall !== null) d.target = 'pip'
    if (d.target === 'pip' && d.pipFall !== null) d.target = d.twinkleFall === null ? 'twinkle' : 'crystal'
  } else {
    d.target = 'crystal'
  }
  if (d.target === 'crystal' && d.herFall !== null) d.target = d.twinkleFall === null ? 'twinkle' : 'pip'
  d.friendDodging = Rng.chance(d.rng, Tuning.friendDodges)
  targetChest(d, at)
  FightDragon.windUp(d.dragon, at.x, at.y)
  play(d, 'inhale', 0.8)
  Sidekick.react(d.star, StarFace.StarFace.ouch, 1.0, StarFace.StarFace.curious, 1.2)
  d.twinkle.fightFrame = d.fReady
  enter(d, 'windup')
}

/** A friend the fire is aimed at slips up or down out of its way. */
function dodgeFriend(d: DragonStory): void {
  const away = 340
  switch (d.target) {
    case 'twinkle':
      d.twinkle.fightFrame = d.fDodge ?? d.fReady
      spot(d, Tuning.twinkleSpot.x, Tuning.twinkleSpot.y, at)
      TwinkleFairy.hover(d.twinkle, at.x, at.y - away * sat(d.phaseTime))
      return
    case 'pip':
      spot(d, Tuning.pipSpot.x, Tuning.pipSpot.y, at)
      BattlePip.hold(d.pip, at.x - 120, at.y - away * 0.5 * sat(d.phaseTime))
      return
    case 'crystal':
      return
  }
}

/** The fire. */
function breathe(d: DragonStory): void {
  FightDragon.blow(d.dragon, Tuning.breathFor)
  play(d, 'fire', 0.9)
  enter(d, 'breath')
}

const hit: Vec2 = { x: 0, y: 0 }

/** Whoever's in the fire tumbles down (once a breath each). */
function burn(d: DragonStory): void {
  if (!(d.phaseTime > f32(FightDragon.Tuning.fireGrow))) return
  herChest(d, hit)
  if (d.herFall === null && FightDragon.fireHits(d.dragon, hit.x, hit.y)) {
    const hands = herHands(d)
    d.herFall = SkyFall.create(d.player.x, d.player.y, hands.x, hands.y)
    d.herOut = true
    d.herGlide = null
    d.herFlight.velocity.x = 0
    d.herFlight.velocity.y = 0
    Player.perform(d.player, 'hurt')
    herChest(d, hit)
    knocked(d, hit.x, hit.y)
  }
  if (d.twinkleFall === null && FightDragon.fireHits(d.dragon, d.twinkle.x, d.twinkle.y - 180)) {
    d.twinkleFall = SkyFall.create(d.twinkle.x, d.twinkle.y)
    d.twinkleOut = true
    knocked(d, d.twinkle.x, d.twinkle.y - 180)
  }
  BattlePip.chest(d.pip, hit)
  if (d.pipFall === null && FightDragon.fireHits(d.dragon, hit.x, hit.y)) {
    BattlePip.feet(d.pip, at)
    d.pipFall = SkyFall.create(at.x, at.y)
    d.pipOut = true
    BattlePip.show(d.pip, 'hurt')
    BattlePip.chest(d.pip, hit)
    knocked(d, hit.x, hit.y)
  }
}

function knocked(d: DragonStory, x: number, y: number): void {
  console.log(`[dragons] the fire caught someone at (${Math.trunc(x)}, ${Math.trunc(y)})`)
  Effects.hurt(d.effects, x, y)
  play(d, 'hurt')
  play(d, 'fall', 0.7)
  Sidekick.react(d.star, StarFace.StarFace.ouch, 1.2)
}

/** The flames have gone: a friend's turn (Twinkle and Pip by turns; one the fire caught
 *  misses it), then hers. */
function friendsTurn(d: DragonStory): void {
  d.friend = d.round % 2 === 0 ? 'twinkle' : 'pip'
  const out = d.friend === 'twinkle' ? d.twinkleOut || d.twinkleFall !== null : d.pipOut || d.pipFall !== null
  if (out) {
    if (d.friend === 'twinkle') d.twinkleOut = false
    else d.pipOut = false
    herTurn(d)
    return
  }
  flyFriendIn(d)
  enter(d, 'friendTurn')
}

/** The friend whose turn it is flies at the dragon. */
function flyFriendIn(d: DragonStory): void {
  d.friendThrew = false
  FightDragon.chest(d.dragon, at)
  if (d.friend === 'twinkle') {
    d.twinkle.fightFrame = d.fDash1
    TwinkleFairy.fly(d.twinkle, at.x - 720, at.y - 60, Tuning.friendInFor, 80)
  } else {
    BattlePip.fly(d.pip, at.x - 660, at.y + 240, Tuning.friendInFor, 60)
  }
  play(d, 'wings', 0.35, 1.2)
}

/** The boss scene sends a friend in (`stepFriendAttack` from then on). */
export function startFriendAttack(d: DragonStory, isTwinkle: boolean): void {
  d.friend = isTwinkle ? 'twinkle' : 'pip'
  flyFriendIn(d)
}

const handAt: Vec2 = { x: 0, y: 0 }

/** A friend's attack, `t` seconds in: flying in, throwing, flying back. Frame path. */
export function stepFriendAttack(d: DragonStory, t: number): void {
  if (d.friend === 'twinkle') {
    stepTwinkleAttack(d, t)
    return
  }
  const pip = d.pip
  if (!d.friendThrew && t >= f32(Tuning.friendInFor) && pip.pose !== 'throwing') BattlePip.show(pip, 'throwing')
  if (!d.friendThrew && t >= f32(Tuning.friendThrowAt)) {
    d.friendThrew = true
    BattlePip.hand(pip, handAt)
    FightDragon.chest(d.dragon, at)
    BattleMagic.throwSeed(d.magic, handAt.x, handAt.y, at.x, at.y)
    play(d, 'throw', 0.7)
  }
  if (t >= f32(Tuning.friendBackAt) && pip.pose === 'throwing') {
    BattlePip.show(pip, 'flying')
    spot(d, Tuning.pipSpot.x, Tuning.pipSpot.y, at)
    BattlePip.fly(pip, at.x, at.y, Tuning.friendInFor, 40)
  }
}

function dash(d: DragonStory, t: number): number | null {
  return Math.trunc(f32(t * 8)) % 2 === 0 ? d.fDash1 : d.fDash2
}

function stepTwinkleAttack(d: DragonStory, t: number): void {
  const tw = d.twinkle
  if (t < f32(Tuning.friendInFor)) {
    tw.fightFrame = dash(d, t)
  } else if (t < f32(Tuning.friendBackAt) && d.fCast.length === 4) {
    tw.fightFrame = d.fCast[Math.min(3, Math.trunc(f32(f32(t - f32(Tuning.friendInFor)) * 6)))]
  } else if (t < f32(Tuning.friendBackAt)) {
    tw.fightFrame = d.fReady
  }
  if (!d.friendThrew && t >= f32(Tuning.friendThrowAt)) {
    d.friendThrew = true
    twinkleHands(d, handAt)
    FightDragon.chest(d.dragon, at)
    BattleMagic.throwStar(d.magic, handAt.x, handAt.y, at.x, at.y)
    play(d, 'throw', 0.7)
    play(d, 'attack', 0.5, 1.2)
  }
  if (t >= f32(Tuning.friendBackAt) && (tw.fightFrame !== d.fReady || !TwinkleFairy.moving(tw))) {
    if (!TwinkleFairy.moving(tw) && t < f32(f32(Tuning.friendBackAt) + f32(0.1))) {
      spot(d, Tuning.twinkleSpot.x, Tuning.twinkleSpot.y, at)
      TwinkleFairy.fly(tw, at.x, at.y, Tuning.friendInFor, 60)
    }
    tw.fightFrame = TwinkleFairy.moving(tw) ? dash(d, t) : d.fReady
  }
}

/** A friend's magic hit it: it flinches and everyone cheers (it doesn't count). */
function friendHit(d: DragonStory): void {
  if (d.dragon.act === 'defeat') return
  FightDragon.hurt(d.dragon)
  play(d, 'dragonHurt', 0.6, 1.1)
  play(d, 'boom', 0.5, 1.2)
  Sidekick.react(d.star, StarFace.StarFace.cheer, 1.2)
  FightDragon.chest(d.dragon, at)
  ParticlePool.spray(d.effects.particles, at.x, at.y, Effects.Recipe.hearts, 1.2)
}

/** Her turn (missed if the fire caught her last time). */
function herTurn(d: DragonStory): void {
  d.zapped = false
  if (d.herOut) {
    d.herOut = false
    nextRound(d)
    return
  }
  Sidekick.react(d.star, StarFace.StarFace.cheer, 1.0)
  play(d, 'star', 0.5)
  play(d, 'magic', 0.45, 1.3)
  enter(d, 'herTurn')
}

/** Her turn, while it lasts: her wand out and glowing, sparkles rising round her (and the
 *  aura and the star over her head, `drawYourTurn`). */
function yourTurn(d: DragonStory, dt: number): void {
  d.wandShow = Math.max(d.wandShow, 1)
  if (!ticked(d.phaseTime, dt, 8)) return
  d.sparkleColors[0] = WandTier.at(d.wandTier).glow
  const x = d.player.x + Rng.spread(d.rng, 150)
  const y = d.player.y - Rng.range(d.rng, 40, 300)
  ParticlePool.spray(d.effects.particles, x, y, Effects.Recipe.sparkles, 0.7, 1, d.sparkleColors)
}

/** The next round: the dragon breathes again. */
function nextRound(d: DragonStory): void {
  d.round += 1
  windUp(d)
}

/** She waved her wand: close enough on her turn it zaps the dragon; otherwise it fizzles. */
export function attacked(d: DragonStory, _facing: number): void {
  wandTip(d, tipAt)
  const glow = WandTier.at(d.wandTier).glow
  if (!fighting(d.phase)) {
    BattleMagic.fizzle(d.magic, tipAt.x, tipAt.y, glow)
    return
  }
  if (d.phase === 'herTurn' && !d.zapped && d.herFall === null && inReach(d)) {
    d.zapped = true
    d.phaseTime = 0
    d.hits += 1
    FightDragon.chest(d.dragon, at)
    BattleMagic.zap(d.magic, tipAt.x, tipAt.y, at.x, at.y, glow)
    play(d, 'zap', 0.9)
    play(d, 'boom', 0.8)
    play(d, 'dragonHurt', 0.8)
    Sidekick.react(d.star, StarFace.StarFace.spin, 1.0, StarFace.StarFace.cheer, 1.5)
    if (d.hits >= Tuning.hitsToWin) knockOut(d)
    else FightDragon.hurt(d.dragon)
    return
  }
  BattleMagic.fizzle(d.magic, tipAt.x, tipAt.y, glow)
  play(d, 'fizzle', 0.7)
  Sidekick.react(d.star, StarFace.StarFace.curious, 0.8)
}

/** Three zaps: it tumbles out of the sky in a splash of light. */
function knockOut(d: DragonStory): void {
  FightDragon.defeat(d.dragon)
  FightDragon.chest(d.dragon, at)
  const cx = at.x
  const cy = at.y
  for (let k = 0; k < 4; k++) {
    Effects.firework(d.effects, cx + Rng.spread(d.rng, 400), cy + Rng.spread(d.rng, 300), 1.6 + 0.3 * k)
  }
  Effects.collect(d.effects, cx, cy)
  Effects.earnBurst(d.effects, cx, cy, WandTier.at(d.wandTier).glow)
  play(d, 'boom', 1)
  play(d, 'dragonHurt', 0.9, 0.9)
  Sidekick.react(d.star, StarFace.StarFace.spin, 1.5, StarFace.StarFace.cheer, 3)
  d.twinkle.fightFrame = d.fCheer ?? d.fReady
  BattlePip.show(d.pip, 'cheering')
  d.reelStep = -1
  enter(d, 'defeat')
}

/** Knocked out: it reels about the sky, dazed, light and sparks bursting off it with each new
 *  frame, then it falls away (fireworks all the while) and they cheer. */
function stepDefeat(d: DragonStory, dt: number): void {
  const glow = WandTier.at(d.wandTier).glow
  d.reelColors[0] = glow
  FightDragon.chest(d.dragon, at)
  const cx = at.x
  const cy = at.y
  const size = d.dragon.size
  if (FightDragon.reeling(d.dragon)) {
    if (ticked(d.phaseTime, dt, 6)) {
      const x = cx + Rng.spread(d.rng, 300 * size)
      const y = cy + Rng.spread(d.rng, 220 * size)
      ParticlePool.spray(d.effects.particles, x, y, Effects.Recipe.sparkles, 1.4, 1, d.reelColors)
    }
    if (FightDragon.reelStep(d.dragon) !== d.reelStep) {
      d.reelStep = FightDragon.reelStep(d.dragon)
      Effects.earnBurst(d.effects, cx, cy, glow)
      Effects.firework(d.effects, cx + Rng.spread(d.rng, 300 * size), cy - 200 * size, 1.4)
      play(d, 'boom', 0.6, 0.9 + 0.1 * d.reelStep)
      play(d, 'dragonHurt', 0.7, 1.05 - 0.05 * d.reelStep)
      Sidekick.react(d.star, StarFace.StarFace.spin, 0.8)
    }
  } else if (d.reelStep >= 0) {
    // It starts to fall.
    d.reelStep = -1
    play(d, 'fall', 0.9, 0.75)
    play(d, 'victory', 0.9)
    Effects.collect(d.effects, cx, cy)
    for (let k = 0; k < 3; k++) {
      Effects.firework(d.effects, cx + Rng.spread(d.rng, 500), cy + Rng.spread(d.rng, 300), 1.6 + 0.3 * k)
    }
  }
  if (ticked(d.phaseTime, dt, 3) && d.phaseTime < f32(f32(Tuning.defeatFor) - f32(0.5))) firework(d)
  if (d.phaseTime >= f32(Tuning.defeatFor)) cheer(d)
}

/** A firework somewhere in the sky. */
export function firework(d: DragonStory): void {
  BattleCamera.frame(d.camera, 1, d.aspect, gemView)
  const x = gemView.x + Rng.spread(d.rng, 0.42 * gemView.width)
  Effects.firework(d.effects, x, Rng.range(d.rng, -0.42, 0.1) * gemView.height, 1.5)
  play(d, 'star', 0.25, Rng.range(d.rng, 0.9, 1.3))
}

// MARK: After the fight

/** The hand button: she reaches out; a gem in reach is hers (else just a little sparkle). */
function grab(d: DragonStory): void {
  d.grabTime = 0
  herChest(d, at)
  if (catching(d) && GemSky.grab(d.gems, at.x, at.y, Tuning.grabReach)) return
  ParticlePool.spray(d.effects.particles, at.x + 90, at.y - 40, Effects.Recipe.sparkles, 0.6)
  play(d, 'toss', 0.3, 1.4)
}

/** It's gone: everyone cheers, and a moment later Twinkle says well done. */
function cheer(d: DragonStory): void {
  FightDragon.hide(d.dragon)
  d.praised = false
  spot(d, Tuning.twinkleSpot.x, Tuning.twinkleSpot.y, at)
  TwinkleFairy.fly(d.twinkle, at.x, at.y, 1.2, 60)
  spot(d, Tuning.pipSpot.x, Tuning.pipSpot.y, at)
  BattlePip.fly(d.pip, at.x, at.y, 1.2, 40)
  enter(d, 'victory')
}

/** Gems float through the sky; the potion appears (the first time, Pip explains). */
function gemShower(d: DragonStory): void {
  d.twinkle.fightFrame = d.fReady
  BattlePip.show(d.pip, 'flying')
  GemSky.shower(d.gems)
  Potion.appear(d.potion, Tuning.gemsToFill, fract(0.8 + 0.17 * d.cycle))
  play(d, 'magic', 0.7)
  if (d.cycle === 0) TalkRunner.start(d.talk, BattleTalk.gems, d.lastNow)
  enter(d, 'shower')
}

/** Gems she caught this step: each fills the potion a little. */
function gemsCaught(d: DragonStory): void {
  for (const p of d.gems.caughtNow) {
    toScreen(d, p.x, p.y, at)
    Potion.add(d.potion, at.x, at.y)
    play(d, 'gem', 0.8, 0.9 + 0.05 * (d.potion.count % 6))
    play(d, 'potion', 0.4)
    Sidekick.react(d.star, StarFace.StarFace.happy, 0.6)
  }
}

/** On they fly, the scene panning along, gems waiting across the sky ahead. */
function flyOnForGems(d: DragonStory): void {
  d.panSpeedTarget = Tuning.pan
  GemSky.startField(d.gems, d.camX + viewWide(d) / 2 + 200)
  enter(d, 'gems')
}

/** The potion's full: it floats down and pops its cork; she waits for the reading. */
function potionFull(d: DragonStory): void {
  GemSky.stopField(d.gems)
  d.panSpeedTarget = 0
  Potion.sink(d.potion)
  play(d, 'magic', 0.8)
  Sidekick.react(d.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 1.5)
  enter(d, 'potion')
}

/** Out of the potion comes the reading challenge. */
function startReading(d: DragonStory): void {
  GemSky.clear(d.gems)
  spot(d, Tuning.readSpot.x, Tuning.readSpot.y, at)
  d.herGlide = Glide.create(d.player.x, d.player.y, at.x, at.y, 1.0, 40)
  const n = d.cycle % d.picks.length
  d.clue = PhrasePool.refresh(d.picks[n], d.pool, mode(d), PhrasePool.moreGaps, new Set(d.picks.map((c) => c.phrase.id)))
  d.picks[n] = d.clue
  const id = PhraseChoice.id(d.clue)
  ReadingTurn.prepare(d.turn, id, d.clue.words, d.clue.pieces)
  d.events?.storySentence(id, true)
  Potion.mouth(d.potion, mouthAt)
  ReadingTurn.tossFrom(d.turn, mouthAt.x, mouthAt.y, Story.createQuestView(0, 0, 1080 * d.aspect))
  fromScreen(d, mouthAt.x, mouthAt.y, at)
  Effects.toss(d.effects, at.x, at.y)
  play(d, 'toss')
  play(d, 'potion', 0.7, 0.8)
  enter(d, 'read')
}

/** Read: three things float in on dandypuffs, one the sentence describes. */
function floatThingsIn(d: DragonStory): void {
  ReadingTurn.hide(d.turn)
  const all: Choice[] = [{ sight: PhraseChoice.sight(d.clue), right: true, slot: 0, away: -1 }]
  for (const s of PhraseChoice.decoys(d.clue)) all.push({ sight: s, right: false, slot: 0, away: -1 })
  for (let i = all.length - 1; i > 0; i--) {
    const j = Rng.int(d.rng, i + 1)
    const t = all[i]
    all[i] = all[j]
    all[j] = t
  }
  d.choices.length = 0
  all.forEach((c, i) => {
    c.slot = i
    d.choices.push(c)
  })
  d.choiceTime = 0
  play(d, 'toss', 0.7, 0.8)
  Sidekick.react(d.star, StarFace.StarFace.curious, 1.2)
  enter(d, 'choose')
}

/** Where choice `c` floats now (its feet), into `out`. */
function thingAt(d: DragonStory, c: Choice, out: Vec2): Vec2 {
  const u = sat((d.choiceTime - 0.25 * c.slot) / Tuning.thingsInFor)
  spot(d, Tuning.thingsColumn + Tuning.thingStagger[c.slot], Tuning.thingRows[c.slot], out)
  const e = smooth(u)
  out.x = lerp(out.x + 500, out.x, e)
  out.y = lerp(out.y - 900, out.y, e) + 16 * Math.sin(1.8 * d.clock + c.slot)
  if (c.away >= 0) {
    out.x += 300 * c.away
    out.y += -700 * c.away * c.away
  }
  return out
}

const hang: SkySights.Hang = { top: 0, hold: 0 }

/** Choice `c`'s middle (where she touches it), into `out`. */
function thingMiddle(d: DragonStory, c: Choice, out: Vec2): Vec2 {
  thingAt(d, c, out)
  out.y += -0.5 * SkySights.hang(c.sight, true, hang).top * Tuning.thingScale
  return out
}

function stepChoice(d: DragonStory, dt: number): void {
  d.choiceTime = f32Add(d.choiceTime, dt)
  for (const c of d.choices) if (c.away >= 0) c.away = f32Add(c.away, dt)
  if (!herFree(d) || !(d.choiceTime > f32(f32(Tuning.thingsInFor) + f32(0.5)))) return
  herChest(d, chestA)
  for (let i = 0; i < d.choices.length; i++) {
    if (d.choices[i].away >= 0) continue
    thingMiddle(d, d.choices[i], chestB)
    const dx = chestA.x - chestB.x
    const dy = chestA.y - chestB.y
    if (!(Math.sqrt(dx * dx + dy * dy) < Tuning.thingReach)) continue
    if (d.choices[i].right) chose(d, i)
    else blownBack(d, i)
    return
  }
}

/** The wrong one: its wind blows her back and it floats away; she drops until a puff brings
 *  her up again. */
function blownBack(d: DragonStory, i: number): void {
  d.wrongChoices += 1
  d.choices[i].away = 0
  d.blownLeft = f32(Tuning.windFor)
  d.herFlight.velocity.x = 0
  d.herFlight.velocity.y = 0
  play(d, 'wind', 0.9)
  play(d, 'hurt', 0.4, 1.3)
  Sidekick.react(d.star, StarFace.StarFace.curious, 1)
  thingMiddle(d, d.choices[i], at)
  Effects.poof(d.effects, at.x, at.y)
}

/** The right one: the others float away; a new wand comes to her on a puff of its own. */
function chose(d: DragonStory, i: number): void {
  d.choices.forEach((c, k) => {
    if (k !== i && c.away < 0) c.away = 0
  })
  thingMiddle(d, d.choices[i], at)
  Effects.collect(d.effects, at.x, at.y)
  play(d, 'collect')
  play(d, 'magic', 0.8)
  Sidekick.react(d.star, StarFace.StarFace.cheer, 1.5)
  d.choices[i].away = 0
  d.giftTime = 0
  enter(d, 'wand')
}

/** Where the new wand is on its way to her (its grip), into `out`. */
function giftPoint(d: DragonStory, out: Vec2): Vec2 {
  const u = sat(d.giftTime / Tuning.wandInFor)
  herWand(d, d.player.x, d.player.y)
  const toX = wandGripX + 90
  const toY = wandGripY - 40
  const e = smooth(u)
  out.x = lerp(toX + 900, toX, e)
  out.y = lerp(toY - 800, toY, e) + 20 * Math.sin(2 * d.clock)
  return out
}

function stepGift(d: DragonStory, dt: number): void {
  d.giftTime = f32Add(d.giftTime, dt)
  const given = d.giftTime >= f32(Tuning.wandInFor)
  if (given && d.wandTier < d.cycle + 1) giveWand(d)
  if (!given || d.giftTime < f32(f32(Tuning.wandInFor) + f32(Tuning.ceremonyFor))) return
  d.choices.length = 0
  d.giftTime = -1
  d.twinkle.fightFrame = d.fReady
  BattlePip.show(d.pip, 'flying')
  d.cycle += 1
  if (d.cycle >= minorDragonCount(d)) {
    beginBoss(d)
    return
  }
  d.panTo = d.camX + Tuning.onward * viewWide(d)
  d.panSpeedTarget = Tuning.pan
  enter(d, 'onward')
}

/** The new wand is hers: a little ceremony. */
function giveWand(d: DragonStory): void {
  d.wandTier = Math.min(WandTier.count - 1, d.cycle + 1)
  d.wandShow = f32(Tuning.ceremonyFor)
  herWand(d, d.player.x, d.player.y)
  const gx = wandGripX
  const gy = wandGripY
  Effects.earnBurst(d.effects, gx, gy, WandTier.at(d.wandTier).glow)
  Effects.starGift(d.effects, gx, gy - 80)
  for (let k = 0; k < 3; k++) Effects.firework(d.effects, gx + (k - 1) * 380, gy - 360, 1.2)
  play(d, 'wings', 0.8)
  play(d, 'magic', 0.6, 1.2)
  Sidekick.react(d.star, StarFace.StarFace.spin, 1.5, StarFace.StarFace.cheer, 2)
  d.twinkle.fightFrame = d.fCheer ?? d.fReady
  BattlePip.show(d.pip, 'cheering')
}

// MARK: The final dragon

/** The last wand is hers: the final dragon's scene takes over (`BossScene`). */
function beginBoss(d: DragonStory): void {
  enter(d, 'boss')
  BossScene.begin(boss(d))
}

/** Twinkle and Pip cheering, or back to waiting. */
export function friendsCheer(d: DragonStory, on: boolean): void {
  d.twinkle.fightFrame = on ? d.fCheer ?? d.fReady : d.fReady
  BattlePip.show(d.pip, on ? 'cheering' : 'flying')
}

/** The friends getting ready to strike (the count). */
export function friendsReady(d: DragonStory): void {
  d.twinkle.fightFrame = d.fCast.length > 0 ? d.fCast[0] : d.fReady
  BattlePip.show(d.pip, 'ready')
}

/** The friends striking. */
export function friendsStrike(d: DragonStory): void {
  const n = d.fCast.length
  d.twinkle.fightFrame = n === 4 ? d.fCast[2] : n > 0 ? d.fCast[n - 1] : d.fReady
  BattlePip.show(d.pip, 'throwing')
}

/** The friends knocked back (a miss). */
export function friendsKnockedBack(d: DragonStory): void {
  d.twinkle.fightFrame = d.fHurt ?? d.fReady
  BattlePip.show(d.pip, 'hurt')
}

/** Twinkle's hands (where her magic leaves them), world units, into `out`. Frame path. */
export function twinkleHands(d: DragonStory, out: Vec2): Vec2 {
  out.x = d.twinkle.x + 239 * TwinkleFairy.Tuning.scale * d.twinkle.facing
  out.y = d.twinkle.y - 345 * TwinkleFairy.Tuning.scale
  return out
}

/** Her wand fizzles where it is (a strike at the wrong moment). */
export function magicFizzle(d: DragonStory): void {
  wandTip(d, tipAt)
  BattleMagic.fizzle(d.magic, tipAt.x, tipAt.y, WandTier.at(d.wandTier).glow)
}

/** Pip faces left (in the ring round the light) or right. */
export function pipFacesLeft(d: DragonStory, on: boolean): void {
  d.pip.facesLeft = on
}

/** Sends Twinkle and Pip gliding to `twinkle` and `pip` (feet), where they then wait. */
export function sendFriends(d: DragonStory, twinkleX: number, twinkleY: number, pipX: number, pipY: number, time: number): void {
  TwinkleFairy.fly(d.twinkle, twinkleX, twinkleY, time, 50)
  BattlePip.fly(d.pip, pipX, pipY, time, 40)
}

/** Her wand stays out at least this long more. (Swift `showWand(for:)`.) */
export function showWand(d: DragonStory, seconds: number): void {
  d.wandShow = Math.max(d.wandShow, f32(seconds))
}

/** The screen shakes this hard (the strongest wins), dying away. */
export function shake(d: DragonStory, by: number): void {
  d.shakeBy = Math.max(d.shakeBy, by)
}

/** She glides to her fight place (the spell starting). */
export function bringHerToHerPlace(d: DragonStory): void {
  spot(d, Tuning.herSpot.x, Tuning.herSpot.y, at)
  glideHer(d, at.x, at.y, 1.0, 30)
}

/** She glides to `to` (feet) and stays there while the story holds her (clears the pin). */
export function glideHer(d: DragonStory, toX: number, toY: number, time: number, arc = 0): void {
  d.hasHerPin = false
  d.herGlide = Glide.create(d.player.x, d.player.y, toX, toY, time, arc)
  d.herFlight.velocity.x = 0
  d.herFlight.velocity.y = 0
}

/** She's gliding somewhere. */
export function herGliding(d: DragonStory): boolean {
  return d.herGlide !== null
}

/** Where Twinkle waits now (her fight place, unless the final dragon's end has her in the ring), into `out`. */
function twinkleHome(d: DragonStory, out: Vec2): Vec2 {
  if ((d.phase === 'boss' || d.phase === 'end') && BossScene.twinkleHome(boss(d), out)) return out
  return spot(d, Tuning.twinkleSpot.x, Tuning.twinkleSpot.y, out)
}

/** Where Pip waits now, into `out`. */
function pipHome(d: DragonStory, out: Vec2): Vec2 {
  if ((d.phase === 'boss' || d.phase === 'end') && BossScene.pipHome(boss(d), out)) return out
  return spot(d, Tuning.pipSpot.x, Tuning.pipSpot.y, out)
}

/** Straight to the final dragon (the shortcut, tests): every dragon beaten, every wand hers. */
export function skipToTheBoss(d: DragonStory): void {
  d.cycle = minorDragonCount(d)
  d.wandTier = WandTier.count - 1
  d.whiteout = 0
  beginBoss(d)
}

// MARK: The next dragon

/** It passes in the distance, nearer each time, then flies in. */
function sendNextDragon(d: DragonStory): void {
  d.pass = 0
  d.passTime = 0
  // Something's coming…
  play(d, 'suspense', 0.9)
  startPass(d)
  enter(d, 'approach')
}

function startPass(d: DragonStory): void {
  const h = Tuning.viewHeight
  const w = viewWide(d)
  if (d.pass < Tuning.passes.length) {
    const p = Tuning.passes[d.pass]
    d.dragon.hue = Tuning.hues[d.cycle % Tuning.hues.length]
    FightDragon.fly(d.dragon, d.camX + p.from.x * w, p.from.y * h, d.camX + p.to.x * w, p.to.y * h, p.size, p.size * 1.08, p.time)
    play(d, 'whoosh', 0.3 + 0.5 * p.size, 1.2 - 0.3 * p.size)
    if (d.pass === Tuning.talkAtPass) TalkRunner.start(d.talk, BattleTalk.anotherOne, d.lastNow)
  } else {
    spot(d, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
    FightDragon.fly(d.dragon, d.camX + 0.8 * w, -0.28 * h, at.x, at.y, 0.6, Tuning.dragonSize, Tuning.finalPassFor, -80)
    play(d, 'whoosh', 0.8, 0.8)
    spot(d, Tuning.herSpot.x, Tuning.herSpot.y, at)
    d.herGlide = Glide.create(d.player.x, d.player.y, at.x, at.y, 1.6, 40)
  }
  d.passTime = 0
}

function stepApproach(d: DragonStory, dt: number): void {
  d.passTime = f32Add(d.passTime, dt)
  if (d.pass < Tuning.passes.length) {
    const p = Tuning.passes[d.pass]
    if (d.passTime >= f32(p.time)) FightDragon.hide(d.dragon)
    if (d.passTime >= f32(f32(p.time) + f32(p.pause))) {
      d.pass += 1
      startPass(d)
    }
    return
  }
  if (!FightDragon.landed(d.dragon) || d.passTime < f32(Tuning.finalPassFor) || !TalkRunner.done(d.talk)) return
  spot(d, Tuning.dragonSpot.x, Tuning.dragonSpot.y, at)
  FightDragon.put(d.dragon, at.x, at.y, Tuning.dragonSize)
  beginFight(d)
}

// MARK: The scene moving on

function stepPan(d: DragonStory, dt: number): void {
  let want = d.panSpeedTarget
  if (d.panTo !== null) {
    const left = d.panTo - d.camX
    // Ease to a stop at `to`.
    want = Math.min(want, Math.sqrt(2 * Tuning.panEase * Math.max(left, 0)))
    if (left <= 1) {
      d.panTo = null
      d.panSpeedTarget = 0
      want = 0
    }
  }
  d.panSpeed = approach(d.panSpeed, want, Tuning.panEase * dt)
  d.camX += d.panSpeed * dt
}

// MARK: The friends

function stepFriends(d: DragonStory, dt: number): void {
  // Flying along with the scene when it pans; carried when they fell.
  const following = (!fighting(d.phase) || d.phase === 'standoff') && !d.friendAttacking
  const tw = d.twinkle
  TwinkleFairy.update(tw, dt)
  const tf = d.twinkleFall
  if (tf !== null) {
    spot(d, Tuning.twinkleSpot.x, Tuning.twinkleSpot.y, at)
    SkyFall.step(tf, dt, at.x, at.y)
    TwinkleFairy.place(tw, tf.feet.x, tf.feet.y)
    tw.fightFrame = tf.stage === 'dropping' && d.fTumble.length > 0
      ? d.fTumble[Math.trunc(f32(d.clock * 6)) % d.fTumble.length] : d.fHurt
    if (SkyFall.done(tf)) {
      d.twinkleFall = null
      TwinkleFairy.hover(tw, tf.feet.x, tf.feet.y)
      tw.fightFrame = d.fReady
    }
  } else if (following && !TwinkleFairy.moving(tw)) {
    twinkleHome(d, at)
    TwinkleFairy.hover(tw, at.x, at.y)
  }
  // Flying back to her place turns her round: waiting, she faces the dragon (her art's way).
  if (!TwinkleFairy.moving(tw)) tw.facing = 1
  const pf = d.pipFall
  if (pf !== null) {
    spot(d, Tuning.pipSpot.x, Tuning.pipSpot.y, at)
    SkyFall.step(pf, dt, at.x, at.y)
    BattlePip.show(d.pip, pf.stage === 'dropping' ? 'tumbling' : 'hurt')
    BattlePip.update(d.pip, dt, pf.feet, pf.spin)
    if (SkyFall.done(pf)) {
      d.pipFall = null
      BattlePip.put(d.pip, pf.feet.x, pf.feet.y)
      BattlePip.show(d.pip, 'flying')
    }
    return
  }
  if (following) {
    pipHome(d, at)
    BattlePip.hold(d.pip, at.x, at.y)
  }
  BattlePip.update(d.pip, dt)
}

// MARK: Tests and the autopilot

/** Skips the first fight (`?ending`): its dragon is knocked out at once. */
export function skipToTheKnockOut(d: DragonStory): void {
  d.whiteout = 0
  d.hits = Tuning.hitsToWin
  knockOut(d)
}

/** Puts her feet at `p` at once (still flying). */
export function putHer(d: DragonStory, x: number, y: number): void {
  d.herGlide = null
  d.herFlight.velocity.x = 0
  d.herFlight.velocity.y = 0
  Player.carry(d.player, x, y)
}

/** Where choice `i`'s thing is now (its middle, where she touches it), into `out`. Frame path. */
export function choiceMiddle(d: DragonStory, i: number, out: Vec2): Vec2 {
  return thingMiddle(d, d.choices[i], out)
}

/** The feet that put her chest at `chest`, into `out`. (Swift `feet(forChest:)`.) Frame path. */
export function feet(_d: DragonStory, chestX: number, chestY: number, out: Vec2): Vec2 {
  out.x = chestX
  out.y = chestY + Tuning.chest
  return out
}

// MARK: Talking and the grown-ups

/** Someone is talking (the HUD's "Skip talking" button). */
export function talking(d: DragonStory): boolean {
  return TalkRunner.speaker(d.talk) !== null
}

export function skipTalk(d: DragonStory): void {
  TalkRunner.skip(d.talk)
}

/** The grown-up's ✓: the reading's, or the boss scene's letter (or the finale's assist). */
export function grownUpOk(d: DragonStory): void {
  if (d.phase === 'read' || d.phase === 'fill') ReadingTurn.grownUpOk(d.turn)
  if (d.phase === 'boss') BossScene.accept(boss(d))
}

/** The grown-up's ✗ (the boss scene's letter). */
export function grownUpNo(d: DragonStory): void {
  if (d.phase === 'boss') BossScene.reject(boss(d))
}

export function skipReading(d: DragonStory): void {
  if (d.phase === 'read' || d.phase === 'fill') ReadingTurn.skipReading(d.turn)
}

export function confirmReading(d: DragonStory, what: ReadingTurn.ReadingConfirm): void {
  if (d.phase === 'read' || d.phase === 'fill') ReadingTurn.confirm(d.turn, what)
}

// MARK: Helpers

/** A world point on the screen (screen units), into `out`. Frame path. */
export function toScreen(d: DragonStory, x: number, y: number, out: Vec2): Vec2 {
  const k = 1080 / Tuning.viewHeight
  out.x = (x - d.camX) * k
  out.y = y * k
  return out
}

/** A screen point in the world, into `out`. Frame path. */
export function fromScreen(d: DragonStory, x: number, y: number, out: Vec2): Vec2 {
  const k = Tuning.viewHeight / 1080
  out.x = d.camX + x * k
  out.y = y * k
  return out
}

/** Plays a sound effect (silent without a sound player). */
export function play(d: DragonStory, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  d.sound?.play(name, volume, rate)
}

// MARK: Drawing

/** Its distance in the passes decides where the dragon goes among the layers. */
type Depth = 'far' | 'middle' | 'near'

function dragonDepth(d: DragonStory): Depth {
  const dr = d.dragon
  if (dr.act !== 'fly' && dr.act !== 'ejected' && d.phase !== 'approach') return 'near'
  return dr.size < 0.22 ? 'far' : dr.size < 0.4 ? 'middle' : 'near'
}

/** The sky's far layers, the dragon when it's far off, Rhonoa far off, the bank of cloud, the gloom,
 *  the dragon in the middle distance; leaves the world view set. Returns true (it replaces the
 *  parallax layers). Frame path. */
export function drawBackdrop(d: DragonStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): boolean {
  d.aspect = Quads.screenWidth(r) / 1080
  FairylandSky.drawFar(d.sky, r, view)
  const depth = dragonDepth(d)
  if (depth === 'far') FightDragon.draw(d.dragon, r, alpha)
  if (d.phase === 'boss') {
    const rh = BossScene.rhonoa(boss(d))
    if (rh.size < Tuning.rhonoaFarSize) Rhonoa.draw(rh, r, alpha)
  }
  FairylandSky.drawBank(d.sky, r, view)
  if (d.phase === 'boss' || d.phase === 'end') BossScene.drawGloom(boss(d), r, view)
  if (depth === 'middle') FightDragon.draw(d.dragon, r, alpha)
  Quads.setViewCamera(r, view)
  return true
}

/** The dragon, the gems, the things to choose from, Twinkle and Pip (behind Crystal). Frame path. */
export function drawWorld(d: DragonStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  Quads.setViewCamera(r, view)
  if (dragonDepth(d) === 'near') FightDragon.draw(d.dragon, r, alpha)
  drawWarning(d, r)
  if (catching(d) && d.herFall === null) {
    herChest(d, chestA)
    GemSky.draw(d.gems, r, chestA, Tuning.grabReach, d.clock)
  } else {
    GemSky.draw(d.gems, r, null, Tuning.grabReach, d.clock)
  }
  for (const c of d.choices) drawChoice(d, r, c)
  drawFallPuff(d, r, d.twinkleFall)
  drawFallPuff(d, r, d.pipFall)
  drawFallPuff(d, r, d.herFall)
  if (d.phase === 'boss' || d.phase === 'end') {
    const b = boss(d)
    BossFinale.drawBehindCast(b.finale, r)
    const rh = BossScene.rhonoa(b)
    if (rh.size >= Tuning.rhonoaFarSize) Rhonoa.draw(rh, r, alpha)
  }
  // Her painted tumble turns her over itself.
  const tf = d.twinkleFall
  const spin = d.fTumble.length === 0 && tf !== null && tf.stage === 'dropping' ? tf.spin : 0
  TwinkleFairy.draw(d.twinkle, r, alpha, spin)
  BattlePip.draw(d.pip, r, alpha)
}

/** Her wand, the magic, the dragon's daze, the reach ring, the new wand, the near clouds. Frame path. */
export function drawFront(d: DragonStory, r: Quads.Quads, view: Camera.CameraView, _alpha: number): void {
  Quads.setViewCamera(r, view)
  const yourTurn = d.phase === 'herTurn' && !d.zapped && d.herFall === null
  if (yourTurn) {
    drawReach(d, r)
    drawYourTurn(d, r, false)
  }
  drawCrystal(d, r)
  if (yourTurn) drawYourTurn(d, r, true)
  if (d.wandShow > 0 || d.phase === 'wand') {
    const p = d.player.pose
    herWand(d, p.x, p.y)
    if (d.phase !== 'wand' || d.giftTime >= f32(Tuning.wandInFor)) {
      BattleMagic.drawWand(r, d.battle, d.wandTier, wandGripX, wandGripY, wandAngle, Tuning.wandSize, sat(d.wandShow), d.clock,
        sat(d.wandShow * 4))
    }
  }
  if (d.phase === 'wand' && d.giftTime >= 0 && d.giftTime < f32(Tuning.wandInFor)) {
    giftPoint(d, at)
    BattleFriends.drawDandypuff(r, d.things, d.battle, at.x, at.y - 30, 0.9, d.clock)
    BattleMagic.drawWand(r, d.battle, Math.min(WandTier.count - 1, d.cycle + 1), at.x, at.y, -0.9, 1.3, 1, d.clock)
  }
  BattleMagic.draw(d.magic, r)
  if (d.dragon.act === 'defeat') drawDaze(d, r)
  FairylandSky.drawNear(d.sky, r, view)
  Quads.setViewCamera(r, view)
}

const backAt: Vec2 = { x: 0, y: 0 }
const spineAt: Vec2 = { x: 0, y: 0 }

/** Crystal from her fight frames (when they're there; the game draws her otherwise): her worn
 *  wings on the frame's back socket, leaning half as far as her spine, then her. */
function drawCrystal(d: DragonStory, r: Quads.Quads): void {
  const sheet = d.crystal
  const f = crystalFrame(d)
  if (sheet === null || f === null) return
  const p = d.player.pose
  const k = BattleArt.crystalScale
  const fc = d.player.facing
  const falling = d.herFall !== null
  if ((!falling || d.herFall?.stage !== 'dropping') && d.cBack !== null && SpriteSheet.socket(sheet, d.cBack, f, backAt)) {
    let turn = 0
    if (d.cSpine !== null && SpriteSheet.socket(sheet, d.cSpine, f, spineAt)) {
      turn = 0.5 * Math.atan2(spineAt.x - backAt.x, -(spineAt.y - backAt.y)) * fc
    }
    Wings.drawRoot(d.wings, r, p.x + backAt.x * k * fc, p.y + backAt.y * k, Player.Tuning.scale, fc, p.opacity, p.flash, 0, turn)
  }
  Quads.spriteScaled(r, sheet, f, p.x, p.y, k * fc, k, Color.WHITE, p.opacity, Blend.alpha, 0, 0, p.flash)
}

/** The shade over the top while the reading's up, the potion, the reading, the boss scene's magic (screen view). Frame path. */
export function drawScreen(d: DragonStory, r: Quads.Quads, alpha: number): void {
  SentenceSign.drawShade(r, d.shade)
  Potion.draw(d.potion, r)
  ReadingTurn.drawScreen(d.turn, r, alpha)
  if (d.phase === 'boss' || d.phase === 'end') BossScene.drawScreen(boss(d), r)
}

const WARN = Color.rgb(255, 120, 60)
const WARN_RING = Color.rgb(255, 110, 70)
const mouth: Vec2 = { x: 0, y: 0 }
const dir: Vec2 = { x: 0, y: 0 }

/** While it breathes in: a glowing line where the fire will go, brighter and faster as it
 *  comes, and a ring blinking round whoever it's aimed at. */
function drawWarning(d: DragonStory, r: Quads.Quads): void {
  if (d.phase !== 'windup') return
  const dr = d.dragon
  const k = FightDragon.charge(dr)
  FightDragon.mouth(dr, mouth)
  FightDragon.fireDirection(dr, dir)
  const len = FightDragon.Tuning.fireLength * FightDragon.Tuning.width * dr.size
  const blink = 0.5 + 0.5 * Math.sin(TAU * (2 + 4 * k) * d.phaseTime)
  const n = 14
  for (let i = 0; i < n; i++) {
    const u = (i + fract(2 * d.phaseTime)) / n
    const w = lerp(FightDragon.Tuning.fireRootHalf, FightDragon.Tuning.fireTipHalf, u) * dr.size
    Quads.shape(r, Shape.glow, mouth.x + dir.x * (u * len), mouth.y + dir.y * (u * len), 0.9 * w, 0.9 * w, WARN,
      (0.15 + 0.35 * k) * blink, Blend.additive, 0.6)
  }
  targetChest(d, at)
  Quads.shape(r, Shape.ring, at.x, at.y, 360, 360, WARN_RING, (0.4 + 0.5 * k) * blink, Blend.alpha, 0.08)
}

const reachTint = Color.rgba(0, 0, 0, 0)

/** Her turn: a ring of sparkles round the dragon's head shows how close is close enough
 *  (brighter once she's in it). */
function drawReach(d: DragonStory, r: Quads.Quads): void {
  FightDragon.chest(d.dragon, chestB)
  const radius = Tuning.zapReach * FightDragon.Tuning.width * d.dragon.size
  const near = inReach(d)
  const on = near ? 1 : 0.45
  const glow = WandTier.at(d.wandTier).glow
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.4 * d.clock
    // Only the half facing her.
    if (!(Math.cos(a) < 0.2)) continue
    const tw = 0.6 + 0.4 * Math.sin(5 * d.clock + i)
    Quads.shape(r, Shape.sparkle, chestB.x + Math.cos(a) * radius, chestB.y + Math.sin(a) * radius, 70 * tw, 70 * tw,
      Color.withAlphaInto(reachTint, glow, on), 1, Blend.additive, 0, d.clock)
  }
  if (!near) return
  wandTip(d, tipAt)
  Quads.shape(r, Shape.glow, tipAt.x, tipAt.y, 200, 200, Color.withAlphaInto(reachTint, glow, 0.6 + 0.3 * Math.sin(8 * d.clock)), 1,
    Blend.additive)
}

const GOLD = Color.rgb(255, 200, 50)
const TURN_SPARKLE = Color.rgba(255, 255, 255, 0.95)
const turnTint = Color.rgba(0, 0, 0, 0)

/** Her turn, plain to see: a halo round her in her wand's colour with a gold ring and ripples
 *  pulsing out of it, sparkles circling her (the far half behind her, `front` the near half),
 *  and a big gold star bouncing over her head. */
function drawYourTurn(d: DragonStory, r: Quads.Quads, front: boolean): void {
  const p = d.player.pose
  const glow = WandTier.at(d.wandTier).glow
  const cx = p.x
  const cy = p.y - 150
  const t = d.phaseTime
  const pulse = 0.5 + 0.5 * Math.sin(5 * t)
  const grow = smooth(sat(t / 0.4))
  if (!front) {
    Quads.shape(r, Shape.glow, cx, cy, 620 * grow, 700 * grow, Color.withAlphaInto(turnTint, glow, 0.35 + 0.15 * pulse), 1,
      Blend.alpha, 0.5)
    Quads.shape(r, Shape.glow, cx, cy, 520 * grow, 600 * grow, Color.withAlphaInto(turnTint, glow, 0.35 + 0.2 * pulse), 1,
      Blend.additive, 0.45)
    Quads.shape(r, Shape.ring, cx, cy, (440 + 30 * pulse) * grow, (530 + 30 * pulse) * grow, GOLD, 0.75 + 0.25 * pulse,
      Blend.alpha, 0.07)
    // Ripples, one after another.
    for (let k = 0; k < 2; k++) {
      const u = fract(1.2 * t + 0.5 * k)
      Quads.shape(r, Shape.ring, cx, cy, (440 + 360 * u) * grow, (530 + 360 * u) * grow,
        Color.withAlphaInto(turnTint, glow, 0.8 * (1 - u)), 1, Blend.alpha, 0.05)
    }
  }
  const n = 12
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 2.2 * d.clock
    // The near half (sin > 0) in front of her.
    if (Math.sin(a) > 0 !== front) continue
    const qx = cx + Math.cos(a) * 250 * grow
    const qy = cy + Math.sin(a) * 70 + 40 * Math.sin(3 * d.clock + i)
    const tw = 0.7 + 0.3 * Math.sin(7 * d.clock + i)
    Quads.shape(r, Shape.glow, qx, qy, 90 * tw, 90 * tw, Color.withAlphaInto(turnTint, i % 2 === 0 ? glow : GOLD, 0.7), 1,
      Blend.additive)
    Quads.shape(r, Shape.sparkle, qx, qy, 110 * tw, 110 * tw, i % 2 === 0 ? Color.WHITE : GOLD, 0.95, Blend.additive, 0,
      2 * d.clock)
  }
  if (!front) return
  const sx = p.x
  const sy = p.y - 450 - 30 * Math.abs(Math.sin(4 * t))
  const s = (150 + 18 * pulse) * grow
  Quads.shape(r, Shape.glow, sx, sy, 2.6 * s, 2.6 * s, GOLD, 0.5 + 0.3 * pulse, Blend.additive)
  Quads.shape(r, Shape.star, sx, sy, s, s, GOLD, 1, Blend.alpha, 0, 0.3 * Math.sin(2 * t))
  Quads.shape(r, Shape.sparkle, sx - 0.25 * s, sy - 0.25 * s, 0.6 * s * pulse, 0.6 * s * pulse, TURN_SPARKLE, 1, Blend.additive)
}

const DAZE_STAR = Color.rgb(255, 220, 80)

/** Knocked out: stars (and the painted dizzy ring) circling its head, light spilling out. */
function drawDaze(d: DragonStory, r: Quads.Quads): void {
  const dr = d.dragon
  FightDragon.chest(dr, chestB)
  const ex = chestB.x - 0.3 * FightDragon.Tuning.width * dr.size * (dr.facing < 0 ? 1 : -1)
  const ey = chestB.y - 160 * dr.size
  const fade = 1 - dr.fade
  const battle = d.battle
  if (battle !== null && battle.koStars.length > 0) {
    const f = battle.koStars[Math.trunc(f32(d.clock * 6)) % battle.koStars.length]
    CloudsArt.atlasPart(r, battle.texture, f, ex, ey, 520 * dr.size, null, 0, Color.WHITE, fade)
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 4 * d.clock
      Quads.shape(r, Shape.star, ex + Math.cos(a) * 200 * dr.size, ey + Math.sin(a) * 60 * dr.size, 70, 70, DAZE_STAR, fade,
        Blend.alpha, 0, 3 * d.clock)
    }
  }
  if (battle === null || battle.defeatBursts.length === 0 || !(d.phaseTime < f32(1.2))) return
  const n = battle.defeatBursts.length
  const f = battle.defeatBursts[Math.min(n - 1, Math.trunc(f32(f32(d.phaseTime / f32(1.2)) * n)))]
  CloudsArt.atlasPart(r, battle.texture, f, chestB.x, chestB.y, 1500, null, 0, Color.WHITE, 1 - d.phaseTime / 1.2)
}

const thingFeet: Vec2 = { x: 0, y: 0 }

/** A thing on its dandypuff. */
function drawChoice(d: DragonStory, r: Quads.Quads, c: Choice): void {
  thingAt(d, c, thingFeet)
  const fade = c.away >= 0 ? 1 - sat(c.away / 1.2) : 1
  if (!(fade > 0.01)) return
  // The stalk runs down behind it (both of a pair, stacked) to the middle of the lowest.
  const s = Tuning.thingScale
  SkySights.hang(c.sight, true, hang)
  BattleFriends.drawDandypuff(r, d.things, d.battle, thingFeet.x, thingFeet.y - hang.hold * s, Tuning.thingPuff, d.clock + c.slot,
    fade, (hang.top - hang.hold) * s + Tuning.puffClear)
  SkySights.draw(r, c.sight, thingFeet.x, thingFeet.y, s, fade, d.clock, d.sightArt, true)
}

/** The dandypuff catching (and carrying) someone who fell. */
function drawFallPuff(d: DragonStory, r: Quads.Quads, f: SkyFall.SkyFall | null): void {
  if (f === null || !SkyFall.puffShows(f)) return
  BattleFriends.drawDandypuff(r, d.things, d.battle, f.puff.x, f.puff.y, 0.9, d.clock, f.stage === 'dropping' ? sat(f.time * 3) : 1)
}
