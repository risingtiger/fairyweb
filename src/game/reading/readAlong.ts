// Port of FairyWings/Game/Reading/ReadAlong.swift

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
import * as PhonicsSettings from '../config/phonicsSettings'
import * as OrbLetter from './orbLetter'
import * as SentenceSign from './sentenceSign'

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
  x: number, y: number, pressed: boolean, pressX: number, pressY: number, pressAt: number,
): Aim {
  return { x, y, pressed, pressX, pressY, pressAt }
}

/** `out = Aim(p)`: from the engine's pointer (`Pointer.takeAim`), into a kept record (Swift
 *  `Aim.init(_ p: PointerAim)`). Frame path. */
export function setAim(out: Aim, p: Pointer.PointerAim): Aim {
  out.x = p.x
  out.y = p.y
  out.pressed = p.pressed
  out.pressX = p.pressX
  out.pressY = p.pressY
  out.pressAt = p.pressedAt
  return out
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

  // Private state.
  lastPressAt: number
  /** The current word's sounds: each one's first letter within the word and letter count (storage
   *  sized once). */
  readonly soundStarts: Int32Array
  readonly soundLengths: Int32Array
}

// Scratch records (frame path).
const targetA: Vec2 = { x: 0, y: 0 }
const targetB: Vec2 = { x: 0, y: 0 }

export function create(sign: SentenceSign.SentenceSign): ReadAlong {
  return {
    sign,
    settings: null,
    found: null,
    swiped: null,
    step: 'off',
    word: -1,
    letter: 0,
    soundFirst: 0,
    soundLength: 1,
    tapped: false,
    swipes: 0,
    reached: -1,
    lit: -1,
    soundsSaid: 0,
    wordBeganAt: 0,
    wandUp: false,
    pointAt: { x: 0, y: 0 },
    hasPointAt: false,
    soundCount: 0,
    lastPressAt: -Infinity,
    soundStarts: new Int32Array(SentenceSign.Tuning.maxLetters),
    soundLengths: new Int32Array(SentenceSign.Tuning.maxLetters).fill(1),
  }
}

/** The lit sound's middle on screen (the wand stream's target) into `out`; false (out untouched)
 *  when nothing is lit. */
export function target(reader: ReadAlong, out: Vec2): boolean {
  if (reader.lit < 0) return false
  const n = reader.step === 'sounds' ? reader.soundLength : 1
  SentenceSign.letterTarget(reader.sign, reader.lit, targetA)
  if (n <= 1) {
    out.x = targetA.x
    out.y = targetA.y
    return true
  }
  SentenceSign.letterTarget(reader.sign, reader.lit + n - 1, targetB)
  out.x = (targetA.x + targetB.x) / 2
  out.y = (targetA.y + targetB.y) / 2
  return true
}

/** The global index of the current sound's first letter (sounds step), or −1. */
export function currentLetter(reader: ReadAlong): number {
  if (reader.step !== 'sounds' || reader.word < 0) return -1
  return SentenceSign.firstLetter(reader.sign, reader.word) + reader.soundFirst
}

/** The word `soundLetter` reads: its sign and first letter (set by `begin`, read at once). */
let soundSign: SentenceSign.SentenceSign | null = null
let soundWordFirst = 0

/** Letter `k` of the word being split into sounds (the closure Swift hands `soundLength`). */
function soundLetter(k: number): string {
  if (soundSign === null) throw new Error('ReadAlong: soundLetter outside begin')
  return OrbLetter.character(SentenceSign.letter(soundSign, soundWordFirst + k))
}

/** Starts reading word `n` at its first letter; `now` is the quest clock (the ok must come later).
 *  Swift `begin(word:at:)`. */
export function begin(reader: ReadAlong, n: number, now = 0): void {
  const sign = reader.sign
  if (n < 0 || n >= sign.wordCount) {
    stop(reader)
    return
  }
  reader.word = n
  reader.letter = 0
  reader.soundsSaid = 0
  reader.wordBeganAt = now
  // Split it into sounds: letters, or letters that sound as one.
  const count = SentenceSign.letterCountOfWord(sign, n)
  const grouped = reader.settings?.groupSounds ?? false
  soundSign = sign
  soundWordFirst = SentenceSign.firstLetter(sign, n)
  reader.soundCount = 0
  let i = 0
  while (i < count) {
    const take = grouped ? PhonicsSettings.soundLength(i, count, soundLetter) : 1
    reader.soundStarts[reader.soundCount] = i
    reader.soundLengths[reader.soundCount] = take
    reader.soundCount += 1
    i += take
  }
  soundSign = null
  if (reader.soundCount === 0) {
    reader.soundStarts[0] = 0
    reader.soundLengths[0] = 1
    reader.soundCount = 1
  }
  setSound(reader, 0)
  enter(reader, 'sounds')
}

/** Stops reading (nothing lit, no underline). */
export function stop(reader: ReadAlong): void {
  enter(reader, 'off')
  reader.word = -1
}

function enter(reader: ReadAlong, s: Step): void {
  reader.step = s
  reader.swipes = 0
  reader.reached = -1
  reader.tapped = false
  setLit(reader, -1)
  if (s === 'off') SentenceSign.setFocusWord(reader.sign, -1, false)
  else if (s === 'sounds') SentenceSign.setFocusLetters(reader.sign, currentLetter(reader), reader.soundLength)
  else SentenceSign.setFocusWord(reader.sign, reader.word, true)
}

function setSound(reader: ReadAlong, k: number): void {
  reader.letter = k
  reader.soundFirst = reader.soundStarts[k]
  reader.soundLength = reader.soundLengths[k]
}

function setLit(reader: ReadAlong, n: number, count = 1): void {
  const was = reader.lit
  reader.lit = n
  reader.sign.lit = n
  reader.sign.litCount = count
  if (n >= 0 && n !== was && reader.found !== null) reader.found(n)
}

/** One step with this step's aim (null when nothing points). */
export function update(reader: ReadAlong, aim: Readonly<Aim> | null): void {
  const sign = reader.sign
  const down = aim?.pressed ?? false
  let pressed = false
  if (aim !== null && aim.pressAt !== reader.lastPressAt) {
    pressed = true
    reader.lastPressAt = aim.pressAt
  }
  const n = down ? SentenceSign.letterAt(sign, aim?.x ?? 0, aim?.y ?? 0) : -1
  if (reader.step === 'off') {
    setLit(reader, -1)
  } else if (reader.step === 'sounds') {
    if (pressed && aim !== null) tap(reader, SentenceSign.letterAt(sign, aim.pressX, aim.pressY))
    if (down) tap(reader, n)
    setLit(reader, reader.tapped ? currentLetter(reader) : -1, reader.soundLength)
  } else {
    swipeStep(reader, aim, pressed, down, n)
  }
  // The wand: up while a letter is lit, the finger is down, or the pointer is high enough.
  const high = aim !== null ? aim.y < sign.lastLineY + 2.5 * sign.letterHeight : false
  reader.wandUp = reader.step !== 'off' && (reader.lit >= 0 || down || high)
  const point = reader.pointAt
  if (target(reader, point)) {
    reader.hasPointAt = true
  } else if (aim !== null) {
    point.x = aim.x
    point.y = aim.y
    reader.hasPointAt = true
  } else {
    reader.hasPointAt = false
  }
}

/** The word step: a swipe that began on the first letter pops each letter it reaches; reaching the
 *  last one shimmers the word and counts. */
function swipeStep(reader: ReadAlong, aim: Readonly<Aim> | null, pressed: boolean, down: boolean, n: number): void {
  const sign = reader.sign
  const first = SentenceSign.firstLetter(sign, reader.word)
  const last = first + SentenceSign.letterCountOfWord(sign, reader.word) - 1
  if (pressed && aim !== null) {
    reader.reached = SentenceSign.letterAt(sign, aim.pressX, aim.pressY) === first ? first : -1
  }
  if (!down) reader.reached = -1
  if (!(n >= first && n <= last)) {
    setLit(reader, -1)
    return
  }
  setLit(reader, n)
  if (!(reader.reached >= 0 && n > reader.reached)) return
  for (let k = reader.reached + 1; k <= n; k++) SentenceSign.touch(sign, k)
  reader.reached = n
  if (n !== last) return
  SentenceSign.excite(sign, reader.word)
  reader.swipes += 1
  reader.reached = -1
  if (reader.swiped !== null) reader.swiped(reader.word)
}

/** Touching letter k: one of the current sound's letters lights it; another letter puts it out;
 *  nothing changes nothing. */
function tap(reader: ReadAlong, k: number): void {
  if (k < 0) return
  const current = currentLetter(reader)
  reader.tapped = k >= current && k < current + reader.soundLength
}

/** The grown-up said ok. Returns what it counted as (spec 7.6 "confirm"). */
export function confirm(reader: ReadAlong): Confirmation {
  if (reader.step === 'off') return 'none'
  if (reader.step === 'word') {
    if (reader.swipes <= 0) return 'none'
    enter(reader, 'off')
    return 'word'
  }
  if (!reader.tapped) return 'none'
  const sign = reader.sign
  const count = SentenceSign.letterCountOfWord(sign, reader.word)
  if (count === 1) {
    // A one-letter word ("A") is finished by its sound: no swipe needed.
    enter(reader, 'off')
    return 'word'
  }
  for (let k = 0; k < reader.soundLength; k++) SentenceSign.said(sign, currentLetter(reader) + k)
  reader.soundsSaid += 1
  reader.tapped = false
  if (reader.letter + 1 >= reader.soundCount) {
    enter(reader, 'word')
  } else {
    setSound(reader, reader.letter + 1)
    setLit(reader, -1)
    SentenceSign.setFocusLetters(sign, currentLetter(reader), reader.soundLength)
  }
  return 'sound'
}

// MARK: From afar (the companion app)

/** The grown-up confirmed from afar the sound she's on: as if she had tapped it and the grown-up
 *  said ok. Counts only while she's sounding out. */
export function confirmSound(reader: ReadAlong): Confirmation {
  if (reader.step !== 'sounds') return 'none'
  reader.tapped = true
  return confirm(reader)
}

/** The grown-up confirmed from afar the whole word: every sound still to say pops, the word
 *  shimmers as if swiped (`swiped`), and it's read. Returns false when no word is being read. */
export function confirmWord(reader: ReadAlong): boolean {
  if (reader.step === 'off' || reader.word < 0) return false
  const sign = reader.sign
  if (reader.step === 'sounds') {
    const first = SentenceSign.firstLetter(sign, reader.word)
    const count = SentenceSign.letterCountOfWord(sign, reader.word)
    for (let k = reader.soundFirst; k < count; k++) SentenceSign.said(sign, first + k)
    reader.soundsSaid = reader.soundCount
  }
  const w = reader.word
  SentenceSign.excite(sign, w)
  if (reader.swiped !== null) reader.swiped(w)
  enter(reader, 'off')
  return true
}
