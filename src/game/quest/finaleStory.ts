// Port of FairyWings/Game/Quest/FinaleStory.swift
import { f32, f32Add, f32Sub, lerp, sat } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import * as FixedCamera from '../../engine/render/fixedCamera'
import type * as Quads from '../../engine/render/quads'
import * as Npc from '../actors/npc'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import * as Assets from '../assets'
import * as PipWings from '../climb/pipWings'
import * as TreeArt from '../climb/treeArt'
import * as TreeBackdrop from '../climb/treeBackdrop'
import * as TreeSegments from '../climb/treeSegments'
import * as CloudsArt from '../clouds/cloudsArt'
import * as SkyAtlas from '../clouds/skyAtlas'
import * as AudioMix from '../config/audioMix'
import * as Effects from '../fx/effects'
import * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import * as Game from '../game'
import * as Wings from '../prizes/wings'
import * as SentenceSign from '../reading/sentenceSign'
import type * as Level from '../world/level'
import * as Tree from '../world/tree'
import * as ReadingQuest from './readingQuest'
import * as Story from './story'
import type * as VoiceCues from './voiceCues'

/**
 * Where the finale is.
 * - arrive: she floats down out of the sky and lands beside Pip.
 * - gift: Pip's wings glide from beside Twinkle to his back.
 * - party: they fasten on: a short party.
 * - thanks: Pip thanks her (and asks her to help him find Twinkle).
 * - choose: "Yes" and "No" wait in the sky for a tap.
 * - yes: she said yes: her answer.
 * - flyOff: they fly off to the upper right; the scene fades and blurs out.
 * - end: the end (for now).
 */
export type Phase = 'arrive' | 'gift' | 'party' | 'thanks' | 'choose' | 'yes' | 'flyOff' | 'end'

/** Every phase in order (Swift `Phase.allCases`). */
export const allPhases: readonly Phase[] = ['arrive', 'gift', 'party', 'thanks', 'choose', 'yes', 'flyOff', 'end']

/** Tunables. */
export const Tuning = {
  /**
   * The view holds still here: between where she lands and Pip, with its middle this high
   * (the grass ~93 % down the screen, so the answers fit above their heads), world units.
   */
  viewX: 70,
  viewY: -470,
  /**
   * She starts this high (above the top of the view) over where she'll land, and floats
   * down over this long, slowing as she comes, to this far above the grass, where she's let
   * go to land; world units and seconds.
   */
  startY: -1400,
  landX: -80,
  floatFor: 3.2,
  releaseAbove: 24,
  /**
   * …let go once she's this close to that, or this long after the float, world units and
   * seconds.
   */
  releaseWithin: 10,
  releaseLate: 0.8,
  /** Pip's wings set off from beside Twinkle this long after she lands, seconds. */
  giftAfter: 0.5,
  /** Pip's line starts this far into the party, seconds. */
  lineAfter: 1.0,
  /** He tosses the answers up this long after his line ends (or is skipped), seconds. */
  tossAfter: 0.3,
  /** The answers. */
  answers: ['Yes', 'No'] as readonly string[],
  /** They lift off this long before her answer ends, seconds. */
  flyOffBeforeEnd: 0.8,
  /**
   * Flying off: she heads for this point (well beyond the view's upper right), Pip for the
   * same point plus `pipLag` (a little behind and below her path), reaching these speeds
   * over `liftFor`; world units, units/s and seconds.
   */
  flyTo: { x: 1700, y: -2000 } as const,
  pipLag: { x: -150, y: 120 } as const,
  herSpeed: 560,
  pipSpeed: 600,
  liftFor: 0.6,
  /**
   * The scene starts fading and blurring this long after they lift off and takes this long
   * to reach the end, seconds.
   */
  fadeAfter: 1.0,
  fadeFor: 2.5,
  /** Pip hops for joy as his wings fasten on: launch speed and gravity, units/s and /s². */
  hopSpeed: ReadingQuest.Tuning.hopSpeed,
  hopGravity: ReadingQuest.Tuning.hopGravity,
  /** His wings flap gently once on (0…1 excitement) and hard while he flies. */
  wingsResting: 0.3,
  wingsFlying: 1,
} as const

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

/**
 * The finale, back at the foot of the tall tree — for now, the end of the game. Through Level 2's
 * door and the space between worlds, Crystal floats down out of the sky and lands beside Pip. His
 * wings, the keepsake floating beside Twinkle since the top of the tree, glide over to him and
 * fasten on his back; a short party; a second in, he thanks her ("You did it Crystal! You got
 * my…" — and he asks her to help him find Twinkle). Then "Yes" and "No" fly up out of his hand
 * into the sky: a tap lights one. Yes: Crystal answers ("It might be a little scary, Pip…"), they
 * fly off together to the upper right, and the scene fades and blurs out (`ending`, drawn by the
 * HUD); then the next level (the clouds) takes over.
 *
 * The view holds still on them (`FixedCamera`), framed low so the answers fit above their heads.
 * She's held still throughout (it's a scene to watch), so the touch pad stays away and any touch
 * reads.
 *
 * Phases: arrive → gift → party → thanks → choose → yes → flyOff → end. Fields the Swift marks
 * `private(set)` are read only outside this module.
 */
export type FinaleStory = {
  // Parts
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  /** Her wardrobe (her wings flutter joyfully as they fly off). */
  readonly wings: Wings.Wings
  readonly effects: Effects.Effects
  readonly party: Party.Party
  readonly sound: SpectacleProtocols.SoundPlayer | null
  readonly voice: VoiceCues.VoicePlayer | null
  /** The view, held still. */
  readonly camera: FixedCamera.FixedCamera
  /** The foot of the tree behind them (the real art or the stand-in), as at the start of Level 2. */
  readonly backdrop: TreeBackdrop.TreeBackdrop
  /** Pip's wings: the keepsake beside Twinkle, then on his back. */
  readonly pipWings: PipWings.PipWings
  /** "Yes" and "No", in the sky. */
  readonly answers: SentenceSign.SentenceSign
  /** Where the story reports to (the game); null until `start`. */
  events: Story.StoryEvents | null
  // State
  phase: Phase
  phaseTime: number
  /** Seconds since the finale started. */
  clock: number
  /** The answer she tapped last: 0 yes, 1 no, −1 none yet. */
  answer: number
  /** 0 … 1: how far the scene has faded and blurred out (the HUD draws it). */
  ending: number
  // Private.
  game: Game.Game | null
  settledFor: number
  /** When the line playing now is expected to end, story clock seconds. */
  lineEnds: number
  lastNow: number
  lastPress: number
  /** Where she and Pip lifted off from, world units, and seconds since. */
  readonly herFrom: Vec2
  readonly pipFrom: Vec2
  flyTime: number
  /** Scratch points (Pip's hand and back, the fly-off's targets). */
  readonly point: Vec2
  /** The level camera record (`makeCamera`) and the `Story` record, made once. */
  levelCamera: Camera.LevelCamera | null
  storyRecord: Story.Story | null
}

/** Each phase's place in `phaseNames`. */
const phaseIndexes: ReadonlyMap<Phase, number> = new Map(allPhases.map((p, i) => [p, i]))

/** Which finale each `Story` record made by `story` belongs to (Swift's `as? FinaleStory`). */
const finales = new WeakMap<Story.Story, FinaleStory>()

/**
 * Makes the finale from the game's cast and the level's files (the tree's backdrop, Pip's wings).
 *
 * Defaults: phase 'arrive'; phaseTime, clock 0; answer −1; ending 0; events null; `answers` holds
 * "Yes", "No".
 *
 * NOTE: Swift builds the backdrop's stand-in tree without `tree.json` and Pip's stand-in wings
 * without their sheet; the web skeleton dropped both stand-ins (`TreeBackdrop.create` and
 * `PipWings.create` require the art), so missing art (and headless assets) throws here.
 */
export function create(setup: Story.StorySetup): FinaleStory {
  const assets = setup.assets
  const layout = Tree.climbLayoutTree()
  const segments = TreeSegments.createAssets(assets, layout.crownY, layout.seed)
  if (segments === null) throw new Error('FinaleStory: the tree\'s art (scenes/tree, tree.json) is missing')
  const sheet = Assets.sheet(assets, TreeArt.pipWings)
  if (sheet === null) throw new Error(`FinaleStory: Pip's wings (${TreeArt.pipWingsFolder}/${TreeArt.pipWings}) are missing`)
  const backdrop = TreeBackdrop.create(layout.crownY, layout.seed, assets.background, segments)
  const things = SkyAtlas.create(Assets.atlas(assets, CloudsArt.things))
  if (things !== null) backdrop.cloudArt = { texture: things.texture, frames: SkyAtlas.frames(things, 'cloud-puffy-') }
  const answers = SentenceSign.create()
  SentenceSign.setSentence(answers, Tuning.answers)
  return {
    player: setup.player, elf: setup.elf, star: setup.star, wings: setup.wings, effects: setup.effects,
    party: setup.party, sound: setup.sound, voice: setup.voice, camera: FixedCamera.create(Tuning.viewX, Tuning.viewY),
    backdrop, pipWings: PipWings.create(sheet), answers, events: null, phase: 'arrive', phaseTime: 0, clock: 0,
    answer: -1, ending: 0, game: null, settledFor: 0, lineEnds: -Infinity, lastNow: 0, lastPress: -Infinity,
    herFrom: { x: 0, y: 0 }, pipFrom: { x: 0, y: 0 }, flyTime: 0, point: { x: 0, y: 0 }, levelCamera: null,
    storyRecord: null,
  }
}

/** The `Story` the game runs: this finale's hooks, the rest defaulted (`Story.withDefaults`). Load time. */
export function story(finale: FinaleStory): Story.Story {
  if (finale.storyRecord !== null) return finale.storyRecord
  const s = Story.withDefaults({
    start: (game) => start(finale, game),
    update: (dt, now, view, aim, input) => update(finale, dt, now, view, aim, input),
    makeCamera: (level) => makeCamera(finale, level),
    beforePlayer: (dt) => beforePlayer(finale, dt),
    drawBackdrop: (r, view, alpha) => drawBackdrop(finale, r, view, alpha),
    drawWorld: (r, view, alpha) => drawWorld(finale, r, view, alpha),
    drawFront: (r, view, alpha) => drawFront(finale, r, view, alpha),
    drawScreen: (r, alpha) => drawScreen(finale, r, alpha),
    phaseNames: () => phaseNames,
    phaseIndex: () => phaseIndex(finale),
    phaseTime: () => finale.phaseTime,
    talking: () => talking(finale),
    skipTalk: () => skipTalk(finale),
    ending: () => finale.ending,
  })
  finale.storyRecord = s
  finales.set(s, finale)
  return s
}

/** The finale behind a `Story` made by `story`, or null (Swift `story as? FinaleStory`; the autopilot uses it). */
export function fromStory(story: Story.Story): FinaleStory | null {
  return finales.get(story) ?? null
}

// Read-only views

/** True while Pip thanks her or she answers him (the HUD's Skip button). */
export function talking(finale: FinaleStory): boolean {
  return finale.phase === 'thanks' || finale.phase === 'yes'
}

/** The phase's place in `phaseNames`. */
export function phaseIndex(finale: FinaleStory): number {
  return phaseIndexes.get(finale.phase) ?? 0
}

/** True while Pip's line plays (his mouth moves). */
export function pipSpeaking(finale: FinaleStory): boolean {
  const voiceTalking = finale.voice !== null && finale.voice.isTalking()
  return finale.phase === 'thanks' && (voiceTalking || finale.clock < finale.lineEnds)
}

// Story

/** The view held still (`camera`). */
export function makeCamera(finale: FinaleStory, _level: Level.Level): Camera.LevelCamera | null {
  if (finale.levelCamera === null) finale.levelCamera = FixedCamera.levelCamera(finale.camera)
  return finale.levelCamera
}

/** She starts high above where she'll land (the game put her there) and floats down. */
export function start(finale: FinaleStory, game: Game.Game): void {
  finale.game = game
  finale.events = Game.storyEvents(game)
  finale.events.storyStars(0, 0)
  // She starts high above where she'll land (the game put her there) and floats down.
  Player.levitate(finale.player, Tuning.startY, Tuning.landX)
  PipWings.startAsKeepsake(finale.pipWings, finale.star)
  Npc.lookAt(finale.elf, finale.player.x)
}

/** The backdrop's own motion. */
export function beforePlayer(finale: FinaleStory, dt: number): void {
  TreeBackdrop.update(finale.backdrop, dt)
}

/** One step of the finale (see `Story.update`). */
export function update(
  finale: FinaleStory, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  _input: InputState.InputState | null,
): void {
  finale.lastNow = now
  finale.clock = f32Add(finale.clock, dt)
  finale.phaseTime = f32Add(finale.phaseTime, dt)
  finale.player.still = true

  switch (finale.phase) {
    case 'arrive':
      floatDown(finale, dt)
      break
    case 'gift':
      if (PipWings.reachedWearer(finale.pipWings)) fasten(finale)
      break
    case 'party':
      if (finale.phaseTime >= f32(Tuning.lineAfter)) thank(finale)
      break
    case 'thanks':
      if (finale.clock >= f32Add(finale.lineEnds, Tuning.tossAfter)) showAnswers(finale, view)
      break
    case 'choose':
      if (aim !== null) tapped(finale, aim)
      break
    case 'yes':
      if (finale.clock >= f32Sub(finale.lineEnds, Tuning.flyOffBeforeEnd)) liftOff(finale)
      break
    case 'flyOff':
    case 'end':
      flyOff(finale, dt)
      break
  }
  if (finale.phase !== 'flyOff' && finale.phase !== 'end') Npc.lookAt(finale.elf, finale.player.x)

  SentenceSign.update(finale.answers, dt, view.width)
  PipWings.update(finale.pipWings, dt, finale.player, finale.star)
  Npc.talk(finale.elf, pipSpeaking(finale))
}

function enter(finale: FinaleStory, p: Phase): void {
  if (p === finale.phase) return
  finale.phase = p
  finale.phaseTime = 0
}

// Beats

/**
 * She floats down, slowing as she comes, then lands beside Pip; a moment later his wings set
 * off from beside Twinkle.
 */
function floatDown(finale: FinaleStory, dt: number): void {
  const player = finale.player
  if (player.levitating) {
    const u = sat(f32(finale.phaseTime / f32(Tuning.floatFor)))
    const e = 1 - (1 - u) * (1 - u)
    const toY = -Tuning.releaseAbove
    Player.levitate(player, lerp(Tuning.startY, toY, e), Tuning.landX)
    const close = Math.abs(player.y - toY) <= Tuning.releaseWithin
    if (u >= 1 && (close || finale.phaseTime >= f32Add(f32(Tuning.floatFor), Tuning.releaseLate))) Player.release(player)
    return
  }
  if (!player.grounded) return
  if (finale.settledFor === 0) Sidekick.react(finale.star, StarFace.StarFace.happy, 0.8)
  finale.settledFor = f32Add(finale.settledFor, dt)
  if (finale.settledFor < f32(Tuning.giftAfter)) return
  PipWings.glide(finale.pipWings, finale.elf)
  play(finale, 'toss', 0.6, 1.2)
  Sidekick.react(finale.star, StarFace.StarFace.twinkle, 1.2)
  enter(finale, 'gift')
}

/** His wings are on: a burst of light, the fanfare, a hop for joy and a short party. */
function fasten(finale: FinaleStory): void {
  PipWings.fasten(finale.pipWings)
  finale.pipWings.excitement = Tuning.wingsResting
  const b = Npc.backPoint(finale.elf, finale.point)
  Effects.earnBurst(finale.effects, b.x, b.y, PipWings.Tuning.glow)
  play(finale, 'wings')
  Party.start(finale.party)
  Sidekick.react(finale.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 2)
  Npc.hop(finale.elf, Tuning.hopSpeed, Tuning.hopGravity)
  Npc.wave(finale.elf, Party.Tuning.duration + AudioMix.Voice.youDidIt.seconds)
  enter(finale, 'party')
}

/** "You did it Crystal! You got my…" */
function thank(finale: FinaleStory): void {
  const line = AudioMix.Voice.youDidIt
  if (finale.voice !== null) finale.voice.say(line.file, finale.lastNow)
  finale.lineEnds = f32Add(finale.clock, line.seconds)
  enter(finale, 'thanks')
}

/** Pip throws "Yes" and "No" up into the sky from his hand. */
function showAnswers(finale: FinaleStory, view: Story.QuestView): void {
  Npc.talk(finale.elf, false)
  Npc.toss(finale.elf)
  const hand = Npc.handPoint(finale.elf, finale.point)
  SentenceSign.toss(finale.answers, hand.x - view.x, hand.y - view.y)
  play(finale, 'toss', 0.7, 1.1)
  Sidekick.react(finale.star, StarFace.StarFace.curious, 1)
  enter(finale, 'choose')
}

/** A new touch on an answer (once they've settled) lights it; "Yes" carries on. */
function tapped(finale: FinaleStory, aim: Pointer.PointerAim): void {
  if (!aim.pressed || aim.pressedAt === finale.lastPress) return
  finale.lastPress = aim.pressedAt
  if (!SentenceSign.settled(finale.answers)) return
  const n = SentenceSign.letterAt(finale.answers, aim.pressX, aim.pressY)
  if (n < 0) return
  choose(finale, SentenceSign.word(finale.answers, n))
}

/** She picked answer `w` (0 yes, 1 no): it lights. Yes: her answer, and they'll fly off. */
export function choose(finale: FinaleStory, w: number): void {
  if (finale.phase !== 'choose' || w < 0 || w >= finale.answers.wordCount) return
  finale.answer = w
  finale.answers.highlightWord = w
  SentenceSign.excite(finale.answers, w)
  if (w !== 0) {
    play(finale, 'attack', 0.5, 0.9)
    Sidekick.react(finale.star, StarFace.StarFace.curious, 0.9)
    return
  }
  play(finale, 'collect')
  play(finale, 'star', 0.8, 1.1)
  Sidekick.react(finale.star, StarFace.StarFace.spin, 1, StarFace.StarFace.cheer, 2)
  Npc.wave(finale.elf, AudioMix.Voice.crystalScary.seconds)
  const line = AudioMix.Voice.crystalScary
  if (finale.voice !== null) finale.voice.say(line.file, finale.lastNow)
  finale.lineEnds = f32Add(finale.clock, line.seconds)
  enter(finale, 'yes')
}

/** Up and away: the words swirl off, her wings flutter for joy, Pip's beat hard. */
function liftOff(finale: FinaleStory): void {
  const player = finale.player
  const elf = finale.elf
  SentenceSign.hide(finale.answers)
  Wings.celebrate(finale.wings, true)
  finale.pipWings.excitement = Tuning.wingsFlying
  player.facing = 1
  finale.herFrom.x = player.x
  finale.herFrom.y = player.y
  finale.pipFrom.x = elf.x
  finale.pipFrom.y = elf.y
  Effects.tookOff(finale.effects, player.x, player.y)
  Effects.tookOff(finale.effects, elf.x, elf.y)
  play(finale, 'wings', 0.6)
  Sidekick.react(finale.star, StarFace.StarFace.cheer, 2)
  enter(finale, 'flyOff')
}

/**
 * They fly off toward the upper right, speeding up as they go, while the scene fades and
 * blurs out.
 */
function flyOff(finale: FinaleStory, dt: number): void {
  finale.flyTime = f32Add(finale.flyTime, dt)
  const flown = flightDistance(finale.flyTime)
  const her = along(finale.herFrom, Tuning.flyTo.x, Tuning.flyTo.y, flown * Tuning.herSpeed, finale.point)
  Player.levitate(finale.player, her.y, her.x)
  const pip = along(finale.pipFrom, Tuning.flyTo.x + Tuning.pipLag.x, Tuning.flyTo.y + Tuning.pipLag.y,
    flown * Tuning.pipSpeed, finale.point)
  Npc.flyTo(finale.elf, pip.x, pip.y, dt, Tuning.pipSpeed)
  // In Float, as the Swift: its crossing of 1 ends the level on the step iOS does.
  finale.ending = sat(f32(f32Sub(finale.flyTime, Tuning.fadeAfter) / f32(Tuning.fadeFor)))
  if (finale.ending < 1 || finale.phase === 'end') return
  enter(finale, 'end')
  if (finale.events !== null) finale.events.storyEnded()
}

/**
 * How far they have flown `t` seconds after lifting off, before their speeds (speeding up over
 * `liftFor`): Swift's `flightDistance` is this times `herSpeed` and `pipSpeed`.
 */
function flightDistance(t: number): number {
  const lift = Tuning.liftFor
  return t < lift ? 0.5 * t * t / lift : t - 0.5 * lift
}

/** The point `distance` along the line from `a` toward (bx, by) (stopping there), into `out`. */
function along(a: Readonly<Vec2>, bx: number, by: number, distance: number, out: Vec2): Vec2 {
  const dx = bx - a.x
  const dy = by - a.y
  const len = Math.max(Math.sqrt(dx * dx + dy * dy), 0.001)
  const k = Math.min(1, distance / len)
  out.x = a.x + dx * k
  out.y = a.y + dy * k
  return out
}

// Talking and the grown-ups

/** Cuts Pip's thanks or her answer short. */
export function skipTalk(finale: FinaleStory): void {
  switch (finale.phase) {
    case 'thanks':
      if (finale.voice !== null) finale.voice.skip()
      finale.lineEnds = f32Sub(finale.clock, Tuning.tossAfter)
      Npc.talk(finale.elf, false)
      return
    case 'yes':
      if (finale.voice !== null) finale.voice.skip()
      finale.lineEnds = f32Add(finale.clock, Tuning.flyOffBeforeEnd)
      return
    default:
      return
  }
}

// Drawing

/** The foot of the tree instead of the parallax layers (returns true). */
export function drawBackdrop(finale: FinaleStory, r: Quads.Quads, view: Camera.CameraView, _alpha: number): boolean {
  TreeBackdrop.draw(finale.backdrop, r, view, !Party.isVisible(finale.party))
  return true
}

/** Pip's wings once they're on his back (drawn before him, so behind him). */
export function drawWorld(finale: FinaleStory, r: Quads.Quads, _view: Camera.CameraView, alpha: number): void {
  if (PipWings.isWorn(finale.pipWings)) PipWings.draw(finale.pipWings, r, alpha)
}

/** The keepsake and its glide to Pip, in front of everyone. */
export function drawFront(finale: FinaleStory, r: Quads.Quads, _view: Camera.CameraView, alpha: number): void {
  if (!PipWings.isWorn(finale.pipWings)) PipWings.draw(finale.pipWings, r, alpha)
}

/** The answers on their shade. */
export function drawScreen(finale: FinaleStory, r: Quads.Quads, alpha: number): void {
  SentenceSign.drawBackdrop(finale.answers, r, alpha)
  SentenceSign.draw(finale.answers, r, alpha)
}

function play(finale: FinaleStory, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  if (finale.sound !== null) finale.sound.play(name, volume, rate)
}
