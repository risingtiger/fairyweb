// Port of FairyWings/Game/Quest/FinaleStory.swift
// SKELETON: signatures only
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import type * as FixedCamera from '../../engine/render/fixedCamera'
import type * as Quads from '../../engine/render/quads'
import type * as Npc from '../actors/npc'
import type * as Player from '../actors/player'
import type * as Sidekick from '../actors/sidekick'
import type * as PipWings from '../climb/pipWings'
import type * as TreeBackdrop from '../climb/treeBackdrop'
import type * as Effects from '../fx/effects'
import type * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as Game from '../game'
import { notPorted } from '../notPorted'
import type * as Wings from '../prizes/wings'
import type * as SentenceSign from '../reading/sentenceSign'
import type * as Level from '../world/level'
import * as ReadingQuest from './readingQuest'
import type * as Story from './story'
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
  // + private state
}

/**
 * Makes the finale from the game's cast and the level's files (the tree's backdrop, Pip's wings).
 *
 * Defaults: phase 'arrive'; phaseTime, clock 0; answer −1; ending 0; events null; `answers` holds
 * "Yes", "No".
 */
export function create(setup: Story.StorySetup): FinaleStory {
  void setup
  return notPorted('FinaleStory.init')
}

/** The `Story` the game runs: this finale's hooks, the rest defaulted (`Story.withDefaults`). Load time. */
export function story(finale: FinaleStory): Story.Story {
  void finale
  return notPorted('FinaleStory.story')
}

/** The finale behind a `Story` made by `story`, or null (Swift `story as? FinaleStory`; the autopilot uses it). */
export function fromStory(story: Story.Story): FinaleStory | null {
  void story
  return notPorted('FinaleStory.fromStory')
}

// Read-only views

/** True while Pip thanks her or she answers him (the HUD's Skip button). */
export function talking(finale: FinaleStory): boolean {
  void finale
  return notPorted('FinaleStory.talking')
}

/** The phase's place in `phaseNames`. */
export function phaseIndex(finale: FinaleStory): number {
  void finale
  return notPorted('FinaleStory.phaseIndex')
}

/** True while Pip's line plays (his mouth moves). */
export function pipSpeaking(finale: FinaleStory): boolean {
  void finale
  return notPorted('FinaleStory.pipSpeaking')
}

// Story

/** The view held still (`camera`). */
export function makeCamera(finale: FinaleStory, level: Level.Level): Camera.LevelCamera | null {
  void [finale, level]
  return notPorted('FinaleStory.makeCamera')
}

/** She starts high above where she'll land (the game put her there) and floats down. */
export function start(finale: FinaleStory, game: Game.Game): void {
  void [finale, game]
  return notPorted('FinaleStory.start')
}

/** The backdrop's own motion. */
export function beforePlayer(finale: FinaleStory, dt: number): void {
  void [finale, dt]
  return notPorted('FinaleStory.beforePlayer')
}

/** One step of the finale (see `Story.update`). */
export function update(
  finale: FinaleStory, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  void [finale, dt, now, view, aim, input]
  return notPorted('FinaleStory.update')
}

/** She picked answer `w` (0 yes, 1 no): it lights. Yes: her answer, and they'll fly off. */
export function choose(finale: FinaleStory, w: number): void {
  void [finale, w]
  return notPorted('FinaleStory.choose')
}

/** Cuts Pip's thanks or her answer short. */
export function skipTalk(finale: FinaleStory): void {
  void finale
  return notPorted('FinaleStory.skipTalk')
}

// Drawing

/** The foot of the tree instead of the parallax layers (returns true). */
export function drawBackdrop(finale: FinaleStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): boolean {
  void [finale, r, view, alpha]
  return notPorted('FinaleStory.drawBackdrop')
}

/** Pip's wings once they're on his back (drawn before him, so behind him). */
export function drawWorld(finale: FinaleStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  void [finale, r, view, alpha]
  return notPorted('FinaleStory.drawWorld')
}

/** The keepsake and its glide to Pip, in front of everyone. */
export function drawFront(finale: FinaleStory, r: Quads.Quads, view: Camera.CameraView, alpha: number): void {
  void [finale, r, view, alpha]
  return notPorted('FinaleStory.drawFront')
}

/** The answers on their shade. */
export function drawScreen(finale: FinaleStory, r: Quads.Quads, alpha: number): void {
  void [finale, r, alpha]
  return notPorted('FinaleStory.drawScreen')
}
