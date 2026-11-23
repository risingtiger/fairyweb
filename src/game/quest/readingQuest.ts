// Port of FairyWings/Game/Quest/ReadingQuest.swift
// SKELETON: signatures only
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import type * as Player from '../actors/player'
import * as Npc from '../actors/npc'
import type * as Sidekick from '../actors/sidekick'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import * as AudioMix from '../config/audioMix'
import type * as Effects from '../fx/effects'
import * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import type * as WandStream from '../fx/wandStream'
import type * as Game from '../game'
import { notPorted } from '../notPorted'
import type * as SkySightArt from '../pool/skySightArt'
import type * as WingCharm from '../prizes/wingCharm'
import type * as ClueField from '../reading/clueField'
import type * as MeadowArt from '../reading/meadowArt'
import type * as ReadAlong from '../reading/readAlong'
import type * as ReadingTurn from '../reading/readingTurn'
import * as SentenceSign from '../reading/sentenceSign'
import type * as LeftWall from '../world/leftWall'
import type * as LevelExit from '../world/levelExit'
import type * as ObstacleCourse from '../world/obstacleCourse'
import type * as Story from './story'
import type * as VoiceCues from './voiceCues'
import type * as PhraseChoice from '../pool/phraseChoice'

/**
 * The people and things the meadow's story directs. The game makes them; the quest only
 * scripts them.
 */
export type QuestCast = {
  readonly player: Player.Player
  readonly elf: Npc.Npc
  readonly star: Sidekick.Sidekick
  readonly course: ObstacleCourse.ObstacleCourse
  readonly wall: LeftWall.LeftWall
  /** The wing charms floating over the start (they fly off to hide once she moves). */
  readonly charms: readonly WingCharm.WingCharm[]
  /** The door out at the end (the game runs it; the story says when it appears). */
  readonly exit: LevelExit.LevelExit
  readonly effects: Effects.Effects
  readonly party: Party.Party
  /** Sound effects by spec 12.2 name (null: silent). */
  readonly sound: SpectacleProtocols.SoundPlayer | null
  /** The elf's voice (null: silent; his mouth still follows the schedule). */
  readonly voice: VoiceCues.VoicePlayer | null
}

/** Where the story is (spec 8.3). */
export type Phase =
  | 'greet' | 'hello' | 'reply' | 'toss' | 'read' | 'wordCheer' | 'party' | 'lead' | 'seek' | 'opening' | 'wings'
  | 'wingsTalk' | 'wingsReply' | 'walkOff' | 'free' | 'farewell'

/** Every phase in order (Swift `Phase.allCases`). */
export const allPhases: readonly Phase[] = [
  'greet', 'hello', 'reply', 'toss', 'read', 'wordCheer', 'party', 'lead', 'seek', 'opening', 'wings',
  'wingsTalk', 'wingsReply', 'walkOff', 'free', 'farewell',
]

/** Spec 8.1, every constant. */
export const Tuning = {
  /** The wings fly off this long after she first moves, seconds. */
  wingsLeaveAfter: 1.6,
  /** …"moves" = more than this far from her start x (or off the ground), world units. */
  movedFrom: 20,
  /** The second pair leaves this long after the first ("one after the other"), seconds. */
  wingsLeaveStagger: 0.35,
  /**
   * Where the wings flutter off to hide: this far right of and this high above where they
   * float (well off screen up and to the right), the second pair further still.
   */
  wingsHideRight: 1500,
  wingsHideY: -1700,
  wingsHideStep: { x: 350, y: -150 } as const,
  /**
   * The sentence's top edge below the top of the screen and its tallest letters (the
   * sign's own tunables; restated for the spec's table).
   */
  sentenceTop: SentenceSign.Tuning.top,
  letterHeight: SentenceSign.Tuning.maxLetterHeight,
  /** She's near enough to talk within this many units of the elf (feet below −260). */
  talkRange: 230,
  talkBelow: -260,
  /** He greets her (waves) within 420 and stops beyond 520 (feet below −500). */
  greetRange: 420,
  greetLeave: 520,
  greetBelow: -500,
  /**
   * The hello's three lines start at these times; it lasts 23.15 s (a moment after the last
   * line) and he keeps waving 15 s.
   */
  helloLines: [0, 11.35, 19.7] as readonly number[],
  helloFor: 23.15,
  waveAfterHello: 15,
  /**
   * Crystal's reply: her line, then this pause before he tosses the sentence (the words
   * appear only once she has spoken).
   */
  replyPause: 0.35,
  replyFor: AudioMix.Voice.crystalAccept.seconds + 0.35,
  /** What the grown-up types. */
  grownUpWord: 'ok',
  /** A typed "ok" swallows a K (spell) pressed this recently, milliseconds. */
  okSwallowsCastMs: 1000,
  /** The wand rises once the finger is this many letter heights below the last line. */
  wandReach: 2.5,
  /**
   * A word's star orb waits this far below the sign (world), pops 100 above that, and is
   * rounded up 1.1 s after it popped (on its own clock, while the next word is read).
   */
  starDrop: 150,
  starPop: 100,
  starRise: 1.1,
  /**
   * The next word starts this soon after a word is read, so she can tap its first letter
   * straight away, seconds.
   */
  wordCheerFor: 0.2,
  /** The elf waves this long for each word read, seconds. */
  wordWave: 2.4,
  /** Each confirmed sound's chime is this much higher than the one before (rate step). */
  chimeStep: 0.09,
  /** The elf's running speed when he walks over to her, units/s. */
  elfRunSpeed: 980,
  /**
   * The party starts as the last word is read and lasts as long as its light show (a third
   * of the old 5.5 s); the elf says they found all the words this far into it, seconds.
   */
  partyFor: Party.Tuning.duration,
  allWordsAt: 1.0,
  /**
   * The elf hops for joy in the party: launch speed, gravity, every 0.75 s (first at 0.3 s)
   * while the party is younger than 1.1 s (so the last hop lands before it ends).
   */
  hopSpeed: 1050,
  hopGravity: 3200,
  hopEvery: 0.75,
  firstHop: 0.3,
  hopUntil: 1.1,
  /**
   * Leading her (spec 8.4; the elf's own tunables): run 640, "far" 0.36 of the view, wait
   * 2.5 s before fetching, beckon 1.2 s. His goal is 250 short of the first clue thing.
   */
  leadSpeed: Npc.Tuning.leadSpeed,
  leadAhead: Npc.Tuning.leadFar,
  leadWait: Npc.Tuning.leadWaitFor,
  beckonFor: Npc.Tuning.beckonFor,
  goalShort: 250,
  /** The clue field starts this far past the course's end, world units. */
  fieldAhead: 800,
  /** The elf follows 240 behind her at up to 980 units/s. */
  followBehind: 240,
  followSpeed: 980,
  /** The wings rise to this height out of the burst thing, world y. */
  wingsRiseTo: -520,
  /**
   * "I can't believe you found your wings!": 4.6 s; he walks over for up to 2 s, then
   * waves 2 s at the end.
   */
  wingsTalkFor: 4.6,
  wingsTalkWalkFor: 2,
  wingsTalkWave: 2,
  /** Crystal's answer once she has her wings: her line, then this pause before free play. */
  wingsReplyPause: 0.35,
  wingsReplyFor: AudioMix.Voice.crystalWings.seconds + 0.35,
  /**
   * The way out of the meadow (`usesDoor`'s default): false, they walk off the right of the
   * screen together after her answer (the door is never shown); true, she flies about until
   * she finds the floating island and its door.
   */
  usesDoor: false,
  /**
   * Walking off: she walks this far right of where she stood (well past the screen's right
   * edge, which holds still), the elf this far behind her (catching up at up to
   * `followSpeed`); the scene starts fading and blurring out this long in and takes this
   * long, world units and seconds.
   */
  walkOffBy: 2600,
  walkOffBehind: 200,
  walkOffFadeAfter: 3.0,
  walkOffFadeFor: 2.2,
  /**
   * Once the door opens the elf stays behind: he stands at least this far left of where the
   * door comes to rest (on the grass below) and waves goodbye, world units.
   */
  farewellBack: 420,
} as const

/** The phases where she can't walk (her reply, reading and its party; spec 4.11). */
export const stillPhases: ReadonlySet<Phase> = new Set<Phase>(['reply', 'toss', 'read', 'wordCheer', 'party', 'walkOff'])
/** The phases where the elf moves on his own (otherwise he turns to look at her). */
export const elfOwnPhases: ReadonlySet<Phase> = new Set<Phase>(['lead', 'seek', 'opening', 'wings', 'walkOff', 'free', 'farewell'])
/** The phases where the elf or Crystal talks (and the grown-up may skip). */
export const talkPhases: ReadonlySet<Phase> = new Set<Phase>(['hello', 'reply', 'wingsTalk', 'wingsReply'])
/** The phases before every word is read (the grown-up may skip the reading). */
export const beforeReadPhases: ReadonlySet<Phase> = new Set<Phase>(['greet', 'hello', 'reply', 'toss', 'read', 'wordCheer'])
/** The phases where her wand bops and her catches reach the clue things. */
export const catchPhases: ReadonlySet<Phase> = new Set<Phase>(['lead', 'seek'])

/**
 * Every phase's name, in order (made once): Swift's static `phaseNames`. The instance `phaseNames`
 * returns it, so the module has one export for both; the `Story` record's `phaseNames()` returns it.
 */
export const phaseNames: readonly string[] = allPhases

/**
 * The meadow's story (spec 8): the elf greets her and says hello, she says she'll help, he
 * tosses a sentence into the sky, she reads it letter by letter and word by word (a grown-up
 * confirms each with "ok"; or, the way the grown-up may pick instead, she catches its missing
 * letters and fills them in: `ReadingTurn`), every word earns a star, there's a party, the elf
 * leads her over the gaps and islands to a field of clue things, she catches the one the sentence
 * describes, the wings burst out and a light show gives them to her, he says how glad he is and
 * she answers, and then the story takes the two of them over: they walk off the right of the
 * screen together while the scene fades and blurs out, and the tall tree takes over.
 *
 * The level still has its floating island with the door out (`Tuning.usesDoor`): with it on,
 * she flies about freely after her answer while the elf follows, until she finds the island,
 * flies up to it and opens the door, and the elf stays behind waving goodbye as she walks through.
 *
 * Phases: greet → hello → reply → toss → read ⇄ wordCheer → party → lead → seek → opening →
 * wings → wingsTalk → wingsReply → walkOff (or, with the door, free → farewell). Toss, read and
 * wordCheer follow the reading turn's phases (the gaps way is all read).
 *
 * Once she has read every word the party starts at once and is short; the elf says they found all
 * the words a second into it and sets off to lead her as soon as it's over, still talking ("Let's go
 * get the wings!" follows), so she's moving again within a couple of seconds.
 *
 * Fields the Swift marks `private(set)` are read only outside this module. `story(quest)` makes
 * the `Story` record the game runs.
 */
export type ReadingQuest = {
  // State
  /** Where the story is, and for how long. */
  phase: Phase
  phaseTime: number
  /** Seconds since the story started. */
  clock: number
  /** The phrase being read (from the reading pool, `PhrasePool`, unless it was given). */
  phrase: PhraseChoice.PhraseChoice
  /** The sentence is up: it can't change any more. */
  sentenceLocked: boolean
  /** The wings have flown off to hide. */
  wingsGone: boolean
  /** She has met the elf (the hello has begun). */
  greeted: boolean
  /** 0 … 1: how far the scene has faded and blurred out as they walk off (the HUD draws it). */
  ending: number
  /**
   * The meadow ends at its door rather than with the walk off (`Tuning.usesDoor`; the door's
   * tests turn it on). Writable.
   */
  usesDoor: boolean
  // Parts
  readonly cast: QuestCast
  /** The reading of the sentence, either way (it keeps the sentence up as the clue). */
  readonly turn: ReadingTurn.ReadingTurn
  /** The clue things (laid out when the elf says "Let's go"). */
  readonly field: ClueField.ClueField
  /** The elf's voice lines. */
  readonly cues: VoiceCues.VoiceCues
  /** Where the story reports to (the game); null until `start`. */
  events: Story.StoryEvents | null
  // + private state
}

/**
 * Makes the meadow's story for `cast`. `phrase` is the phrase when it's given (tests,
 * `?sentence=`; null: the reading pool picks one now and again at `start`). `art` paints the
 * clue things and `sightArt` the reading pool's pictures (null: drawn from shapes).
 *
 * Defaults: phase 'greet'; phaseTime, clock 0; sentenceLocked, wingsGone, greeted false; ending 0;
 * usesDoor `Tuning.usesDoor`; events null.
 */
export function create(
  cast: QuestCast, phrase: PhraseChoice.PhraseChoice | null = null, art: MeadowArt.MeadowArt | null = null,
  sightArt: SkySightArt.SkySightArt | null = null,
): ReadingQuest {
  void [cast, phrase, art, sightArt]
  return notPorted('ReadingQuest.init')
}

/** The `Story` the game runs: this quest's hooks, the rest defaulted (`Story.withDefaults`). Load time. */
export function story(quest: ReadingQuest): Story.Story {
  void quest
  return notPorted('ReadingQuest.story')
}

/**
 * The quest behind a `Story` made by `story`, or null for any other story (Swift
 * `story as? ReadingQuest`; `Game.readingQuest` and the autopilot use it).
 */
export function fromStory(story: Story.Story): ReadingQuest | null {
  void story
  return notPorted('ReadingQuest.fromStory')
}

// Read-only views for the game and the HUD

/** The word being read (or just read). */
export function currentWord(quest: ReadingQuest): number {
  void quest
  return notPorted('ReadingQuest.currentWord')
}

/** Stars earned (one per word, counted as each star orb joins Twinkle's swirl). */
export function stars(quest: ReadingQuest): number {
  void quest
  return notPorted('ReadingQuest.stars')
}

/** The whole sentence in the sky. */
export function sign(quest: ReadingQuest): SentenceSign.SentenceSign {
  void quest
  return notPorted('ReadingQuest.sign')
}

/** The rules for reading it. */
export function reader(quest: ReadingQuest): ReadAlong.ReadAlong {
  void quest
  return notPorted('ReadingQuest.reader')
}

/** The magic from her wand to the lit letter. */
export function stream(quest: ReadingQuest): WandStream.WandStream {
  void quest
  return notPorted('ReadingQuest.stream')
}

/** The stars she earns, swirling round Twinkle. */
export function starOrbs(quest: ReadingQuest): StarOrbs.StarOrbs {
  void quest
  return notPorted('ReadingQuest.starOrbs')
}

/** True while the elf or Crystal is in a talking phase (the HUD's Skip button). */
export function talking(quest: ReadingQuest): boolean {
  void quest
  return notPorted('ReadingQuest.talking')
}

/** One star per word. */
export function starGoal(quest: ReadingQuest): number {
  void quest
  return notPorted('ReadingQuest.starGoal')
}

/** The grown-up may still skip the reading (until every word is read). */
export function canSkipReading(quest: ReadingQuest): boolean {
  void quest
  return notPorted('ReadingQuest.canSkipReading')
}

/** She is frozen in place (reading). */
export function still(quest: ReadingQuest): boolean {
  void quest
  return notPorted('ReadingQuest.still')
}

/** True if the story is in one of `phases`. */
export function inPhase(quest: ReadingQuest, phases: ReadonlySet<Phase>): boolean {
  void [quest, phases]
  return notPorted('ReadingQuest.inPhase')
}

// Story hooks (stats, logs, the HUD, the ceremony)

/** The phase's place in `phaseNames`. */
export function phaseIndex(quest: ReadingQuest): number {
  void quest
  return notPorted('ReadingQuest.phaseIndex')
}

/** The stars she earns swirl round Twinkle. */
export function starSwirl(quest: ReadingQuest): StarOrbs.StarOrbs | null {
  void quest
  return notPorted('ReadingQuest.starSwirl')
}

// Story

/** Wires the quest to the game (its events, the HUD's phonics and pool) and picks the phrase. */
export function start(quest: ReadingQuest, game: Game.Game): void {
  void [quest, game]
  return notPorted('ReadingQuest.start')
}

/** The grown-up's ✓. */
export function grownUpOk(quest: ReadingQuest): void {
  void quest
  return notPorted('ReadingQuest.grownUpOk')
}

/**
 * The grown-up's confirmations count only while the sentence is being read (the turn drops them
 * otherwise).
 */
export function confirmReading(quest: ReadingQuest, what: ReadingTurn.ReadingConfirm): void {
  void [quest, what]
  return notPorted('ReadingQuest.confirmReading')
}

/**
 * The grown-up skipped the reading (the grown-ups panel): next step, it's as if she had read
 * every word. Any talking stops, the sentence goes up if it isn't yet, the stars still to
 * earn join Twinkle's swirl and the party starts.
 */
export function skipReading(quest: ReadingQuest): void {
  void quest
  return notPorted('ReadingQuest.skipReading')
}

/** A grown-up skipped the talking (hello, reply, wingsTalk, wingsReply). */
export function skipTalk(quest: ReadingQuest): void {
  void quest
  return notPorted('ReadingQuest.skipTalk')
}

/** She waved her wand facing ±1 (bops a clue thing in the catch phases). */
export function attacked(quest: ReadingQuest, facing: number): void {
  void [quest, facing]
  return notPorted('ReadingQuest.attacked')
}

/** She tried to catch something facing ±1 (a clue thing in the catch phases). */
export function captured(quest: ReadingQuest, facing: number): void {
  void [quest, facing]
  return notPorted('ReadingQuest.captured')
}

/** One step of the plot (see `Story.update`). */
export function update(
  quest: ReadingQuest, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  void [quest, dt, now, view, aim, input]
  return notPorted('ReadingQuest.update')
}

/**
 * While they walk off, the camera holds where it was (they walk off the edge of the screen):
 * `base` copied into `out`, changed then. Frame path.
 */
export function cameraTarget(quest: ReadingQuest, base: Camera.CameraTarget, out: Camera.CameraTarget): Camera.CameraTarget {
  void [quest, base, out]
  return notPorted('ReadingQuest.cameraTarget')
}

// Drawing

/** The clue field (Swift `drawWorld(_:alpha:)`, the `Story.drawWorldAlpha` slot). */
export function drawWorldAlpha(quest: ReadingQuest, r: Quads.Quads, alpha: number): void {
  void [quest, r, alpha]
  return notPorted('ReadingQuest.drawWorld')
}

/** The reading turn's screen layer (the sentence, the wand stream…). */
export function drawScreen(quest: ReadingQuest, r: Quads.Quads, alpha: number): void {
  void [quest, r, alpha]
  return notPorted('ReadingQuest.drawScreen')
}

// The reading's reports (Swift `extension ReadingQuest: ClimbReadingEvents`)

export function readingStars(quest: ReadingQuest, count: number, goal: number): void {
  void [quest, count, goal]
  return notPorted('ReadingQuest.readingStars')
}

export function readingSentence(quest: ReadingQuest, id: string, locked: boolean): void {
  void [quest, id, locked]
  return notPorted('ReadingQuest.readingSentence')
}

export function readingFinished(quest: ReadingQuest, stop: number): void {
  void [quest, stop]
  return notPorted('ReadingQuest.readingFinished')
}

/** The quest as its reading turn's `ClimbReadingEvents` (the conformance). Load time. */
export function climbReadingEvents(quest: ReadingQuest): ClueProtocols.ClimbReadingEvents {
  void quest
  return notPorted('ReadingQuest.climbReadingEvents')
}
