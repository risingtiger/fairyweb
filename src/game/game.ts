// Port of FairyWings/Game/Game.swift
import * as ParticlePool from '../engine/fx/particlePool'
import * as InputState from '../engine/input/inputState'
import type * as Pointer from '../engine/input/pointer'
import { clamp, f32, f32Add, f32Sub, fract, lerp, smooth, TAU } from '../engine/core/math'
import * as Terrain from '../engine/physics/terrain'
import * as Camera from '../engine/render/camera'
import * as Color from '../engine/render/color'
import * as ParallaxBackground from '../engine/render/parallaxBackground'
import * as Quads from '../engine/render/quads'
import { Blend, Shape } from '../engine/render/shape'
import * as HudModel from '../hud/hudModel'
import * as Npc from './actors/npc'
import * as Player from './actors/player'
import * as Sidekick from './actors/sidekick'
import * as StarFace from './actors/starFace'
import * as AudioAdapters from './adapters/audioAdapters'
import * as CeremonyAdapters from './adapters/ceremonyAdapters'
import * as CeremonyFairy from './adapters/ceremonyFairy'
import * as CeremonyWardrobe from './adapters/ceremonyWardrobe'
import * as CeremonyWingCharm from './adapters/ceremonyWingCharm'
import * as SoundBankPlayer from './adapters/soundBankPlayer'
import * as TwinkleReactor from './adapters/twinkleReactor'
import * as Assets from './assets'
import * as CloudsArt from './clouds/cloudsArt'
import * as SkyAtlas from './clouds/skyAtlas'
import type * as AudioMix from './config/audioMix'
import * as Controls from './config/controls'
import * as BetweenWorlds from './fx/betweenWorlds'
import * as Ceremony from './fx/ceremony'
import * as Effects from './fx/effects'
import * as ObjectArt from './fx/objectArt'
import * as Party from './fx/party'
import type * as SpectacleProtocols from './fx/spectacleProtocols'
import * as StarOrbs from './fx/starOrbs'
import type * as GameAudio from './gameAudio'
import type * as PhraseChoice from './pool/phraseChoice'
import * as SkySightArt from './pool/skySightArt'
import type * as FlightAbility from './prizes/flightAbility'
import * as WingCharm from './prizes/wingCharm'
import * as Wings from './prizes/wings'
import * as WingStyle from './prizes/wingStyle'
import * as ReadingQuest from './quest/readingQuest'
import * as Story from './quest/story'
import type * as VoiceCues from './quest/voiceCues'
import * as MeadowArt from './reading/meadowArt'
import * as LeftWall from './world/leftWall'
import * as Level from './world/level'
import * as LevelExit from './world/levelExit'
import * as ObstacleCourse from './world/obstacleCourse'
import * as SideWalls from './world/sideWalls'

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
  // Private state.
  /** The renderer paints the icons and hearts with `objectArt` (set on the first frame). */
  skinsInstalled: boolean
  tookOffBefore: boolean
  charmTrailClock: number
  /** The level's flags, read every step. */
  readonly hasCourse: boolean
  readonly hasElf: boolean
  /** The game's conformances, made once (`playerEvents`, `courseEvents`, `storyEvents`). */
  readonly events: Conformances
  /** Kept records the step and the frame fill (Swift's local values). */
  readonly scratch: Scratch
  /** What the parallax background draws beneath the ground: the course's gap views (made once). */
  readonly drawBeneath: (r: Quads.Quads) => void
}

/** The game as its player's, its course's and its story's events (made once at load). */
type Conformances = {
  player: Player.PlayerEvents | null
  course: ObstacleCourse.CourseEvents | null
  story: Story.StoryEvents | null
}

/** The values Swift kept on the stack in `step` and `render`, kept here so nothing allocates. */
type Scratch = {
  /** The view before and after the camera follows her this step. */
  readonly before: Camera.CameraView
  readonly after: Camera.CameraView
  /** This frame's interpolated view (also what `drawBeneath` reads). */
  readonly frame: Camera.CameraView
  /** What the story sees this step. */
  readonly questView: Story.QuestView
  /** The game's camera target, and the story's adjusted one. */
  readonly target: Camera.CameraTarget
  readonly storyTarget: Camera.CameraTarget
}
/** The burst of colours warning she's about to drop (alphas given at each draw). */
const WARN_HALO = Color.rgb(255, 186, 70)
const WARN_RING_OUT = Color.rgb(255, 196, 70)
const WARN_RING_IN = Color.rgb(236, 80, 200)
const WARN_SPARKLE = Color.rgb(255, 190, 60)
const WARN_SPARKLE_CORE = Color.rgb(255, 250, 230)

function makeView(): Camera.CameraView {
  return { x: 0, y: 0, width: 0, height: 0 }
}

function makeTarget(): Camera.CameraTarget {
  return { x: 0, y: 0, vx: 0, facing: 1, frozen: false, flying: false, ceremonyY: null }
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
  const terrain = Terrain.create()
  const effects = Effects.create()
  const wall = LeftWall.create()
  const pictureArt = SkySightArt.load(assets)
  const course = ObstacleCourse.create(level.course, terrain)
  const sideWalls = level.playfield === null ? null : SideWalls.create(level.playfield)

  const fairy = assets.fairy !== null ? Player.createSheet(assets.fairy) : Player.create()
  Player.reset(fairy, level.playerStart.x, level.playerStart.y, level.playerFacing)
  fairy.ceilingY = level.worldCeiling
  const elf = assets.elfIdle !== null && assets.elfMoves !== null
    ? Npc.createSheets(level.elfStart.x, level.elfFacing, terrain, assets.elfIdle, assets.elfMoves)
    : Npc.create(level.elfStart.x, level.elfFacing, terrain)
  const star = Sidekick.create(assets.star)
  Sidekick.reset(star, fairy)
  const wardrobeOfWings = Wings.create(assets.wingArts)
  for (const id of level.startWings) Wings.earn(wardrobeOfWings, id)
  const charms = makeCharms(level, wardrobeOfWings)

  const party = Party.create(effects)
  const audio = assets.audio
  const sfx = audio?.sfx ?? null
  const soundPlayer = sound ?? (sfx === null ? null : SoundBankPlayer.soundPlayer(sfx))
  const exit = LevelExit.create(level.exit, effects, soundPlayer)
  // Painted islands and clouds where the level has them (the meadow; stand-ins without).
  const meadowArt = MeadowArt.create(Assets.atlas(assets, MeadowArt.atlas))
  course.art = meadowArt
  exit.islandArt = meadowArt
  const objectArt = ObjectArt.create(assets.objects)
  exit.door.art = objectArt
  const things = SkyAtlas.create(Assets.atlas(assets, CloudsArt.things))
  if (things !== null) course.cloudArt = { texture: things.texture, frames: SkyAtlas.frames(things, 'cloud-puffy-') }

  const setup: Story.StorySetup = {
    level, assets, player: fairy, elf, star, wings: wardrobeOfWings, terrain, course, wall, charms, exit, effects, party,
    sound: soundPlayer, voice: voice ?? (audio === null ? null : AudioAdapters.voicePlayer(audio.voice)), phrase,
  }
  // NOTE: Swift stopped with a message for a story id `StoryFactory` didn't know; here every level
  // carries its own `makeStory`, so there is no unknown id to stop on.
  const made = (makeStory ?? level.makeStory)(setup)
  const camera = made.makeCamera(level)
    ?? Camera.levelCamera(Camera.create(level.playerStart.x, level.restY, level.cameraTopLimit))

  const ceremonyFairy = CeremonyFairy.create(fairy)
  const wardrobe = CeremonyWardrobe.create(wardrobeOfWings)
  const twinkle = TwinkleReactor.create(star)
  const swirl = made.starSwirl()
  const ceremony = Ceremony.create(effects, CeremonyFairy.ceremonyPlayer(ceremonyFairy),
    CeremonyWardrobe.ceremonyWings(wardrobe), swirl === null ? null : CeremonyAdapters.ceremonyOrbs(swirl),
    TwinkleReactor.reactor(twinkle), soundPlayer)

  const scratch: Scratch = {
    before: makeView(), after: makeView(), frame: makeView(), questView: { x: 0, y: 0, width: 0, height: 1080 },
    target: makeTarget(), storyTarget: makeTarget(),
  }
  const hasCourse = Level.hasCourse(level)
  const game: Game = {
    level, hud, terrain, course, wall, sideWalls, exit, objectArt, camera, background: assets.background,
    player: fairy, elf, star, wings: wardrobeOfWings, charms, effects, party, ceremony, story: made,
    readingQuest: ReadingQuest.fromStory(made), audio, sound: soundPlayer, ceremonyFairy, wardrobe, twinkle,
    featuredCharm: null, onOutcome: null, outcome: null, aspect: Tuning.defaultAspect, time: 0, quietTime: 0,
    pictureArt, skinsInstalled: false, tookOffBefore: false, charmTrailClock: 0, hasCourse, hasElf: level.hasElf,
    events: { player: null, course: null, story: null }, scratch,
    drawBeneath: (r) => {
      if (hasCourse) ObstacleCourse.drawBeneath(course, r, scratch.frame)
    },
  }
  wire(game)
  if (hud !== null && hud.levelReadingMode !== made.readingMode()) hud.levelReadingMode = made.readingMode()
  made.start(game)
  syncWingBadge(game)
  return game
}

/** The wing charms floating over the start: one per `CharmStart` whose style exists. */
function makeCharms(level: Level.Level, wings: Wings.Wings): WingCharm.WingCharm[] {
  const charms: WingCharm.WingCharm[] = []
  for (const c of level.charms) {
    const style = WingStyle.named(c.style)
    if (style !== null) charms.push(WingCharm.create(style, c.x, c.y, Wings.art(wings, style), true))
  }
  return charms
}

/** Wiring (callbacks made once, here). */
function wire(game: Game): void {
  game.events.player = makePlayerEvents(game)
  game.events.course = makeCourseEvents(game)
  game.events.story = makeStoryEvents(game)
  game.player.events = game.events.player
  game.course.events = game.events.course
  const fx = game.effects
  game.wings.onFlap = (x, y, facing) => ParticlePool.spray(fx.particles, x, y, Effects.Recipe.flapGlitter, 1, facing)
  game.star.onTrail = (x, y) => Effects.trail(fx, x, y)
  for (const c of game.charms) c.onCollected = (charm) => charmCollected(game, charm)
  game.exit.onThrough = () => finish(game, 'completed')
}

/** The view the camera shows now (latest step), world units, into `out`. Frame path. */
export function view(game: Game, out: Camera.CameraView): Camera.CameraView {
  return game.camera.frame(1, game.aspect, out)
}

/** The touch controls are up. */
export function padShown(game: Game): boolean {
  return !game.player.still || game.story.wantsPad()
}

/** Width of the view, world units. */
export function viewWidth(game: Game): number {
  return 1080 * game.aspect
}

/**
 * What her worn wings let her do in this level: the level's `flight` while she wears any
 * (when it has one), else the pair's own; null with none worn.
 */
export function flight(game: Game): FlightAbility.FlightAbility | null {
  if (!game.wings.worn) return null
  return game.level.flight ?? Wings.flight(game.wings)
}

// Step

/**
 * One fixed step (`now` the sim clock, seconds). `input` is the action state (null: no controls,
 * e.g. physics tests); `aim` the reading finger in screen space (null: nothing points).
 */
export function step(
  game: Game, dt: number, now: number, input: InputState.InputState | null, aim: Pointer.PointerAim | null,
): void {
  const { player, story, scratch } = game
  game.time += dt
  const before = view(game, scratch.before)

  story.beforePlayer(dt)
  if (game.hasCourse) ObstacleCourse.update(game.course, dt)
  LevelExit.update(game.exit, dt)
  Player.setFlight(player, flight(game))
  Player.step(player, dt, now, input, game.terrain)
  if (game.hasCourse) ObstacleCourse.rescue(game.course, player, dt)
  story.afterPlayer(dt)
  stepWalls(game, before.width, dt)
  if (input !== null && InputState.take(input, Controls.Action.wings, now, Controls.Buffer.wings)) cycleWings(game)
  Wings.update(game.wings, dt, player)
  CeremonyWardrobe.update(game.wardrobe, dt)
  Sidekick.update(game.star, dt, player)
  for (let i = 0; i < game.charms.length; i++) WingCharm.update(game.charms[i]!, dt, player)
  trailFlyingCharms(game, dt)
  story.update(dt, now, Story.setQuestViewCamera(scratch.questView, before), aim, input)
  LevelExit.direct(game.exit, player, dt)
  // The elf's behaviours (walk, follow, lead, hop…) ran in the story just now; updating him
  // after them shows what they asked for this step, not the next one.
  game.quietTime = player.idleTime === 0 || aim !== null ? 0 : f32Add(game.quietTime, dt)
  game.elf.herIdle = game.quietTime
  if (game.hasElf) Npc.update(game.elf, dt)
  Effects.headAt(game.effects, player.x, player.y)
  Effects.update(game.effects, dt)
  game.camera.update(dt, story.cameraTarget(fillTarget(game), scratch.storyTarget))
  const after = view(game, scratch.after)
  Effects.updateMotes(game.effects, dt, after)
  Ceremony.update(game.ceremony, dt, after.x, after.y, after.width, after.height)
  Party.update(game.party, dt, after)
}

/** The playfield's walls, or the meadow's left wall that follows her (the view width from before the step). */
function stepWalls(game: Game, viewWidthBefore: number, dt: number): void {
  if (game.sideWalls !== null) {
    SideWalls.update(game.sideWalls, game.player, dt)
    return
  }
  LeftWall.update(game.wall, game.player, viewWidthBefore, dt)
}

/** The game's camera target: her feet, speed and facing, the reading freeze, flight, the ceremony's framing. */
function fillTarget(game: Game): Camera.CameraTarget {
  const p = game.player
  const t = game.scratch.target
  t.x = p.x
  t.y = p.y
  t.vx = p.vx
  t.facing = p.facing
  t.frozen = p.still
  t.flying = p.flying || p.levitating
  t.ceremonyY = Ceremony.cameraY(game.ceremony)
  return t
}

/** Wings fluttering away to hide leave a sparkly trail. */
function trailFlyingCharms(game: Game, dt: number): void {
  game.charmTrailClock = f32Sub(game.charmTrailClock, dt)
  if (game.charmTrailClock > 0) return
  game.charmTrailClock = f32Add(game.charmTrailClock, Tuning.charmTrailEvery)
  if (game.charmTrailClock < 0) game.charmTrailClock = f32(Tuning.charmTrailEvery)
  for (let i = 0; i < game.charms.length; i++) {
    const c = game.charms[i]!
    if (c.flying && !c.hidden) Effects.trail(game.effects, c.x, WingCharm.currentY(c))
  }
}

// Render

/**
 * Draws the frame back to front (ARCHITECTURE "Draw order", spec 11.6, with the story's
 * slots). Ends in the screen view; the app draws the touch pad after. Keeps the view's aspect.
 */
export function render(game: Game, r: Quads.Quads, alpha: number): void {
  if (!game.skinsInstalled) {
    ObjectArt.installSkins(game.objectArt, r)
    game.skinsInstalled = true
  }
  game.aspect = Quads.screenWidth(r) / 1080
  const v = game.camera.frame(alpha, game.aspect, game.scratch.frame)
  if (LevelExit.inBetween(game.exit)) {
    renderBetween(game, r, v, alpha)
    return
  }
  r.clearColor = game.level.skyColor
  const { story, player } = game

  // The story's backdrop, or sky → hills → forest → (sky and far clouds down the gaps) → ground.
  if (!story.drawBackdrop(r, v, alpha)) ParallaxBackground.draw(game.background, r, v, game.course.gaps, game.drawBeneath)
  Quads.setViewCamera(r, v)
  if (game.hasCourse) ObstacleCourse.drawBehind(game.course, r, v, alpha)
  LevelExit.drawBehind(game.exit, r, v, alpha)
  Party.drawBehind(game.party, r, v, alpha)
  const featured = Ceremony.busy(game.ceremony) ? (game.featuredCharm?.charm ?? null) : null
  for (let i = 0; i < game.charms.length; i++) {
    const c = game.charms[i]!
    if (c !== featured) WingCharm.draw(c, r, alpha)
  }
  story.drawWorld(r, v, alpha)
  if (game.hasElf) {
    Npc.drawShadow(game.elf, r, alpha)
    Npc.draw(game.elf, r, alpha)
  }
  Ceremony.drawBehind(game.ceremony, r, v, alpha)
  if (featured !== null) WingCharm.draw(featured, r, alpha)

  const stars = story.starSwirl()
  Player.updatePose(player, alpha, Wings.bodyLift(game.wings, player))
  Player.drawShadow(player, r, game.terrain)
  Sidekick.updatePose(game.star, alpha)
  if (stars !== null) StarOrbs.draw(stars, r, alpha, 'back')
  Sidekick.draw(game.star, r)
  const warning = flightWarning(game)
  if (warning > 0) drawFlightWarningBehind(game, r, warning)
  if (!player.hidden) Wings.draw(game.wings, r, player, game.wardrobe.flash)
  Player.drawBody(player, r)
  if (warning > 0) drawFlightWarningFront(game, r, warning)
  if (game.hasCourse) ObstacleCourse.drawFront(game.course, r, v)
  story.drawFront(r, v, alpha)
  if (stars !== null) StarOrbs.draw(stars, r, alpha, 'front')
  drawWalls(game, r, v)
  Effects.draw(game.effects, r)
  Ceremony.drawFront(game.ceremony, r, v, alpha)
  Party.drawFront(game.party, r, v, alpha)
  LevelExit.drawFlash(game.exit, r, v)

  // Screen space: the story's (the meadow: the sentence's backdrop → the wand stream → the
  // sentence).
  Quads.setView(r, 0, 0, Quads.screenWidth(r), 1080)
  story.drawScreen(r, alpha)
}

function drawWalls(game: Game, r: Quads.Quads, v: Camera.CameraView): void {
  if (game.sideWalls !== null) {
    SideWalls.draw(game.sideWalls, r, v, game.player.pose.x)
    return
  }
  LeftWall.draw(game.wall, r, v, game.player.pose.x)
}

// About to drop

/**
 * 0 normally; while she flies on limited wings with less than `Tuning.warnBelow` seconds
 * left, rises from just above 0 to 1 as the flight runs out.
 */
export function flightWarning(game: Game): number {
  const p = game.player
  if (!p.flying) return 0
  const d = flight(game)?.duration ?? null
  if (d === null || !(d > 0) || !(p.flightLeft < Tuning.warnBelow)) return 0
  return Math.max(0.001, 1 - p.flightLeft / Tuning.warnBelow)
}

/**
 * The warning's beat: 0…1, a new pulse at each 0, quicker as the flight runs out. It centres on
 * her middle on this frame's pose: (pose.x, pose.feetY − `Tuning.warnHeight`).
 */
function warningBeat(game: Game, u: number): number {
  return fract(game.time * (Tuning.warnRate + Tuning.warnRateRise * u))
}

/** Behind her: a warm halo breathing with the beat and rings of light pulsing outward. */
function drawFlightWarningBehind(game: Game, r: Quads.Quads, u: number): void {
  const cx = game.player.pose.x
  const cy = game.player.pose.feetY - Tuning.warnHeight
  const beat = warningBeat(game, u)
  const breathe = 0.5 + 0.5 * Math.cos(TAU * beat)
  const fadeIn = Math.min(1, 6 * u)
  Quads.shape(r, Shape.glow, cx, cy, 480, 540, WARN_HALO, (0.22 + 0.25 * u) * breathe * fadeIn, Blend.alpha, 0.5)
  // Solid rings (an additive one washes out against a bright sky): gold outside, pink in.
  const size = lerp(260, 620, smooth(beat))
  Quads.shape(r, Shape.ring, cx, cy, size, 1.12 * size, WARN_RING_OUT, 0.95 * (1 - beat) * fadeIn, Blend.alpha, 0.16)
  const inner = lerp(200, 440, smooth(beat))
  Quads.shape(r, Shape.ring, cx, cy, inner, 1.12 * inner, WARN_RING_IN, 0.8 * (1 - beat) * fadeIn, Blend.alpha, 0.18)
}

/** In front of her: sparkles circling her, brighter and quicker as the flight runs out. */
function drawFlightWarningFront(game: Game, r: Quads.Quads, u: number): void {
  const cx = game.player.pose.x
  const cy = game.player.pose.feetY - Tuning.warnHeight
  const beat = warningBeat(game, u)
  const fadeIn = Math.min(1, 6 * u)
  const spin = game.time * (2.4 + 2.6 * u)
  for (let i = 0; i < 6; i++) {
    const a = spin + i / 6 * TAU
    const twinkle = 0.55 + 0.45 * Math.cos(TAU * (beat + i / 6))
    const size = (70 + 40 * u) * twinkle
    const x = cx + Math.cos(a) * 170
    const y = cy + Math.sin(a) * 210
    Quads.shape(r, Shape.sparkle, x, y, size, size, WARN_SPARKLE, 0.95 * fadeIn, Blend.alpha, 0, 2 * spin + i)
    Quads.shape(r, Shape.sparkle, x, y, 0.6 * size, 0.6 * size, WARN_SPARKLE_CORE, fadeIn, Blend.additive, 0, 2 * spin + i)
  }
}

/**
 * Through the door: the level is gone; the space between worlds, then her (with Twinkle and
 * the stars she earned), the effects, and the fading flash.
 */
function renderBetween(game: Game, r: Quads.Quads, v: Camera.CameraView, alpha: number): void {
  const player = game.player
  r.clearColor = BetweenWorlds.Tuning.space
  Quads.setViewCamera(r, v)
  LevelExit.drawBetween(game.exit, r, v, alpha)
  const stars = game.story.starSwirl()
  Player.updatePose(player, alpha, Wings.bodyLift(game.wings, player))
  Sidekick.updatePose(game.star, alpha)
  if (stars !== null) StarOrbs.draw(stars, r, alpha, 'back')
  Sidekick.draw(game.star, r)
  Wings.draw(game.wings, r, player, game.wardrobe.flash)
  Player.drawBody(player, r)
  if (stars !== null) StarOrbs.draw(stars, r, alpha, 'front')
  Effects.draw(game.effects, r)
  LevelExit.drawFlash(game.exit, r, v)
}

// Wings

/**
 * The wings button / E (spec 10.10): the next pair she owns, then put away, then round
 * again, with a poof. Ignored during the ceremony.
 */
export function cycleWings(game: Game): void {
  if (Ceremony.busy(game.ceremony) || !Wings.cycle(game.wings)) return
  wingPoof(game)
  syncWingBadge(game)
}

/** The poof as wings come or go: behind and above her feet. */
function wingPoof(game: Game): void {
  const p = game.player
  Effects.poof(game.effects, p.x - p.facing * Tuning.poofBehind, p.y - Tuning.poofAbove)
}

/** She earns a pair of wings: into the wardrobe and on, and the HUD badge shows it. */
export function earnWings(game: Game, id: string): void {
  Wings.earn(game.wings, id)
  syncWingBadge(game)
}

/**
 * A charm touched her outside the ceremony (none can in the meadow: they are locked; kept
 * for later levels): she takes the wings with a poof and Twinkle spins and cheers.
 */
function charmCollected(game: Game, charm: WingCharm.WingCharm): void {
  if (Ceremony.busy(game.ceremony) && game.featuredCharm?.charm === charm) return // the ceremony hands it over
  if (Wings.earn(game.wings, charm.style.id)) wingPoof(game)
  Sidekick.react(game.star, StarFace.StarFace.spin, 1.1, StarFace.StarFace.cheer, 1.2)
  syncWingBadge(game)
}

/** The wings touched her in the ceremony (or 6 s passed): they're hers, worn. */
function ceremonyCollected(game: Game, charm: WingCharm.WingCharm): void {
  WingCharm.collect(charm)
  earnWings(game, charm.style.id)
}

/** Puts the wing badge in step with the wardrobe. */
export function syncWingBadge(game: Game): void {
  const hud = game.hud
  if (hud === null) return
  const wings = game.wings
  const name = wings.owned.length === 0 ? '' : (Wings.style(wings)?.name ?? '')
  if (hud.wingName !== name) hud.wingName = name
  if (hud.wingsWorn !== wings.worn) hud.wingsWorn = wings.worn
}

/** The flight meter for limited wings while worn (−1 hides it). Call every frame. */
export function flightGauge(game: Game): number {
  const d = flight(game)?.duration ?? null
  if (d === null || !(d > 0)) return -1
  return Player.flightFraction(game.player)
}

/**
 * Patches the HUD with what changes frame to frame (talking, whether the reading can be
 * skipped, the flight meter, the ending's fade). Call once per displayed frame.
 */
export function syncHud(game: Game): void {
  const hud = game.hud
  if (hud === null) return
  const story = game.story
  const talking = story.talking()
  if (hud.talking !== talking) hud.talking = talking
  const canSkipReading = story.canSkipReading()
  if (hud.canSkipReading !== canSkipReading) hud.canSkipReading = canSkipReading
  HudModel.setFlight(hud, flightGauge(game))
  const ending = story.ending()
  if (hud.ending !== ending) hud.ending = ending
  const whiteout = story.whiteout()
  if (hud.whiteout !== whiteout) hud.whiteout = whiteout
}

// StoryEvents

export function storyStars(game: Game, count: number, goal: number): void {
  const hud = game.hud
  if (hud === null) return
  if (hud.starGoal !== goal) HudModel.setStarGoal(hud, goal)
  if (hud.stars !== count) HudModel.setStars(hud, count)
}

export function storySentence(game: Game, id: string, locked: boolean): void {
  const hud = game.hud
  if (hud === null) return
  if (hud.sentenceId !== id) hud.sentenceId = id
  if (hud.sentenceLocked !== locked) hud.sentenceLocked = locked
}

/** The purple charm emerges at (x, y) and the ceremony gives it to her; `done` once it's over. */
export function storyWingsFound(game: Game, x: number, y: number, done: () => void): void {
  const charm = game.charms.find((c) => c.style.id === WingStyle.purple.id) ?? null
  if (charm === null) {
    earnWings(game, WingStyle.purple.id)
    done()
    return
  }
  WingCharm.emerge(charm, x, y, ReadingQuest.Tuning.wingsRiseTo)
  const given = CeremonyWingCharm.create(charm, game.player)
  game.featuredCharm = given
  Ceremony.start(game.ceremony, CeremonyWingCharm.ceremonyCharm(given), () => ceremonyCollected(game, charm), () => {
    game.featuredCharm = null
    done()
  })
}

/** The exit appears ahead of her (the level's exit placement must be 'ahead'). */
export function storyShowExit(game: Game): void {
  if (game.level.exit.placement !== 'ahead') {
    throw new Error(`Level ${game.level.id} places its exit where the story says: call storyShowExitAt(x, y)`)
  }
  LevelExit.appear(game.exit, game.player.x, game.terrain)
}

/** The exit appears at (x, y) (the level's exit placement must be 'story'). Swift `storyShowExit(at:)`. */
export function storyShowExitAt(game: Game, x: number, y: number): void {
  if (game.level.exit.placement !== 'story') {
    throw new Error(`Level ${game.level.id} places its exit ahead of her: call storyShowExit()`)
  }
  LevelExit.appearAt(game.exit, x, y, game.terrain)
}

export function storyEnded(game: Game): void {
  finish(game, 'completed')
}

/** The level is over (once). */
function finish(game: Game, outcome: Story.LevelOutcome): void {
  if (game.outcome !== null) return
  game.outcome = outcome
  game.onOutcome?.(outcome)
}

/** The game as its story's `StoryEvents` (the conformance; a story's `start` keeps it). Event time. */
export function storyEvents(game: Game): Story.StoryEvents {
  return game.events.story ?? makeStoryEvents(game)
}

function makeStoryEvents(game: Game): Story.StoryEvents {
  return {
    storyStars: (count, goal) => storyStars(game, count, goal),
    storySentence: (id, locked) => storySentence(game, id, locked),
    storyWingsFound: (x, y, done) => storyWingsFound(game, x, y, done),
    storyShowExit: () => storyShowExit(game),
    storyShowExitAt: (x, y) => storyShowExitAt(game, x, y),
    storyEnded: () => storyEnded(game),
  }
}

// PlayerEvents (spec 10.3, 12.2, 5.2)

export function playerJumped(game: Game, player: Player.Player): void {
  Effects.jumped(game.effects, player.x, player.y)
  play(game, 'jump')
}

export function playerLanded(game: Game, player: Player.Player, impact: number): void {
  Effects.landed(game.effects, player.x, player.y, impact)
  const hard = clamp((impact - Tuning.landSoft) / Tuning.landRange, 0, 1)
  play(game, 'landStep', 0.45 + 0.55 * hard)
  play(game, 'land', hard, 1.1 - 0.2 * hard)
}

export function playerStepped(game: Game, player: Player.Player, running: boolean): void {
  Effects.stepped(game.effects, player.x, player.y, player.facing, running)
  play(game, running ? 'run' : 'step')
}

export function playerAttacked(game: Game, player: Player.Player, tipX: number, tipY: number): void {
  Effects.attacked(game.effects, tipX, tipY, player.facing)
  play(game, 'attack')
  Sidekick.react(game.star, StarFace.StarFace.twinkle, 0.5)
  game.story.attacked(player.facing)
}

export function playerCaptured(game: Game, player: Player.Player, tipX: number, tipY: number): void {
  Effects.capture(game.effects, tipX, tipY, player.facing)
  if (LevelExit.tryOpen(game.exit, player)) {
    Sidekick.react(game.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 1.5)
    return
  }
  play(game, 'toss', 0.5, 1.25)
  game.story.captured(player.facing)
}

export function playerCast(game: Game, player: Player.Player, tipX: number, tipY: number): void {
  Effects.cast(game.effects, tipX, tipY, player.facing)
  Sidekick.react(game.star, StarFace.StarFace.cheer, 0.8)
}

export function playerHurt(game: Game, _player: Player.Player, headX: number, headY: number): void {
  Effects.hurt(game.effects, headX, headY)
  play(game, 'hurt')
  Sidekick.react(game.star, StarFace.StarFace.ouch, 0.9)
}

export function playerTookOff(game: Game, player: Player.Player): void {
  Effects.tookOff(game.effects, player.x, player.y)
  if (game.tookOffBefore) Sidekick.react(game.star, StarFace.StarFace.happy, 0.4)
  else Sidekick.react(game.star, StarFace.StarFace.cheer, 1.0)
  game.tookOffBefore = true
}

export function playerTired(game: Game, player: Player.Player): void {
  Effects.wingsTired(game.effects, player.x, player.y, player.facing)
  Sidekick.react(game.star, StarFace.StarFace.curious, 0.9)
}

/** The game as its player's `PlayerEvents` (the conformance). Load time. */
export function playerEvents(game: Game): Player.PlayerEvents {
  return game.events.player ?? makePlayerEvents(game)
}

function makePlayerEvents(game: Game): Player.PlayerEvents {
  return {
    playerJumped: (player) => playerJumped(game, player),
    playerLanded: (player, impact) => playerLanded(game, player, impact),
    playerStepped: (player, running) => playerStepped(game, player, running),
    playerAttacked: (player, tipX, tipY) => playerAttacked(game, player, tipX, tipY),
    playerCaptured: (player, tipX, tipY) => playerCaptured(game, player, tipX, tipY),
    playerCast: (player, tipX, tipY) => playerCast(game, player, tipX, tipY),
    playerHurt: (player, headX, headY) => playerHurt(game, player, headX, headY),
    playerTookOff: (player) => playerTookOff(game, player),
    playerTired: (player) => playerTired(game, player),
  }
}

// CourseEvents (spec 2.6)

export function courseCaught(game: Game, x: number, y: number): void {
  Effects.poof(game.effects, x, y - Tuning.rescuePoofAbove)
  play(game, 'toss', 0.6, 0.85)
  Sidekick.react(game.star, StarFace.StarFace.curious, 1.2)
}

export function courseRescueTrail(game: Game, x: number, y: number): void {
  Effects.trail(game.effects, x, y)
}

/** The game as its course's `CourseEvents` (the conformance). Load time. */
export function courseEvents(game: Game): ObstacleCourse.CourseEvents {
  return game.events.course ?? makeCourseEvents(game)
}

function makeCourseEvents(game: Game): ObstacleCourse.CourseEvents {
  return {
    courseCaught: (x, y) => courseCaught(game, x, y),
    courseRescueTrail: (x, y) => courseRescueTrail(game, x, y),
  }
}

function play(game: Game, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  game.sound?.play(name, volume, rate)
}
