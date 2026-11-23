// Port of FairyWings/Game/Reading/GapSentence.swift
// SKELETON: signatures only

// The second half of a fill-the-gaps reading challenge (`ReadingMode` 'fillGaps', in any level;
// docs/level3/DESIGN.md §7): the sentence with gaps in it.
//
// While the missing pieces fly at her (`PhonicsChallenge.startPieces`), each one she catches (`add`)
// whooshes off the screen, out of the way of the ones still coming. When she has them all the
// sentence comes up into the sky (`showSentence`) with those pieces missing from its words (faintly
// outlined), and the pieces she caught come back to the tray: a row of small, crisp letters just
// above the middle of the screen. The first gap is underlined; she drags the piece she thinks goes
// there up into it with her finger. The right one snaps in and the word hops for joy; a wrong one
// shakes and flies back to the tray. The underline moves on to the next gap, until the sentence is
// whole. Then she reads it all, and the grown-up's ✓ (or a typed "ok") makes it cheer; it stays up
// until `finish` (in the clouds, while she flies to the thing it describes).
//
// The pick-the-word way (`ReadingMode` 'pickWord', `startPick`) uses it with one whole word
// missing: nothing is underlined and the gap is only a soft empty slot. The grown-up says the
// missing word and three small words float about the middle of the screen, each on a dark plate so
// it reads over any scenery; she drags the right one in and the sentence cheers at once (no reading
// it all, no ✓).
//
// Screen space. `start`, then `add` as pieces are caught, `showSentence` when they're all in (the
// pick-the-word way: `startPick`, then `showSentence`); `update` every step and `draw` in the screen
// view.

import type { Vec2 } from '../../engine/core/math'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as MarkedSentence from './markedSentence'
import type * as SentenceSign from './sentenceSign'

/** Tunables. */
export const Tuning = {
  /** The tray: its pieces' letter height, their middle line (screen y; the middle of the screen is
   *  0) and the room between them (letter heights). */
  trayHeight: 80,
  trayY: -46,
  trayGap: 1.1,
  /** A caught piece flies off the screen over this long, away from this point to this far from it;
   *  it comes back to the tray over this long, seconds. */
  awayFor: 0.7,
  awayFrom: { x: 0, y: 200 } as Readonly<Vec2>,
  awayTo: 1500,
  toTrayFor: 0.9,
  /** A piece being dragged rides this far above her finger (so the finger never hides it), follows
   *  it this quickly (per second) and grows to the sentence's letter height (at least this many
   *  times the tray's). */
  dragLift: 70,
  dragFollow: 28,
  dragGrow: 1.25,
  /** She picks a piece up this far round its letters (letter heights), and at least this far from
   *  its middle, screen units. */
  grabReach: 0.6,
  grabAtLeast: 60,
  /** A piece dropped this far round the underlined gap (the sentence's letter heights) counts as
   *  put there. */
  dropReach: 0.9,
  /** The right piece snaps into its gap over this long; a wrong one shakes this long, this far
   *  (screen units), then flies back to the tray over this long, seconds. */
  snapFor: 0.28,
  shakeFor: 0.45,
  shakeBy: 16,
  backFor: 0.4,
  /** The sentence: its letters' top this far below the top of the screen, letters at most this tall
   *  (it stays clear of the tray). */
  signTop: 100,
  signHeight: 100,
  /** Whole, a glint runs along it (read it all!) this often, this many letters a second. */
  sweepEvery: 3.5,
  sweepRate: 16,
  /** After the grown-up's ✓ it cheers this long before the challenge is over, seconds. */
  cheerFor: 2.6,
  /** The tray's small letters: their orbs this size and their halos this faint (1: as in the
   *  sentence), over a crisp white line along their strokes (a dot every this many letter heights,
   *  this thick, this opaque). */
  smallOrbs: 0.5,
  smallGlow: 0.35,
  strokeSpacing: 0.035,
  strokeWidth: 0.09,
  strokeAlpha: 0.9,
  /** How far a dragged piece turns toward gold. */
  draggedGold: 0.45,
  /** Pieces, and letters a piece may have (a whole word, the pick-the-word way). */
  maxPieces: 8,
  maxLetters: 10,
  /** The pick-the-word way's words: the room between them (letter heights), how far they sit up and
   *  down from the tray line in turn and drift about (screen units), their crisp line this thick
   *  (letter heights), and the dark plate behind each (letter heights round its letters, this
   *  opaque). */
  wordGap: 2.2,
  wordStagger: 34,
  wordDrift: { x: 22, y: 12 } as Readonly<Vec2>,
  wordStroke: 0.13,
  platePad: { x: 0.75, y: 0.55 } as Readonly<Vec2>,
  plateAlpha: 0.78,
  /** The empty slot where the missing word goes: this opaque, breathing this much. */
  slotAlpha: 0.5,
  slotPulse: 0.15,
} as const

export type Phase = 'idle' | 'collecting' | 'rising' | 'filling' | 'reading' | 'cheering' | 'done'

export type GapSentence = {
  /** Its sentence (top inset `Tuning.signTop`, letters at most `Tuning.signHeight`, no shade). */
  readonly sign: SentenceSign.SentenceSign
  /** Read only. */
  phase: Phase
  phaseTime: number
  /** The gap being filled now (index into the gaps), or −1. Read only. */
  current: number
  /** Pieces put in their gaps, and wrong ones dropped on the underlined gap (they fly back). Read
   *  only. */
  filled: number
  wrongPicks: number
  /** The pick-the-word way: one whole word is missing (no underline; filled, it cheers at once).
   *  Read only. */
  wholeWord: boolean
  /** Tells the story she picked a piece up. */
  onGrab: (() => void) | null
  /** Tells the story she dropped a piece on the underlined gap: `true` the right one (it snaps in),
   *  `false` a wrong one (it shakes and flies back). */
  onPick: ((right: boolean) => void) | null
  /** Tells the story a piece landed in its gap (the word it's in, and the screen point): the little
   *  ceremony. The point is a new record (event time). */
  onFill: ((word: number, at: Vec2) => void) | null
  // + private state (the tiles, their letters, the gaps, dragging, finger, lastPress, okSince,
  //   lastNow, the sweep, rng seed 909, t)
}

/** Makes the tray's letters and its sign (load time). */
export function create(): GapSentence {
  return notPorted('GapSentence.create')
}

// MARK: Read-only views

/** The whole thing is over (idle, or cheered and done). */
export function isDone(_g: GapSentence): boolean {
  return notPorted('GapSentence.isDone')
}

/** The sentence is up and she's filling it in, reading it or it's cheering. */
export function sentenceUp(_g: GapSentence): boolean {
  return notPorted('GapSentence.sentenceUp')
}

/** Whole, waiting for the grown-up's ✓ that she read it all. */
export function awaitingRead(_g: GapSentence): boolean {
  return notPorted('GapSentence.awaitingRead')
}

/** How many pieces she has caught (in the tray, off the screen or on their way into gaps). */
export function tileCount(_g: GapSentence): number {
  return notPorted('GapSentence.tileCount')
}

/** Gaps in the sentence. */
export function gapCount(_g: GapSentence): number {
  return notPorted('GapSentence.gapCount')
}

/** Gaps still to fill. */
export function gapsLeft(_g: GapSentence): number {
  return notPorted('GapSentence.gapsLeft')
}

/** The middle of the piece being dragged on the screen (her wand points there) into `out`; false
 *  when none is. */
export function pickedPoint(_g: GapSentence, _out: Vec2): boolean {
  return notPorted('GapSentence.pickedPoint')
}

/** A piece is being dragged. */
export function isDragging(_g: GapSentence): boolean {
  return notPorted('GapSentence.isDragging')
}

/** What goes in the current gap (null when there's none). */
export function wanted(_g: GapSentence): string | null {
  return notPorted('GapSentence.wanted')
}

// MARK: Driving

/** A new challenge for the sentence `words`: its `pieces` (as `MarkedSentence.piecesGrouped(m, grouped)`
 *  gave them) will be the gaps, faintly outlined when `outline` is true. The sentence waits hidden
 *  until `showSentence`. Event time. */
export function start(
  _g: GapSentence, _words: readonly string[], _pieces: readonly MarkedSentence.GapPiece[], _outline: boolean, _now: number,
): void {
  return notPorted('GapSentence.start')
}

/** A pick-the-word challenge for the sentence `words`: word `missing` is missing (no outline), and
 *  `choices` (the right word among them) wait off the bottom of the screen until `showSentence`,
 *  when they float up to the middle. Event time. */
export function startPick(
  _g: GapSentence, _words: readonly string[], _missing: number, _choices: readonly string[], _now: number,
): void {
  return notPorted('GapSentence.startPick')
}

/** She caught a piece (its letters `text`, at (x, y) on the screen, `height` tall there): it
 *  whooshes off the screen, out of the way, until the sentence comes up. Event time. */
export function add(_g: GapSentence, _text: string, _x: number, _y: number, _height: number): void {
  return notPorted('GapSentence.add')
}

/** Every piece is caught: the sentence rises into the sky from (fromX, fromY) on the screen, its
 *  gaps where the pieces go, and the pieces come back from off the screen to the tray. */
export function showSentence(_g: GapSentence, _fromX: number, _fromY: number): void {
  return notPorted('GapSentence.showSentence')
}

/** The grown-up's ✓ once the sentence is whole: she read it all, and it cheers. */
export function grownUpOk(_g: GapSentence): void {
  return notPorted('GapSentence.grownUpOk')
}

/** Fills every gap at once (the grown-ups panel's skip), and cheers. */
export function skip(_g: GapSentence): void {
  return notPorted('GapSentence.skip')
}

/** The sentence swirls away (she has flown on to the thing). */
export function finish(_g: GapSentence): void {
  return notPorted('GapSentence.finish')
}

// MARK: Step

export function update(
  _g: GapSentence, _dt: number, _now: number, _aim: Readonly<Pointer.PointerAim> | null,
  _input: InputState.InputState | null, _viewWidth: number,
): void {
  return notPorted('GapSentence.update')
}

// MARK: From afar (the companion app)

/** The grown-up confirmed from afar the gap she's on: the right piece snaps into the underlined gap,
 *  as if she had dragged it there. Returns false when there's no gap to fill. */
export function fillCurrent(_g: GapSentence): boolean {
  return notPorted('GapSentence.fillCurrent')
}

/** The grown-up confirmed from afar the word she's on: every gap still open in the underlined gap's
 *  word gets its piece. Returns false when there's no gap to fill. */
export function fillWord(_g: GapSentence): boolean {
  return notPorted('GapSentence.fillWord')
}

// MARK: Drawing

/** The sentence (its underline, outlines and letters), then the caught pieces: each a crisp white
 *  line under small orbs, the one being dragged on a soft gold glow (screen view). */
export function draw(_g: GapSentence, _r: Quads.Quads, _alpha: number): void {
  return notPorted('GapSentence.draw')
}

// MARK: For the autopilot and tests

/** The middle of a piece in the tray that goes in the current gap (screen units) into `out`; false
 *  if there is none. */
export function rightTile(_g: GapSentence, _out: Vec2): boolean {
  return notPorted('GapSentence.rightTile')
}

/** The middle of a piece in the tray that doesn't go in the current gap into `out`; false if there
 *  is none. */
export function wrongTile(_g: GapSentence, _out: Vec2): boolean {
  return notPorted('GapSentence.wrongTile')
}

/** Where her finger should let go for the piece it drags to land on the underlined gap (screen
 *  units) into `out`; false if there's no gap. */
export function dropPoint(_g: GapSentence, _out: Vec2): boolean {
  return notPorted('GapSentence.dropPoint')
}

/** Every caught piece is in the tray (none still flying off, back or into a gap). */
export function trayReady(_g: GapSentence): boolean {
  return notPorted('GapSentence.trayReady')
}
