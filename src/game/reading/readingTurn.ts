// Port of FairyWings/Game/Reading/ReadingTurn.swift
// SKELETON: signatures only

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

import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import type * as ClueProtocols from '../climbReading/clueProtocols'
import type * as ReadingCast from '../climbReading/readingCast'
import type * as PhonicsSettings from '../config/phonicsSettings'
import type * as StarOrbs from '../fx/starOrbs'
import type * as WandStream from '../fx/wandStream'
import { notPorted } from '../notPorted'
import type * as PhraseChoice from '../pool/phraseChoice'
import type * as Story from '../quest/story'
import type * as GapSentence from './gapSentence'
import type * as MarkedSentence from './markedSentence'
import type * as PhonicsChallenge from './phonicsChallenge'
import type * as ReadAlong from './readAlong'
import type * as SentenceSign from './sentenceSign'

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
  // + private state (okPending, skipPending, confirmPending, gapPieces, caught, readAllOnSettle,
  //   chimes, starDue, credited, tossFrom, gapPartsUsed, caughtFor, lastView, lastNow, avoiding,
  //   pointing, the PhonicsEvents record)
}

/** A turn with its own sign, read-along, wand stream and star orbs (the Swift convenience
 *  `init(cast:starOrbs:)`; `starOrbs` null: new ones). Load time. */
export function create(_cast: ReadingCast.ReadingCast, _starOrbs: StarOrbs.StarOrbs | null = null): ReadingTurn {
  return notPorted('ReadingTurn.init(cast:starOrbs:)')
}

/** A turn reading with these parts (the climb shares one set between all its stops): the Swift
 *  designated `init(cast:sign:reader:stream:starOrbs:)`. Wires the read-along's and the gaps'
 *  callbacks (closures made once, here). Load time. */
export function createWithParts(
  _cast: ReadingCast.ReadingCast, _sign: SentenceSign.SentenceSign, _reader: ReadAlong.ReadAlong, _stream: WandStream.WandStream,
  _starOrbs: StarOrbs.StarOrbs,
): ReadingTurn {
  return notPorted('ReadingTurn.init(cast:sign:reader:stream:starOrbs:)')
}

/** The Swift `settings` setter: the read-along takes the same settings. */
export function setSettings(_turn: ReadingTurn, _settings: PhonicsSettings.PhonicsSettings | null): void {
  return notPorted('ReadingTurn.settings.didSet')
}

/** The Swift `sideView` setter: the sign shades the top of the screen only side on. */
export function setSideView(_turn: ReadingTurn, _on: boolean): void {
  return notPorted('ReadingTurn.sideView.didSet')
}

/** Where the flying letters come from (the clouds' horizon moves as the camera tilts): the gaps
 *  challenge's `horizonY`. */
export function horizonY(_turn: ReadingTurn): number {
  return notPorted('ReadingTurn.horizonY.get')
}

export function setHorizonY(_turn: ReadingTurn, _y: number): void {
  return notPorted('ReadingTurn.horizonY.set')
}

// MARK: Read-only views

/** One star per word. */
export function starGoal(_turn: ReadingTurn): number {
  return notPorted('ReadingTurn.starGoal')
}

/** The grown-up may still skip the reading (a sentence is set and not every word is read). */
export function canSkipReading(_turn: ReadingTurn): boolean {
  return notPorted('ReadingTurn.canSkipReading')
}

/** The sentence is up and being read (tossed, not yet all read). */
export function reading(_turn: ReadingTurn): boolean {
  return notPorted('ReadingTurn.reading')
}

/** The turn is over: the words have dissolved (or, kept up, cheered). */
export function finished(_turn: ReadingTurn): boolean {
  return notPorted('ReadingTurn.finished')
}

/** The sentence with gaps (or a word missing) is up (rising, being filled in, read or cheering). */
export function gapSentenceUp(_turn: ReadingTurn): boolean {
  return notPorted('ReadingTurn.gapSentenceUp')
}

/** The sentence that shows now (the whole one, or the one with gaps), if either does. */
export function shownSign(_turn: ReadingTurn): SentenceSign.SentenceSign | null {
  return notPorted('ReadingTurn.shownSign')
}

/** Some sentence shows. */
export function signVisible(_turn: ReadingTurn): boolean {
  return notPorted('ReadingTurn.signVisible')
}

/** The way the grown-up wants (else the level's own). */
export function wantedMode(_turn: ReadingTurn): PhonicsSettings.ReadingMode {
  return notPorted('ReadingTurn.wantedMode')
}

// MARK: Driving

/** Puts up a new sentence, ready to toss (it starts hidden), with the pieces it's missing the gaps
 *  way. Tells the events the sentence (unlocked) and that no stars are earned yet. Stars already
 *  swirling round Twinkle stay. Swift `prepare(id:words:pieces:)`. Event time. */
export function prepare(
  _turn: ReadingTurn, _id: string, _words: readonly string[], _pieces: readonly MarkedSentence.GapPiece[] = [],
): void {
  return notPorted('ReadingTurn.prepare(id:words:pieces:)')
}

/** Sets a phrase of the reading pool, as its challenge reads it. Swift `prepare(_ phrase:)`. */
export function preparePhrase(_turn: ReadingTurn, _phrase: PhraseChoice.PhraseChoice): void {
  return notPorted('ReadingTurn.prepare(_:)')
}

/** Throws the sentence up from Twinkle (her position now, as seen on screen). Swift
 *  `toss(view:)`. */
export function toss(_turn: ReadingTurn, _view: Story.QuestView): void {
  return notPorted('ReadingTurn.toss(view:)')
}

/** Throws the sentence up from (fromX, fromY) on screen and locks it: side on, a burst of magic
 *  there and the swoosh. The whole sentence's letters arc up into place; the gaps way, the missing
 *  letters start flying at her. Swift `toss(fromX:fromY:view:)`. */
export function tossFrom(_turn: ReadingTurn, _fromX: number, _fromY: number, _view: Story.QuestView): void {
  return notPorted('ReadingTurn.toss(fromX:fromY:view:)')
}

/** A grown-up confirmed what she read (the HUD ✓). Reading the whole sentence it counts on the next
 *  step, and only while she is reading a word; the gaps way it counts at once for the flying letter
 *  she picked, or the whole sentence she read. An ok that can't count is dropped. */
export function grownUpOk(_turn: ReadingTurn): void {
  return notPorted('ReadingTurn.grownUpOk')
}

/** A grown-up skipped the reading: next step it's as if she had read every word (the sentence goes
 *  up first if it isn't yet; the stars still to earn join Twinkle's swirl). */
export function skipReading(_turn: ReadingTurn): void {
  return notPorted('ReadingTurn.skipReading')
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
export function confirm(_turn: ReadingTurn, _what: ReadingConfirm): void {
  return notPorted('ReadingTurn.confirm')
}

/** The sentence kept up after the cheer (`dissolves` false) swirls away. */
export function hide(_turn: ReadingTurn): void {
  return notPorted('ReadingTurn.hide')
}

/** One step. `view` is the camera's view (world units; side on, the size of the screen's), `aim`
 *  the reading finger on screen (null when nothing points), `input` for the grown-up's typed "ok". */
export function update(
  _turn: ReadingTurn, _dt: number, _now: number, _view: Story.QuestView, _aim: Readonly<Pointer.PointerAim> | null,
  _input: InputState.InputState | null,
): void {
  return notPorted('ReadingTurn.update')
}

// MARK: Drawing

/** The shade behind the flying letters (side on), the whole sentence's backdrop, the wand stream and
 *  the sentence, then the flying letters and the sentence with gaps, in the screen view. */
export function drawScreen(_turn: ReadingTurn, _r: Quads.Quads, _alpha: number): void {
  return notPorted('ReadingTurn.drawScreen')
}

// MARK: The gaps way's moments (PhonicsEvents)

/** She tapped a flying letter: the soft twinkle, and Twinkle looks curious. */
export function phonicsPicked(_turn: ReadingTurn, _x: number, _y: number): void {
  return notPorted('ReadingTurn.phonicsPicked')
}

/** She said a letter and the grown-up confirmed it: it whooshes off, to come back to the tray. */
export function phonicsCollected(_turn: ReadingTurn, _sound: string, _x: number, _y: number, _height: number): void {
  return notPorted('ReadingTurn.phonicsCollected')
}

/** A flying letter rushed past (nothing happens). */
export function phonicsMissed(_turn: ReadingTurn): void {
  return notPorted('ReadingTurn.phonicsMissed')
}

/** This turn as its `flying` challenge's `PhonicsEvents` record (Swift's conformance). Load time:
 *  it makes closures. */
export function phonicsEvents(_turn: ReadingTurn): PhonicsChallenge.PhonicsEvents {
  return notPorted('ReadingTurn.phonicsEvents')
}
