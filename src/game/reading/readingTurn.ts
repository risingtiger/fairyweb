// Port of FairyWings/Game/Reading/ReadingTurn.swift

// One sentence read, start to finish: every level's reading challenge (spec 7.6, 8.3;
// docs/level3/DESIGN.md §7), in any of the three ways (`ReadingMode`) — the grown-up's pick in the
// grown-ups panel, else the level's own (`levelMode`):
//
// - **The whole sentence**: the sentence is tossed up from a point on screen (the elf's hand,
//   Twinkle, the horizon), she reads it letter by letter and then word by word (`ReadAlong`), a
//   grown-up confirms each step with "ok" (the HUD ✓ through `grownUpOk`, or typed on a keyboard
//   through `InputState`), and every word read cheers and earns a star.
// - **Fill the gaps**: the letters missing from the sentence (`GapPiece`s, as its list brackets
//   them) fly at her out of the distance (`PhonicsChallenge`); she taps one, says it and the
//   grown-up confirms it. With them all caught the sentence comes up from where it was tossed, gaps
//   and all (`GapSentence`), and she drags the letters into their gaps; a word earns its star as its
//   last gap fills. Whole, she reads it all and the grown-up's ok makes it cheer.
// - **Pick the word**: the sentence comes up from where it was tossed with one word missing
//   (`WordPick` picks it, and two others), nothing underlined; the grown-up says the word and three
//   small words float under the sentence (`GapSentence.startPick`). She drags the right one in and
//   the sentence cheers: that's the challenge done.
//
// Either way her wand points at what she's on, with its stream of light flowing to it, a grown-up
// may skip the reading (as if she had read every word) or, from the companion app, confirm the
// letters, the word or the sentence she's on (`confirm`), and when every word is read there's a
// short cheer before the words dissolve (or stay up: `dissolves`). The earned stars swirl round
// Twinkle. When the grown-up switches the way part way through, the sentence starts over the new way
// at once (stars already earned stay earned).
//
// Phases: idle → toss → read ⇄ wordCheer → allRead → dissolve → done; the gaps way: idle → fly →
// rise → fill → readAll → allRead → dissolve → done; picking the word: idle → rise → fill → allRead
// → dissolve → done.
//
// Levels seen from the side (`sideView`, the meadow and the tree) let it do everything in the world:
// the star orbs, keeping Twinkle out from under the words, turning her to point, the world's
// sparkles, the shade behind the flying letters. The clouds draw her from behind in a world of their
// own: there it stays in the screen view and the story does those (`pickedPoint`, `screenTip`,
// `horizonY`).
//
// Drive it with `prepare(…)` (a new sentence, load-time cheap), `toss(…)`, then `update(…)` every
// step — also when idle, so the sign fades, the wand stream's sparkles finish and the star orbs keep
// swirling. Draw `drawScreen` in the screen view; the game draws `starOrbs` round Twinkle (its back
// and front halves). Reading the whole sentence allocates nothing after `create`.
//
// The Swift class conforms to `PhonicsEvents`: `phonicsPicked`, `phonicsCollected` and
// `phonicsMissed` below, which the turn hands to its `flying` challenge as a record
// (`phonicsEvents`).

import { approach, type Vec2 } from '../../engine/core/math'
import * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import * as Player from '../actors/player'
import * as Sidekick from '../actors/sidekick'
import * as StarFace from '../actors/starFace'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import * as ReadingCast from '../climbReading/readingCast'
import * as Controls from '../config/controls'
import * as PhonicsSettings from '../config/phonicsSettings'
import * as Effects from '../fx/effects'
import * as StarOrbs from '../fx/starOrbs'
import * as WandStream from '../fx/wandStream'
import * as PhraseChoice from '../pool/phraseChoice'
import * as ReadingQuest from '../quest/readingQuest'
import type * as Story from '../quest/story'
import * as GapSentence from './gapSentence'
import * as MarkedSentence from './markedSentence'
import * as PhonicsChallenge from './phonicsChallenge'
import * as ReadAlong from './readAlong'
import * as SentenceSign from './sentenceSign'
import * as WordPick from './wordPick'

/** What a grown-up can confirm from afar, in the companion web app (docs/COMPANION.md): the
 *  letter(s) she's on, the word she's on, or the whole sentence. `confirm` says what each means in
 *  each way of reading. */
export type ReadingConfirm = 'letters' | 'word' | 'sentence'

/** Where the reading is.
 *  - `idle`: no sentence up (before the toss, or prepared and waiting for it).
 *  - `toss`: the whole sentence's letters are flying up into place.
 *  - `read`: reading the current word (sounds, then the swipe).
 *  - `wordCheer`: the word was read: it hops, its star orb waits, then joins Twinkle.
 *  - `fly`: the gaps way: the missing letters fly at her, and she catches them.
 *  - `rise`: the sentence with gaps is coming up, her letters back in the tray.
 *  - `fill`: she drags the letters into the gaps.
 *  - `readAll`: whole: she reads it all, until the grown-up's ok.
 *  - `allRead`: every word read: a short cheer.
 *  - `dissolve`: the letters swirl apart and fade.
 *  - `done`: over (until the next `prepare`).
 *  The Swift raw values are the case names. */
export type Phase =
  | 'idle' | 'toss' | 'read' | 'wordCheer' | 'fly' | 'rise' | 'fill' | 'readAll' | 'allRead' | 'dissolve' | 'done'

/** Every phase, in declaration order (Swift `CaseIterable`). */
export const allPhases: readonly Phase[] = [
  'idle', 'toss', 'read', 'wordCheer', 'fly', 'rise', 'fill', 'readAll', 'allRead', 'dissolve', 'done',
]

/**
 * The climb's short cheer and the gaps' timings. Swift's `ReadingTurn.Tuning` also repeats seven of
 * Level 1's constants (`grownUpWord`, `okSwallowsCastMs`, `starDrop`, `starPop`, `starRise`,
 * `wordCheerFor`, `chimeStep`) as `ReadingQuest.Tuning.x`; they are not repeated here: the bodies
 * read `ReadingQuest.Tuning` when they run. (Copying them at load would read `ReadingQuest` while it
 * is still loading: `readingQuest` imports this module, so whichever loads first sees the other
 * half-made.)
 */
export const Tuning = {
  /** The all-read cheer lasts this long before the words dissolve, seconds (DESIGN §6.2.4's 1.2 s,
   *  cut to a third so the climb carries on quickly). The gaps way cheers as long as `GapSentence`
   *  does. */
  allReadFor: 0.4,
  /** The words take this long to swirl apart and fade, seconds (DESIGN §6.2.5's 1 s, cut). */
  dissolveFor: 0.4,
  /** The sentence with gaps comes up this long after the last letter is caught, seconds. */
  sentenceAfter: 0.8,
  /** The shade behind the flying letters fades in and out this fast (per second). */
  shadeIn: 2,
  shadeOut: 1.2,
} as const

export type ReadingTurn = {
  // MARK: Parts

  /** The whole sentence in the sky (screen space). */
  readonly sign: SentenceSign.SentenceSign
  /** The rules for reading it. */
  readonly reader: ReadAlong.ReadAlong
  /** The magic from her wand to the lit letter (screen space). */
  readonly stream: WandStream.WandStream
  /** The stars she earns, swirling round Twinkle (world space). */
  readonly starOrbs: StarOrbs.StarOrbs
  /** The gaps way: the missing letters flying at her, then the sentence with gaps (screen space). */
  readonly flying: PhonicsChallenge.PhonicsChallenge
  readonly gaps: GapSentence.GapSentence
  /** Who it directs. */
  readonly cast: ReadingCast.ReadingCast
  /** Where it reports the stars and the sentence (the story, then the HUD; the Swift `weak var`). */
  events: ClueProtocols.ClimbReadingEvents | null
  /** After the all-read cheer the words dissolve (true, the climb's stops); false keeps them up and
   *  the turn is done after the cheer (`hide` takes them away later). */
  dissolves: boolean
  /** The grown-up's choices: the way to read, sounding out, the gaps' outlines (null: the level's
   *  own way, letter by letter, outlined). Change it with `setSettings` (the read-along follows). */
  readonly settings: PhonicsSettings.PhonicsSettings | null
  /** The level's own way of reading, until the grown-up picks one ('wholeSentence' at first). */
  levelMode: PhonicsSettings.ReadingMode
  /** The level is seen from the side, in world units the size of the screen's (see the module's
   *  notes); false for the clouds. Change it with `setSideView` (the sign's shade follows). */
  readonly sideView: boolean
  /** Where her wand tip is on the screen, while `hasScreenTip` (Swift `screenTip: Vec2?`; unset:
   *  worked out from her pose, side view). The turn's own record: write `screenTip.x`/`.y` and set
   *  `hasScreenTip`, never assign another record. */
  readonly screenTip: Vec2
  hasScreenTip: boolean
  /** She read a word (the whole sentence), or a word's last gap filled (the gaps way): its index. */
  onWordRead: ((word: number) => void) | null
  /** She caught a flying letter (the gaps way): its letters. */
  onPieceCaught: ((sound: string) => void) | null

  // MARK: State (read only)

  /** Where the reading is, and for how long, seconds. */
  phase: Phase
  phaseTime: number
  /** The way this sentence is being read (it follows the grown-up's pick, starting over). */
  mode: PhonicsSettings.ReadingMode
  /** The sentence being read ("" before the first `prepare`). */
  sentenceId: string
  /** Its words, and the pieces missing from it the gaps way (as written). */
  words: readonly string[]
  pieces: readonly MarkedSentence.GapPiece[]
  /** A sentence is set and hasn't finished yet (it may still be waiting for its toss). */
  prepared: boolean
  /** The sentence is up (tossed): it can't change any more. */
  tossed: boolean
  /** The word being read (or just read). */
  currentWord: number
  /** Stars earned for this sentence (one per word, counted as each star orb joins the swirl). */
  stars: number
  /** The grown-up skipped the reading of this sentence. */
  skipped: boolean
  /** Where her wand points now (screen units): the lit letter, the picked flying letter, the letter
   *  she drags; valid while `hasPickedPoint` (Swift `pickedPoint: Vec2?`, nil when it's down). The
   *  turn's own record: copy its fields out. Read only. */
  readonly pickedPoint: Vec2
  hasPickedPoint: boolean
  /** How much the shade behind the flying letters shows (side view), 0…1. */
  shade: number

  // Private from here (Swift `private var`s).
  okPending: boolean
  skipPending: boolean
  /** What the grown-up confirmed from afar since the last step (it counts then, if it can). */
  confirmPending: ReadingConfirm | null
  /** The gaps way: the pieces missing from the sentence as they fly (one a sound), and the ones she
   *  has caught so far (their letters). */
  gapPieces: readonly MarkedSentence.GapPiece[]
  readonly caught: string[]
  /** The reading was skipped while the sentence was still on its way up: once it settles, every word
   *  counts as read. */
  readAllOnSettle: boolean
  chimes: number
  /** Seconds until the waiting star orb joins Twinkle's swirl (0: none waiting). */
  starDue: number
  /** Words that have earned their star (bit per word, Swift `UInt32`), so a word read again after
   *  the grown-up switched the way earns none. */
  credited: number
  /** Where the sentence was tossed from (screen units): the sentence with gaps rises from there, and
   *  a switch tosses the whole sentence up from there again (Swift `tossFrom`). */
  readonly tossOrigin: Vec2
  /** The gaps way's parts have run (so they're stepped and drawn from then on). */
  gapPartsUsed: boolean
  /** Seconds since the last flying letter was caught. */
  caughtFor: number
  /** The view and clock of the latest step (the gaps' callbacks pop stars under it; a toss between
   *  steps starts the reading then). The turn's own copy. */
  readonly lastView: Story.QuestView
  lastNow: number
  /** Twinkle is being kept out from under the sentence / her wand is pointing (so each is let go of
   *  once, not every step). */
  avoiding: boolean
  pointing: boolean
  /** The zone Twinkle keeps out of (Swift makes a `Sidekick.Avoid` each step; one kept record). */
  readonly avoidZone: Sidekick.Avoid
  /** The read-along's aim this step (Swift `aim.map(ReadAlong.Aim.init)`; one kept record). */
  readonly readerAim: ReadAlong.Aim
  /** Her wand tip on the screen this step (`aimWand`'s result). */
  readonly tip: Vec2
  /** The turn as its `flying` challenge's `PhonicsEvents` (made once, in `createWithParts`). */
  readonly phonicsRecord: PhonicsChallenge.PhonicsEvents
}

/** The Swift setters (`settings`, `sideView`) write the readonly fields. */
type Mutable = { -readonly [K in keyof ReadingTurn]: ReadingTurn[K] }

// Scratch records (frame path).
const point: Vec2 = { x: 0, y: 0 }
const target: Vec2 = { x: 0, y: 0 }

/** A turn with its own sign, read-along, wand stream and star orbs (the Swift convenience
 *  `init(cast:starOrbs:)`; `starOrbs` null: new ones). Load time. */
export function create(cast: ReadingCast.ReadingCast, starOrbs: StarOrbs.StarOrbs | null = null): ReadingTurn {
  const orbs = starOrbs ?? StarOrbs.create()
  const sign = SentenceSign.create()
  return createWithParts(cast, sign, ReadAlong.create(sign), WandStream.create(), orbs)
}

/** A turn reading with these parts (the climb shares one set between all its stops): the Swift
 *  designated `init(cast:sign:reader:stream:starOrbs:)`. Wires the read-along's and the gaps'
 *  callbacks (closures made once, here). Load time. */
export function createWithParts(
  cast: ReadingCast.ReadingCast, sign: SentenceSign.SentenceSign, reader: ReadAlong.ReadAlong, stream: WandStream.WandStream,
  starOrbs: StarOrbs.StarOrbs,
): ReadingTurn {
  const turn: ReadingTurn = {
    sign, reader, stream, starOrbs, flying: PhonicsChallenge.create(), gaps: GapSentence.create(), cast, events: null,
    dissolves: true, settings: null, levelMode: 'wholeSentence', sideView: true, screenTip: { x: 0, y: 0 },
    hasScreenTip: false, onWordRead: null, onPieceCaught: null,
    phase: 'idle', phaseTime: 0, mode: 'wholeSentence', sentenceId: '', words: [], pieces: [], prepared: false,
    tossed: false, currentWord: 0, stars: 0, skipped: false, pickedPoint: { x: 0, y: 0 }, hasPickedPoint: false, shade: 0,
    okPending: false, skipPending: false, confirmPending: null, gapPieces: [], caught: [], readAllOnSettle: false,
    chimes: 0, starDue: 0, credited: 0, tossOrigin: { x: 0, y: 0 }, gapPartsUsed: false, caughtFor: 0,
    lastView: { x: 0, y: 0, width: 1920, height: 1080 }, lastNow: 0, avoiding: false, pointing: false,
    avoidZone: { left: 0, right: 0, bottom: 0 },
    readerAim: { x: 0, y: 0, pressed: false, pressX: 0, pressY: 0, pressAt: 0 },
    tip: { x: 0, y: 0 },
    phonicsRecord: {
      phonicsPicked: (x, y) => phonicsPicked(turn, x, y),
      phonicsCollected: (sound, x, y, height) => phonicsCollected(turn, sound, x, y, height),
      phonicsMissed: () => phonicsMissed(turn),
    },
  }
  // Wiring (closures made once, here): the soft twinkle as a letter lights, the swoosh and
  // Twinkle's twinkle when a swipe reaches the end of the word; the gaps' little moments.
  reader.found = () => ReadingCast.play(cast, 'attack', 0.35, 1.4)
  reader.swiped = () => {
    ReadingCast.play(cast, 'toss', 0.7, 1.3)
    Sidekick.react(cast.star, StarFace.StarFace.twinkle, 0.6)
  }
  turn.flying.events = turn.phonicsRecord
  turn.gaps.onGrab = () => ReadingCast.play(cast, 'toss', 0.4, 1.5)
  turn.gaps.onPick = (right) => dropped(turn, right)
  turn.gaps.onFill = (w) => filledWord(turn, w)
  return turn
}

/** The Swift `settings` setter: the read-along takes the same settings. */
export function setSettings(turn: ReadingTurn, settings: PhonicsSettings.PhonicsSettings | null): void {
  const w: Mutable = turn
  w.settings = settings
  turn.reader.settings = settings
}

/** The Swift `sideView` setter: the sign shades the top of the screen only side on. */
export function setSideView(turn: ReadingTurn, on: boolean): void {
  const w: Mutable = turn
  w.sideView = on
  turn.sign.drawsShade = on
}

/** Where the flying letters come from (the clouds' horizon moves as the camera tilts): the gaps
 *  challenge's `horizonY`. */
export function horizonY(turn: ReadingTurn): number {
  return turn.flying.horizonY
}

export function setHorizonY(turn: ReadingTurn, y: number): void {
  turn.flying.horizonY = y
}

// MARK: Read-only views

/** One star per word. */
export function starGoal(turn: ReadingTurn): number {
  return turn.sign.wordCount
}

/** The grown-up may still skip the reading (a sentence is set and not every word is read). */
export function canSkipReading(turn: ReadingTurn): boolean {
  if (!turn.prepared) return false
  switch (turn.phase) {
    case 'idle': case 'toss': case 'read': case 'wordCheer': case 'fly': case 'rise': case 'fill': case 'readAll':
      return true
    case 'allRead': case 'dissolve': case 'done':
      return false
  }
}

/** The sentence is up and being read (tossed, not yet all read). */
export function reading(turn: ReadingTurn): boolean {
  switch (turn.phase) {
    case 'toss': case 'read': case 'wordCheer': case 'fly': case 'rise': case 'fill': case 'readAll':
      return true
    case 'idle': case 'allRead': case 'dissolve': case 'done':
      return false
  }
}

/** The turn is over: the words have dissolved (or, kept up, cheered). */
export function finished(turn: ReadingTurn): boolean {
  return turn.phase === 'done'
}

/** The sentence with gaps (or a word missing) is up (rising, being filled in, read or cheering). */
export function gapSentenceUp(turn: ReadingTurn): boolean {
  return turn.mode !== 'wholeSentence' && GapSentence.sentenceUp(turn.gaps)
}

/** The sentence that shows now (the whole one, or the one with gaps), if either does. */
export function shownSign(turn: ReadingTurn): SentenceSign.SentenceSign | null {
  if (SentenceSign.visible(turn.sign)) return turn.sign
  return SentenceSign.visible(turn.gaps.sign) ? turn.gaps.sign : null
}

/** Some sentence shows. */
export function signVisible(turn: ReadingTurn): boolean {
  return SentenceSign.visible(turn.sign) || SentenceSign.visible(turn.gaps.sign)
}

/** The way the grown-up wants (else the level's own). */
export function wantedMode(turn: ReadingTurn): PhonicsSettings.ReadingMode {
  return turn.settings !== null ? PhonicsSettings.modeLevelDefault(turn.settings, turn.levelMode) : turn.levelMode
}

// MARK: Driving

/** Puts up a new sentence, ready to toss (it starts hidden), with the pieces it's missing the gaps
 *  way. Tells the events the sentence (unlocked) and that no stars are earned yet. Stars already
 *  swirling round Twinkle stay. Swift `prepare(id:words:pieces:)`. Event time. */
export function prepare(
  turn: ReadingTurn, id: string, words: readonly string[], pieces: readonly MarkedSentence.GapPiece[] = [],
): void {
  SentenceSign.setSentence(turn.sign, words)
  turn.sentenceId = id
  turn.words = words
  turn.pieces = pieces
  turn.prepared = true
  turn.tossed = false
  turn.skipped = false
  turn.readAllOnSettle = false
  turn.okPending = false
  turn.skipPending = false
  turn.confirmPending = null
  turn.stars = 0
  turn.credited = 0
  turn.currentWord = 0
  ReadAlong.stop(turn.reader)
  if (turn.gapPartsUsed) {
    PhonicsChallenge.stop(turn.flying)
    if (SentenceSign.visible(turn.gaps.sign) || turn.gaps.phase !== 'idle') GapSentence.finish(turn.gaps)
  }
  turn.mode = wantedMode(turn)
  enter(turn, 'idle')
  turn.events?.readingSentence(id, false)
  turn.events?.readingStars(0, starGoal(turn))
}

/** Sets a phrase of the reading pool, as its challenge reads it. Swift `prepare(_ phrase:)`. */
export function preparePhrase(turn: ReadingTurn, phrase: PhraseChoice.PhraseChoice): void {
  prepare(turn, PhraseChoice.id(phrase), phrase.words, phrase.pieces)
}

/** Throws the sentence up from Twinkle (her position now, as seen on screen). Swift
 *  `toss(view:)`. */
export function toss(turn: ReadingTurn, view: Story.QuestView): void {
  const star = turn.cast.star
  tossFrom(turn, star.x - view.x, star.y - view.y, view)
}

/** Throws the sentence up from (fromX, fromY) on screen and locks it: side on, a burst of magic
 *  there and the swoosh. The whole sentence's letters arc up into place; the gaps way, the missing
 *  letters start flying at her. Swift `toss(fromX:fromY:view:)`. */
export function tossFrom(turn: ReadingTurn, fromX: number, fromY: number, view: Story.QuestView): void {
  if (!turn.prepared || turn.tossed) return
  turn.tossOrigin.x = fromX
  turn.tossOrigin.y = fromY
  if (turn.sideView) {
    Effects.toss(turn.cast.effects, view.x + fromX, view.y + fromY)
    ReadingCast.play(turn.cast, 'toss')
    Sidekick.react(turn.cast.star, StarFace.StarFace.twinkle, 0.8)
  }
  turn.tossed = true
  turn.mode = wantedMode(turn)
  begin(turn, turn.lastNow)
  turn.events?.readingSentence(turn.sentenceId, true)
}

/** A grown-up confirmed what she read (the HUD ✓). Reading the whole sentence it counts on the next
 *  step, and only while she is reading a word; the gaps way it counts at once for the flying letter
 *  she picked, or the whole sentence she read. An ok that can't count is dropped. */
export function grownUpOk(turn: ReadingTurn): void {
  switch (turn.phase) {
    case 'fly':
      PhonicsChallenge.grownUpOk(turn.flying)
      return
    case 'readAll':
      GapSentence.grownUpOk(turn.gaps)
      return
    default:
      turn.okPending = true
  }
}

/** A grown-up skipped the reading: next step it's as if she had read every word (the sentence goes
 *  up first if it isn't yet; the stars still to earn join Twinkle's swirl). */
export function skipReading(turn: ReadingTurn): void {
  turn.skipPending = true
}

/** A grown-up confirmed from afar (the companion app) the letters she's on, her word or the whole
 *  sentence: next step it's as if she had done it and the grown-up said ok, with the same chimes,
 *  cheers and stars. One that doesn't fit where she is then is dropped:
 *
 *  - **The whole sentence**, reading a word: 'letters' is the sound she's on (tapped and ok'd; a
 *    one-letter word is read by it), 'word' every sound left and the swipe (the word is read, its
 *    star pops). Between words, and while the sentence flies up, they're dropped.
 *  - **Fill the gaps**, letters flying: 'letters' catches the one she picked, else the nearest, else
 *    the next to come; 'word' catches every piece still missing from one word (the picked letter's,
 *    else the first word still missing any). Filling in: 'letters' puts the right piece in the
 *    underlined gap, 'word' fills every gap left in its word. While the sentence rises, and once
 *    it's whole, they're dropped.
 *  - **Pick the word**, filling in: 'letters' or 'word' puts the right word in its place.
 *  - 'sentence', either way, any time the sentence is up and not yet all read: every word counts as
 *    read and the all-read cheer plays (a sentence with gaps already whole just takes it as the
 *    grown-up's ✓). Sent while the whole sentence is still flying up, it counts as it settles. */
export function confirm(turn: ReadingTurn, what: ReadingConfirm): void {
  turn.confirmPending = what
}

/** The sentence kept up after the cheer (`dissolves` false) swirls away. */
export function hide(turn: ReadingTurn): void {
  ReadAlong.stop(turn.reader)
  SentenceSign.hide(turn.sign)
  if (!turn.gapPartsUsed) return
  PhonicsChallenge.stop(turn.flying)
  GapSentence.finish(turn.gaps)
}

/** One step. `view` is the camera's view (world units; side on, the size of the screen's), `aim`
 *  the reading finger on screen (null when nothing points), `input` for the grown-up's typed "ok". */
export function update(
  turn: ReadingTurn, dt: number, now: number, view: Story.QuestView, aim: Readonly<Pointer.PointerAim> | null,
  input: InputState.InputState | null,
): void {
  turn.phaseTime += dt
  copyView(turn.lastView, view)
  turn.lastNow = now

  // The grown-up switched the way: the sentence under way starts over that way.
  const want = wantedMode(turn)
  if (want !== turn.mode) {
    if (reading(turn)) {
      switchMode(turn, want, now)
    } else if (!turn.tossed) {
      turn.mode = want
    }
  }
  if (turn.settings !== null && turn.gapPartsUsed && turn.mode === 'fillGaps') {
    turn.gaps.sign.blankOutline = turn.settings.outlineGaps
  }

  // The grown-up's ok, checked first and only while reading a word: the typed letters o, k since
  // the word began, or the ✓ since the last step. An ok that can't count is dropped. (The gaps
  // way's parts read their own typed ok.)
  const ok = takeOk(turn, now, input)
  turn.okPending = false

  if (turn.skipPending) {
    turn.skipPending = false
    if (canSkipReading(turn)) skipToAllRead(turn, view)
  }
  const what = turn.confirmPending
  if (what !== null) {
    turn.confirmPending = null
    confirmed(turn, what, view)
  }

  keepTwinkleClear(turn, view)
  stepPhase(turn, dt, now, view, aim, ok)
  afterPhase(turn, dt, now, view, aim, input)
}

/** Swift's `lastView = view` (a value copy). */
function copyView(into: Story.QuestView, from: Story.QuestView): void {
  into.x = from.x
  into.y = from.y
  into.width = from.width
  into.height = from.height
}

/** The grown-up's ok counts this step: reading a word, typed since the word began or the ✓ since
 *  the last step. */
function takeOk(turn: ReadingTurn, now: number, input: InputState.InputState | null): boolean {
  if (turn.phase !== 'read') return false
  let ok = false
  if (input !== null && InputState.typed(input, ReadingQuest.Tuning.grownUpWord, turn.reader.wordBeganAt)) {
    InputState.forgetTyped(input)
    InputState.take(input, Controls.Action.cast, now, ReadingQuest.Tuning.okSwallowsCastMs)
    ok = true
  }
  if (turn.okPending) ok = true
  return ok
}

/** Side on, Twinkle keeps out from under the sentence while it shows. */
function keepTwinkleClear(turn: ReadingTurn, view: Story.QuestView): void {
  const star = turn.cast.star
  const s = turn.sideView ? shownSign(turn) : null
  if (s !== null) {
    turn.avoidZone.left = view.x + s.left
    turn.avoidZone.right = view.x + s.right
    turn.avoidZone.bottom = view.y + s.bottom
    star.avoid = turn.avoidZone
    turn.avoiding = true
    return
  }
  if (!turn.avoiding) return
  star.avoid = null
  turn.avoiding = false
}

/** The phase's own step. */
function stepPhase(
  turn: ReadingTurn, dt: number, now: number, view: Story.QuestView, aim: Readonly<Pointer.PointerAim> | null,
  ok: boolean,
): void {
  switch (turn.phase) {
    case 'idle':
    case 'done':
      return
    case 'toss':
      if (!SentenceSign.settled(turn.sign)) return
      if (turn.readAllOnSettle) {
        allRead(turn, view)
      } else {
        beginWord(turn, 0, now)
      }
      return
    case 'read':
      if (ok) countConfirmation(turn, ReadAlong.confirm(turn.reader), view)
      if (turn.phase === 'read') ReadAlong.update(turn.reader, aim === null ? null : ReadAlong.setAim(turn.readerAim, aim))
      return
    case 'wordCheer':
      // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
      // the word cheer ends on its 25th step here, its 24th on iOS.
      if (turn.phaseTime < ReadingQuest.Tuning.wordCheerFor) return
      if (turn.currentWord + 1 < turn.sign.wordCount) {
        beginWord(turn, turn.currentWord + 1, now)
      } else {
        allRead(turn, view)
      }
      return
    case 'fly':
      if (turn.flying.phase !== 'finished') return
      turn.caughtFor += dt
      // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
      // this one ends on the 97th step either way.
      if (turn.caughtFor > Tuning.sentenceAfter) showGapSentence(turn)
      return
    case 'rise':
      if (turn.gaps.phase !== 'rising') enter(turn, 'fill')
      return
    case 'fill':
      if (turn.gaps.phase === 'reading') {
        enter(turn, 'readAll')
      } else if (turn.mode === 'pickWord' && turn.gaps.phase === 'cheering') {
        allRead(turn, view)
      }
      return
    case 'readAll':
      if (turn.gaps.phase === 'cheering' || GapSentence.isDone(turn.gaps)) allRead(turn, view)
      return
    case 'allRead':
      stepAllRead(turn)
      return
    case 'dissolve':
      // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
      // the dissolve ends on its 48th step here, its 49th on iOS.
      if (turn.phaseTime < Tuning.dissolveFor) return
      turn.prepared = false
      enter(turn, 'done')
      return
  }
}

/** The all-read cheer: over, the words dissolve (or stay up, and the turn is done). */
function stepAllRead(turn: ReadingTurn): void {
  // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
  // the whole sentence's cheer ends on its 48th step here, its 49th on iOS.
  const over = turn.mode !== 'wholeSentence' ? turn.gaps.phase !== 'cheering' : turn.phaseTime >= Tuning.allReadFor
  if (!over) return
  if (turn.dissolves) {
    dissolve(turn)
    return
  }
  turn.prepared = false
  enter(turn, 'done')
}

/** After the phase: the waiting star, the wand, the signs (only while they've something to show:
 *  between stops the dissolved letters needn't keep drifting), the gaps way's parts, the shade, the
 *  star orbs. */
function afterPhase(
  turn: ReadingTurn, dt: number, now: number, view: Story.QuestView, aim: Readonly<Pointer.PointerAim> | null,
  input: InputState.InputState | null,
): void {
  if (turn.starDue > 0) {
    // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
    // the star is rounded up on the 133rd step (counting the one it popped on) either way.
    turn.starDue -= dt
    if (turn.starDue <= 0) roundUpStar(turn)
  }
  const tip = aimWand(turn, dt, view)
  const sign = turn.sign
  if (turn.prepared || SentenceSign.visible(sign) || sign.particles.count > 0) SentenceSign.update(sign, dt, view.width)
  if (turn.gapPartsUsed) {
    const flyingNow = turn.phase === 'fly'
    const gapsNow = turn.phase === 'rise' || turn.phase === 'fill' || turn.phase === 'readAll'
    PhonicsChallenge.update(turn.flying, dt, now, flyingNow ? aim : null, flyingNow ? input : null, tip.x, tip.y)
    GapSentence.update(turn.gaps, dt, now, gapsNow ? aim : null, turn.phase === 'readAll' ? input : null, view.width)
  }
  if (turn.sideView) {
    const shaded = turn.phase === 'fly' || SentenceSign.visible(turn.gaps.sign)
    turn.shade = approach(turn.shade, shaded ? 1 : 0, (shaded ? Tuning.shadeIn : Tuning.shadeOut) * dt)
  }
  StarOrbs.update(turn.starOrbs, dt, turn.cast.star.x, turn.cast.star.y)
}

// MARK: Drawing

/** The shade behind the flying letters (side on), the whole sentence's backdrop, the wand stream and
 *  the sentence, then the flying letters and the sentence with gaps, in the screen view. */
export function drawScreen(turn: ReadingTurn, r: Quads.Quads, alpha: number): void {
  if (turn.sideView) SentenceSign.drawShade(r, turn.shade)
  SentenceSign.drawBackdrop(turn.sign, r, alpha)
  WandStream.draw(turn.stream, r, alpha)
  SentenceSign.draw(turn.sign, r, alpha)
  if (!turn.gapPartsUsed) return
  PhonicsChallenge.draw(turn.flying, r, alpha)
  GapSentence.draw(turn.gaps, r, alpha)
}

// MARK: Beats

function enter(turn: ReadingTurn, p: Phase): void {
  turn.phase = p
  turn.phaseTime = 0
}

/** The reading begins the way it goes now: the whole sentence flies up into place, its missing
 *  letters start flying at her, or it comes up missing a word, with three to pick from. Event
 *  time. */
function begin(turn: ReadingTurn, now: number): void {
  switch (turn.mode) {
    case 'wholeSentence':
      SentenceSign.toss(turn.sign, turn.tossOrigin.x, turn.tossOrigin.y)
      enter(turn, 'toss')
      return
    case 'fillGaps': {
      const grouped = turn.settings?.groupSounds ?? false
      const split = MarkedSentence.piecesFrom(turn.pieces, grouped)
      turn.gapPieces = split
      turn.caught.length = 0
      GapSentence.start(turn.gaps, turn.words, split, turn.settings?.outlineGaps ?? true, now)
      PhonicsChallenge.startPieces(turn.flying, split.map((p) => p.text), now)
      turn.gapPartsUsed = true
      turn.caughtFor = 0
      enter(turn, 'fly')
      return
    }
    case 'pickWord': {
      const pick = WordPick.pick(turn.sentenceId, turn.words, turn.pieces)
      GapSentence.startPick(turn.gaps, turn.words, pick.word, pick.choices, now)
      turn.gapPartsUsed = true
      showGapSentence(turn)
      return
    }
  }
}

/** The grown-up switched the way part way through: what's up goes, and the sentence starts over the
 *  new way (the stars it has earned stay). Event time. */
function switchMode(turn: ReadingTurn, want: PhonicsSettings.ReadingMode, now: number): void {
  if (turn.mode === 'wholeSentence') {
    ReadAlong.stop(turn.reader)
    SentenceSign.hide(turn.sign)
  } else {
    PhonicsChallenge.stop(turn.flying)
    GapSentence.finish(turn.gaps)
  }
  if (turn.starDue > 0) roundUpStar(turn)
  turn.readAllOnSettle = false
  turn.mode = want
  begin(turn, now)
}

/** Reading word `n` begins at its first letter; an "ok" must come after this moment. */
function beginWord(turn: ReadingTurn, n: number, now: number): void {
  turn.currentWord = n
  turn.chimes = 0
  ReadAlong.begin(turn.reader, n, now)
  turn.okPending = false
  enter(turn, 'read')
}

/** Word `w`'s bit in `credited` (Swift `1 << UInt32(min(w, 31))`). */
function creditBit(w: number): number {
  return 1 << Math.min(w, 31)
}

/** Word `w` earns its star, if it hasn't yet: side on, a star orb pops out under it on `s`, waiting
 *  to be rounded up (the last one, if it's still waiting, joins Twinkle first). */
function earn(turn: ReadingTurn, w: number, s: SentenceSign.SentenceSign, view: Story.QuestView): void {
  const bit = creditBit(w)
  if ((turn.credited & bit) !== 0) return
  turn.credited |= bit
  if (!turn.sideView) return
  const x = view.x + SentenceSign.wordMiddle(s, w, point).x
  const y = view.y + s.bottom + ReadingQuest.Tuning.starDrop
  if (turn.starDue > 0) roundUpStar(turn)
  StarOrbs.pop(turn.starOrbs, x, y - ReadingQuest.Tuning.starPop, x, y)
  turn.starDue = ReadingQuest.Tuning.starRise
  Effects.starGift(turn.cast.effects, x, y)
}

/** The word was read: it cheers and earns its star. */
function wordRead(turn: ReadingTurn, view: Story.QuestView): void {
  const w = turn.currentWord
  SentenceSign.celebrate(turn.sign, w)
  earn(turn, w, turn.sign, view)
  ReadingCast.play(turn.cast, 'star')
  Sidekick.react(turn.cast.star, StarFace.StarFace.cheer, 1.2)
  turn.onWordRead?.(w)
  enter(turn, 'wordCheer')
}

/** The waiting star orb joins Twinkle's swirl and a star lights in the HUD. */
function roundUpStar(turn: ReadingTurn): void {
  turn.starDue = 0
  if (!StarOrbs.waiting(turn.starOrbs)) return
  StarOrbs.roundUp(turn.starOrbs)
  Sidekick.react(turn.cast.star, StarFace.StarFace.cheer, 1.2)
  turn.stars = Math.min(starGoal(turn), turn.stars + 1)
  turn.events?.readingStars(turn.stars, starGoal(turn))
}

/** The reading was skipped: the sentence goes up if it hasn't, and every word counts as read once
 *  it's in place (the gaps way: every letter still to come is caught, the sentence comes up and
 *  every gap fills at once). */
function skipToAllRead(turn: ReadingTurn, view: Story.QuestView): void {
  turn.skipped = true
  if (!turn.tossed) toss(turn, view)
  switch (turn.phase) {
    case 'toss':
      turn.readAllOnSettle = true
      return
    case 'fly':
    case 'rise':
    case 'fill':
    case 'readAll':
      fillEveryGap(turn)
      allRead(turn, view)
      return
    default:
      allRead(turn, view)
  }
}

/** The gaps way, skipped or confirmed whole from afar: every letter still to come is caught, the
 *  sentence comes up (if it hadn't) and every gap fills at once. */
function fillEveryGap(turn: ReadingTurn): void {
  if (PhonicsChallenge.running(turn.flying)) PhonicsChallenge.skip(turn.flying)
  PhonicsChallenge.reset(turn.flying)
  if (turn.gaps.phase === 'collecting') showGapSentence(turn)
  GapSentence.skip(turn.gaps)
}

/** The grown-up confirmed `what` from afar (see `confirm`): it counts if it fits where she is now.
 *  Event time. */
function confirmed(turn: ReadingTurn, what: ReadingConfirm, view: Story.QuestView): void {
  switch (turn.phase) {
    case 'read':
      if (what === 'letters') countConfirmation(turn, ReadAlong.confirmSound(turn.reader), view)
      if (what === 'word' && ReadAlong.confirmWord(turn.reader)) wordRead(turn, view)
      if (what === 'sentence') allRead(turn, view)
      return
    case 'fly':
      if (what === 'letters') PhonicsChallenge.confirmNearest(turn.flying)
      if (what === 'word') catchWordFlying(turn)
      if (what === 'sentence') confirmWholeGaps(turn, view)
      return
    case 'fill':
      if (what === 'letters') GapSentence.fillCurrent(turn.gaps)
      if (what === 'word') GapSentence.fillWord(turn.gaps)
      if (what === 'sentence') confirmWholeGaps(turn, view)
      return
    case 'rise':
      if (what === 'sentence') confirmWholeGaps(turn, view)
      return
    case 'readAll':
      if (what === 'sentence') GapSentence.grownUpOk(turn.gaps)
      return
    case 'toss':
      if (what === 'sentence') turn.readAllOnSettle = true
      return
    case 'wordCheer':
      if (what === 'sentence') allRead(turn, view)
      return
    default:
      return
  }
}

/** The gaps way, the whole sentence confirmed from afar before it's whole: every gap fills and it
 *  counts as all read. */
function confirmWholeGaps(turn: ReadingTurn, view: Story.QuestView): void {
  fillEveryGap(turn)
  allRead(turn, view)
}

/** The letters flying, a word confirmed from afar: every piece still missing from one word is caught
 *  (the picked letter's word, else the first word still missing any). */
function catchWordFlying(turn: ReadingTurn): void {
  const missing = uncaughtPieces(turn)
  const w = wordToCatch(missing, PhonicsChallenge.pickedText(turn.flying))
  if (w < 0) return
  for (const p of missing) if (p.word === w) PhonicsChallenge.catchPiece(turn.flying, p.text)
}

/** The word of the first missing piece spelt `picked` (the letter she picked), else of the first
 *  missing piece; −1 when none is missing (Swift `(picked ?? missing.first)?.word`). */
function wordToCatch(missing: readonly MarkedSentence.GapPiece[], picked: string | null): number {
  if (picked !== null) for (const p of missing) if (p.text === picked) return p.word
  return missing.length > 0 ? missing[0].word : -1
}

/** What a grown-up's ok counted as, reading the whole sentence: a sound's rising chime, or the word
 *  read. */
function countConfirmation(turn: ReadingTurn, c: ReadAlong.Confirmation, view: Story.QuestView): void {
  switch (c) {
    case 'sound':
      ReadingCast.play(turn.cast, 'collect', 0.7, 1 + ReadingQuest.Tuning.chimeStep * turn.chimes)
      turn.chimes += 1
      Sidekick.react(turn.cast.star, StarFace.StarFace.happy, 0.6)
      return
    case 'word':
      wordRead(turn, view)
      return
    case 'none':
      return
  }
}

/** The gaps way: the pieces not caught yet, in reading order (each caught piece counts for the first
 *  one spelt the same still uncaught). Event time. */
function uncaughtPieces(turn: ReadingTurn): MarkedSentence.GapPiece[] {
  const left = turn.caught.slice()
  return turn.gapPieces.filter((p) => {
    const k = left.indexOf(p.text)
    if (k < 0) return true
    left.splice(k, 1)
    return false
  })
}

/** The letters are all caught: the sentence with gaps comes up from where it was tossed (the clouds:
 *  their horizon), and the letters come back to the tray. */
function showGapSentence(turn: ReadingTurn): void {
  PhonicsChallenge.reset(turn.flying)
  if (turn.sideView) {
    GapSentence.showSentence(turn.gaps, turn.tossOrigin.x, turn.tossOrigin.y)
  } else {
    GapSentence.showSentence(turn.gaps, 0, turn.flying.horizonY)
  }
  ReadingCast.play(turn.cast, 'toss', 0.7, 1.1)
  Sidekick.react(turn.cast.star, StarFace.StarFace.twinkle, 1.2)
  enter(turn, 'rise')
}

/** Every word is read (or counts as read): the stars still to earn pop out under their words and
 *  join Twinkle's swirl, the whole sentence bursts with light, Twinkle spins and cheers. Event
 *  time. */
function allRead(turn: ReadingTurn, view: Story.QuestView): void {
  turn.readAllOnSettle = false
  ReadAlong.stop(turn.reader)
  if (turn.starDue > 0) roundUpStar(turn)
  const s = turn.mode === 'wholeSentence' ? turn.sign : turn.gaps.sign
  const y = view.y + s.bottom + ReadingQuest.Tuning.starDrop
  const goal = starGoal(turn)
  for (let w = 0; w < goal; w++) {
    const bit = creditBit(w)
    if ((turn.credited & bit) !== 0) continue
    turn.credited |= bit
    // Confirmed from afar rather than skipped, the words she hadn't reached count as read one by
    // one, as they would have (the elf's wave, the clouds' orbs).
    if (turn.mode === 'wholeSentence' && !turn.skipped) turn.onWordRead?.(w)
    if (!turn.sideView) continue
    const x = view.x + SentenceSign.wordMiddle(s, w, point).x
    StarOrbs.pop(turn.starOrbs, x, y - ReadingQuest.Tuning.starPop, x, y)
  }
  if (turn.sideView) StarOrbs.roundUp(turn.starOrbs)
  turn.stars = goal
  turn.events?.readingStars(turn.stars, goal)
  turn.currentWord = Math.max(turn.sign.wordCount - 1, 0)
  if (turn.mode === 'wholeSentence') {
    const m = SentenceSign.middle(turn.sign, point)
    SentenceSign.burst(turn.sign, m.x, m.y, 1)
  }
  if (turn.mode === 'wholeSentence' || turn.sideView) {
    ReadingCast.play(turn.cast, 'star')
    Sidekick.react(turn.cast.star, StarFace.StarFace.spin, 0.6, StarFace.StarFace.cheer, 0.9)
  }
  enter(turn, 'allRead')
}

/** The words swirl apart and fade. */
function dissolve(turn: ReadingTurn): void {
  hide(turn)
  enter(turn, 'dissolve')
}

/** Her wand while reading (spec 7.6 "The wand"): up when a letter is lit or the finger is near the
 *  sentence, or on the flying letter she picked or the one she drags; side on, she turns to the
 *  pointed x. The stream flows from the cast frame's wand tip (or `screenTip`) to the lit letter.
 *  Returns the tip on the screen (the turn's own record). */
function aimWand(turn: ReadingTurn, dt: number, view: Story.QuestView): Readonly<Vec2> {
  const player = turn.cast.player
  const isReading = turn.phase === 'read'
  updatePickedPoint(turn)
  if (turn.sideView) {
    if (turn.hasPickedPoint) {
      Player.pointAt(player, view.x + turn.pickedPoint.x)
      turn.pointing = true
    } else if (turn.pointing) {
      Player.pointAt(player, null)
      turn.pointing = false
    }
  }
  const tip = turn.tip
  if (turn.hasScreenTip) {
    tip.x = turn.screenTip.x
    tip.y = turn.screenTip.y
  } else {
    Player.wandTip(player, player.rig.cast, tip)
    tip.x -= view.x
    tip.y -= view.y
  }
  const hasTarget = isReading && ReadAlong.target(turn.reader, target)
  WandStream.update(turn.stream, dt, tip.x, tip.y, hasTarget ? target : null)
  return tip
}

/** Where her wand points now: the lit letter, the picked flying letter, the letter she drags. */
function updatePickedPoint(turn: ReadingTurn): void {
  const out = turn.pickedPoint
  switch (turn.phase) {
    case 'read': {
      const reader = turn.reader
      turn.hasPickedPoint = reader.wandUp && reader.hasPointAt
      if (turn.hasPickedPoint) copyPoint(out, reader.pointAt)
      return
    }
    case 'fly':
      turn.hasPickedPoint = turn.flying.hasPickedPoint
      if (turn.hasPickedPoint) copyPoint(out, turn.flying.pickedPoint)
      return
    case 'fill':
      turn.hasPickedPoint = GapSentence.pickedPoint(turn.gaps, out)
      return
    default:
      turn.hasPickedPoint = false
  }
}

function copyPoint(into: Vec2, from: Readonly<Vec2>): void {
  into.x = from.x
  into.y = from.y
}

// MARK: The gaps way's moments (PhonicsEvents)

/** She tapped a flying letter: the soft twinkle, and Twinkle looks curious. */
export function phonicsPicked(turn: ReadingTurn, _x: number, _y: number): void {
  ReadingCast.play(turn.cast, 'attack', 0.5, 1.3)
  Sidekick.react(turn.cast.star, StarFace.StarFace.curious, 0.7)
}

/** She said a letter and the grown-up confirmed it: it whooshes off, to come back to the tray. */
export function phonicsCollected(turn: ReadingTurn, sound: string, x: number, y: number, height: number): void {
  GapSentence.add(turn.gaps, sound, x, y, height)
  turn.caught.push(sound)
  ReadingCast.play(turn.cast, 'star', 0.6, 1.1)
  ReadingCast.play(turn.cast, 'collect')
  Sidekick.react(turn.cast.star, StarFace.StarFace.cheer, 1)
  turn.onPieceCaught?.(sound)
}

/** A flying letter rushed past (nothing happens). */
export function phonicsMissed(_turn: ReadingTurn): void {}

/** This turn as its `flying` challenge's `PhonicsEvents` record (Swift's conformance): the record
 *  made once in `createWithParts`, the same every time. */
export function phonicsEvents(turn: ReadingTurn): PhonicsChallenge.PhonicsEvents {
  return turn.phonicsRecord
}

/** She dropped a letter on the underlined gap: the right one snaps in, a wrong one shakes. */
function dropped(turn: ReadingTurn, right: boolean): void {
  if (right) {
    ReadingCast.play(turn.cast, 'attack', 0.5, 1.3)
    Sidekick.react(turn.cast.star, StarFace.StarFace.curious, 0.7)
    return
  }
  ReadingCast.play(turn.cast, 'hurt', 0.35, 1.4)
  Sidekick.react(turn.cast.star, StarFace.StarFace.curious, 0.9)
}

/** A letter snapped into its gap in word `w`: the word hops for joy, and earns its star once its
 *  last gap is filled. Swift's private `filled(word:)`. */
function filledWord(turn: ReadingTurn, w: number): void {
  ReadingCast.play(turn.cast, 'star', 0.6, 1.1 + 0.08 * turn.gaps.filled)
  ReadingCast.play(turn.cast, 'collect', 0.8)
  Sidekick.react(turn.cast.star, StarFace.StarFace.cheer, 1)
  const s = turn.gaps.sign
  const first = SentenceSign.firstLetter(s, w)
  const n = SentenceSign.letterCountOfWord(s, w)
  for (let k = 0; k < n; k++) if (SentenceSign.isBlank(s, first + k)) return
  earn(turn, w, s, turn.lastView)
  turn.onWordRead?.(w)
}
