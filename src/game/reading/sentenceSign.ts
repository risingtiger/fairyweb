// Port of FairyWings/Game/Reading/SentenceSign.swift

// The sentence in the sky (spec 7.5): every letter an `OrbLetter` flock, pinned in **screen space**
// at the top of the screen over a dusky violet shade across the whole top half (edge to edge, fading
// out gradually below the middle), tossed up from the elf's hand, hopping when a word is cheered,
// shimmering when swiped, swirling away when hidden.
//
// It works on plain words (`setSentence(sign, ["A", "Big", "Pink", "Ball"])`); it knows nothing of
// clues. The read-along (`ReadAlong`) drives `lit`, the focus and the letter events; the quest
// tosses it, cheers words and hides it.
//
// Every frame: `update(sign, dt, viewWidth)` once per step; draw `drawBackdrop`, then the wand
// stream, then `draw` (letters and the sign's own particles), all in the screen view.

import { closed } from '../../engine/core/closedRange'
import { approach, f32, f32Add, f32Sub, fract, lerp, sat, smooth, TAU, type Vec2 } from '../../engine/core/math'
import * as Damped from '../../engine/core/damped'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Swarm from '../../engine/fx/swarm'
import * as AABB from '../../engine/physics/aabb'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as StrokeFont from '../../engine/text/strokeFont'
import * as OrbGlyphs from './orbGlyphs'
import * as OrbLetter from './orbLetter'

const rainbow: Color.Color[] = []
for (let i = 0; i < 24; i++) rainbow.push(Color.hsl(i / 24, 0.95, 0.62))
const whiteShine = [Color.rgb(255, 252, 245)]
const PI = Math.PI

/** The reading package's palettes and spray recipes (spec 10.2: the sign's GLINT, FIZZ and BURST,
 *  the wand stream's GLINT and SPLASH). Built once. */
export const ReadingFX = {
  /** 24 hues evenly round the wheel, hsl(h, 0.95, 0.62). */
  rainbow,
  /** The one warm white highlight. */
  whiteShine,
  /** The swipe's gold fizz, hsl(0.13, 0.95, 0.62). */
  gold: [Color.hsl(0.13, 0.95, 0.62)],
  /** Sign GLINT: one sparkle drifting off a letter (toss trail, a swiped letter). */
  glint: ParticlePool.makeSpray({ count: 1, shape: Shape.sparkle, spread: PI, speed: closed(0, 60), rise: 30,
    jitter: { x: 30, y: 30 }, life: closed(0.45, 0.85), size: closed(20, 34), end: closed(5, 5), drag: 1, spin: 6,
    colors: rainbow, shine: whiteShine, shineChance: 0.4 }),
  /** Sign FIZZ: a sparkle fizzing up off an excited word. */
  fizz: ParticlePool.makeSpray({ count: 1, shape: Shape.sparkle, direction: -PI / 2, spread: 1.1,
    speed: closed(60, 220), rise: -160, jitter: { x: 30, y: 30 }, life: closed(0.45, 0.85), size: closed(24, 40),
    end: closed(5, 5), drag: 1, spin: 6, colors: rainbow, shine: whiteShine, shineChance: 0.4 }),
  /** Sign BURST: a ring of sparkles (a sound said, a word cheered). */
  burst: ParticlePool.makeSpray({ count: 44, shape: Shape.sparkle, spread: 0.2, even: true, speed: closed(250, 800),
    life: closed(0.5, 0.9), size: closed(34, 56), end: closed(10, 10), drag: 3, gravity: 260, spin: 6,
    colors: rainbow, shine: whiteShine, shineChance: 0.33 }),
  /** Wand GLINT: shed along the stream. */
  wandGlint: ParticlePool.makeSpray({ count: 1, shape: Shape.sparkle, spread: PI, speed: closed(15, 70), rise: -15,
    jitter: { x: 12, y: 12 }, life: closed(0.35, 0.65), size: closed(20, 32), end: closed(5, 5), drag: 2, spin: 4,
    colors: rainbow, shine: whiteShine, shineChance: 0.3 }),
  /** Wand SPLASH: the stream lands on the letter. */
  wandSplash: ParticlePool.makeSpray({ count: 6, shape: Shape.sparkle, spread: 0.3, even: true, speed: closed(80, 200),
    life: closed(0.25, 0.5), size: closed(18, 30), end: closed(5, 5), drag: 3, spin: 4,
    colors: rainbow, shine: whiteShine, shineChance: 0.3 }),
}

/** Tunables (spec 7.5 and 8.1). */
export const Tuning = {
  /** The letters' top edge sits this far below the top of the screen (sentenceTop), units. */
  top: 150,
  /** Punctuation at the end of a word ("Twinkle?") is drawn after it but isn't read. */
  marks: new Set(['?', '!', '.', ',']) as ReadonlySet<string>,
  /** The tallest a letter gets (letterHeight), units. */
  maxLetterHeight: 130,
  /** The sentence may use this fraction of the view's width. */
  room: 0.86,
  /** At most this many lines. */
  maxLines: 3,
  /** Line breaking stops trying more lines once a height reaches this × the maximum. */
  goodEnough: 0.85,
  /** More lines are adopted only if they make the letters this much taller. */
  worthIt: 1.1,
  /** Storage: letters and words a sentence may have. */
  maxLetters: 48,
  maxWords: 16,
  /** The toss: each letter leaves the hand this long after the one before, s. */
  stagger: 0.07,
  /** …flies for this long, s. */
  flight: 1.15,
  /** …and the sign counts as settled this long after the last one lands, s. */
  settle: 0.25,
  /** A letter's flock height while in the hand, units. */
  tossScale: 34,
  /** The flight arc rises this far above the higher end, units. */
  tossLift: 170,
  /** Chance per step per flying letter of a GLINT (spec 0.6; trimmed, the trail still reads). */
  glintChance: 0.35,
  /** Hit band above / below a line's middle, letter heights (generous below for the finger). */
  bandAbove: 0.9,
  bandBelow: 1.25,
  /** A touch counts up to this far beyond the first / last letter on a line, letter heights. */
  reachBeyond: 0.7,
  /** Presence rises / falls per second when shown / hidden. */
  showRate: 2,
  hideRate: 2.5,
  /** `lit` eases toward 1 / 0 at these rates per second. */
  litOn: 6,
  litOff: 2.5,
  /** An excited (swiped) word shimmers this long, s. */
  exciteFor: 1.5,
  /** How firmly a letter's orbs hold to its strokes once it has landed (the toss is looser). */
  restStiffness: 16,
  /** The sign's particle pool. */
  particles: 1600,
  /** The shade over the top half of the screen: solid from the top edge down to `shadeSolid`, then
   *  fading out gradually until `shadeEnd` (screen y, the middle is 0); its colour. */
  shadeSolid: -170,
  shadeEnd: 110,
  shadeColor: Color.rgba(30, 10, 64, 0.74),
  /** A missing letter's faint outline (`blankOutline`): its dots this big (letter heights) and this
   *  opaque. */
  outlineDot: 0.075,
  outlineAlpha: 0.3,
  /** The underline's damped follow, s; its fade rate per second. */
  underlineSmoothing: 0.25,
  underlineFade: 3,
  /** The swipe hint fades in / out per second; its cycle, s. */
  hintIn: 2,
  hintOut: 4,
  hintCycle: 1.7,
} as const

export type SentenceSign = {
  // MARK: Public state (read only unless it says otherwise)

  /** Letters and words in the sentence. */
  letterCount: number
  wordCount: number
  /** Lines the sentence is broken into (1…3). */
  lineCount: number
  /** The fitted letter height H, units. */
  letterHeight: number
  /** Screen y of the top line's middle. */
  top: number
  /** Screen y of the last line's middle. */
  lastLineY: number
  /** Sign extents (screen x of the widest line's ends; screen y below the lowest tail). */
  left: number
  right: number
  bottom: number
  /** True once `toss` has been called (until the next `setSentence`). */
  tossed: boolean
  /** True while the sign is meant to be up (tossed and not hidden). */
  shown: boolean
  /** 0…1: how much of the sign shows (fades in when shown, out when hidden). */
  presence: number
  /** The letter currently lit (global index), or −1, and how many letters from it light with it (a
   *  sound spelt with two or three letters). The read-along sets them every step (writable). */
  lit: number
  litCount: number
  /** The focused word (underlined), −1 for none; and whether its swipe hint shows. */
  focusWord: number
  hintOn: boolean
  /** The underlined letters of the focused word (global index and how many), or −1 for the whole
   *  word. */
  focusFirst: number
  focusCount: number
  /** Missing letters show a faint outline of dots (else nothing at all). Writable. */
  blankOutline: boolean
  /** The backdrop shades the top half of the screen (off when the story shades it itself). Writable. */
  drawsShade: boolean
  /** The sign's own clock, s. */
  time: number
  /** The sign's particles (screen space; capacity 1600, seed 1234). */
  readonly particles: ParticlePool.ParticlePool
  /** The letters' top edge sits this far below the top of the screen (`Tuning.top`; a second sign,
   *  such as a question's answers, can sit lower), units. Change it with `setTopInset`. */
  readonly topInset: number
  /** The tallest its letters get (`Tuning.maxLetterHeight`; smaller for a second sign), units.
   *  Change it with `setMaxLetterHeight`. */
  readonly maxLetterHeight: number
  /** Every letter of this word shines as if lit (an answer she tapped), or −1 for none. Writable. */
  highlightWord: number

  // Private state.
  readonly letters: readonly OrbLetter.OrbLetter[]
  readonly slots: readonly Slot[]
  readonly words: readonly Word[]
  readonly lineFirst: Int32Array
  readonly lineWidth: Float64Array
  fittedWidth: number
  tossAge: number
  readonly hand: Vec2
  readonly rng: Rng.Rng
  cheerWord: number
  cheerAge: number
  partyAge: number
  partyBursts: number
  // Underline and hint.
  readonly underlineLeft: Damped.Damped
  readonly underlineRight: Damped.Damped
  readonly underlineY: Damped.Damped
  underlineAlpha: number
  underlineLine: number
  hintAlpha: number
  hintTime: number
}

/** One word's place (private). */
type Word = {
  first: number
  /** Letters drawn, including `marks`. */
  count: number
  /** How many of the last letters are punctuation (drawn, not read). */
  marks: number
  /** Width in letter heights. */
  width: number
  /** Left edge in letter heights within its line (lines are centred on x = 0). */
  left: number
  line: number
  /** Lowest glyph bottom in the word, letter heights (0.5, or 0.82 with a tail). */
  bottom: number
  /** Seconds since it was swiped (excited). */
  exciteAge: number
}

/** One letter's place and per-letter state (private). */
type Slot = {
  word: number
  index: number
  /** Centre x in letter heights within its line. */
  x: number
  line: number
  lit: number
  popAge: number
  /** Missing (not drawn; Level 3's sentences to fill in). */
  blank: boolean
}

const GREATEST = Number.MAX_VALUE

// Colours the sign draws with, alpha 1: each draw passes Swift's alpha as the call's `alpha`.
const UNDERLINE_SHADOW = Color.rgb(48, 18, 92)
const UNDERLINE = Color.rgb(255, 226, 250)
const UNDERLINE_GLOW = Color.rgb(255, 200, 245)
const HINT_RING = Color.rgb(255, 240, 255)
const HINT_SPARKLE = Color.rgb(255, 236, 160)
const HINT_GLOW = Color.rgb(255, 220, 140)
const SPOT_GLOW = Color.rgb(255, 196, 70)
const SPOT_CORE = Color.rgb(255, 246, 215)
const SPOT_RING = Color.rgb(255, 220, 110)
const SPOT_SPARKLE = Color.rgb(255, 248, 225)
const EXCITE_GLOW = Color.rgb(255, 196, 70)
const EXCITE_SWEEP = Color.rgb(255, 250, 225)
const OUTLINE = Color.rgb(235, 225, 255)
// Particle colours (copied by the pool when emitted).
const EXCITE_RING = Color.rgba(255, 214, 90, 0.8)
const BURST_GOLD = Color.rgba(255, 196, 80, 0.9)
const BURST_PINK = Color.rgba(236, 90, 220, 0.85)
const BURST_WHITE = Color.rgba(255, 245, 255, 0.9)
const BURST_GLOW = Color.rgba(255, 236, 200, 0.8)

// Scratch records (frame path).
const vecA: Vec2 = { x: 0, y: 0 }
const vecB: Vec2 = { x: 0, y: 0 }
const homeScratch: Vec2 = { x: 0, y: 0 }
const rectScratch = AABB.create(0, 0, 0, 0)
/** `bestSplit`'s result (Swift's tuple): the first word of line 2 and line 3, and the widest width. */
const split = { b1: 0, b2: 0, widest: 0 }

function makeWord(): Word {
  return { first: 0, count: 0, marks: 0, width: 0, left: 0, line: 0, bottom: 0.5, exciteAge: 1e6 }
}

function makeSlot(): Slot {
  return { word: 0, index: 0, x: 0, line: 0, lit: 0, popAge: 1e6, blank: false }
}

/** The sign with its 48 letters made (load time). */
export function create(): SentenceSign {
  const top = -540 + Tuning.top + Tuning.maxLetterHeight / 2
  return {
    letterCount: 0,
    wordCount: 0,
    lineCount: 1,
    letterHeight: Tuning.maxLetterHeight,
    top,
    lastLineY: top,
    left: 0,
    right: 0,
    bottom: 0,
    tossed: false,
    shown: false,
    presence: 0,
    lit: -1,
    litCount: 1,
    focusWord: -1,
    hintOn: false,
    focusFirst: -1,
    focusCount: 0,
    blankOutline: false,
    drawsShade: true,
    time: 0,
    particles: ParticlePool.create(Tuning.particles, 1234),
    topInset: Tuning.top,
    maxLetterHeight: Tuning.maxLetterHeight,
    highlightWord: -1,
    letters: Array.from({ length: Tuning.maxLetters }, () => OrbLetter.create()),
    slots: Array.from({ length: Tuning.maxLetters }, makeSlot),
    words: Array.from({ length: Tuning.maxWords }, makeWord),
    lineFirst: new Int32Array(Tuning.maxLines + 1),
    lineWidth: new Float64Array(Tuning.maxLines),
    fittedWidth: -1,
    tossAge: 0,
    hand: { x: 0, y: 0 },
    rng: Rng.create(31),
    cheerWord: -1,
    cheerAge: 1e6,
    partyAge: 1e6,
    partyBursts: 0,
    underlineLeft: Damped.create(0),
    underlineRight: Damped.create(0),
    underlineY: Damped.create(0),
    underlineAlpha: 0,
    underlineLine: -1,
    hintAlpha: 0,
    hintTime: 0,
  }
}

/** The sign's settings the Swift `didSet`s guard (written only here). */
type Settings = { topInset: number; maxLetterHeight: number }

/** The Swift `topInset` setter: refits the layout when it changes. */
export function setTopInset(sign: SentenceSign, value: number): void {
  const old = sign.topInset
  ;(sign as Settings).topInset = value
  if (value !== old) sign.fittedWidth = -1
}

/** The Swift `maxLetterHeight` setter: refits the layout when it changes. */
export function setMaxLetterHeight(sign: SentenceSign, value: number): void {
  const old = sign.maxLetterHeight
  ;(sign as Settings).maxLetterHeight = value
  if (value !== old) sign.fittedWidth = -1
}

/** True while anything of the sign is drawn. */
export function visible(sign: SentenceSign): boolean {
  return sign.presence > 0.001 || sign.shown
}

/** True once every letter has landed after the toss. */
export function settled(sign: SentenceSign): boolean {
  // (32-bit, as Swift's `Float` sum: the toss clock is a timer, docs/PORTING.md §5.)
  const landed = f32(f32(f32(f32(Tuning.stagger) * Math.max(sign.letterCount - 1, 0)) + f32(Tuning.flight)) +
    f32(Tuning.settle))
  return sign.tossed && sign.tossAge >= landed
}

/** Orbs drawn for the whole sentence. */
export function orbCount(sign: SentenceSign): number {
  let n = 0
  for (let i = 0; i < sign.letterCount; i++) n += OrbLetter.orbCount(sign.letters[i])
  return n
}

// MARK: Setting up

/** Puts up a new sentence (load time; allocates nothing per frame afterwards). Each word is a list
 *  of letters; characters the font lacks are skipped, and punctuation ending a word
 *  (`Tuning.marks`) is drawn but not read. The sign starts hidden; `toss` it. */
export function setSentence(sign: SentenceSign, text: readonly string[]): void {
  sign.letterCount = 0
  sign.wordCount = 0
  for (const word of text) {
    if (sign.wordCount >= Tuning.maxWords) break
    addWord(sign, Array.from(word))
  }
  for (let i = sign.letterCount; i < Tuning.maxLetters; i++) OrbLetter.clear(sign.letters[i])
  sign.tossed = false
  sign.shown = false
  sign.presence = 0
  sign.lit = -1
  sign.litCount = 1
  sign.highlightWord = -1
  sign.focusWord = -1
  sign.focusFirst = -1
  sign.hintOn = false
  sign.cheerWord = -1
  sign.cheerAge = 1e6
  sign.partyAge = 1e6
  sign.fittedWidth = -1
  ParticlePool.clear(sign.particles)
}

/** One word of `setSentence`, its characters in order (Swift `Character`s). */
function addWord(sign: SentenceSign, chars: readonly string[]): void {
  const w = sign.words[sign.wordCount]
  resetWord(w, sign.letterCount)
  let trailing = 0
  while (trailing < chars.length && Tuning.marks.has(chars[chars.length - 1 - trailing])) trailing++
  for (let i = 0; i < chars.length; i++) {
    if (sign.letterCount >= Tuning.maxLetters) break
    const c = chars[i]
    const layout = OrbGlyphs.layout(c)
    if (layout === null) continue
    OrbLetter.set(sign.letters[sign.letterCount], c, sign.rng)
    resetSlot(sign.slots[sign.letterCount], sign.wordCount, w.count)
    w.width += layout.glyph.width + (w.count > 0 ? StrokeFont.Spacing.letter : 0)
    w.bottom = Math.max(w.bottom, layout.glyph.bottom)
    w.count += 1
    if (i >= chars.length - trailing) w.marks += 1
    sign.letterCount += 1
  }
  // A word with no letters leaves its record to the next word (Swift only stores a counted one).
  if (w.count > 0) sign.wordCount += 1
}

/** `Word()` with its first letter set. */
function resetWord(w: Word, first: number): void {
  w.first = first
  w.count = 0
  w.marks = 0
  w.width = 0
  w.left = 0
  w.line = 0
  w.bottom = 0.5
  w.exciteAge = 1e6
}

/** `Slot(word:index:)`. */
function resetSlot(s: Slot, word: number, index: number): void {
  s.word = word
  s.index = index
  s.x = 0
  s.line = 0
  s.lit = 0
  s.popAge = 1e6
  s.blank = false
}

/** Lays the sentence out for a view `viewWidth` wide (spec 7.5 "Fitting"): picks 1–3 lines and the
 *  letter height. Called by `update` whenever the width changes; allocation-free. */
export function fit(sign: SentenceSign, viewWidth: number): void {
  sign.fittedWidth = viewWidth
  if (sign.wordCount <= 0) return
  const room = Tuning.room * viewWidth
  const h0 = sign.maxLetterHeight
  let best = 0
  let bestLines = 1
  let bestB1 = sign.wordCount
  let bestB2 = sign.wordCount
  let bestWidest = 1
  const most = Math.min(Tuning.maxLines, sign.wordCount)
  for (let lines = 1; lines <= most; lines++) {
    bestSplit(sign, lines)
    const h = Math.min(h0, room / split.widest, tallest(lines, h0))
    if (h > Tuning.worthIt * best) {
      best = h
      bestLines = lines
      bestB1 = split.b1
      bestB2 = split.b2
      bestWidest = split.widest
    }
    if (h >= Tuning.goodEnough * h0) break
  }
  sign.lineCount = bestLines
  sign.letterHeight = Math.min(h0, room / bestWidest, tallest(bestLines, h0))
  const lf = sign.lineFirst
  lf[0] = 0
  lf[1] = bestLines > 1 ? bestB1 : sign.wordCount
  lf[2] = bestLines > 2 ? bestB2 : sign.wordCount
  lf[3] = sign.wordCount
  for (let l = bestLines; l < Tuning.maxLines; l++) lf[l + 1] = sign.wordCount
  placeLines(sign, bestLines)
}

/** Places words and letters on their lines, each line centred on x = 0, and the sign's extents. */
function placeLines(sign: SentenceSign, lines: number): void {
  const H = sign.letterHeight
  let minStart = GREATEST
  let maxEnd = -GREATEST
  let lowest = 0.5
  for (let l = 0; l < lines; l++) {
    const a = sign.lineFirst[l]
    const b = sign.lineFirst[l + 1]
    const width = widthOfLine(sign, a, b)
    sign.lineWidth[l] = width
    let cursor = -width / 2
    minStart = Math.min(minStart, cursor)
    maxEnd = Math.max(maxEnd, -cursor)
    for (let w = a; w < b; w++) {
      const word = sign.words[w]
      word.line = l
      word.left = cursor
      placeLetters(sign, word, cursor, l)
      lowest = Math.max(lowest, word.bottom)
      cursor += word.width + StrokeFont.Spacing.word
    }
  }
  sign.top = -540 + sign.topInset + H / 2
  sign.lastLineY = lineMiddle(sign, lines - 1)
  sign.left = minStart * H
  sign.right = maxEnd * H
  sign.bottom = sign.lastLineY + H * lowest
}

function placeLetters(sign: SentenceSign, word: Word, left: number, line: number): void {
  let x = left
  for (let k = 0; k < word.count; k++) {
    const n = word.first + k
    const gw = OrbLetter.width(sign.letters[n])
    sign.slots[n].x = x + gw / 2
    sign.slots[n].line = line
    x += gw + StrokeFont.Spacing.letter
  }
}

/** tallestFor(L) = 130 × (1 + 1.65) / (1 + 1.65 (L − 1)): all lines together never taller than two
 *  full ones (`h0` the tallest a letter gets). */
export function tallest(lines: number, h0: number = Tuning.maxLetterHeight): number {
  return (h0 * (1 + StrokeFont.Spacing.line)) / (1 + StrokeFont.Spacing.line * (lines - 1))
}

function widthOfLine(sign: SentenceSign, a: number, b: number): number {
  if (b <= a) return 0
  let w = 0
  for (let i = a; i < b; i++) w += sign.words[i].width
  return w + StrokeFont.Spacing.word * (b - a - 1)
}

/** The split into `lines` consecutive lines whose widest line is narrowest: the first word of line
 *  2 and line 3, and that widest width, into `split`. */
function bestSplit(sign: SentenceSign, lines: number): void {
  const n = sign.wordCount
  if (lines === 1) {
    setSplit(n, n, widthOfLine(sign, 0, n))
    return
  }
  if (lines === 2) {
    let best = GREATEST
    let b1 = 1
    for (let k = 1; k < n; k++) {
      const w = Math.max(widthOfLine(sign, 0, k), widthOfLine(sign, k, n))
      if (w < best) {
        best = w
        b1 = k
      }
    }
    setSplit(b1, n, best)
    return
  }
  bestSplitThree(sign, n)
}

function bestSplitThree(sign: SentenceSign, n: number): void {
  let best = GREATEST
  let b1 = 1
  let b2 = 2
  for (let i = 1; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      const w = Math.max(widthOfLine(sign, 0, i), widthOfLine(sign, i, j), widthOfLine(sign, j, n))
      if (w < best) {
        best = w
        b1 = i
        b2 = j
      }
    }
  }
  setSplit(b1, b2, best)
}

function setSplit(b1: number, b2: number, widest: number): void {
  split.b1 = b1
  split.b2 = b2
  split.widest = widest
}

// MARK: Geometry (screen space)

/** Screen y of line `l`'s middle. */
export function lineMiddle(sign: SentenceSign, l: number): number {
  return sign.top + l * StrokeFont.Spacing.line * sign.letterHeight
}

/** Where letter `n` rests: its slot (x = centre, y = the line's middle), into `out`. */
export function slot(sign: SentenceSign, n: number, out: Vec2): Vec2 {
  const s = sign.slots[n]
  out.x = s.x * sign.letterHeight
  out.y = lineMiddle(sign, s.line)
  return out
}

/** Letter `n`'s resting box: its advance width across, cap top to its lowest point down, into `out`. */
export function letterRect(sign: SentenceSign, n: number, out: AABB.AABB): AABB.AABB {
  const p = slot(sign, n, vecA)
  const H = sign.letterHeight
  const w = OrbLetter.width(sign.letters[n])
  out.minX = p.x - (w * H) / 2
  out.minY = p.y - 0.5 * H
  out.maxX = p.x + (w * H) / 2
  out.maxY = p.y + OrbLetter.bottom(sign.letters[n]) * H
  return out
}

/** The word letter `n` belongs to (Swift `word(ofLetter:)`). */
export function word(sign: SentenceSign, n: number): number {
  return sign.slots[n].word
}

/** Letter `n`'s index within its word (Swift `index(inWord:)`). */
export function index(sign: SentenceSign, n: number): number {
  return sign.slots[n].index
}

/** Word `w`'s first letter (global index) (Swift `firstLetter(ofWord:)`). */
export function firstLetter(sign: SentenceSign, w: number): number {
  return sign.words[w].first
}

/** How many letters word `w` has to read: punctuation after it is drawn but not counted (Swift
 *  `letterCount(ofWord:)`, its label appended beside the `letterCount` field, the whole sentence's). */
export function letterCountOfWord(sign: SentenceSign, w: number): number {
  return sign.words[w].count - sign.words[w].marks
}

/** Word `w`'s left edge, screen x. */
export function wordLeft(sign: SentenceSign, w: number): number {
  return sign.words[w].left * sign.letterHeight
}

/** Word `w`'s right edge, screen x. */
export function wordRight(sign: SentenceSign, w: number): number {
  return (sign.words[w].left + sign.words[w].width) * sign.letterHeight
}

/** The line word `w` sits on (Swift `line(ofWord:)`). */
export function line(sign: SentenceSign, w: number): number {
  return sign.words[w].line
}

/** The middle of word `w`: x halfway between its edges, y its line's middle (screen space), into
 *  `out`. */
export function wordMiddle(sign: SentenceSign, w: number, out: Vec2): Vec2 {
  out.x = (wordLeft(sign, w) + wordRight(sign, w)) / 2
  out.y = lineMiddle(sign, sign.words[w].line)
  return out
}

/** The middle of the whole sign (screen space), into `out`. */
export function middle(sign: SentenceSign, out: Vec2): Vec2 {
  out.x = (sign.left + sign.right) / 2
  out.y = (sign.top + sign.lastLineY) / 2
  return out
}

/** The middle of letter `n`'s body where it is now (the wand stream's target, spotlight centre),
 *  into `out`. */
export function letterTarget(sign: SentenceSign, n: number, out: Vec2): Vec2 {
  const L = sign.letters[n]
  const s = L.swarm
  out.x = s.anchor.x
  out.y = s.anchor.y + OrbLetter.middle(L) * s.scale
  return out
}

/** The letter under (x, y) on screen, or −1 (spec 7.5 "Hit testing"). Generous below each line so a
 *  finger needn't hide the letter it touches. */
export function letterAt(sign: SentenceSign, x: number, y: number): number {
  if (!sign.shown || sign.letterCount <= 0) return -1
  const line = lineAt(sign, y)
  if (line < 0) return -1
  const H = sign.letterHeight
  let best = -1
  let bestDist = GREATEST
  let firstX = GREATEST
  let lastX = -GREATEST
  for (let n = 0; n < sign.letterCount; n++) {
    if (sign.slots[n].line !== line) continue
    const sx = sign.slots[n].x * H
    firstX = Math.min(firstX, sx)
    lastX = Math.max(lastX, sx)
    const d = Math.abs(x - sx)
    if (d < bestDist) {
      bestDist = d
      best = n
    }
  }
  if (best < 0 || !(x >= firstX - Tuning.reachBeyond * H) || !(x <= lastX + Tuning.reachBeyond * H)) return -1
  return best
}

/** The line whose band holds y (the nearest band's middle wins), or −1. */
function lineAt(sign: SentenceSign, y: number): number {
  const H = sign.letterHeight
  let line = -1
  let nearest = GREATEST
  for (let l = 0; l < sign.lineCount; l++) {
    const m = lineMiddle(sign, l)
    if (!(y >= m - Tuning.bandAbove * H) || !(y <= m + Tuning.bandBelow * H)) continue
    const d = Math.abs(y - (m + 0.5 * (Tuning.bandBelow - Tuning.bandAbove) * H))
    if (d < nearest) {
      nearest = d
      line = l
    }
  }
  return line
}

// MARK: Showing

/** Throws the sentence up from (fromX, fromY) on screen (the elf's hand): every letter's flock leaves
 *  the hand in turn and arcs up to its place. */
export function toss(sign: SentenceSign, fromX: number, fromY: number): void {
  sign.hand.x = fromX
  sign.hand.y = fromY
  sign.tossed = true
  sign.shown = true
  sign.tossAge = 0
  sign.lit = -1
  sign.cheerWord = -1
  sign.cheerAge = 1e6
  sign.partyAge = 1e6
  for (let w = 0; w < sign.wordCount; w++) sign.words[w].exciteAge = 1e6
  for (let n = 0; n < sign.letterCount; n++) tossLetter(sign, n)
}

function tossLetter(sign: SentenceSign, n: number): void {
  sign.slots[n].lit = 0
  sign.slots[n].popAge = 1e6
  const L = sign.letters[n]
  const s = L.swarm
  L.opacity = 0
  L.highlight = 0
  L.flash = 0
  s.scale = Tuning.tossScale
  s.form = 0
  s.tilt = 0
  s.spin = n % 2 === 0 ? 1 : -1
  s.anchor.x = sign.hand.x
  s.anchor.y = sign.hand.y
  s.cloudRadius = 26
  Swarm.scatter(s, sign.hand.x, sign.hand.y, 30, 120, sign.rng)
  OrbLetter.beginStep(L)
}

/** Swirls the sentence away (the letters leave their shapes and fade). */
export function hide(sign: SentenceSign): void {
  sign.shown = false
  sign.lit = -1
  sign.focusWord = -1
  sign.hintOn = false
}

/** Underlines word `w` (−1: none) and shows the swipe hint on it when `hint` is true. Swift
 *  `setFocus(word:hint:)`. */
export function setFocusWord(sign: SentenceSign, w: number, hint: boolean): void {
  sign.focusWord = w < sign.wordCount ? w : -1
  sign.focusFirst = -1
  sign.focusCount = 0
  sign.hintOn = hint && sign.focusWord >= 0
  if (sign.hintOn) sign.hintTime = 0
}

/** Underlines only `count` letters from letter `first` (global index; one sound of a word). The
 *  underline glides there from where it was. Swift `setFocus(letters:count:)`. */
export function setFocusLetters(sign: SentenceSign, first: number, count: number): void {
  if (first < 0 || first >= sign.letterCount || count <= 0) {
    setFocusWord(sign, -1, false)
    return
  }
  sign.focusWord = sign.slots[first].word
  sign.focusFirst = first
  sign.focusCount = Math.min(count, sign.letterCount - first)
  sign.hintOn = false
}

// MARK: Missing letters

/** Letter `n` is missing (`on`) or shown. A missing letter isn't drawn (or only as a faint outline,
 *  `blankOutline`). */
export function setBlank(sign: SentenceSign, n: number, on: boolean): void {
  if (n < 0 || n >= sign.letterCount) return
  sign.slots[n].blank = on
}

export function isBlank(sign: SentenceSign, n: number): boolean {
  return n >= 0 && n < sign.letterCount && sign.slots[n].blank
}

/** A missing letter arrives (its piece has flown into place): it shows, already formed, and pops
 *  with a little burst. */
export function reveal(sign: SentenceSign, n: number): void {
  if (n < 0 || n >= sign.letterCount || !sign.slots[n].blank) return
  sign.slots[n].blank = false
  const s = sign.letters[n].swarm
  const home = slot(sign, n, vecA)
  s.anchor.x = home.x
  s.anchor.y = home.y
  s.scale = sign.letterHeight
  s.form = 1
  Swarm.snap(s)
  sign.letters[n].opacity = 1
  said(sign, n)
}

// MARK: Events

/** A letter's sound was said and confirmed: it pops with a little burst. */
export function said(sign: SentenceSign, n: number): void {
  if (n < 0 || n >= sign.letterCount) return
  sign.slots[n].popAge = 0
  sign.letters[n].flash = 1
  const p = letterTarget(sign, n, vecB)
  burst(sign, p.x, p.y, 0.3)
}

/** A swipe passed over letter `n`: it pops and glints. */
export function touch(sign: SentenceSign, n: number): void {
  if (n < 0 || n >= sign.letterCount) return
  sign.slots[n].popAge = 0
  sign.letters[n].flash = Math.max(sign.letters[n].flash, 0.6)
  const p = letterTarget(sign, n, vecB)
  ParticlePool.spray(sign.particles, p.x, p.y, ReadingFX.glint, 3)
}

/** A swipe reached the end of word `w`: it shimmers and fizzes with a gold ring. */
export function excite(sign: SentenceSign, w: number): void {
  if (w < 0 || w >= sign.wordCount) return
  const word = sign.words[w]
  word.exciteAge = 0
  for (let k = 0; k < word.count; k++) sign.letters[word.first + k].flash = 1
  const m = wordMiddle(sign, w, vecB)
  const width = wordRight(sign, w) - wordLeft(sign, w)
  ParticlePool.ring(sign.particles, m.x, m.y, 30, width + 1.5 * sign.letterHeight, 0.5, EXCITE_RING, 0.07)
  ParticlePool.spray(sign.particles, m.x, m.y, ReadingFX.fizz, 10)
}

/** Word `w` was read: it hops for joy letter by letter, then all together, with a burst. */
export function celebrate(sign: SentenceSign, w: number): void {
  if (w < 0 || w >= sign.wordCount) return
  sign.cheerWord = w
  sign.cheerAge = 0
  const word = sign.words[w]
  for (let k = 0; k < word.count; k++) sign.letters[word.first + k].flash = 1
  const m = wordMiddle(sign, w, vecB)
  burst(sign, m.x, m.y, 1)
}

/** Every word was read (the party): the sentence hops word by word, then all together. */
export function celebrateAll(sign: SentenceSign): void {
  sign.partyAge = 0
  sign.partyBursts = 0
  for (let n = 0; n < sign.letterCount; n++) sign.letters[n].flash = 1
  const m = middle(sign, vecB)
  burst(sign, m.x, m.y, 1)
}

/** Rings, a glow and a sparkle burst at (x, y) on screen; `power` 0…1 sizes it. */
export function burst(sign: SentenceSign, x: number, y: number, power: number): void {
  const grow = 0.6 + 0.4 * power
  const pool = sign.particles
  ParticlePool.ring(pool, x, y, 30, 420 * grow, 0.7, BURST_GOLD, 0.08)
  ParticlePool.ring(pool, x, y, 30, 300 * grow, 0.55, BURST_PINK, 0.08)
  ParticlePool.ring(pool, x, y, 30, 190 * grow, 0.4, BURST_WHITE, 0.08)
  ParticlePool.glow(pool, x, y, 360 * power, 120, 0.45, BURST_GLOW, 0.5, Blend.additive)
  ParticlePool.spray(pool, x, y, ReadingFX.burst, power)
}

// MARK: Simulation

/** One step. `viewWidth` is the screen view's width (the layout refits when it changes). */
export function update(sign: SentenceSign, dt: number, viewWidth: number): void {
  if (viewWidth !== sign.fittedWidth) fit(sign, viewWidth)
  sign.time += dt
  const t = sign.time
  // Timers count in 32 bits (docs/PORTING.md §5): the ramps and ages below decide what is drawn, when
  // a letter lands (and so the random stream), the party's bursts.
  sign.presence = sign.shown
    ? Math.min(1, f32Add(sign.presence, rate(Tuning.showRate, dt)))
    : Math.max(0, f32Sub(sign.presence, rate(Tuning.hideRate, dt)))
  if (sign.tossed) sign.tossAge = f32Add(sign.tossAge, dt)
  sign.cheerAge = f32Add(sign.cheerAge, dt)
  sign.partyAge = f32Add(sign.partyAge, dt)
  for (let w = 0; w < sign.wordCount; w++) sign.words[w].exciteAge = f32Add(sign.words[w].exciteAge, dt)
  // The party's bursts at each word, one after another.
  // (Only during a party: `partyAge` sits at 1e6 until `celebrateAll` starts one.)
  while (sign.partyAge < f32(1e5) && sign.partyBursts < sign.wordCount &&
    sign.partyAge >= f32(f32(0.35) + f32(f32(0.7) * sign.partyBursts))) {
    const m = wordMiddle(sign, sign.partyBursts, vecB)
    burst(sign, m.x, m.y, 0.55)
    sign.partyBursts += 1
  }
  updateFocus(sign, dt)
  for (let n = 0; n < sign.letterCount; n++) updateLetter(sign, n, dt, t)
  ParticlePool.update(sign.particles, dt)
}

/** `rate × dt` as Swift's `Float` multiplies them: a ramp's step (docs/PORTING.md §5). */
function rate(perSecond: number, dt: number): number {
  return f32(f32(perSecond) * f32(dt))
}

function updateLetter(sign: SentenceSign, n: number, dt: number, t: number): void {
  const L = sign.letters[n]
  OrbLetter.beginStep(L)
  const slotN = sign.slots[n]
  const lit = sign.lit
  const on = (lit >= 0 && n >= lit && n < lit + sign.litCount) ||
    (sign.highlightWord >= 0 && slotN.word === sign.highlightWord)
  slotN.lit = f32(approach(slotN.lit, on ? 1 : 0, rate(on ? Tuning.litOn : Tuning.litOff, dt)))
  slotN.popAge = f32Add(slotN.popAge, dt)
  const home = slot(sign, n, homeScratch)
  const since = f32(sign.tossAge - f32(f32(Tuning.stagger) * n))
  if (!sign.shown) {
    // Hidden: the orbs leave the letter and swirl apart, fading with the sign.
    Swarm.dissolve(L.swarm, dt, sign.letterHeight)
    L.opacity = Math.min(L.opacity, sign.presence)
    L.highlight = Math.max(0, f32Sub(L.highlight, 2 * dt))
  } else if (since < 0) {
    L.opacity = 0
    L.swarm.anchor.x = sign.hand.x
    L.swarm.anchor.y = sign.hand.y
  } else if (since < f32(Tuning.flight)) {
    flight(sign, L, since, home)
  } else {
    inPlace(sign, L, n, home, t)
  }
  OrbLetter.update(L, dt, t)
}

function flight(sign: SentenceSign, L: OrbLetter.OrbLetter, since: number, home: Vec2): void {
  const s = L.swarm
  const H = sign.letterHeight
  const hand = sign.hand
  const u = sat(since / Tuning.flight)
  const e = smooth(u)
  L.opacity = sat(6 * since)
  const controlX = (hand.x + home.x) / 2
  const controlY = Math.min(hand.y, home.y) - Tuning.tossLift
  const a = 1 - e
  s.anchor.x = a * a * hand.x + 2 * a * e * controlX + e * e * home.x
  s.anchor.y = a * a * hand.y + 2 * a * e * controlY + e * e * home.y
  s.scale = lerp(Tuning.tossScale, H, e)
  s.form = smooth(sat((u - 0.3) / 0.7))
  s.cloudRadius = lerp(26, 0.55 * H, u)
  s.stiffness = 8
  s.damping = 0.6
  s.trail = 0.7
  s.flex = 1.5
  s.turbulence = 380 * (1 - u)
  s.jitter = 2
  if (Rng.next(sign.rng) < Tuning.glintChance) {
    ParticlePool.spray(sign.particles, s.anchor.x, s.anchor.y, ReadingFX.glint)
  }
}

/** How high letter `i` of word `w` hops this step (0…1.3): cheered, partying, swiped, popped. */
function hopOf(sign: SentenceSign, w: number, i: number, popAge: number): number {
  const word = sign.words[w]
  let hop = 0
  // Cheering this word: letters hop one after another, then all together.
  if (w === sign.cheerWord) {
    const own = (sign.cheerAge - 0.35 - 0.2 * i) / 0.4
    if (own > 0 && own < 1) hop = Math.max(hop, Math.sin(own * Math.PI))
    const together = sat((sign.cheerAge - 0.35 - 0.2 * word.count) / 0.6)
    if (together > 0 && together < 1) hop = Math.max(hop, Math.sin(together * Math.PI) * 1.3)
  }
  // The party: word by word, then the whole sentence.
  if (sign.partyAge < f32(1e5)) {
    const own = (sign.partyAge - 0.35 - 0.7 * w) / 0.6
    if (own > 0 && own < 1) hop = Math.max(hop, Math.sin(own * Math.PI))
    const together = sat((sign.partyAge - 0.35 - 0.7 * sign.wordCount) / 0.9)
    if (together > 0 && together < 1) hop = Math.max(hop, Math.sin(together * Math.PI) * 1.3)
  }
  // Swiped: a wave of hops following the finger.
  const wave = (word.exciteAge - 0.07 * i) / 0.35
  if (wave > 0 && wave < 1) hop = Math.max(hop, Math.sin(wave * Math.PI) * 0.9)
  // Popped (said, or swiped over).
  const pop = popAge / 0.45
  if (pop < 1) hop = Math.max(hop, Math.sin(pop * Math.PI) * 0.45)
  return hop
}

function inPlace(sign: SentenceSign, L: OrbLetter.OrbLetter, n: number, home: Vec2, t: number): void {
  const s = L.swarm
  const H = sign.letterHeight
  const slotN = sign.slots[n]
  const w = slotN.word
  const i = slotN.index
  L.opacity = 1
  const hop = hopOf(sign, w, i, slotN.popAge)
  const pop = slotN.popAge / 0.45
  const ex = sat(1 - sign.words[w].exciteAge / Tuning.exciteFor)
  const shimmer = Math.sin(10 * t + n)
  const lit = slotN.lit
  L.highlight = Math.max(lit, 0.8 * ex, pop < 1 ? (1 - pop) * 0.5 : 0)
  s.anchor.x = home.x + ex * Math.sin(23 * t + 2 * n) * H * 0.04
  s.anchor.y = home.y + 4 * Math.sin(2 * t + 1.3 * n) - hop * H * 0.46 -
    lit * (0.5 + 0.5 * Math.sin(3.5 * t)) * H * 0.05
  s.scale = H * (1 + lit * (0.08 + 0.02 * Math.sin(3 * t + n)) + ex * 0.08 * (1 + shimmer))
  s.tilt = ex * Math.sin(16 * t + 1.7 * n) * 0.14
  s.form = 1
  s.cloudRadius = 0.55 * H
  s.stiffness = Tuning.restStiffness
  s.damping = 0.75
  s.trail = 0.6
  s.flex = 0.6
  s.turbulence = 0
  s.jitter = 1 + 1.5 * hop + 2 * ex
  // While excited, fizz off random orbs, gold or rainbow.
  if (ex > 0 && s.count > 0 && Rng.next(sign.rng) < 0.35 * ex) fizzOff(sign, s)
}

function fizzOff(sign: SentenceSign, s: Swarm.Swarm): void {
  const p = s.position[Rng.int(sign.rng, s.count)]
  if (Rng.next(sign.rng) < 0.5) {
    ParticlePool.spray(sign.particles, p.x, p.y, ReadingFX.fizz, 1, 1, ReadingFX.gold)
  } else {
    ParticlePool.spray(sign.particles, p.x, p.y, ReadingFX.fizz)
  }
}

function updateFocus(sign: SentenceSign, dt: number): void {
  if (sign.focusWord >= 0) {
    followUnderline(sign, dt)
    sign.underlineAlpha = Math.min(1, f32Add(sign.underlineAlpha, rate(Tuning.underlineFade, dt)))
  } else {
    sign.underlineAlpha = Math.max(0, f32Sub(sign.underlineAlpha, rate(Tuning.underlineFade, dt)))
  }
  if (sign.hintOn) {
    sign.hintAlpha = Math.min(1, f32Add(sign.hintAlpha, rate(Tuning.hintIn, dt)))
    sign.hintTime = f32Add(sign.hintTime, dt)
  } else {
    sign.hintAlpha = Math.max(0, f32Sub(sign.hintAlpha, rate(Tuning.hintOut, dt)))
    if (sign.hintAlpha > 0) sign.hintTime = f32Add(sign.hintTime, dt)
  }
}

/** The underline glides under the focused letters (or word); it jumps there on a new line or when
 *  it was out. */
function followUnderline(sign: SentenceSign, dt: number): void {
  const w = sign.focusWord
  const l = sign.words[w].line
  let tl = wordLeft(sign, w)
  let tr = wordRight(sign, w)
  if (sign.focusFirst >= 0) {
    tl = letterRect(sign, sign.focusFirst, rectScratch).minX
    tr = letterRect(sign, sign.focusFirst + sign.focusCount - 1, rectScratch).maxX
  }
  const ty = lineMiddle(sign, l) + sign.letterHeight * sign.words[w].bottom + 18
  if (l !== sign.underlineLine || sign.underlineAlpha <= 0) {
    Damped.reset(sign.underlineLeft, tl)
    Damped.reset(sign.underlineRight, tr)
    Damped.reset(sign.underlineY, ty)
    sign.underlineLine = l
    return
  }
  Damped.follow(sign.underlineLeft, tl, Tuning.underlineSmoothing, dt)
  Damped.follow(sign.underlineRight, tr, Tuning.underlineSmoothing, dt)
  Damped.follow(sign.underlineY, ty, Tuning.underlineSmoothing, dt)
}

// MARK: Drawing

/** The shade over the top half of the screen, the underline, the swipe hint, the spotlight behind
 *  the lit letter, the excited word's glow and the missing letters' outlines. Draw first, in the
 *  screen view. The shade goes through the half-resolution glow layer when `glowLayer` is true and
 *  one is free. */
export function drawBackdrop(sign: SentenceSign, r: Quads.Quads, alpha: number, glowLayer = true): void {
  if (!(sign.presence > 0.001) || sign.letterCount <= 0) return
  // 1. The shade.
  if (sign.drawsShade) drawShade(r, sign.presence, glowLayer)
  // 2. The underline under the focused letters (or the whole word).
  if (sign.underlineAlpha > 0) drawUnderline(sign, r)
  // 3. The swipe hint: a ring blooming on the first letter, a twinkle running along the underline.
  if (sign.hintAlpha > 0 && sign.focusWord >= 0) drawHint(sign, r)
  // 4. A breathing spotlight behind each lit letter.
  for (let n = 0; n < sign.letterCount; n++) {
    if (sign.slots[n].lit > 0.001) drawSpotlight(sign, r, n, alpha)
  }
  // 5. A swiped word glows, and a flash sweeps across it.
  for (let w = 0; w < sign.wordCount; w++) {
    if (sign.words[w].exciteAge < f32(Tuning.exciteFor)) drawExcited(sign, r, w)
  }
}

function drawUnderline(sign: SentenceSign, r: Quads.Quads): void {
  const ua = sign.underlineAlpha * sign.presence
  const l = sign.underlineLeft.value
  const rr = sign.underlineRight.value
  const y = sign.underlineY.value
  const cx = (l + rr) / 2
  const width = rr - l
  Quads.shape(r, Shape.box, cx, y, width + 16, 20, UNDERLINE_SHADOW, 0.6 * ua, Blend.alpha, 0.4)
  Quads.shape(r, Shape.box, cx, y, width, 8, UNDERLINE, 0.75 * ua, Blend.alpha, 0.35)
  Quads.shape(r, Shape.glow, cx, y, 1.15 * width, 36, UNDERLINE_GLOW, 0.3 * ua, Blend.additive, 0.6)
}

function drawHint(sign: SentenceSign, r: Quads.Quads): void {
  const t = sign.time
  const H = sign.letterHeight
  const ha = sign.hintAlpha * sign.presence
  const w = sign.focusWord
  const first = sign.words[w].first
  const u = fract(sign.hintTime / Tuning.hintCycle)
  const fp = letterTarget(sign, first, vecA)
  if (u < 0.35) {
    const size = H * (0.9 + 2.5 * u)
    Quads.shape(r, Shape.ring, fp.x, fp.y, size, size, HINT_RING, 0.7 * (1 - u / 0.35) * ha, Blend.alpha, 0.06)
  }
  const k = sat(u / 0.75)
  const run = smooth(k)
  const fade = Math.sin(k * Math.PI)
  const firstX = slot(sign, first, vecB).x
  const headX = lerp(firstX, wordRight(sign, w) + 0.35 * H, run)
  const y = sign.underlineY.value
  for (let j = 0; j < 5; j++) {
    const x = headX - 0.18 * H * j
    if (!(x >= firstX - 0.2 * H)) continue
    const size = (46 - 7 * j) * fade
    Quads.shape(r, Shape.sparkle, x, y, size, size, HINT_SPARKLE, 0.95 * (1 - 0.15 * j) * ha, Blend.additive, 0,
      4 * t + j)
  }
  Quads.shape(r, Shape.glow, headX, y, 120 * fade, 60 * fade, HINT_GLOW, 0.55 * ha, Blend.additive, 0.5)
}

function drawSpotlight(sign: SentenceSign, r: Quads.Quads, n: number, alpha: number): void {
  const t = sign.time
  const H = sign.letterHeight
  const pulse = 0.5 + 0.5 * Math.sin(3.5 * t)
  const ring = fract(0.6 * t)
  const la = sign.slots[n].lit * sign.presence
  const L = sign.letters[n]
  const anchor = OrbLetter.anchor(L, alpha, vecA)
  const px = anchor.x
  const py = anchor.y + OrbLetter.middle(L) * OrbLetter.scale(L, alpha)
  const big = H * (1.8 + 0.15 * pulse)
  Quads.shape(r, Shape.glow, px, py, big, big, SPOT_GLOW, (0.26 + 0.08 * pulse) * la, Blend.alpha, 0.2)
  Quads.shape(r, Shape.glow, px, py, 1.2 * H, 1.2 * H, SPOT_CORE, 0.22 * la, Blend.additive, 0.8)
  const rs = H * (0.95 + 0.9 * ring)
  Quads.shape(r, Shape.ring, px, py, rs, rs, SPOT_RING, 0.4 * (1 - ring) * la, Blend.alpha, 0.05)
  for (let j = 0; j < 5; j++) {
    const ang = 1.4 * t + (j / 5) * TAU
    const size = (18 + 10 * (0.5 + 0.5 * Math.sin(4 * t + 2 * j))) * la
    Quads.shape(r, Shape.sparkle, px + Math.cos(ang) * 0.85 * H, py + Math.sin(ang) * 0.75 * H, size, size,
      SPOT_SPARKLE, 0.7 * la, Blend.additive)
  }
}

function drawExcited(sign: SentenceSign, r: Quads.Quads, w: number): void {
  const H = sign.letterHeight
  const age = sign.words[w].exciteAge
  const ex = 1 - age / Tuning.exciteFor
  const m = wordMiddle(sign, w, vecA)
  const l = wordLeft(sign, w)
  const rr = wordRight(sign, w)
  Quads.shape(r, Shape.glow, m.x, m.y, rr - l + 1.6 * H, 1.9 * H, EXCITE_GLOW, 0.35 * ex * ex, Blend.alpha, 0.2)
  if (!(age < 0.45)) return
  const u = age / 0.45
  const x = lerp(l - 0.4 * H, rr + 0.4 * H, smooth(u))
  const fa = Math.sin(u * Math.PI)
  Quads.shape(r, Shape.glow, x, m.y, 0.9 * H, 1.7 * H, EXCITE_SWEEP, 0.8 * fa, Blend.additive, 0.5)
  Quads.shape(r, Shape.sparkle, x, m.y - 0.2 * H, 0.9 * H * fa, 0.9 * H * fa, Color.WHITE, 0.9, Blend.additive, 0,
    8 * age)
}

/** The letters and the sign's particles. Draw after the backdrop and the wand stream. */
export function draw(sign: SentenceSign, r: Quads.Quads, alpha: number): void {
  if (!visible(sign) && sign.particles.count <= 0) return
  for (let n = 0; n < sign.letterCount; n++) {
    if (!sign.slots[n].blank) {
      OrbLetter.draw(sign.letters[n], r, alpha, sign.time)
    } else if (sign.blankOutline) {
      drawOutline(sign, r, n)
    }
  }
  ParticlePool.draw(sign.particles, r)
}

/** A missing letter's faint outline: small soft dots along its strokes, where it rests. */
function drawOutline(sign: SentenceSign, r: Quads.Quads, n: number): void {
  const layout = sign.letters[n].layout
  if (layout === null) return
  const a = Tuning.outlineAlpha * Math.min(sign.presence, sign.letters[n].opacity)
  if (!(a > 0.005)) return
  const H = sign.letterHeight
  const home = slot(sign, n, vecA)
  const cx = home.x
  const cy = home.y + layout.glyph.middle * H
  const d = Tuning.outlineDot * H
  for (let k = 0; k < layout.strokePoints; k++) {
    const p = layout.slots[k]
    Quads.shape(r, Shape.disc, cx + p.x * H, cy + p.y * H, d, d, OUTLINE, a, Blend.alpha, 0.5)
  }
}

/** The dusky shade over the top half of the screen behind the words: from edge to edge and all the
 *  way up, solid down to `Tuning.shadeSolid`, then fading out gradually by `Tuning.shadeEnd`.
 *  `amount` 0…1 fades it in and out. Screen view. Level 3's flying sounds use it too. */
export function drawShade(r: Quads.Quads, amount: number, glowLayer = true): void {
  if (!(amount > 0.001)) return
  const layered = glowLayer && Quads.isGlowLayerAvailable(r)
  if (layered) Quads.beginGlowLayer(r)
  const top = -560
  const bottom = Tuning.shadeEnd
  const w = Quads.screenWidth(r) + 40
  const fade = (Tuning.shadeEnd - Tuning.shadeSolid) / (bottom - top)
  // `fade` is clear at its top and solid from k of the way down: turned over, it is solid at the top
  // of the screen and clears gradually toward its bottom. One quad, so no seam.
  Quads.shape(r, Shape.fade, 0, (top + bottom) / 2, w, bottom - top, Tuning.shadeColor, amount, Blend.alpha, fade,
    Math.PI)
  if (layered) Quads.endGlowLayer(r)
}

/** Letter `n`'s flock (tests, debugging). */
export function letter(sign: SentenceSign, n: number): OrbLetter.OrbLetter {
  return sign.letters[n]
}
