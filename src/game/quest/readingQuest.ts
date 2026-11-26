// Port of FairyWings/Game/Quest/ReadingQuest.swift
import { f32, f32Add, f32Sub, sat } from '../../engine/core/math'
import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import * as Player from '../actors/player'
import * as Npc from '../actors/npc'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import * as ReadingCast from '../climbReading/readingCast'
import * as AudioMix from '../config/audioMix'
import * as PhonicsSettings from '../config/phonicsSettings'
import type * as Effects from '../fx/effects'
import * as Party from '../fx/party'
import type * as SpectacleProtocols from '../fx/spectacleProtocols'
import type * as StarOrbs from '../fx/starOrbs'
import type * as WandStream from '../fx/wandStream'
import * as Game from '../game'
import * as PhraseChoice from '../pool/phraseChoice'
import * as PhrasePool from '../pool/phrasePool'
import * as Phrases from '../pool/phrases'
import * as PhraseSettings from '../pool/phraseSettings'
import type * as SkySightArt from '../pool/skySightArt'
import * as WingCharm from '../prizes/wingCharm'
import * as ClueField from '../reading/clueField'
import * as ClueThing from '../reading/clueThing'
import type * as MeadowArt from '../reading/meadowArt'
import type * as ReadAlong from '../reading/readAlong'
import * as ReadingTurn from '../reading/readingTurn'
import * as SentenceSign from '../reading/sentenceSign'
import type * as LeftWall from '../world/leftWall'
import * as LevelExit from '../world/levelExit'
import * as ObstacleCourse from '../world/obstacleCourse'
import * as Story from './story'
import * as VoiceCues from './voiceCues'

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

/**
 * Her two answers' lengths as the Swift's `Float` sums (`seconds + pause`), the limits the phase
 * timer is compared with (docs/PORTING.md §5 "Timers count in 32 bits").
 */
const REPLY_FOR = f32Add(f32(AudioMix.Voice.crystalAccept.seconds), Tuning.replyPause)
const WINGS_REPLY_FOR = f32Add(f32(AudioMix.Voice.crystalWings.seconds), Tuning.wingsReplyPause)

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
  // Private.
  /** The phrase was given (tests, `?sentence=`): the pool doesn't pick another at the start. */
  readonly phraseGiven: boolean
  skipReadingPending: boolean
  movedAt: number | null
  charmsSent: number
  startX: number
  hopTimer: number
  fieldGoal: number
  walkedOver: boolean
  farewellPlaced: boolean
  /** Where she stood as they set off walking (the camera holds on it), world x. */
  walkOffFrom: number
  lastNow: number
  /** The elf's hand, for the toss (scratch). */
  readonly hand: Vec2
  /** The ceremony's "she's back on the grass" callback (made once). */
  readonly onWingsArrived: () => void
  /** The `Story` record and the `ClimbReadingEvents` record (made once). */
  storyRecord: Story.Story | null
  readonly readingEvents: ClueProtocols.ClimbReadingEvents
}

/** Each phase's place in `phaseNames`. */
const phaseIndexes: ReadonlyMap<Phase, number> = new Map(allPhases.map((p, i) => [p, i]))

/** Which quest each `Story` record made by `story` belongs to (Swift's `as? ReadingQuest`). */
const quests = new WeakMap<Story.Story, ReadingQuest>()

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
  const chosen = phrase ?? PhrasePool.pickOne(PhraseSettings.create(), 'wholeSentence', PhrasePool.fewGaps)
    ?? PhrasePool.choice(Phrases.all[0]!, PhraseSettings.create(), 'wholeSentence', PhrasePool.fewGaps)
  const turn = ReadingTurn.create(ReadingCast.create(cast.player, cast.star, cast.effects, cast.sound))
  const quest: ReadingQuest = {
    phase: 'greet', phaseTime: 0, clock: 0, phrase: chosen, sentenceLocked: false, wingsGone: false, greeted: false,
    ending: 0, usesDoor: Tuning.usesDoor, cast, turn, field: ClueField.create(cast.effects, art, sightArt),
    cues: VoiceCues.create(cast.voice), events: null, phraseGiven: phrase !== null, skipReadingPending: false,
    movedAt: null, charmsSent: 0, startX: 0, hopTimer: 0, fieldGoal: 0, walkedOver: false, farewellPlaced: false,
    walkOffFrom: 0, lastNow: 0, hand: { x: 0, y: 0 },
    onWingsArrived: () => wingsArrived(quest),
    storyRecord: null,
    readingEvents: {
      readingStars: (count, goal) => readingStars(quest, count, goal),
      readingSentence: (id, locked) => readingSentence(quest, id, locked),
      readingFinished: (stop) => readingFinished(quest, stop),
    },
  }
  turn.dissolves = false
  ReadingTurn.preparePhrase(turn, chosen)
  turn.onWordRead = (_word) => Npc.wave(cast.elf, Tuning.wordWave)
  return quest
}

/** The `Story` the game runs: this quest's hooks, the rest defaulted (`Story.withDefaults`). Load time. */
export function story(quest: ReadingQuest): Story.Story {
  if (quest.storyRecord !== null) return quest.storyRecord
  const s = Story.withDefaults({
    start: (game) => start(quest, game),
    update: (dt, now, view, aim, input) => update(quest, dt, now, view, aim, input),
    starSwirl: () => starSwirl(quest),
    cameraTarget: (base, out) => cameraTarget(quest, base, out),
    drawWorldAlpha: (r, alpha) => drawWorldAlpha(quest, r, alpha),
    drawScreen: (r, alpha) => drawScreen(quest, r, alpha),
    phaseNames: () => phaseNames,
    phaseIndex: () => phaseIndex(quest),
    phaseTime: () => quest.phaseTime,
    talking: () => talking(quest),
    skipTalk: () => skipTalk(quest),
    grownUpOk: () => grownUpOk(quest),
    canSkipReading: () => canSkipReading(quest),
    skipReading: () => skipReading(quest),
    confirmReading: (what) => confirmReading(quest, what),
    ending: () => quest.ending,
    attacked: (facing) => attacked(quest, facing),
    captured: (facing) => captured(quest, facing),
  })
  quest.storyRecord = s
  quests.set(s, quest)
  return s
}

/**
 * The quest behind a `Story` made by `story`, or null for any other story (Swift
 * `story as? ReadingQuest`; `Game.readingQuest` and the autopilot use it).
 */
export function fromStory(story: Story.Story): ReadingQuest | null {
  return quests.get(story) ?? null
}

// Read-only views for the game and the HUD

/** The word being read (or just read). */
export function currentWord(quest: ReadingQuest): number {
  return quest.turn.currentWord
}

/** Stars earned (one per word, counted as each star orb joins Twinkle's swirl). */
export function stars(quest: ReadingQuest): number {
  return quest.turn.stars
}

/** The whole sentence in the sky. */
export function sign(quest: ReadingQuest): SentenceSign.SentenceSign {
  return quest.turn.sign
}

/** The rules for reading it. */
export function reader(quest: ReadingQuest): ReadAlong.ReadAlong {
  return quest.turn.reader
}

/** The magic from her wand to the lit letter. */
export function stream(quest: ReadingQuest): WandStream.WandStream {
  return quest.turn.stream
}

/** The stars she earns, swirling round Twinkle. */
export function starOrbs(quest: ReadingQuest): StarOrbs.StarOrbs {
  return quest.turn.starOrbs
}

/** True while the elf or Crystal is in a talking phase (the HUD's Skip button). */
export function talking(quest: ReadingQuest): boolean {
  return talkPhases.has(quest.phase)
}

/** One star per word. */
export function starGoal(quest: ReadingQuest): number {
  return ReadingTurn.starGoal(quest.turn)
}

/** The grown-up may still skip the reading (until every word is read). */
export function canSkipReading(quest: ReadingQuest): boolean {
  return beforeReadPhases.has(quest.phase)
}

/** She is frozen in place (reading). */
export function still(quest: ReadingQuest): boolean {
  return stillPhases.has(quest.phase)
}

/** True if the story is in one of `phases`. */
export function inPhase(quest: ReadingQuest, phases: ReadonlySet<Phase>): boolean {
  return phases.has(quest.phase)
}

// Story hooks (stats, logs, the HUD, the ceremony)

/** The phase's place in `phaseNames`. */
export function phaseIndex(quest: ReadingQuest): number {
  return phaseIndexes.get(quest.phase) ?? 0
}

/** The stars she earns swirl round Twinkle. */
export function starSwirl(quest: ReadingQuest): StarOrbs.StarOrbs | null {
  return starOrbs(quest)
}

// Story

/** Wires the quest to the game (its events, the HUD's phonics and pool) and picks the phrase. */
export function start(quest: ReadingQuest, game: Game.Game): void {
  quest.events = Game.storyEvents(game)
  quest.turn.events = quest.readingEvents
  ReadingTurn.setSettings(quest.turn, game.hud === null ? null : game.hud.phonics)
  quest.startX = quest.cast.player.x
  if (!quest.phraseGiven && game.hud !== null) {
    // The meadow keeps the protocol's default reading mode (the whole sentence).
    const mode = PhonicsSettings.modeLevelDefault(game.hud.phonics, 'wholeSentence')
    const next = PhrasePool.pickOne(game.hud.pool, mode, PhrasePool.fewGaps)
    if (next !== null) {
      quest.phrase = next
      ReadingTurn.preparePhrase(quest.turn, next)
    }
  }
  quest.events.storySentence(PhraseChoice.id(quest.phrase), false)
  quest.events.storyStars(0, starGoal(quest))
}

/** The grown-up's ✓. */
export function grownUpOk(quest: ReadingQuest): void {
  ReadingTurn.grownUpOk(quest.turn)
}

/**
 * The grown-up's confirmations count only while the sentence is being read (the turn drops them
 * otherwise).
 */
export function confirmReading(quest: ReadingQuest, what: ReadingTurn.ReadingConfirm): void {
  ReadingTurn.confirm(quest.turn, what)
}

/**
 * The grown-up skipped the reading (the grown-ups panel): next step, it's as if she had read
 * every word. Any talking stops, the sentence goes up if it isn't yet, the stars still to
 * earn join Twinkle's swirl and the party starts.
 */
export function skipReading(quest: ReadingQuest): void {
  quest.skipReadingPending = true
}

/** A grown-up skipped the talking (hello, reply, wingsTalk, wingsReply). */
export function skipTalk(quest: ReadingQuest): void {
  if (!talking(quest)) return
  VoiceCues.skip(quest.cues)
  switch (quest.phase) {
    case 'hello':
      quest.phaseTime = Math.max(quest.phaseTime, f32(Tuning.helloFor))
      Npc.wave(quest.cast.elf, Tuning.waveAfterHello)
      return
    case 'reply':
      quest.phaseTime = Math.max(quest.phaseTime, REPLY_FOR)
      return
    case 'wingsTalk':
      quest.phaseTime = Math.max(quest.phaseTime, f32(Tuning.wingsTalkFor))
      return
    case 'wingsReply':
      quest.phaseTime = Math.max(quest.phaseTime, WINGS_REPLY_FOR)
      return
    default:
      return
  }
}

/** She waved her wand facing ±1 (bops a clue thing in the catch phases). */
export function attacked(quest: ReadingQuest, facing: number): void {
  if (!catchPhases.has(quest.phase)) return
  const p = quest.cast.player
  const thing = ClueField.inFront(quest.field, p.x, p.y, facing)
  if (thing === null) return
  ClueField.bop(quest.field, thing)
  play(quest, 'stomp', 0.6, 1.3)
}

/** She tried to catch something facing ±1 (a clue thing in the catch phases). */
export function captured(quest: ReadingQuest, facing: number): void {
  if (!catchPhases.has(quest.phase)) return
  const p = quest.cast.player
  const thing = ClueField.inFront(quest.field, p.x, p.y, facing)
  if (thing === null) return
  if (thing.isTarget) {
    ClueField.catchRight(quest.field, thing)
    play(quest, 'collect')
    Sidekick.react(quest.cast.star, StarFace.StarFace.spin, 1.2, StarFace.StarFace.cheer, 1.2)
    enter(quest, 'opening')
    return
  }
  ClueField.catchWrong(quest.field, thing, p.x)
  Sidekick.react(quest.cast.star, StarFace.StarFace.curious, 0.9)
  Player.hurtFrom(p, thing.x)
}

/** One step of the plot (see `Story.update`). */
export function update(
  quest: ReadingQuest, dt: number, now: number, view: Story.QuestView, aim: Pointer.PointerAim | null,
  input: InputState.InputState | null,
): void {
  quest.lastNow = now
  const player = quest.cast.player
  const elf = quest.cast.elf
  quest.clock = f32Add(quest.clock, dt)
  quest.phaseTime = f32Add(quest.phaseTime, dt)

  if (quest.skipReadingPending) {
    quest.skipReadingPending = false
    if (canSkipReading(quest)) skipToAllRead(quest, view)
  }

  // Always (spec 8.2).
  const d = Math.abs(player.x - elf.x)
  const nearElf = d < Tuning.talkRange && player.y > Tuning.talkBelow
  if (!elfOwnPhases.has(quest.phase)) Npc.lookAt(elf, player.x)
  Npc.setGreeting(elf, quest.phase === 'greet' && d < (elf.greeting ? Tuning.greetLeave : Tuning.greetRange)
    && player.y > Tuning.greetBelow)
  player.still = stillPhases.has(quest.phase)
  updateWingsLeaving(quest, player)

  // This phase.
  stepPhase(quest, dt, view, d, nearElf)

  // After the phase: the reading (and the phase following it), the field, the voice.
  ReadingTurn.update(quest.turn, dt, now, view, aim, input)
  followTurn(quest)
  if (quest.field.started) ClueField.update(quest.field, dt, quest.cast.wall.wallX)
  VoiceCues.update(quest.cues, quest.phase, quest.phaseTime, now, elf)
}

/** The current phase's work for one step. */
function stepPhase(quest: ReadingQuest, dt: number, view: Story.QuestView, d: number, nearElf: boolean): void {
  const player = quest.cast.player
  const elf = quest.cast.elf
  switch (quest.phase) {
    case 'greet':
      if (nearElf) meet(quest)
      return
    case 'hello':
      if (quest.phaseTime < f32(Tuning.helloFor)) return
      Npc.talk(elf, false)
      enter(quest, d < Tuning.greetLeave ? 'reply' : 'greet')
      return
    case 'reply':
      if (quest.phaseTime >= REPLY_FOR) toss(quest, view)
      return
    case 'toss':
    case 'read':
    case 'wordCheer':
      return
    case 'party':
      stepParty(quest, dt)
      return
    case 'lead':
      stepLead(quest, dt, view)
      return
    case 'seek':
    case 'wings':
      Npc.follow(elf, player, null, dt, Tuning.followBehind, Tuning.followSpeed)
      return
    case 'free':
      if (LevelExit.isOpen(quest.cast.exit)) {
        quest.farewellPlaced = false
        enter(quest, 'farewell')
        return
      }
      Npc.follow(elf, player, null, dt, Tuning.followBehind, Tuning.followSpeed)
      return
    case 'farewell':
      stepFarewell(quest, dt)
      return
    case 'opening': {
      Npc.follow(elf, player, null, dt, Tuning.followBehind, Tuning.followSpeed)
      const thing = quest.field.target
      if (thing !== null && ClueThing.isOpened(thing)) burstOpen(quest, thing)
      return
    }
    case 'wingsTalk':
      stepWingsTalk(quest, dt)
      return
    case 'wingsReply':
      if (quest.phaseTime >= WINGS_REPLY_FOR) answered(quest)
      return
    case 'walkOff':
      stepWalkOff(quest, dt)
      return
  }
}

/** Near the elf: the hello the first time, her reply after that. */
function meet(quest: ReadingQuest): void {
  if (quest.greeted) {
    enter(quest, 'reply')
    return
  }
  quest.greeted = true
  Npc.wave(quest.cast.elf, Tuning.helloFor + Tuning.waveAfterHello)
  enter(quest, 'hello')
}

/** The elf hops for joy, then sets off once the party is over and he's down. */
function stepParty(quest: ReadingQuest, dt: number): void {
  const elf = quest.cast.elf
  quest.hopTimer = f32Sub(quest.hopTimer, dt)
  if (quest.phaseTime < f32(Tuning.hopUntil) && quest.hopTimer <= 0 && !Npc.airborne(elf)) {
    Npc.hop(elf, Tuning.hopSpeed, Tuning.hopGravity)
    quest.hopTimer = f32(Tuning.hopEvery)
  }
  if (quest.phaseTime >= f32(Tuning.partyFor) && !Npc.airborne(elf)) setOff(quest)
}

/** He leads her toward the field. */
function stepLead(quest: ReadingQuest, dt: number, view: Story.QuestView): void {
  const event = Npc.lead(quest.cast.elf, quest.cast.player, quest.fieldGoal, dt, view.width)
  if (event === 'fetched') Sidekick.react(quest.cast.star, StarFace.StarFace.curious, 0.8)
  if (event === 'reachedGoal') enter(quest, 'seek')
}

/** He stays behind on the grass, looking up at her and waving goodbye. */
function stepFarewell(quest: ReadingQuest, dt: number): void {
  const elf = quest.cast.elf
  if (!quest.farewellPlaced) {
    const spot = Math.min(elf.x, quest.cast.exit.island.middle - Tuning.farewellBack)
    quest.farewellPlaced = Npc.walkTo(elf, spot, dt, Tuning.elfRunSpeed)
  }
  if (!quest.farewellPlaced) return
  Npc.lookAt(elf, quest.cast.player.x)
  Npc.wave(elf, 1)
}

/** He walks over to her (for up to 2 s), looks at her, and the line runs its length. */
function stepWingsTalk(quest: ReadingQuest, dt: number): void {
  const elf = quest.cast.elf
  const player = quest.cast.player
  if (!quest.walkedOver) {
    const arrived = Npc.walkTo(elf, player.x - player.facing * Tuning.followBehind, dt, Tuning.elfRunSpeed)
    if (arrived || quest.phaseTime >= f32(Tuning.wingsTalkWalkFor)) {
      quest.walkedOver = true
      Npc.stand(elf)
    }
  }
  if (quest.walkedOver) Npc.lookAt(elf, player.x)
  if (quest.phaseTime >= f32(Tuning.wingsTalkFor)) enter(quest, 'wingsReply')
}

/** Her answer is over: free play to the door, or the walk off. */
function answered(quest: ReadingQuest): void {
  if (!quest.usesDoor) {
    setOffWalking(quest)
    return
  }
  Npc.wave(quest.cast.elf, Tuning.wingsTalkWave)
  enter(quest, 'free')
  if (quest.events !== null) quest.events.storyShowExit()
}

/** They walk off to the right; the scene fades and blurs out, then the level is over. */
function stepWalkOff(quest: ReadingQuest, dt: number): void {
  const player = quest.cast.player
  Player.walk(player, quest.walkOffFrom + Tuning.walkOffBy)
  Npc.follow(quest.cast.elf, player, null, dt, Tuning.walkOffBehind, Tuning.followSpeed)
  if (quest.ending >= 1) return
  // In Float, as the Swift: its crossing of 1 ends the level on the step iOS does.
  quest.ending = f32(sat(f32(f32Sub(quest.phaseTime, Tuning.walkOffFadeAfter) / f32(Tuning.walkOffFadeFor))))
  if (quest.ending >= 1 && quest.events !== null) quest.events.storyEnded()
}

/**
 * While they walk off, the camera holds where it was (they walk off the edge of the screen):
 * `base` copied into `out`, changed then. Frame path.
 */
export function cameraTarget(quest: ReadingQuest, base: Camera.CameraTarget, out: Camera.CameraTarget): Camera.CameraTarget {
  out.x = base.x
  out.y = base.y
  out.vx = base.vx
  out.facing = base.facing
  out.frozen = base.frozen
  out.flying = base.flying
  out.ceremonyY = base.ceremonyY
  if (quest.phase !== 'walkOff') return out
  out.x = quest.walkOffFrom
  out.vx = 0
  out.frozen = true
  return out
}

// Drawing

/** The clue field (Swift `drawWorld(_:alpha:)`, the `Story.drawWorldAlpha` slot). */
export function drawWorldAlpha(quest: ReadingQuest, r: Quads.Quads, alpha: number): void {
  ClueField.draw(quest.field, r, alpha)
}

/** The reading turn's screen layer (the sentence, the wand stream…). */
export function drawScreen(quest: ReadingQuest, r: Quads.Quads, alpha: number): void {
  ReadingTurn.drawScreen(quest.turn, r, alpha)
}

// Beats

function enter(quest: ReadingQuest, p: Phase): void {
  quest.phase = p
  quest.phaseTime = 0
}

/** 1.6 s after she first moves, both pairs of wings flutter off (one after the other) to hide. */
function updateWingsLeaving(quest: ReadingQuest, player: Player.Player): void {
  const charms = quest.cast.charms
  if (quest.movedAt === null && (Math.abs(player.x - quest.startX) > Tuning.movedFrom || !player.grounded)) {
    quest.movedAt = quest.clock
  }
  const m = quest.movedAt
  if (m === null || quest.charmsSent >= charms.length) return
  const due = f32(f32Add(m, Tuning.wingsLeaveAfter) + f32(quest.charmsSent * f32(Tuning.wingsLeaveStagger)))
  if (quest.clock < due) return
  const charm = charms[quest.charmsSent]!
  const k = quest.charmsSent
  WingCharm.flyAway(charm, charm.x + Tuning.wingsHideRight + k * Tuning.wingsHideStep.x,
    Tuning.wingsHideY + k * Tuning.wingsHideStep.y)
  if (quest.charmsSent === 0) Sidekick.react(quest.cast.star, StarFace.StarFace.curious, 1.2)
  quest.charmsSent += 1
  quest.wingsGone = quest.charmsSent >= charms.length
}

/**
 * The elf throws the sentence into the sky from his hand (spec 8.3 toss; the turn bursts the
 * magic there and locks it).
 */
function toss(quest: ReadingQuest, view: Story.QuestView): void {
  enter(quest, 'toss')
  const elf = quest.cast.elf
  Npc.talk(elf, false)
  Npc.toss(elf)
  const hand = Npc.handPoint(elf, quest.hand)
  quest.sentenceLocked = true
  ReadingTurn.tossFrom(quest.turn, hand.x - view.x, hand.y - view.y, view)
}

/**
 * The reading was skipped: the talking stops and the sentence goes up if it hasn't, and every
 * word counts as read (once it's in place).
 */
function skipToAllRead(quest: ReadingQuest, view: Story.QuestView): void {
  quest.greeted = true
  if (talking(quest)) VoiceCues.skip(quest.cues)
  if (!quest.sentenceLocked) toss(quest, view)
  ReadingTurn.skipReading(quest.turn)
}

/**
 * While she reads, the story's phase follows the turn's (the gaps way counts as reading); once
 * every word is read the party starts.
 */
function followTurn(quest: ReadingQuest): void {
  if (quest.phase !== 'toss' && quest.phase !== 'read' && quest.phase !== 'wordCheer') return
  const next = phaseOfTurn(quest.turn.phase)
  if (next === null) {
    startParty(quest)
    return
  }
  if (next !== quest.phase) enter(quest, next)
}

/** The story's phase for the turn's (null: every word is read). */
function phaseOfTurn(p: ReadingTurn.Phase): Phase | null {
  switch (p) {
    case 'idle':
    case 'toss':
      return 'toss'
    case 'read':
    case 'fly':
    case 'rise':
    case 'fill':
    case 'readAll':
      return 'read'
    case 'wordCheer':
      return 'wordCheer'
    case 'allRead':
    case 'dissolve':
    case 'done':
      return null
  }
}

/**
 * Every word read: the party starts at once (spec 8.3, 10.7); the elf's "You found all the
 * words!" comes a second in (`VoiceCues`).
 */
function startParty(quest: ReadingQuest): void {
  enter(quest, 'party')
  const shown = ReadingTurn.shownSign(quest.turn)
  if (shown !== null) SentenceSign.celebrateAll(shown)
  Party.start(quest.cast.party)
  Sidekick.react(quest.cast.star, StarFace.StarFace.spin, 1.5, StarFace.StarFace.cheer, 2.5)
  play(quest, 'star')
  Npc.wave(quest.cast.elf, Tuning.partyFor)
  quest.hopTimer = f32(Tuning.firstHop)
}

/**
 * The party is over: the course and the field are laid out ahead of them and the elf sets off
 * to lead her, talking as he goes ("Let's go get the wings!" follows his line).
 */
function setOff(quest: ReadingQuest): void {
  const cast = quest.cast
  Npc.stand(cast.elf)
  const x0 = Math.max(cast.player.x, cast.elf.x)
  ObstacleCourse.start(cast.course, x0)
  ClueField.start(quest.field, quest.phrase, cast.course.fieldX)
  const things = quest.field.things
  quest.fieldGoal = (things.length > 0 ? things[0]!.x : cast.course.fieldX) - Tuning.goalShort
  Npc.startLead(cast.elf)
  Sidekick.react(cast.star, StarFace.StarFace.cheer, 1)
  enter(quest, 'lead')
}

/**
 * The right thing has finished opening: it bursts, the sentence swirls away and the wings
 * emerge for the ceremony.
 */
function burstOpen(quest: ReadingQuest, thing: ClueThing.ClueThing): void {
  const p = ClueField.burst(quest.field, thing)
  play(quest, 'star')
  ReadingTurn.hide(quest.turn)
  enter(quest, 'wings')
  if (quest.events !== null) quest.events.storyWingsFound(p.x, p.y, quest.onWingsArrived)
}

/** The ceremony is over: she's on the grass wearing the wings. */
function wingsArrived(quest: ReadingQuest): void {
  if (quest.phase !== 'wings') return
  quest.walkedOver = false
  enter(quest, 'wingsTalk')
}

/** Her answer is over: the story takes them both over and they walk off to the right together. */
function setOffWalking(quest: ReadingQuest): void {
  quest.walkOffFrom = quest.cast.player.x
  Npc.stand(quest.cast.elf)
  Sidekick.react(quest.cast.star, StarFace.StarFace.happy, 1)
  enter(quest, 'walkOff')
}

function play(quest: ReadingQuest, name: AudioMix.SoundName, volume = 1, rate = 1): void {
  if (quest.cast.sound !== null) quest.cast.sound.play(name, volume, rate)
}

// The reading's reports (Swift `extension ReadingQuest: ClimbReadingEvents`)

export function readingStars(quest: ReadingQuest, count: number, goal: number): void {
  if (quest.events !== null) quest.events.storyStars(count, goal)
}

export function readingSentence(quest: ReadingQuest, id: string, locked: boolean): void {
  if (quest.events !== null) quest.events.storySentence(id, locked)
}

export function readingFinished(_quest: ReadingQuest, _stop: number): void {}

/** The quest as its reading turn's `ClimbReadingEvents` (the conformance). Load time. */
export function climbReadingEvents(quest: ReadingQuest): ClueProtocols.ClimbReadingEvents {
  return quest.readingEvents
}
