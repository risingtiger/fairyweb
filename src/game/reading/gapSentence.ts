// Port of FairyWings/Game/Reading/GapSentence.swift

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

import { approach, lerp, sat, smooth, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Swarm from '../../engine/fx/swarm'
import * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as AABB from '../../engine/physics/aabb'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as StrokeFont from '../../engine/text/strokeFont'
import type * as MarkedSentence from './markedSentence'
import * as OrbLetter from './orbLetter'
import * as SentenceSign from './sentenceSign'
import * as WordPick from './wordPick'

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

/** What a caught piece is doing (Swift's private `Mode`). */
type Mode = 'away' | 'coming' | 'tray' | 'dragged' | 'back' | 'snapping'

/** One caught piece (Swift's private `Tile`, a value type: kept records, reset in place). */
type Tile = {
  used: boolean
  text: string
  /** Each letter's middle x (letter heights from the piece's middle), the letters' shared middle y
   *  (they sit on one baseline, as in the sentence) and the width. */
  readonly xs: number[]
  mid: number
  width: number
  /** Points along its letters' strokes, letter heights from its anchor (the crisp line). */
  readonly strokes: Vec2[]
  mode: Mode
  /** Its middle and letter height now, and where it was flying from. */
  readonly at: Vec2
  height: number
  readonly from: Vec2
  fromHeight: number
  flyTime: number
  /** Off the screen, where it waits for the sentence. */
  readonly off: Vec2
  /** Its place in the tray (screen x). */
  slotX: number
  /** Snapping into gap `gap`. */
  gap: number
  shake: number
  gone: boolean
}

/** One gap: the letters missing (global index of the first, how many) and what goes there. */
type Gap = {
  first: number
  count: number
  text: string
  filled: boolean
}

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

  // Private from here (Swift `private var`s).
  readonly tiles: readonly Tile[]
  readonly letters: readonly OrbLetter.OrbLetter[]
  gaps: Gap[]
  /** The piece being dragged (−1: none) and her finger. */
  dragging: number
  readonly finger: Vec2
  lastPress: number
  okSince: number
  lastNow: number
  sweepClock: number
  sweepAt: number
  readonly rng: Rng.Rng
  t: number
}

// Scratch records (frame path).
const p0: Vec2 = { x: 0, y: 0 }
const p1: Vec2 = { x: 0, y: 0 }
const slotAt: Vec2 = { x: 0, y: 0 }
const rectA: AABB.AABB = { minX: 0, minY: 0, maxX: 0, maxY: 0 }
const rectB: AABB.AABB = { minX: 0, minY: 0, maxX: 0, maxY: 0 }
const SNAP_RING = Color.rgba(255, 220, 110, 0.9)
const PLATE = Color.rgba(36, 14, 70, Tuning.plateAlpha)
const PLATE_GLOW = Color.rgba(255, 220, 250, 0.16)
const DRAGGED_GLOW = Color.rgba(255, 210, 90, 0.3)
const SLOT = Color.rgba(255, 236, 255, 0.22)
const SLOT_GLOW = Color.rgba(255, 210, 250, 0.25)

function makeTile(): Tile {
  return {
    used: false, text: '', xs: [], mid: 0, width: 0, strokes: [], mode: 'away', at: { x: 0, y: 0 }, height: 0,
    from: { x: 0, y: 0 }, fromHeight: 0, flyTime: 0, off: { x: 0, y: 0 }, slotX: 0, gap: -1, shake: 1e6, gone: false,
  }
}

/** `tiles[i] = Tile()`. Event time. */
function resetTile(tile: Tile): void {
  tile.used = false
  tile.text = ''
  tile.xs.length = 0
  tile.mid = 0
  tile.width = 0
  tile.strokes.length = 0
  tile.mode = 'away'
  setVec(tile.at, 0, 0)
  tile.height = 0
  setVec(tile.from, 0, 0)
  tile.fromHeight = 0
  tile.flyTime = 0
  setVec(tile.off, 0, 0)
  tile.slotX = 0
  tile.gap = -1
  tile.shake = 1e6
  tile.gone = false
}

function setVec(v: Vec2, x: number, y: number): void {
  v.x = x
  v.y = y
}

/** Makes the tray's letters and its sign (load time). */
export function create(): GapSentence {
  const sign = SentenceSign.create()
  const letters: OrbLetter.OrbLetter[] = []
  for (let k = 0; k < Tuning.maxPieces * Tuning.maxLetters; k++) letters.push(OrbLetter.create())
  SentenceSign.setTopInset(sign, Tuning.signTop)
  SentenceSign.setMaxLetterHeight(sign, Tuning.signHeight)
  sign.drawsShade = false
  const tiles: Tile[] = []
  for (let i = 0; i < Tuning.maxPieces; i++) tiles.push(makeTile())
  return {
    sign, phase: 'idle', phaseTime: 0, current: -1, filled: 0, wrongPicks: 0, wholeWord: false,
    onGrab: null, onPick: null, onFill: null,
    tiles, letters, gaps: [], dragging: -1, finger: { x: 0, y: 0 }, lastPress: -Infinity, okSince: 0, lastNow: 0,
    sweepClock: 0, sweepAt: -1, rng: Rng.create(909), t: 0,
  }
}

// MARK: Read-only views

/** The whole thing is over (idle, or cheered and done). */
export function isDone(g: GapSentence): boolean {
  return g.phase === 'done'
}

/** The sentence is up and she's filling it in, reading it or it's cheering. */
export function sentenceUp(g: GapSentence): boolean {
  return g.phase === 'rising' || g.phase === 'filling' || g.phase === 'reading' || g.phase === 'cheering'
}

/** Whole, waiting for the grown-up's ✓ that she read it all. */
export function awaitingRead(g: GapSentence): boolean {
  return g.phase === 'reading'
}

/** How many pieces she has caught (in the tray, off the screen or on their way into gaps). */
export function tileCount(g: GapSentence): number {
  let n = 0
  for (const tile of g.tiles) if (tile.used && !tile.gone) n += 1
  return n
}

/** Gaps in the sentence. */
export function gapCount(g: GapSentence): number {
  return g.gaps.length
}

/** Gaps still to fill. */
export function gapsLeft(g: GapSentence): number {
  let n = 0
  for (const gap of g.gaps) if (!gap.filled) n += 1
  return n
}

/** The middle of the piece being dragged on the screen (her wand points there) into `out`; false
 *  when none is. */
export function pickedPoint(g: GapSentence, out: Vec2): boolean {
  if (g.dragging < 0) return false
  body(g.tiles[g.dragging], out)
  return true
}

/** A piece is being dragged. */
export function isDragging(g: GapSentence): boolean {
  return g.dragging >= 0
}

/** What goes in the current gap (null when there's none). */
export function wanted(g: GapSentence): string | null {
  return g.current >= 0 ? g.gaps[g.current].text : null
}

// MARK: Driving

/** A new challenge for the sentence `words`: its `pieces` (as `MarkedSentence.piecesGrouped(m, grouped)`
 *  gave them) will be the gaps, faintly outlined when `outline` is true. The sentence waits hidden
 *  until `showSentence`. Event time. */
export function start(
  g: GapSentence, words: readonly string[], pieces: readonly MarkedSentence.GapPiece[], outline: boolean, now: number,
): void {
  const sign = g.sign
  SentenceSign.setSentence(sign, words)
  sign.blankOutline = outline
  g.gaps = pieces.map((p) => ({
    first: SentenceSign.firstLetter(sign, p.word) + p.first, count: Math.max(1, characterCount(p.text)), text: p.text,
    filled: false,
  }))
  for (const gap of g.gaps) for (let k = 0; k < gap.count; k++) SentenceSign.setBlank(sign, gap.first + k, true)
  resetChallenge(g, now)
  g.wholeWord = false
}

/** Swift `String.count` (characters) for the sentences' plain text. */
function characterCount(s: string): number {
  return Array.from(s).length
}

/** A pick-the-word challenge for the sentence `words`: word `missing` is missing (no outline), and
 *  `choices` (the right word among them) wait off the bottom of the screen until `showSentence`,
 *  when they float up to the middle. Event time. */
export function startPick(
  g: GapSentence, words: readonly string[], missing: number, choices: readonly string[], now: number,
): void {
  const sign = g.sign
  SentenceSign.setSentence(sign, words)
  sign.blankOutline = false
  const word = Math.min(Math.max(missing, 0), Math.max(sign.wordCount - 1, 0))
  const first = SentenceSign.firstLetter(sign, word)
  const count = Math.max(1, SentenceSign.letterCountOfWord(sign, word))
  const text = WordPick.letters(word >= 0 && word < words.length ? words[word] : '')
  g.gaps = [{ first, count, text, filled: false }]
  for (let k = 0; k < count; k++) SentenceSign.setBlank(sign, first + k, true)
  resetChallenge(g, now)
  g.wholeWord = true
  const n = Math.min(choices.length, Tuning.maxPieces)
  for (let k = 0; k < n; k++) {
    const x = (k - (choices.length - 1) / 2) * 500
    add(g, choices[k], x, 700, Tuning.trayHeight)
  }
}

/** Swift's private `reset(now:)`. */
function resetChallenge(g: GapSentence, now: number): void {
  for (const tile of g.tiles) resetTile(tile)
  for (const L of g.letters) OrbLetter.clear(L)
  g.dragging = -1
  g.current = -1
  g.filled = 0
  g.wrongPicks = 0
  g.okSince = now
  enter(g, 'collecting')
}

/** She caught a piece (its letters `text`, at (x, y) on the screen, `height` tall there): it
 *  whooshes off the screen, out of the way, until the sentence comes up. Event time. */
export function add(g: GapSentence, text: string, x: number, y: number, height: number): void {
  if (g.phase !== 'collecting' && g.phase !== 'rising' && g.phase !== 'filling') return
  const i = firstFreeTile(g)
  if (i < 0) return
  const font = StrokeFont.shared
  const placed = StrokeFont.layout(font, text)
  const chars = Array.from(text)
  const tile = g.tiles[i]
  resetTile(tile)
  tile.used = true
  tile.text = text
  let midSum = 0
  for (const p of placed) {
    tile.xs.push(p.x)
    midSum += p.glyph.middle
  }
  tile.mid = placed.length === 0 ? 0 : midSum / placed.length
  tile.width = StrokeFont.width(font, text)
  for (let k = 0; k < chars.length && k < placed.length; k++) {
    const offX = placed[k].x
    for (const q of StrokeFont.points(font, chars[k], Tuning.strokeSpacing)) {
      tile.strokes.push({ x: q.position.x + offX, y: q.position.y - tile.mid })
    }
  }
  setVec(tile.at, x, y)
  tile.height = height
  setVec(tile.from, x, y)
  tile.fromHeight = height
  const dx = x - Tuning.awayFrom.x
  const dy = y - Tuning.awayFrom.y
  const len = Math.max(1, Math.sqrt(dx * dx + dy * dy))
  setVec(tile.off, Tuning.awayFrom.x + dx * (Tuning.awayTo / len), Tuning.awayFrom.y + dy * (Tuning.awayTo / len))
  // Caught after the sentence is up (a skip), it comes straight to the tray.
  tile.mode = g.phase === 'collecting' ? 'away' : 'coming'
  formTileLetters(g, i, chars, placed.length, height)
  layOutTray(g)
}

function firstFreeTile(g: GapSentence): number {
  for (let i = 0; i < g.tiles.length; i++) if (!g.tiles[i].used) return i
  return -1
}

/** Tile `i`'s letters take up its characters, formed at once where it is. */
function formTileLetters(g: GapSentence, i: number, chars: readonly string[], placedCount: number, height: number): void {
  const tile = g.tiles[i]
  for (let k = 0; k < Tuning.maxLetters; k++) {
    const L = g.letters[i * Tuning.maxLetters + k]
    if (k >= placedCount || k >= chars.length) {
      OrbLetter.clear(L)
      continue
    }
    OrbLetter.set(L, chars[k], g.rng)
    L.opacity = 1
    L.swarm.form = 1
    L.swarm.stiffness = 30
    L.swarm.damping = 0.8
    L.swarm.jitter = 1
    L.swarm.scale = height
    letterAnchor(tile, k, L.swarm.anchor)
    Swarm.snap(L.swarm)
  }
}

/** Every piece is caught: the sentence rises into the sky from (fromX, fromY) on the screen, its
 *  gaps where the pieces go, and the pieces come back from off the screen to the tray. */
export function showSentence(g: GapSentence, fromX: number, fromY: number): void {
  if (g.phase !== 'collecting') return
  SentenceSign.toss(g.sign, fromX, fromY)
  for (let i = 0; i < g.tiles.length; i++) {
    const tile = g.tiles[i]
    if (tile.used && !tile.gone) comeBack(tile)
  }
  layOutTray(g)
  enter(g, 'rising')
}

/** The grown-up's ✓ once the sentence is whole: she read it all, and it cheers. */
export function grownUpOk(g: GapSentence): void {
  if (g.phase !== 'reading') return
  cheer(g)
}

/** Fills every gap at once (the grown-ups panel's skip), and cheers. */
export function skip(g: GapSentence): void {
  if (g.phase !== 'rising' && g.phase !== 'filling' && g.phase !== 'reading') return
  for (const gap of g.gaps) {
    if (gap.filled) continue
    gap.filled = true
    for (let k = 0; k < gap.count; k++) SentenceSign.reveal(g.sign, gap.first + k)
  }
  for (const tile of g.tiles) if (tile.used) tile.gone = true
  g.dragging = -1
  g.current = -1
  SentenceSign.setFocusWord(g.sign, -1, false)
  cheer(g)
}

/** The sentence swirls away (she has flown on to the thing). */
export function finish(g: GapSentence): void {
  SentenceSign.hide(g.sign)
  for (const tile of g.tiles) tile.gone = true
  g.dragging = -1
  enter(g, 'idle')
}

// MARK: Step

export function update(
  g: GapSentence, dt: number, now: number, aim: Readonly<Pointer.PointerAim> | null,
  input: InputState.InputState | null, viewWidth: number,
): void {
  g.t += dt
  g.phaseTime += dt
  g.lastNow = now
  switch (g.phase) {
    case 'rising':
      if (SentenceSign.settled(g.sign)) {
        enter(g, 'filling')
        nextGap(g)
      }
      break
    case 'filling':
      drag(g, aim)
      break
    case 'reading':
      sweep(g, dt)
      if (input !== null && InputState.typed(input, 'ok', g.okSince)) {
        InputState.forgetTyped(input)
        g.okSince = now
        grownUpOk(g)
      }
      break
    case 'cheering':
      // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
      // the cheer ends on its 313th step here, its 312th on iOS.
      if (g.phaseTime >= Tuning.cheerFor) enter(g, 'done')
      break
    case 'idle':
    case 'collecting':
    case 'done':
      break
  }
  stepTiles(g, dt)
  SentenceSign.update(g.sign, dt, viewWidth)
}

function enter(g: GapSentence, p: Phase): void {
  g.phase = p
  g.phaseTime = 0
}

/** The underline moves on to the next gap, or the sentence is whole: she reads it all (the
 *  pick-the-word way: nothing is underlined, and whole it cheers at once, the other words fading
 *  away). */
function nextGap(g: GapSentence): void {
  const next = firstOpenGap(g)
  if (next >= 0) {
    g.current = next
    if (g.wholeWord) {
      SentenceSign.setFocusWord(g.sign, -1, false)
    } else {
      SentenceSign.setFocusLetters(g.sign, g.gaps[next].first, g.gaps[next].count)
    }
    return
  }
  g.current = -1
  SentenceSign.setFocusWord(g.sign, -1, false)
  if (g.phase === 'filling' && g.wholeWord) {
    g.dragging = -1
    for (const tile of g.tiles) if (tile.used) tile.gone = true
    cheer(g)
  } else if (g.phase === 'filling') {
    g.okSince = g.lastNow
    g.sweepClock = 0
    g.sweepAt = -1
    enter(g, 'reading')
  }
}

function firstOpenGap(g: GapSentence): number {
  for (let k = 0; k < g.gaps.length; k++) if (!g.gaps[k].filled) return k
  return -1
}

function cheer(g: GapSentence): void {
  SentenceSign.celebrateAll(g.sign)
  enter(g, 'cheering')
}

/** Whole: now and then a glint runs along the sentence, letter by letter (read it all!). */
function sweep(g: GapSentence, dt: number): void {
  g.sweepClock += dt
  // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
  // the glint starts again on step 421 here, 420 on iOS.
  if (g.sweepClock >= Tuning.sweepEvery) {
    g.sweepClock = 0
    g.sweepAt = -1
  }
  const n = Math.trunc(g.sweepClock * Tuning.sweepRate)
  if (n === g.sweepAt) return
  g.sweepAt = n
  if (n < g.sign.letterCount) SentenceSign.touch(g.sign, n)
}

// MARK: Dragging

/** Her finger: a new press on a piece in the tray picks it up; it follows the finger; lifting the
 *  finger drops it. */
function drag(g: GapSentence, aim: Readonly<Pointer.PointerAim> | null): void {
  if (aim === null || !aim.pressed) {
    if (g.dragging >= 0) drop(g)
    return
  }
  if (aim.pressedAt !== g.lastPress) {
    g.lastPress = aim.pressedAt
    if (g.dragging >= 0) drop(g)
    grab(g, aim.pressX, aim.pressY)
  }
  if (g.dragging >= 0) setVec(g.finger, aim.x, aim.y)
}

/** Picks up the piece under (px, py) (in the tray, or flying back to it), if any. */
function grab(g: GapSentence, px: number, py: number): void {
  let best = -1
  let bestD = Number.MAX_VALUE
  for (let i = 0; i < g.tiles.length; i++) {
    const tile = g.tiles[i]
    if (!tile.used || tile.gone || (tile.mode !== 'tray' && tile.mode !== 'back')) continue
    body(tile, p0)
    const hw = Math.max(Tuning.grabAtLeast, (0.5 * tile.width + Tuning.grabReach) * tile.height)
    const hh = Math.max(Tuning.grabAtLeast, (0.5 + Tuning.grabReach) * tile.height)
    const dx = Math.abs(px - p0.x)
    const dy = Math.abs(py - p0.y)
    if (!(dx <= hw && dy <= hh)) continue
    if (dx + dy < bestD) {
      best = i
      bestD = dx + dy
    }
  }
  if (best < 0) return
  const tile = g.tiles[best]
  g.dragging = best
  setVec(g.finger, px, py)
  tile.mode = 'dragged'
  tile.shake = 1e6
  body(tile, p0)
  ParticlePool.spray(g.sign.particles, p0.x, p0.y, SentenceSign.ReadingFX.wandSplash, 1.1)
  g.onGrab?.()
}

/** Lets go of the piece being dragged: on the underlined gap the right one snaps in and a wrong one
 *  shakes and flies back; anywhere else it just flies back. */
function drop(g: GapSentence): void {
  const i = g.dragging
  g.dragging = -1
  if (i < 0) return
  const tile = g.tiles[i]
  if (g.current >= 0 && !g.gaps[g.current].filled && droppedOnGap(g, tile)) {
    if (tile.text === g.gaps[g.current].text) {
      snap(g, i, g.current)
      return
    }
    tile.shake = 0
    g.wrongPicks += 1
    g.onPick?.(false)
  }
  flyBack(tile)
}

/** The dragged piece (or her finger) is on the underlined gap. */
function droppedOnGap(g: GapSentence, tile: Tile): boolean {
  body(tile, p1)
  return onGap(g, p1.x, p1.y) || onGap(g, g.finger.x, g.finger.y)
}

/** Piece `i` is the right one for gap `gap`: it snaps in (the gap counts as filled now; the word
 *  hops once it lands). */
function snap(g: GapSentence, i: number, gap: number): void {
  const tile = g.tiles[i]
  tile.mode = 'snapping'
  tile.gap = gap
  setVec(tile.from, tile.at.x, tile.at.y)
  tile.fromHeight = tile.height
  tile.flyTime = 0
  g.gaps[gap].filled = true
  g.filled += 1
  g.onPick?.(true)
}

// MARK: From afar (the companion app)

/** The grown-up confirmed from afar the gap she's on: the right piece snaps into the underlined gap,
 *  as if she had dragged it there. Returns false when there's no gap to fill. */
export function fillCurrent(g: GapSentence): boolean {
  if (g.phase !== 'filling' || g.current < 0) return false
  return fillGap(g, g.current)
}

/** The grown-up confirmed from afar the word she's on: every gap still open in the underlined gap's
 *  word gets its piece. Returns false when there's no gap to fill. */
export function fillWord(g: GapSentence): boolean {
  if (g.phase !== 'filling' || g.current < 0) return false
  const w = SentenceSign.word(g.sign, g.gaps[g.current].first)
  let filledAny = false
  for (let k = 0; k < g.gaps.length; k++) {
    const gap = g.gaps[k]
    if (gap.filled || SentenceSign.word(g.sign, gap.first) !== w) continue
    if (fillGap(g, k)) filledAny = true
  }
  return filledAny
}

/** Gap `k` gets its piece: the one she's dragging if it's the right one, else the right one from the
 *  tray (one she's dragging that isn't flies back). Swift's private `fill(gap:)`. */
function fillGap(g: GapSentence, k: number): boolean {
  const gap = g.gaps[k]
  if (gap.filled) return false
  const want = gap.text
  const i = g.dragging >= 0 && g.tiles[g.dragging].text === want ? g.dragging : spareTileFor(g, want)
  if (i < 0) return false
  if (g.dragging >= 0) {
    const d = g.dragging
    g.dragging = -1
    if (d !== i) flyBack(g.tiles[d])
  }
  snap(g, i, k)
  return true
}

/** A caught piece spelt `want`, not on its way into a gap and not being dragged, or −1. */
function spareTileFor(g: GapSentence, want: string): number {
  for (let i = 0; i < g.tiles.length; i++) {
    const tile = g.tiles[i]
    if (tile.used && !tile.gone && tile.mode !== 'snapping' && i !== g.dragging && tile.text === want) return i
  }
  return -1
}

/** True when (px, py) is on (or near enough) the underlined gap. */
function onGap(g: GapSentence, px: number, py: number): boolean {
  if (g.current < 0) return false
  const gap = g.gaps[g.current]
  const a = SentenceSign.letterRect(g.sign, gap.first, rectA)
  const b = SentenceSign.letterRect(g.sign, gap.first + gap.count - 1, rectB)
  const m = Tuning.dropReach * g.sign.letterHeight
  return px >= a.minX - m && px <= b.maxX + m && py >= Math.min(a.minY, b.minY) - m && py <= Math.max(a.maxY, b.maxY) + m
}

function flyBack(tile: Tile): void {
  tile.mode = 'back'
  setVec(tile.from, tile.at.x, tile.at.y)
  tile.fromHeight = tile.height
  // A shaking one waits until it has shaken.
  tile.flyTime = tile.shake < Tuning.shakeFor ? -Tuning.shakeFor : 0
}

function comeBack(tile: Tile): void {
  tile.mode = 'coming'
  setVec(tile.from, tile.off.x, tile.off.y)
  tile.fromHeight = Tuning.trayHeight
  tile.flyTime = 0
}

// MARK: Moving the pieces

/** Where `tile` shows now: its place, shaking after a wrong drop. Into `out`. */
function shown(tile: Tile, out: Vec2): Vec2 {
  // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
  // a shake ends on its 54th step here, its 55th on iOS.
  if (!(tile.shake < Tuning.shakeFor)) {
    setVec(out, tile.at.x, tile.at.y)
    return out
  }
  const k = 1 - tile.shake / Tuning.shakeFor
  setVec(out, tile.at.x + Tuning.shakeBy * k * Math.sin(46 * tile.shake), tile.at.y)
  return out
}

/** Where letter `k` of `tile` is anchored (the piece's middle where it shows), into `out`. */
function letterAnchor(tile: Tile, k: number, out: Vec2): Vec2 {
  shown(tile, out)
  setVec(out, out.x + tile.xs[k] * tile.height, out.y - tile.mid * tile.height)
  return out
}

/** Places the tray's pieces in a row, centred, in the order they came (a piece being dragged or
 *  snapping into its gap leaves its place; the rest close up). */
function layOutTray(g: GapSentence): void {
  let total = 0
  let n = 0
  for (const tile of g.tiles) {
    if (!inTray(tile)) continue
    total += tile.width
    n += 1
  }
  if (n === 0) return
  const H = Tuning.trayHeight
  const gap = g.wholeWord ? Tuning.wordGap : Tuning.trayGap
  total = (total + gap * (n - 1)) * H
  let x = -total / 2
  for (const tile of g.tiles) {
    if (!inTray(tile)) continue
    const w = tile.width * H
    tile.slotX = x + w / 2
    x += w + gap * H
  }
}

function inTray(tile: Tile): boolean {
  return tile.used && !tile.gone && tile.mode !== 'snapping'
}

/** The tray place of tile `i`, bobbing a little (the pick-the-word way's words sit up and down in
 *  turn and drift about). Into `out`. */
function trayPoint(g: GapSentence, tile: Tile, i: number, out: Vec2): Vec2 {
  if (!g.wholeWord) {
    setVec(out, tile.slotX, Tuning.trayY + 5 * Math.sin(2.2 * g.t + i))
    return out
  }
  const d = Tuning.wordDrift
  setVec(out, tile.slotX + d.x * Math.sin(0.7 * g.t + 2.1 * i),
    Tuning.trayY + (i % 2 === 0 ? -1 : 1) * Tuning.wordStagger + d.y * Math.sin(1.3 * g.t + 1.7 * i))
  return out
}

function stepTiles(g: GapSentence, dt: number): void {
  layOutTray(g)
  for (let i = 0; i < g.tiles.length; i++) {
    const tile = g.tiles[i]
    if (!tile.used) continue
    tile.flyTime += dt
    tile.shake += dt
    const big = moveTile(g, tile, i, dt)
    stepTileLetters(g, tile, i, big, dt)
    if (tile.gone && g.letters[i * Tuning.maxLetters].opacity <= 0) tile.used = false
    if (tile.gone && tile.mode === 'snapping' && tile.gap === g.current) nextGap(g)
  }
}

/** One step of tile `i`'s flight. Returns how far it has grown into the sentence's letters (0…1). */
function moveTile(g: GapSentence, tile: Tile, i: number, dt: number): number {
  switch (tile.mode) {
    case 'away': {
      // Whooshing off the screen, faster and faster.
      const u = sat(tile.flyTime / Tuning.awayFor)
      setVec(tile.at, lerp(tile.from.x, tile.off.x, u * u), lerp(tile.from.y, tile.off.y, u * u))
      tile.height = lerp(tile.fromHeight, Tuning.trayHeight, smooth(u))
      return 0
    }
    case 'coming': {
      const u = smooth(sat(tile.flyTime / Tuning.toTrayFor))
      trayPoint(g, tile, i, p0)
      setVec(tile.at, lerp(tile.from.x, p0.x, u), lerp(tile.from.y, p0.y, u))
      tile.height = lerp(tile.fromHeight, Tuning.trayHeight, u)
      if (u >= 1) tile.mode = 'tray'
      return 0
    }
    case 'tray':
      trayPoint(g, tile, i, p0)
      setVec(tile.at, approach(tile.at.x, p0.x, 900 * dt), p0.y)
      tile.height = Tuning.trayHeight
      return 0
    case 'dragged': {
      // Its letters ride just above her finger, growing to the sentence's size.
      const wantX = g.finger.x
      const wantY = g.finger.y - Tuning.dragLift - (0.05 - tile.mid) * tile.height
      const k = 1 - Math.exp(-Tuning.dragFollow * dt)
      setVec(tile.at, lerp(tile.at.x, wantX, k), lerp(tile.at.y, wantY, k))
      const grown = Math.max(Tuning.trayHeight * Tuning.dragGrow, g.sign.letterHeight)
      tile.height = approach(tile.height, grown, 400 * dt)
      return 0
    }
    case 'back': {
      const u = smooth(sat(tile.flyTime / Tuning.backFor))
      trayPoint(g, tile, i, p0)
      setVec(tile.at, lerp(tile.from.x, p0.x, u), lerp(tile.from.y, p0.y, u))
      tile.height = lerp(tile.fromHeight, Tuning.trayHeight, u)
      // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
      // back in the tray on step 48 here, 49 on iOS (after a shake: 102 here, 103 on iOS). Coming
      // (u ≥ 1: step 109) and snapping (step 34) land on the same step either way.
      if (tile.flyTime >= Tuning.backFor) tile.mode = 'tray'
      return 0
    }
    case 'snapping':
      return moveSnapping(g, tile)
  }
}

/** Into its gap: each letter to its place in the word, growing to its size; landed, the word hops
 *  for joy. Returns how far it has grown (0…1). */
function moveSnapping(g: GapSentence, tile: Tile): number {
  const u = smooth(sat(tile.flyTime / Tuning.snapFor))
  const gap = g.gaps[tile.gap]
  const sign = g.sign
  const H = sign.letterHeight
  const first = SentenceSign.slot(sign, gap.first, slotAt)
  const toX = first.x - (tile.xs.length > 0 ? tile.xs[0] : 0) * H
  const toY = first.y + tile.mid * H
  setVec(tile.at, lerp(tile.from.x, toX, u), lerp(tile.from.y, toY, u))
  tile.height = lerp(tile.fromHeight, H, u)
  if (u >= 1 && !tile.gone) land(g, tile, gap, toX, first.x, first.y, H)
  return u
}

/** A piece landed in its gap: the letters show, and the little ceremony (the word hops for joy,
 *  with a burst). Event time. */
function land(g: GapSentence, tile: Tile, gap: Gap, toX: number, firstX: number, firstY: number, H: number): void {
  const sign = g.sign
  tile.gone = true
  for (let k = 0; k < gap.count; k++) SentenceSign.reveal(sign, gap.first + k)
  // The little ceremony: the word hops for joy, with a burst.
  const w = SentenceSign.word(sign, gap.first)
  SentenceSign.celebrate(sign, w)
  ParticlePool.ring(sign.particles, toX + 0.5 * tile.width * H, firstY, 20, 2.6 * H, 0.5, SNAP_RING, 0.09)
  // NOTE: in Swift the tile is a copy written back after the switch, so during `onFill` the stored
  // tile still has last step's `at`/`height` and `gone` false; here it already has this step's and
  // `gone` true. Nothing can tell: the tiles are private and every `onFill` handler (the turn's
  // `filledWord`, the stories) reads only the sign, `filled` and its own state.
  g.onFill?.(w, { x: firstX, y: firstY })
}

/** Tile `i`'s letters follow it: small and crisp in the tray, growing like the sentence's letters
 *  into their gap (`big`). */
function stepTileLetters(g: GapSentence, tile: Tile, i: number, big: number, dt: number): void {
  // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
  // a piece whooshing off is gone on step 84 here, 85 on iOS.
  const off = tile.mode === 'away' && tile.flyTime >= Tuning.awayFor
  const n = Math.min(tile.xs.length, Tuning.maxLetters)
  for (let k = 0; k < n; k++) {
    const L = g.letters[i * Tuning.maxLetters + k]
    OrbLetter.beginStep(L)
    letterAnchor(tile, k, L.swarm.anchor)
    L.swarm.scale = tile.height
    L.opacity = tile.gone ? Math.max(0, L.opacity - 4 * dt) : off ? 0 : 1
    L.highlight = approach(L.highlight, tile.mode === 'dragged' ? Tuning.draggedGold : 0, 5 * dt)
    // Small, they're crisp: little orbs, faint halos; growing into the sentence they become like its
    // letters.
    L.orbScale = lerp(Tuning.smallOrbs, 1, big)
    L.glow = lerp(Tuning.smallGlow, 1, big)
    OrbLetter.update(L, dt, g.t)
  }
}

/** The middle of a piece's letters on the screen, into `out`. */
function body(tile: Tile, out: Vec2): Vec2 {
  shown(tile, out)
  out.y += (0.05 - tile.mid) * tile.height
  return out
}

// MARK: Drawing

/** The sentence (its underline, outlines and letters), then the caught pieces: each a crisp white
 *  line under small orbs, the one being dragged on a soft gold glow (screen view). */
export function draw(g: GapSentence, r: Quads.Quads, alpha: number): void {
  SentenceSign.drawBackdrop(g.sign, r, alpha)
  if (g.wholeWord) drawSlot(g, r)
  SentenceSign.draw(g.sign, r, alpha)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < g.tiles.length; i++) {
      const tile = g.tiles[i]
      if (tile.used && (tile.mode === 'dragged') === (pass === 1)) drawTile(g, r, tile, i, alpha)
    }
  }
}

/** One caught piece: a word's dark plate, the dragged piece's gold glow, the crisp line, its orbs. */
function drawTile(g: GapSentence, r: Quads.Quads, tile: Tile, i: number, alpha: number): void {
  const L0 = g.letters[i * Tuning.maxLetters]
  const shownAmount = L0.opacity
  if (!(shownAmount > 0.01)) return
  const h = OrbLetter.scale(L0, alpha)
  const anchor = OrbLetter.anchor(L0, alpha, p0)
  const ax = anchor.x - (tile.xs.length > 0 ? tile.xs[0] : 0) * h
  const ay = anchor.y + tile.mid * h
  // The crisp line (and a word's plate) fades as the piece grows into its gap.
  const small = 1 - unitFrom(L0.orbScale, Tuning.smallOrbs)
  if (g.wholeWord && small * shownAmount > 0.01) {
    // A dark plate, so the word reads over the brightest scenery.
    const p = Tuning.platePad
    Quads.shape(r, Shape.box, ax, ay, (tile.width + 2 * p.x) * h, (1 + 2 * p.y) * h, PLATE, small * shownAmount,
      Blend.alpha, 0.45)
    Quads.shape(r, Shape.glow, ax, ay, (tile.width + 2.6 * p.x) * h, (1.4 + 2 * p.y) * h, PLATE_GLOW,
      small * shownAmount, Blend.additive, 0.5)
  }
  if (tile.mode === 'dragged') {
    const w = (tile.width + 1.2) * h
    Quads.shape(r, Shape.glow, ax, ay, w * 1.3, 2.2 * h, DRAGGED_GLOW, 1, Blend.additive, 0.4)
  }
  const line = small * Tuning.strokeAlpha * shownAmount
  if (line > 0.01) {
    const d = (g.wholeWord ? Tuning.wordStroke : Tuning.strokeWidth) * h
    for (const q of tile.strokes) {
      Quads.shape(r, Shape.disc, ax + q.x * h, ay + q.y * h, d, d, Color.WHITE, line, Blend.alpha, 0.6)
    }
  }
  const n = Math.min(tile.xs.length, Tuning.maxLetters)
  for (let k = 0; k < n; k++) OrbLetter.draw(g.letters[i * Tuning.maxLetters + k], r, alpha, g.t)
}

/** 0 at `low`, 1 at 1 (clamped): Swift's private `Float.unitFrom(_:)`. */
function unitFrom(v: number, low: number): number {
  return sat((v - low) / (1 - low))
}

/** The pick-the-word way: a soft empty slot, breathing, where the missing word goes (not an
 *  underline, and no outline of its letters to give it away). */
function drawSlot(g: GapSentence, r: Quads.Quads): void {
  if (g.gaps.length === 0) return
  const gap = g.gaps[0]
  const sign = g.sign
  if (gap.filled || !(sign.presence > 0.001)) return
  const a = SentenceSign.letterRect(sign, gap.first, rectA)
  const b = SentenceSign.letterRect(sign, gap.first + gap.count - 1, rectB)
  const H = sign.letterHeight
  const breathe = 1 - Tuning.slotPulse * (0.5 + 0.5 * Math.sin(2.4 * g.t))
  const k = Tuning.slotAlpha * sign.presence * breathe
  const cx = (a.minX + b.maxX) / 2
  const cy = (Math.min(a.minY, b.minY) + Math.max(a.maxY, b.maxY)) / 2
  const w = b.maxX - a.minX + 0.5 * H
  const h = 1.25 * H
  Quads.shape(r, Shape.box, cx, cy, w, h, SLOT, k, Blend.alpha, 0.45)
  Quads.shape(r, Shape.glow, cx, cy, 1.2 * w, 1.5 * h, SLOT_GLOW, k, Blend.additive, 0.5)
}

// MARK: For the autopilot and tests

/** The middle of a piece in the tray that goes in the current gap (screen units) into `out`; false
 *  if there is none. */
export function rightTile(g: GapSentence, out: Vec2): boolean {
  return trayTile(g, true, out)
}

/** The middle of a piece in the tray that doesn't go in the current gap into `out`; false if there
 *  is none. */
export function wrongTile(g: GapSentence, out: Vec2): boolean {
  return trayTile(g, false, out)
}

/** The first piece in the tray that does (`right`) or doesn't go in the current gap, its middle into
 *  `out`. */
function trayTile(g: GapSentence, right: boolean, out: Vec2): boolean {
  const want = wanted(g)
  if (want === null) return false
  for (const tile of g.tiles) {
    if (!tile.used || tile.gone || tile.mode !== 'tray' || (tile.text === want) !== right) continue
    body(tile, out)
    return true
  }
  return false
}

/** Where her finger should let go for the piece it drags to land on the underlined gap (screen
 *  units) into `out`; false if there's no gap. */
export function dropPoint(g: GapSentence, out: Vec2): boolean {
  if (g.current < 0) return false
  const gap = g.gaps[g.current]
  const a = SentenceSign.letterRect(g.sign, gap.first, rectA)
  const b = SentenceSign.letterRect(g.sign, gap.first + gap.count - 1, rectB)
  setVec(out, (a.minX + b.maxX) / 2, (a.minY + a.maxY) / 2 + Tuning.dragLift)
  return true
}

/** Every caught piece is in the tray (none still flying off, back or into a gap). */
export function trayReady(g: GapSentence): boolean {
  for (const tile of g.tiles) if (tile.used && !tile.gone && tile.mode !== 'tray') return false
  return true
}
