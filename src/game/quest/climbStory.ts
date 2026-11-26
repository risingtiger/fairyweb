// Port of FairyWings/Game/Quest/ClimbStory.swift
// The story record is wrapped into the game's protocols once, at load: `story` (`Story`),
// `clueStage`, `climbReadingEvents`, `climbEvents` and `exitPlatformDrawer`. `create` makes those it
// wires itself (the course's events, the reading's stage and events); `start` sets the exit's
// platform drawer.
import * as Bundle from '../../engine/core/bundle'
import * as GameLoop from '../../engine/core/gameLoop'
import { f32, f32Add, lerp, sat } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as CeremonyKeepsake from '../adapters/ceremonyKeepsake'
import * as Assets from '../assets'
import * as AtlasPerchPainter from '../climb/atlasPerchPainter'
import * as ClimbCamera from '../climb/climbCamera'
import * as ClimbCourse from '../climb/climbCourse'
import * as ClimbEvents from '../climb/climbEvents'
import * as ClimbLayout from '../climb/climbLayout'
import * as ClimbPlayfield from '../climb/climbPlayfield'
import * as Fallback from '../climb/fallback'
import * as Perch from '../climb/perch'
import type * as PerchLook from '../climb/perchLook'
import * as PipWings from '../climb/pipWings'
import * as TreeArt from '../climb/treeArt'
import * as TreeBackdrop from '../climb/treeBackdrop'
import * as TreeSegments from '../climb/treeSegments'
import * as ClimbReading from '../climbReading/climbReading'
import type * as ClueChallenge from '../climbReading/clueChallenge'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import * as ReadingCast from '../climbReading/readingCast'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkyAtlas from '../clouds/skyAtlas'
import * as AudioMix from '../config/audioMix'
import * as PhonicsSettings from '../config/phonicsSettings'
import * as Ceremony from '../fx/ceremony'
import * as Effects from '../fx/effects'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import * as Game from '../game'
import type * as SkySight from '../pool/skySight'
import * as SkySightArt from '../pool/skySightArt'
import * as ReadingTurn from '../reading/readingTurn'
import type * as Level from '../world/level'
import * as LevelExit from '../world/levelExit'
import * as Tree from '../world/tree'
import * as Story from './story'
import type * as VoiceCues from './voiceCues'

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
export function index(phase: Phase): number {
  return allPhases.indexOf(phase)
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
  // Private state (this module only).
  game: Game.Game | null
  introSaid: boolean
  /** When she finished walking in, story clock seconds. */
  walkedInAt: number
  /** When Pip's line ends, story clock seconds (a Swift `Double`). */
  speakingUntil: number
  lastNow: number
  lastDt: number
  waved: boolean
  ceremonyRunning: boolean
  /** Pip has walked in to his spot. */
  pipWalkedIn: boolean
  /** Pip's line is in the bundle (checked once; it's skipped otherwise). */
  readonly hasWingsLine: boolean
  /** The protocol records, made once. */
  storyRecord: Story.Story | null
  clueStageRecord: ClueProtocols.ClueStage | null
  readingEventsRecord: ClueProtocols.ClimbReadingEvents | null
  climbEventsRecord: ClimbEvents.ClimbEvents | null
  drawerRecord: LevelExit.ExitPlatformDrawer | null
  levelCamera: Camera.LevelCamera | null
  /** Scratch: her chest. */
  readonly point: Vec2
}

/**
 * Builds the tree from `layout` with the level's art (the atlas painter and the stacked backdrop;
 * throws if the tree's art is there but can't be used: it is required on the web; headless assets,
 * with none of it, draw without the tree and the perches). Load time.
 */
export function create(setup: Story.StorySetup, layout: ClimbLayout.ClimbLayout = Tree.climbLayoutTree()): ClimbStory {
  const assets = setup.assets
  const course = ClimbCourse.create(layout, setup.terrain, AtlasPerchPainter.best(assets))
  course.sightArt = SkySightArt.load(assets)
  const reading = ClimbReading.create(ReadingCast.create(setup.player, setup.star, setup.effects, setup.sound))
  const camera = ClimbCamera.create(setup.player.x)
  camera.topLimit = ClimbLayout.cameraTopLimit(layout)
  ClimbCamera.reset(camera, walkInCentre, ClimbCamera.Tuning.restY)
  const segments = TreeSegments.createAssets(assets, layout.crownY, layout.seed)
  if (segments === null && Assets.data(assets, TreeArt.manifest) !== null) {
    throw new Error(`[climb] the tree's art (${TreeArt.sceneFolder}) can't be stacked`)
  }
  const backdrop = TreeBackdrop.create(layout.crownY, layout.seed, assets.background, segments)
  const things = SkyAtlas.create(Assets.atlas(assets, CloudsArt.things))
  if (things !== null) {
    backdrop.cloudArt = { texture: things.texture, frames: SkyAtlas.frames(things, 'cloud-puffy-') }
    const seed = SkyAtlas.frame(things, 'dandelion-seed')
    if (seed !== null) course.fallback.seedArt = { texture: things.texture, frame: seed }
  }
  const wings = PipWings.create(Assets.sheet(assets, TreeArt.pipWings))
  const climb: ClimbStory = {
    layout, course, reading, camera, backdrop, pipWings: wings, keepsake: CeremonyKeepsake.create(wings, setup.player),
    exitLeaf: Perch.create(ClimbLayout.Tuning.exitLook, layout.exitSlot.x, layout.exitSlot.y, 'stable', { kind: 'exit' }, 0, 0,
      Tree.TreeExit.scale, (layout.seed + 903) >>> 0),
    player: setup.player, elf: setup.elf, star: setup.star, effects: setup.effects, sound: setup.sound, voice: setup.voice,
    exit: setup.exit, events: null,
    phase: 'intro', phaseTime: 0, clock: 0, walkedIn: false, introDone: false, holdingForReading: false, stopsFinished: 0,
    rightPicks: 0, wrongPicks: 0, wingsCaught: false, ceremonyFinished: false,
    game: null, introSaid: false, walkedInAt: 0, speakingUntil: -Infinity, lastNow: 0, lastDt: GameLoop.dt, waved: false,
    ceremonyRunning: false, pipWalkedIn: false, hasWingsLine: voiceFileExists(AudioMix.Voice.wingsUpTree.file),
    storyRecord: null, clueStageRecord: null, readingEventsRecord: null, climbEventsRecord: null, drawerRecord: null,
    levelCamera: null, point: { x: 0, y: 0 },
  }
  ClimbCourse.setEvents(course, climbEvents(climb))
  ClimbReading.setStage(reading, clueStage(climb))
  ClimbReading.setEvents(reading, climbReadingEvents(climb))
  return climb
}

/** True if a voice line's recording is in the bundle (optional lines are skipped otherwise). */
function voiceFileExists(name: string): boolean {
  return Bundle.hasAudio(`${AudioMix.Voice.folder}/${name}`)
}

// MARK: The protocol records (made once, at load: they make closures)

/** Filled by `story`: the record it returns, looked up again by `fromStory`. */
const stories = new WeakMap<Story.Story, ClimbStory>()

/** This story as the game's `Story`: every hook it implements, the `Story.withDefaults` rest. */
export function story(climb: ClimbStory): Story.Story {
  if (climb.storyRecord !== null) return climb.storyRecord
  const record = Story.withDefaults({
    start: (game) => start(climb, game),
    update: (dt, now, view, aim, input) => update(climb, dt, now, view, aim, input),
    makeCamera: (level) => makeCamera(climb, level),
    starSwirl: () => starSwirl(climb),
    beforePlayer: (dt) => beforePlayer(climb, dt),
    afterPlayer: (dt) => afterPlayer(climb, dt),
    cameraTarget: (base, out) => cameraTarget(climb, base, out),
    drawBackdrop: (r, view, alpha) => drawBackdrop(climb, r, view, alpha),
    drawWorld: (r, view, alpha) => drawWorld(climb, r, view, alpha),
    drawFront: (r, view, alpha) => drawFront(climb, r, view, alpha),
    drawScreen: (r, alpha) => drawScreen(climb, r, alpha),
    phaseNames: () => phaseNames,
    phaseIndex: () => phaseIndex(climb),
    phaseTime: () => climb.phaseTime,
    talking: () => talking(climb),
    skipTalk: () => skipTalk(climb),
    grownUpOk: () => grownUpOk(climb),
    canSkipReading: () => canSkipReading(climb),
    skipReading: () => skipReading(climb),
    confirmReading: (what) => confirmReading(climb, what),
    ending: () => ending(climb),
    captured: (facing) => captured(climb, facing),
  })
  climb.storyRecord = record
  stories.set(record, climb)
  return record
}

/** The climb behind a `Story` made by `story`, or null (Swift `story as? ClimbStory`; the autopilot uses it). */
export function fromStory(made: Story.Story): ClimbStory | null {
  return stories.get(made) ?? null
}

/** This story as the reading's `ClueStage`. */
export function clueStage(climb: ClimbStory): ClueProtocols.ClueStage {
  if (climb.clueStageRecord !== null) return climb.clueStageRecord
  climb.clueStageRecord = {
    bringCandidates: (stop, looks, target, pictures) => bringCandidates(climb, stop, looks, target, pictures),
    dismissDecoys: (stop) => dismissDecoys(climb, stop),
    lookUp: (amount) => lookUp(climb, amount),
    holdForReading: (on) => holdForReading(climb, on),
  }
  return climb.clueStageRecord
}

/** This story as the reading's `ClimbReadingEvents`. */
export function climbReadingEvents(climb: ClimbStory): ClueProtocols.ClimbReadingEvents {
  if (climb.readingEventsRecord !== null) return climb.readingEventsRecord
  climb.readingEventsRecord = {
    readingStars: (count, goal) => readingStars(climb, count, goal),
    readingSentence: (id, locked) => readingSentence(climb, id, locked),
    readingFinished: (stop) => readingFinished(climb, stop),
  }
  return climb.readingEventsRecord
}

/** This story as the course's `ClimbEvents`. */
export function climbEvents(climb: ClimbStory): ClimbEvents.ClimbEvents {
  if (climb.climbEventsRecord !== null) return climb.climbEventsRecord
  climb.climbEventsRecord = ClimbEvents.withDefaults({
    climbLanded: (perch, impact) => climbLanded(climb, perch, impact),
    climbPerchShakes: (perch) => climbPerchShakes(climb, perch),
    climbPerchBroke: (perch) => climbPerchBroke(climb, perch),
    climbPerchRegrew: (perch) => climbPerchRegrew(climb, perch),
    climbFellOff: (x, y, broke) => climbFellOff(climb, x, y, broke),
    climbCaught: (x, y) => climbCaught(climb, x, y),
    climbSettled: (perch) => climbSettled(climb, perch),
  })
  return climb.climbEventsRecord
}

/** This story as the exit's `ExitPlatformDrawer`. */
export function exitPlatformDrawer(climb: ClimbStory): LevelExit.ExitPlatformDrawer {
  if (climb.drawerRecord !== null) return climb.drawerRecord
  climb.drawerRecord = {
    drawExitPlatform: (r, x, surfaceY, reach, alpha) => drawExitPlatform(climb, r, x, surfaceY, reach, alpha),
  }
  return climb.drawerRecord
}

// MARK: Read-only views

/** True while Pip talks (the HUD's Skip button). */
export function talking(climb: ClimbStory): boolean {
  return climb.phase === 'intro'
}

export function canSkipReading(climb: ClimbStory): boolean {
  return ClimbReading.canSkipReading(climb.reading)
}

/** The stars she earns swirl round Twinkle (the game draws them, the ceremony flings them). */
export function starSwirl(climb: ClimbStory): StarOrbs.StarOrbs | null {
  return climb.reading.starOrbs
}

/** Into `phaseNames`. */
export function phaseIndex(climb: ClimbStory): number {
  return index(climb.phase)
}

/** True while Pip's line plays (his mouth moves). */
export function pipSpeaking(climb: ClimbStory): boolean {
  return (climb.voice !== null && climb.voice.isTalking()) || climb.clock < climb.speakingUntil
}

/** The scene clears from the meadow's blur as it starts: 1 … 0 (the HUD draws it). */
export function ending(climb: ClimbStory): number {
  return 1 - sat(climb.clock / Tuning.unblurFor)
}

// MARK: Story

/** The level's camera (`ClimbCamera.levelCamera`). Load time. */
export function makeCamera(climb: ClimbStory, _level: Level.Level): Camera.LevelCamera | null {
  if (climb.levelCamera === null) climb.levelCamera = ClimbCamera.levelCamera(climb.camera)
  return climb.levelCamera
}

/** The tree reads the whole sentence until the grown-up picks a way (the `Story` default). */
const READING_MODE: PhonicsSettings.ReadingMode = 'wholeSentence'

/** Wires the story into the game and puts everyone in their opening places. Load time. */
export function start(climb: ClimbStory, game: Game.Game): void {
  climb.game = game
  climb.events = Game.storyEvents(game)
  const hud = game.hud
  ReadingTurn.setSettings(climb.reading.turn, hud === null ? null : hud.phonics)
  game.exit.platformDrawer = exitPlatformDrawer(climb)
  ClimbReading.start(climb.reading, hud === null ? null : hud.pool, () => {
    const h = climb.game === null ? null : climb.game.hud
    return h === null ? READING_MODE : PhonicsSettings.modeLevelDefault(h.phonics, READING_MODE)
  })
  const first = ClimbReading.sentence(climb.reading, 0)
  climb.events.storySentence(first.id, false)
  climb.events.storyStars(0, first.words.length)
  // Pip walks in from off the left of the view to his spot, she behind him to her start, the
  // same distance each.
  const left = walkInCentre - ClimbCamera.viewWidth(climb.camera) / 2 - Tuning.walkInFrom
  const gap = ClimbPlayfield.pipStart.x - ClimbPlayfield.start.x
  Npc.reset(climb.elf, left, 1)
  Player.reset(climb.player, left - gap, 0, 1)
  Player.walk(climb.player, ClimbPlayfield.start.x)
  Sidekick.reset(climb.star, climb.player)
}

/** Moves the perches and the backdrop's clouds. Frame path. */
export function beforePlayer(climb: ClimbStory, dt: number): void {
  ClimbCourse.update(climb.course, dt)
  TreeBackdrop.update(climb.backdrop, dt)
}

/** Her landings, the breaks and the fall-back. Frame path. */
export function afterPlayer(climb: ClimbStory, dt: number): void {
  ClimbCourse.watch(climb.course, climb.player, dt)
}

/**
 * One step: the reading, Pip's wings, Pip, the phase; while she picks, `camera.show` is the
 * candidates' span (`ClimbCourse.candidateSpan(course, activeStop + 1, camera.show)` → `hasShow`).
 * Frame path.
 */
export function update(
  climb: ClimbStory,
  dt: number,
  now: number,
  view: Story.QuestView,
  aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  climb.lastNow = now
  climb.lastDt = dt
  climb.clock = f32Add(climb.clock, dt)
  climb.phaseTime = f32Add(climb.phaseTime, dt)
  ClimbReading.update(climb.reading, dt, now, view, aim, input)
  PipWings.update(climb.pipWings, dt, climb.player, climb.star)
  updatePip(climb)
  const w = climb.course.wingsPerch
  if ((climb.phase === 'wingsArrive' || climb.phase === 'wings') && w !== null && Perch.arrived(w) && !climb.wingsCaught) {
    climb.camera.lookUp = Tuning.wingsLookUp
  }
  climb.player.still = !climb.introDone || climb.holdingForReading || climb.ceremonyRunning
  updatePhase(climb)
  // While she picks, the view shows every candidate still in play (reading stop n is the
  // climb's n + 1).
  const stop = climb.reading.activeStop
  climb.camera.hasShow = climb.phase === 'pick' && stop !== null
    && ClimbCourse.candidateSpan(climb.course, stop + 1, climb.camera.show)
}

/**
 * Pip: his line and wave once she has walked in, then a goodbye wave as she sets off; he watches
 * her and never leaves the ground.
 */
function updatePip(climb: ClimbStory): void {
  const elf = climb.elf
  const player = climb.player
  if (!climb.pipWalkedIn) {
    climb.pipWalkedIn = Npc.walkTo(elf, ClimbPlayfield.pipStart.x, climb.lastDt, Tuning.pipWalkSpeed)
  } else {
    Npc.lookAt(elf, player.x)
  }
  if (!climb.walkedIn && Math.abs(player.x - ClimbPlayfield.start.x) <= Tuning.walkInNear
    && Math.abs(player.vx) < Tuning.walkInSlow) {
    climb.walkedIn = true
    climb.walkedInAt = climb.clock
    Player.walk(player, null)
  }
  if (!climb.introDone) {
    if (climb.walkedIn && !climb.introSaid && climb.clock >= f32Add(climb.walkedInAt, Tuning.introLineAfter)) sayIntro(climb)
    if (climb.introSaid && climb.clock >= climb.speakingUntil + f32(Tuning.introAfter)) finishIntro(climb)
  } else if (!climb.waved && (!player.grounded || player.y < -10)) {
    climb.waved = true
    Npc.wave(elf, Tuning.goodbyeWave)
    Sidekick.react(climb.star, StarFace.StarFace.happy, 0.6)
  }
  Npc.talk(elf, pipSpeaking(climb))
}

/** Pip: his wings are up at the very top. */
function sayIntro(climb: ClimbStory): void {
  climb.introSaid = true
  const line = AudioMix.Voice.wingsUpTree
  if (climb.hasWingsLine && climb.voice !== null) climb.voice.say(line.file, climb.lastNow)
  climb.speakingUntil = climb.clock + f32(line.seconds)
  Npc.wave(climb.elf, f32(f32(line.seconds) + f32(Tuning.introWave)))
}

function finishIntro(climb: ClimbStory): void {
  if (climb.introDone) return
  climb.introDone = true
  Npc.wave(climb.elf, Tuning.introWave)
}

/** Works out the phase from where everything is (resetting the phase clock on a change). */
function updatePhase(climb: ClimbStory): void {
  const next = phaseNow(climb)
  if (next === climb.phase) return
  climb.phase = next
  climb.phaseTime = 0
}

function phaseNow(climb: ClimbStory): Phase {
  const exit = climb.exit
  if (LevelExit.isOpen(exit)) return 'through'
  if (LevelExit.isShown(exit) || climb.ceremonyFinished) return 'door'
  if (climb.wingsCaught) return 'ceremony'
  const w = climb.course.wingsPerch
  if (w !== null) return Perch.arrived(w) ? 'wings' : 'wingsArrive'
  const p = ClimbReading.phase(climb.reading)
  if (p !== null) return phaseFor(p)
  return climb.introDone ? 'climb' : 'intro'
}

/** The story's phase for a reading stop's phase. (Swift's static `phase(for:)`.) */
export function phaseFor(p: ClueChallenge.Phase): Phase {
  switch (p) {
    case 'waiting':
    case 'done':
      return 'climb'
    case 'arrive':
    case 'toss':
      return 'stop'
    case 'read':
    case 'wordCheer':
    case 'allRead':
      return 'read'
    case 'dissolve':
      return 'dissolve'
    case 'arrivals':
    case 'choose':
      return 'pick'
    case 'resolve':
      return 'confirm'
  }
}

/**
 * What the camera follows this step: `base` (the game's target) held still on `walkInCentre` during
 * the intro, panned toward the wings slot or the door while they arrive. Into `out` (may be `base`).
 * Frame path.
 */
export function cameraTarget(climb: ClimbStory, base: Readonly<Camera.CameraTarget>, out: Camera.CameraTarget): Camera.CameraTarget {
  const baseX = base.x
  out.x = base.x
  out.y = base.y
  out.vx = base.vx
  out.facing = base.facing
  out.frozen = base.frozen
  out.flying = base.flying
  out.ceremonyY = base.ceremonyY
  if (!climb.introDone) {
    // The view holds still while she walks in and Pip talks.
    out.x = walkInCentre
    out.vx = 0
    out.frozen = true
    return out
  }
  const exit = climb.exit
  if (climb.phase === 'wingsArrive') {
    out.x = lerp(baseX, climb.layout.wingsSlot.x, Tuning.wingsPan)
  } else if (climb.phase === 'door' && (exit.state === LevelExit.State.arriving
    || (exit.state === LevelExit.State.waiting && !LevelExit.standsOn(exit, climb.player)))) {
    out.x = lerp(baseX, LevelExit.doorX(exit), Tuning.doorPan)
  }
  return out
}

// MARK: Talking and the grown-ups

export function skipTalk(climb: ClimbStory): void {
  if (climb.phase !== 'intro') return
  climb.voice?.skip()
  climb.speakingUntil = -Infinity
  climb.introSaid = true
  finishIntro(climb)
  Npc.talk(climb.elf, false)
}

export function grownUpOk(climb: ClimbStory): void {
  ClimbReading.grownUpOk(climb.reading)
}

export function skipReading(climb: ClimbStory): void {
  ClimbReading.skipReading(climb.reading)
}

export function confirmReading(climb: ClimbStory, what: ReadingTurn.ReadingConfirm): void {
  ClimbReading.confirm(climb.reading, what)
}

// MARK: Her moves

/** A catch by Pip's wings (once they're in place) takes them: the ceremony begins. */
export function captured(climb: ClimbStory, _facing: number): void {
  const perch = climb.course.wingsPerch
  if (climb.wingsCaught || climb.pipWings.state !== PipWings.State.resting || perch === null || !Perch.arrived(perch)) return
  const c = Player.chest(climb.player, climb.point)
  if (!(Math.abs(climb.pipWings.x - c.x) <= Tuning.catchReachX && Math.abs(climb.pipWings.y - c.y) <= Tuning.catchReachY)) return
  takeWings(climb, perch)
}

/** The wings rise and glow and the ceremony runs over the wings perch. */
function takeWings(climb: ClimbStory, perch: Perch.Perch): void {
  climb.wingsCaught = true
  climb.ceremonyRunning = true
  climb.camera.lookUp = 0
  PipWings.wake(climb.pipWings)
  play(climb, 'collect')
  Sidekick.react(climb.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 1.2)
  const game = climb.game
  if (game === null) return
  const ceremony = game.ceremony
  // She lifts from (and settles back onto) the top of the perch's bob, over its middle.
  ceremony.floorY = perch.homeY - perch.metrics.bob
  ceremony.floorX = perch.homeX
  Ceremony.start(ceremony, CeremonyKeepsake.ceremonyCharm(climb.keepsake), () => wingsCollected(climb), () => ceremonyDone(climb))
}

/** The wings touched her: they shrink into a keepsake beside Twinkle (she keeps her own). */
function wingsCollected(climb: ClimbStory): void {
  PipWings.becomeKeepsake(climb.pipWings)
  Sidekick.react(climb.star, StarFace.StarFace.cheer, 1.6)
}

/** The ceremony is over and she's back on the perch: the door drifts in on its leaf. */
function ceremonyDone(climb: ClimbStory): void {
  climb.ceremonyRunning = false
  climb.ceremonyFinished = true
  if (climb.game !== null) climb.game.ceremony.floorX = null
  climb.camera.lookUp = Tuning.doorLookUp
  climb.events?.storyShowExitAt(climb.layout.exitSlot.x, climb.layout.exitSlot.y)
}

// MARK: ClueStage (the reading counts stops from 0, the climb from 1)

/** The course's candidates for climb stop `stop + 1`, as their `Perch.clue` records. Event time. */
export function bringCandidates(
  climb: ClimbStory,
  stop: number,
  looks: readonly PerchLook.PerchLook[],
  target: number,
  pictures: readonly SkySight.SkySight[],
): ClueProtocols.ClueCandidate[] {
  return ClimbCourse.bringCandidates(climb.course, stop + 1, looks, target, pictures).map((p) => p.clue)
}

export function dismissDecoys(climb: ClimbStory, stop: number): void {
  ClimbCourse.dismissDecoys(climb.course, stop + 1)
}

export function lookUp(climb: ClimbStory, amount: number): void {
  climb.camera.lookUp = amount
}

export function holdForReading(climb: ClimbStory, on: boolean): void {
  climb.holdingForReading = on
  climb.camera.reading = on
  if (on) climb.player.still = true
}

// MARK: ClimbReadingEvents

export function readingStars(climb: ClimbStory, count: number, goal: number): void {
  climb.events?.storyStars(count, goal)
}

export function readingSentence(climb: ClimbStory, id: string, locked: boolean): void {
  climb.events?.storySentence(id, locked)
}

/** A stop is over; after the last one the golden flower with Pip's wings drifts down near the crown. */
export function readingFinished(climb: ClimbStory, stop: number): void {
  climb.stopsFinished = Math.max(climb.stopsFinished, stop + 1)
  if (stop !== climb.reading.challenges.length - 1) return
  // The last stop: the golden flower with Pip's wings drifts down near the crown.
  const perch = ClimbCourse.bringWingsPerch(climb.course)
  PipWings.rest(climb.pipWings, perch)
  climb.camera.lookUp = Tuning.wingsLookUp
  Sidekick.react(climb.star, StarFace.StarFace.cheer, 1.2)
  play(climb, 'star', 0.8, 1.1)
}

// MARK: ClimbEvents

export function climbLanded(climb: ClimbStory, perch: Perch.Perch | null, _impact: number): void {
  if (perch === null) return
  const role = perch.role
  switch (role.kind) {
    case 'stop':
      ClimbReading.landedOnStop(climb.reading, role.stop - 1)
      return
    case 'candidate': {
      const before = ClimbReading.phase(climb.reading)
      ClimbReading.landed(climb.reading, perch.clue)
      const picking = before === 'arrivals' || before === 'choose'
      const n = role.stop
      if (picking && ClimbReading.phase(climb.reading) === 'resolve') {
        climb.rightPicks += 1
      } else if (picking && n - 1 < climb.course.targets.length && climb.course.targets[n - 1] !== role.slot) {
        climb.wrongPicks += 1
      }
      return
    }
    case 'wings':
      Sidekick.react(climb.star, StarFace.StarFace.happy, 0.8)
      return
    case 'path':
    case 'exit':
      return
  }
}

export function climbPerchShakes(climb: ClimbStory, _perch: Perch.Perch): void {
  play(climb, 'stomp', Tuning.shakeVolume, 1.3)
  Sidekick.react(climb.star, StarFace.StarFace.curious, 0.5)
}

export function climbPerchBroke(climb: ClimbStory, perch: Perch.Perch): void {
  play(climb, 'stomp', Tuning.breakVolume, 0.8)
  play(climb, 'toss', Tuning.breakVolume, 0.6)
  if (perch.role.kind === 'candidate') ClimbReading.candidateBroke(climb.reading, perch.clue)
}

export function climbPerchRegrew(climb: ClimbStory, _perch: Perch.Perch): void {
  play(climb, 'star', Tuning.regrowVolume, 1.3)
}

export function climbFellOff(climb: ClimbStory, _x: number, _y: number, broke: boolean): void {
  Sidekick.react(climb.star, broke ? StarFace.StarFace.ouch : StarFace.StarFace.curious, 0.9)
}

export function climbCaught(climb: ClimbStory, x: number, y: number): void {
  play(climb, 'wings', Tuning.caughtVolume, 1.15)
  Effects.poof(climb.effects, x, y - 150)
}

export function climbSettled(climb: ClimbStory, _perch: Perch.Perch | null): void {
  Sidekick.react(climb.star, StarFace.StarFace.happy, 0.6)
}

// MARK: ExitPlatformDrawer

/** The door's platform: the big green leaf, through the perch painter. Frame path. */
export function drawExitPlatform(
  climb: ClimbStory,
  r: Quads.Quads,
  x: number,
  surfaceY: number,
  _reach: number,
  _alpha: number,
): void {
  Perch.show(climb.exitLeaf, x, surfaceY)
  climb.course.painter.draw(climb.exitLeaf, r, 1)
}

// MARK: Drawing

/** The tree (instead of the parallax layers): returns true. Frame path. */
export function drawBackdrop(climb: ClimbStory, r: Quads.Quads, view: Camera.CameraView, _alpha: number): boolean {
  const ceremonyShowing = climb.game === null ? false : Ceremony.isVisible(climb.game.ceremony)
  TreeBackdrop.draw(climb.backdrop, r, view, !ceremonyShowing)
  return true
}

/** The perches, and Pip's wings while they rest (behind the cast). Frame path. */
export function drawWorld(climb: ClimbStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  ClimbCourse.draw(climb.course, r, view, alpha)
  if (!PipWings.inFront(climb.pipWings)) PipWings.draw(climb.pipWings, r, alpha)
}

/** The orb, the pulse, the fall-back's puff and Pip's wings once awake (in front of her). Frame path. */
export function drawFront(climb: ClimbStory, r: Quads.Quads, _view: Camera.CameraView, alpha: number): void {
  ClimbReading.drawWorld(climb.reading, r, alpha)
  Fallback.draw(climb.course.fallback, r, climb.player)
  if (PipWings.inFront(climb.pipWings)) PipWings.draw(climb.pipWings, r, alpha)
}

/** The sentence (screen view). Frame path. */
export function drawScreen(climb: ClimbStory, r: Quads.Quads, alpha: number): void {
  ClimbReading.drawScreen(climb.reading, r, alpha)
}

function play(climb: ClimbStory, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  climb.sound?.play(name, volume, rate)
}
