// Port of FairyWings/Game/Reading/SentenceSign.swift
// SKELETON: signatures only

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
import type { Vec2 } from '../../engine/core/math'
import * as ParticlePool from '../../engine/fx/particlePool'
import type * as AABB from '../../engine/physics/aabb'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { Shape } from '../../engine/render/shape'
import { notPorted } from '../notPorted'
import type * as OrbLetter from './orbLetter'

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
  // + private state (the letters, slots, words, lines, fittedWidth, the toss, rng seed 31, the
  //   cheer and party clocks, the underline and hint)
}

/** The sign with its 48 letters made (load time). */
export function create(): SentenceSign {
  return notPorted('SentenceSign.create')
}

/** The Swift `topInset` setter: refits the layout when it changes. */
export function setTopInset(_sign: SentenceSign, _value: number): void {
  return notPorted('SentenceSign.topInset.didSet')
}

/** The Swift `maxLetterHeight` setter: refits the layout when it changes. */
export function setMaxLetterHeight(_sign: SentenceSign, _value: number): void {
  return notPorted('SentenceSign.maxLetterHeight.didSet')
}

/** True while anything of the sign is drawn. */
export function visible(_sign: SentenceSign): boolean {
  return notPorted('SentenceSign.visible')
}

/** True once every letter has landed after the toss. */
export function settled(_sign: SentenceSign): boolean {
  return notPorted('SentenceSign.settled')
}

/** Orbs drawn for the whole sentence. */
export function orbCount(_sign: SentenceSign): number {
  return notPorted('SentenceSign.orbCount')
}

// MARK: Setting up

/** Puts up a new sentence (load time; allocates nothing per frame afterwards). Each word is a list
 *  of letters; characters the font lacks are skipped, and punctuation ending a word
 *  (`Tuning.marks`) is drawn but not read. The sign starts hidden; `toss` it. */
export function setSentence(_sign: SentenceSign, _text: readonly string[]): void {
  return notPorted('SentenceSign.setSentence')
}

/** Lays the sentence out for a view `viewWidth` wide (spec 7.5 "Fitting"): picks 1–3 lines and the
 *  letter height. Called by `update` whenever the width changes; allocation-free. */
export function fit(_sign: SentenceSign, _viewWidth: number): void {
  return notPorted('SentenceSign.fit')
}

/** tallestFor(L) = 130 × (1 + 1.65) / (1 + 1.65 (L − 1)): all lines together never taller than two
 *  full ones (`h0` the tallest a letter gets). */
export function tallest(_lines: number, _h0: number = Tuning.maxLetterHeight): number {
  return notPorted('SentenceSign.tallest')
}

// MARK: Geometry (screen space)

/** Screen y of line `l`'s middle. */
export function lineMiddle(_sign: SentenceSign, _l: number): number {
  return notPorted('SentenceSign.lineMiddle')
}

/** Where letter `n` rests: its slot (x = centre, y = the line's middle), into `out`. */
export function slot(_sign: SentenceSign, _n: number, _out: Vec2): Vec2 {
  return notPorted('SentenceSign.slot')
}

/** Letter `n`'s resting box: its advance width across, cap top to its lowest point down, into `out`. */
export function letterRect(_sign: SentenceSign, _n: number, _out: AABB.AABB): AABB.AABB {
  return notPorted('SentenceSign.letterRect')
}

/** The word letter `n` belongs to (Swift `word(ofLetter:)`). */
export function word(_sign: SentenceSign, _n: number): number {
  return notPorted('SentenceSign.word(ofLetter:)')
}

/** Letter `n`'s index within its word (Swift `index(inWord:)`). */
export function index(_sign: SentenceSign, _n: number): number {
  return notPorted('SentenceSign.index(inWord:)')
}

/** Word `w`'s first letter (global index) (Swift `firstLetter(ofWord:)`). */
export function firstLetter(_sign: SentenceSign, _w: number): number {
  return notPorted('SentenceSign.firstLetter(ofWord:)')
}

/** How many letters word `w` has to read: punctuation after it is drawn but not counted (Swift
 *  `letterCount(ofWord:)`, its label appended beside the `letterCount` field, the whole sentence's). */
export function letterCountOfWord(_sign: SentenceSign, _w: number): number {
  return notPorted('SentenceSign.letterCount(ofWord:)')
}

/** Word `w`'s left edge, screen x. */
export function wordLeft(_sign: SentenceSign, _w: number): number {
  return notPorted('SentenceSign.wordLeft')
}

/** Word `w`'s right edge, screen x. */
export function wordRight(_sign: SentenceSign, _w: number): number {
  return notPorted('SentenceSign.wordRight')
}

/** The line word `w` sits on (Swift `line(ofWord:)`). */
export function line(_sign: SentenceSign, _w: number): number {
  return notPorted('SentenceSign.line(ofWord:)')
}

/** The middle of word `w`: x halfway between its edges, y its line's middle (screen space), into
 *  `out`. */
export function wordMiddle(_sign: SentenceSign, _w: number, _out: Vec2): Vec2 {
  return notPorted('SentenceSign.wordMiddle')
}

/** The middle of the whole sign (screen space), into `out`. */
export function middle(_sign: SentenceSign, _out: Vec2): Vec2 {
  return notPorted('SentenceSign.middle')
}

/** The middle of letter `n`'s body where it is now (the wand stream's target, spotlight centre),
 *  into `out`. */
export function letterTarget(_sign: SentenceSign, _n: number, _out: Vec2): Vec2 {
  return notPorted('SentenceSign.letterTarget')
}

/** The letter under (x, y) on screen, or −1 (spec 7.5 "Hit testing"). Generous below each line so a
 *  finger needn't hide the letter it touches. */
export function letterAt(_sign: SentenceSign, _x: number, _y: number): number {
  return notPorted('SentenceSign.letterAt')
}

// MARK: Showing

/** Throws the sentence up from (fromX, fromY) on screen (the elf's hand): every letter's flock leaves
 *  the hand in turn and arcs up to its place. */
export function toss(_sign: SentenceSign, _fromX: number, _fromY: number): void {
  return notPorted('SentenceSign.toss')
}

/** Swirls the sentence away (the letters leave their shapes and fade). */
export function hide(_sign: SentenceSign): void {
  return notPorted('SentenceSign.hide')
}

/** Underlines word `w` (−1: none) and shows the swipe hint on it when `hint` is true. Swift
 *  `setFocus(word:hint:)`. */
export function setFocusWord(_sign: SentenceSign, _w: number, _hint: boolean): void {
  return notPorted('SentenceSign.setFocus(word:hint:)')
}

/** Underlines only `count` letters from letter `first` (global index; one sound of a word). The
 *  underline glides there from where it was. Swift `setFocus(letters:count:)`. */
export function setFocusLetters(_sign: SentenceSign, _first: number, _count: number): void {
  return notPorted('SentenceSign.setFocus(letters:count:)')
}

// MARK: Missing letters

/** Letter `n` is missing (`on`) or shown. A missing letter isn't drawn (or only as a faint outline,
 *  `blankOutline`). */
export function setBlank(_sign: SentenceSign, _n: number, _on: boolean): void {
  return notPorted('SentenceSign.setBlank')
}

export function isBlank(_sign: SentenceSign, _n: number): boolean {
  return notPorted('SentenceSign.isBlank')
}

/** A missing letter arrives (its piece has flown into place): it shows, already formed, and pops
 *  with a little burst. */
export function reveal(_sign: SentenceSign, _n: number): void {
  return notPorted('SentenceSign.reveal')
}

// MARK: Events

/** A letter's sound was said and confirmed: it pops with a little burst. */
export function said(_sign: SentenceSign, _n: number): void {
  return notPorted('SentenceSign.said')
}

/** A swipe passed over letter `n`: it pops and glints. */
export function touch(_sign: SentenceSign, _n: number): void {
  return notPorted('SentenceSign.touch')
}

/** A swipe reached the end of word `w`: it shimmers and fizzes with a gold ring. */
export function excite(_sign: SentenceSign, _w: number): void {
  return notPorted('SentenceSign.excite')
}

/** Word `w` was read: it hops for joy letter by letter, then all together, with a burst. */
export function celebrate(_sign: SentenceSign, _w: number): void {
  return notPorted('SentenceSign.celebrate')
}

/** Every word was read (the party): the sentence hops word by word, then all together. */
export function celebrateAll(_sign: SentenceSign): void {
  return notPorted('SentenceSign.celebrateAll')
}

/** Rings, a glow and a sparkle burst at (x, y) on screen; `power` 0…1 sizes it. */
export function burst(_sign: SentenceSign, _x: number, _y: number, _power: number): void {
  return notPorted('SentenceSign.burst')
}

// MARK: Simulation

/** One step. `viewWidth` is the screen view's width (the layout refits when it changes). */
export function update(_sign: SentenceSign, _dt: number, _viewWidth: number): void {
  return notPorted('SentenceSign.update')
}

// MARK: Drawing

/** The shade over the top half of the screen, the underline, the swipe hint, the spotlight behind
 *  the lit letter, the excited word's glow and the missing letters' outlines. Draw first, in the
 *  screen view. The shade goes through the half-resolution glow layer when `glowLayer` is true and
 *  one is free. */
export function drawBackdrop(_sign: SentenceSign, _r: Quads.Quads, _alpha: number, _glowLayer = true): void {
  return notPorted('SentenceSign.drawBackdrop')
}

/** The letters and the sign's particles. Draw after the backdrop and the wand stream. */
export function draw(_sign: SentenceSign, _r: Quads.Quads, _alpha: number): void {
  return notPorted('SentenceSign.draw')
}

/** The dusky shade over the top half of the screen behind the words: from edge to edge and all the
 *  way up, solid down to `Tuning.shadeSolid`, then fading out gradually by `Tuning.shadeEnd`.
 *  `amount` 0…1 fades it in and out. Screen view. Level 3's flying sounds use it too. */
export function drawShade(_r: Quads.Quads, _amount: number, _glowLayer = true): void {
  return notPorted('SentenceSign.drawShade')
}

/** Letter `n`'s flock (tests, debugging). */
export function letter(_sign: SentenceSign, _n: number): OrbLetter.OrbLetter {
  return notPorted('SentenceSign.letter')
}
