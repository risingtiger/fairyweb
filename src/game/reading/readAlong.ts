// Port of FairyWings/Game/Reading/ReadAlong.swift
// SKELETON: signatures only

// The read-along (spec 7.6): the rules for reading one word, letter by letter and then as a whole.
//
// - **sounds**: she taps the current sound (it lights gold), says it, and the grown-up's "ok"
//   (`confirm`) pops it and moves to the next. A sound is one letter, or — with the grown-up's
//   `PhonicsSettings.groupSounds` — letters that make one sound together ("sh", "ow" …), tapped, lit
//   and underlined as one. Only the current sound can light (a tap on any of its letters); touching
//   any other letter puts it out; touching nothing changes nothing. An ok with nothing lit doesn't
//   count. A one-letter word is done as soon as its sound is confirmed. Only the current sound is
//   underlined; once every sound is said the underline grows to the whole word.
// - **word**: she slides her finger across the word, starting on its first letter; each letter pops
//   as the finger reaches it and the word shimmers at the last one (`swiped`). She may swipe as often
//   as she likes; the grown-up's ok counts once she has swiped at least once.
//
// Drive it once per simulation step with `update(reader, aim)`; call `confirm(reader)` when the
// grown-up says ok (in the quest's read phase). It lights letters and sends the pops, shimmers and
// focus to the `SentenceSign` it reads.

import type { Vec2 } from '../../engine/core/math'
import type * as Pointer from '../../engine/input/pointer'
import type * as PhonicsSettings from '../config/phonicsSettings'
import { notPorted } from '../notPorted'
import type * as SentenceSign from './sentenceSign'

/** Where the reading finger is this step, in screen space (spec 6.4). Keep one and refill it each
 *  step (`setAim`). */
export type Aim = {
  x: number
  y: number
  /** The finger is down (or a quick tap happened since the last step). */
  pressed: boolean
  /** Where and when the latest press began. */
  pressX: number
  pressY: number
  pressAt: number
}

/** Swift `Aim(x:y:pressed:pressX:pressY:pressAt:)`. Load time (tests, scratch). */
export function createAim(
  _x: number, _y: number, _pressed: boolean, _pressX: number, _pressY: number, _pressAt: number,
): Aim {
  return notPorted('ReadAlong.Aim.init')
}

/** `out = Aim(p)`: from the engine's pointer (`Pointer.takeAim`), into a kept record (Swift
 *  `Aim.init(_ p: PointerAim)`). Frame path. */
export function setAim(_out: Aim, _p: Pointer.PointerAim): Aim {
  return notPorted('ReadAlong.Aim.init(_:)')
}

/** Which part of the word she is on: not reading (between words, before and after the sentence),
 *  saying each letter's sound, or reading the whole word (swiping it). */
export type Step = 'off' | 'sounds' | 'word'

/** What a grown-up's ok did: it didn't count (thrown away; it doesn't carry over); a letter's sound
 *  was confirmed (chime: rate 1 + 0.09 × `soundsSaid` before this one); the whole word was confirmed
 *  (the quest's wordRead). */
export type Confirmation = 'none' | 'sound' | 'word'

export type ReadAlong = {
  /** The sign it reads. */
  readonly sign: SentenceSign.SentenceSign
  /** The grown-up's choices (whether letters that sound as one are read as one; null: letter by
   *  letter). */
  settings: PhonicsSettings.PhonicsSettings | null
  /** Called when a new letter lights (global letter index): the soft twinkle (`attack` 0.35, 1.4). */
  found: ((letter: number) => void) | null
  /** Called when a swipe reaches the end of the word (word index): `toss` 0.7, 1.3; Twinkle twinkles. */
  swiped: ((word: number) => void) | null

  // Read only from here.
  /** The current step. */
  step: Step
  /** The word being read. */
  word: number
  /** The current sound within the word (sounds step): its index, and its first letter within the
   *  word and how many letters it has. */
  letter: number
  soundFirst: number
  soundLength: number
  /** The current letter is lit and an ok would count. */
  tapped: boolean
  /** Completed swipes of this word. */
  swipes: number
  /** Furthest letter (global) a swipe in progress has reached, or −1. */
  reached: number
  /** The letter lit now (global index), or −1. */
  lit: number
  /** Sounds confirmed so far in this word (for the rising chime). */
  soundsSaid: number
  /** When the current word began (an "ok" must be typed after this moment). */
  wordBeganAt: number
  /** True when her wand should be up (a letter lit, the finger down, or pointing high enough). */
  wandUp: boolean
  /** Where her wand points: the lit letter's body middle, else the aim; valid while `hasPointAt`
   *  (Swift `pointAt: Vec2?`, nil when nothing points). The read-along's own record: copy its
   *  fields out. Read only. */
  readonly pointAt: Vec2
  hasPointAt: boolean
  /** How many sounds the current word has. */
  soundCount: number
  // + private state (lastPressAt, soundStarts, soundLengths, the kept pointAt record)
}

export function create(_sign: SentenceSign.SentenceSign): ReadAlong {
  return notPorted('ReadAlong.create')
}

/** The lit sound's middle on screen (the wand stream's target) into `out`; false (out untouched)
 *  when nothing is lit. */
export function target(_reader: ReadAlong, _out: Vec2): boolean {
  return notPorted('ReadAlong.target')
}

/** The global index of the current sound's first letter (sounds step), or −1. */
export function currentLetter(_reader: ReadAlong): number {
  return notPorted('ReadAlong.currentLetter')
}

/** Starts reading word `n` at its first letter; `now` is the quest clock (the ok must come later).
 *  Swift `begin(word:at:)`. */
export function begin(_reader: ReadAlong, _n: number, _now = 0): void {
  return notPorted('ReadAlong.begin')
}

/** Stops reading (nothing lit, no underline). */
export function stop(_reader: ReadAlong): void {
  return notPorted('ReadAlong.stop')
}

/** One step with this step's aim (null when nothing points). */
export function update(_reader: ReadAlong, _aim: Readonly<Aim> | null): void {
  return notPorted('ReadAlong.update')
}

/** The grown-up said ok. Returns what it counted as (spec 7.6 "confirm"). */
export function confirm(_reader: ReadAlong): Confirmation {
  return notPorted('ReadAlong.confirm')
}

// MARK: From afar (the companion app)

/** The grown-up confirmed from afar the sound she's on: as if she had tapped it and the grown-up
 *  said ok. Counts only while she's sounding out. */
export function confirmSound(_reader: ReadAlong): Confirmation {
  return notPorted('ReadAlong.confirmSound')
}

/** The grown-up confirmed from afar the whole word: every sound still to say pops, the word
 *  shimmers as if swiped (`swiped`), and it's read. Returns false when no word is being read. */
export function confirmWord(_reader: ReadAlong): boolean {
  return notPorted('ReadAlong.confirmWord')
}
