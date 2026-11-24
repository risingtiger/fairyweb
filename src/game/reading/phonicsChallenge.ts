// Port of FairyWings/Game/Reading/PhonicsChallenge.swift

// A sound challenge (docs/level3/DESIGN.md §7; the first half of a fill-the-gaps reading challenge
// in any level, `ReadingMode` 'fillGaps'): letters and letter pairs ("s", "a", "sh", "ee" …) made of
// glowing orb flocks fly out of the far distance, tiny at first, rushing closer and bigger toward
// the top middle, the left or the right, then past her. She taps one (her wand's stream of light
// reaches just short of it, never across the letters), says its sound, and the grown-up taps ✓:
// it's hers (the story takes it). One that rushes past unconfirmed is missed.
//
// Two kinds: a round of twenty from the game's mix (`startRound`), or the pieces missing from a
// sentence (`startPieces`): each piece comes until she has caught it, a missed one coming round
// again later.
//
// Every sound flies its own lane, from its own point on the horizon, and one that would overlap a
// nearer one slides aside, so the letters never cover each other.
//
// Everything here is in **screen space**. `startRound`, then each step `update(…)`; draw with
// `draw` in the screen view.

import { closed } from '../../engine/core/closedRange'
import { approach, lerp, sat, smoothstep, TAU, type Vec2 } from '../../engine/core/math'
import * as Rng from '../../engine/core/rng'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Swarm from '../../engine/fx/swarm'
import * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import * as Color from '../../engine/render/color'
import * as Quads from '../../engine/render/quads'
import { Blend, Shape } from '../../engine/render/shape'
import * as StrokeFont from '../../engine/text/strokeFont'
import * as SkyDepth from '../clouds/skyDepth'
import * as WandStream from '../fx/wandStream'
import * as OrbGlyphs from './orbGlyphs'
import * as OrbLetter from './orbLetter'
import * as SentenceSign from './sentenceSign'

/** What a sound challenge tells the story (the Swift protocol; Vec2 arguments spelt out). */
export type PhonicsEvents = {
  /** She tapped a sound at screen point (x, y): she should say it now. */
  phonicsPicked: (x: number, y: number) => void
  /** The grown-up confirmed the sound she said: it's hers. `sound` is its letters, (x, y) its
   *  middle on the screen and `height` its letter height there (screen units). */
  phonicsCollected: (sound: string, x: number, y: number, height: number) => void
  /** A sound flew past without being confirmed. */
  phonicsMissed: () => void
}

/** Tunables. */
export const Tuning = {
  /** Sounds per challenge, and a new one this often, seconds. */
  perRound: 20,
  every: 2.4,
  /** They come from this far ahead (rows, `SkyDepth`) and are gone this near, closing at this many
   *  rows a second; a picked one slows to this fraction. */
  fromDelta: 9,
  goneDelta: 0.2,
  speed: 1.8,
  pickedSlow: 0.45,
  /** Letter height one row ahead (screen units; lower-case letters fill about the lower half). */
  letterHeight: 330,
  /** Where each lane's sounds are one row ahead (screen units): top middle, left, right; and where
   *  on the horizon each lane starts (x), apart so far-off sounds don't bunch up. The side lanes head
   *  out past the screen's edges as they rush past. */
  lanes: [{ x: 0, y: -330 }, { x: -540, y: -215 }, { x: 540, y: -215 }] as readonly Readonly<Vec2>[],
  laneStarts: [0, -300, 300] as readonly number[],
  /** A sound that would overlap a nearer one slides aside to clear it by this much (letter heights
   *  of the farther one), at up to this speed, screen units/s. */
  clearance: 0.3,
  slide: 1600,
  /** The wand's stream stops at the edge of this much of it (half widths beyond the sound's half
   *  width, half height; letter heights). */
  streamStopWide: 0.6,
  streamStopTall: 0.8,
  /** They fade in over these rows, and out (rushing past) over these. */
  fadeIn: closed(7.5, 9),
  fadeOut: closed(0.2, 0.55),
  /** The soft white line under each letter's orbs: a dot every this many letter heights, this thick
   *  (letter heights), this opaque. */
  strokeSpacing: 0.035,
  strokeWidth: 0.085,
  strokeAlpha: 0.8,
  /** A picked sound turns this far toward gold (all the way washes it out on the bright sky). */
  pickedGold: 0.55,
  /** A tap counts this far from a sound's middle (at least), screen units. */
  tapReach: 95,
  /** The grown-up's ✓ still counts this long after a picked sound has rushed past, seconds. */
  grace: 0.9,
  /** Each sound's letters' flock tuning. */
  stiffness: 34,
  damping: 0.75,
  /** The sounds, round by round (the last list repeats): letters first, then the rest of the
   *  alphabet, then letter pairs. */
  sounds: [
    ['s', 'a', 't', 'p', 'i', 'n', 'm', 'd', 'g', 'o', 'c', 'k', 'e', 'u', 'r', 'h', 'b', 'f', 'l'],
    ['j', 'v', 'w', 'x', 'y', 'z', 'qu', 's', 'a', 't', 'p', 'i', 'n', 'm', 'd', 'g', 'o', 'e', 'u', 'sh', 'ch'],
    ['sh', 'ch', 'th', 'ng', 'ck', 'ee', 'oo', 'ai', 'oa', 'ar', 'or', 'er', 'ow', 'oi', 'ue', 'igh', 'a', 'e',
      'i', 'o', 'u'],
  ] as readonly (readonly string[])[],
  /** Letters per sound at most. */
  maxLetters: 3,
  slots: 5,
  seed: 2026,
} as const

export type Phase = 'idle' | 'running' | 'finished'

/** One flying sound (Swift's private `Item`, a value type: kept records, reset in place). */
type Item = {
  used: boolean
  /** Which of `sounds` (its letters and their places). */
  sound: number
  lane: number
  delta: number
  prevDelta: number
  picked: boolean
  collected: boolean
  passed: boolean
  /** Seconds since it was confirmed (its burst) or rushed past. */
  after: number
  wobble: number
  /** Slid aside to clear a nearer sound, screen units. */
  push: number
}

/** A sound's letters, laid out once (Swift's private `Sound`). */
type Sound = {
  text: string
  letters: string[]
  /** Each letter's middle x (letter heights, the sound centred on 0) and the letters' shared middle
   *  y (they sit on one baseline, lined up, as in the sentence). */
  xs: number[]
  mid: number
  width: number
  /** Points along every letter's strokes, letter heights from the sound's middle (the soft white
   *  line drawn under the orbs). */
  strokes: Vec2[]
}

export type PhonicsChallenge = {
  /** Read only. */
  phase: Phase
  round: number
  /** Flying a sentence's missing pieces (`startPieces`) rather than a round. Read only. */
  piecesMode: boolean
  /** Where on the screen the horizon is now (the sounds come from there; `SkyDepth.Tuning.horizonY`
   *  at first); the story keeps it up to date as the camera tilts. Writable. */
  horizonY: number
  /** Sounds sent so far this round, confirmed, missed. Read only. */
  sent: number
  collected: number
  missed: number
  /** Who hears about picks and catches (the Swift `weak var`). Writable. */
  events: PhonicsEvents | null
  /** Her wand's stream (screen space). */
  readonly stream: WandStream.WandStream
  /** The challenge's sparkles (capacity 1200, seed 31). */
  readonly particles: ParticlePool.ParticlePool
  /** The picked item, or −1. Read only. */
  picked: number
  /** The point her wand should point at (the picked sound's middle, screen units), valid while
   *  `hasPickedPoint` (Swift `pickedPoint: Vec2?`): the challenge's own record. Read only. */
  readonly pickedPoint: Vec2
  hasPickedPoint: boolean
  /** Where her wand's stream ends: the edge of the picked sound's dusky cloud, toward her wand;
   *  valid while `hasStreamEnd` (as `pickedPoint`). The challenge's own record. Read only. */
  readonly streamEnd: Vec2
  hasStreamEnd: boolean

  // Private from here (Swift `private var`s).
  /** The pieces still to come (sounds; a missed one goes back in). */
  readonly pending: number[]
  readonly sounds: Sound[]
  /** Each sound's index in `sounds`, by its text. */
  readonly soundIndex: Map<string, number>
  /** The game's own mix, round by round (indices into `sounds`). */
  readonly mix: readonly (readonly number[])[]
  lastSound: number
  lastLane: number
  readonly items: readonly Item[]
  readonly pushWant: Float64Array
  readonly letters: readonly OrbLetter.OrbLetter[]
  clock: number
  nextIn: number
  lastPress: number
  okSince: number
  readonly rng: Rng.Rng
  t: number
}

// Scratch records (frame path).
const ci: Vec2 = { x: 0, y: 0 }
const cj: Vec2 = { x: 0, y: 0 }
const hi: Vec2 = { x: 0, y: 0 }
const hj: Vec2 = { x: 0, y: 0 }
const c0: Vec2 = { x: 0, y: 0 }
const lineColor = Color.rgb(0, 0, 0)
const PALE_GOLD = Color.rgb(255, 226, 140)
const PICKED_RING = Color.rgba(255, 220, 120, 0.85)

function makeItem(): Item {
  return {
    used: false, sound: 0, lane: 0, delta: 0, prevDelta: 0, picked: false, collected: false, passed: false,
    after: 0, wobble: 0, push: 0,
  }
}

/** `items[i] = Item()`. */
function resetItem(it: Item): void {
  it.used = false
  it.sound = 0
  it.lane = 0
  it.delta = 0
  it.prevDelta = 0
  it.picked = false
  it.collected = false
  it.passed = false
  it.after = 0
  it.wobble = 0
  it.push = 0
}

/** Swift `Sound.init(_:)`. Load or event time. */
function makeSound(text: string): Sound {
  const font = StrokeFont.shared
  const placed = StrokeFont.layout(font, text)
  const letters = Array.from(text)
  let midSum = 0
  for (const p of placed) midSum += p.glyph.middle
  const mid = placed.length === 0 ? 0 : midSum / placed.length
  const strokes: Vec2[] = []
  for (let k = 0; k < letters.length && k < placed.length; k++) {
    const c = letters[k]
    OrbGlyphs.layout(c)
    const offX = placed[k].x
    for (const p of StrokeFont.points(font, c, Tuning.strokeSpacing)) {
      strokes.push({ x: p.position.x + offX, y: p.position.y - mid })
    }
  }
  return { text, letters, xs: placed.map((p) => p.x), mid, width: StrokeFont.width(font, text), strokes }
}

/** Lays out every sound of `Tuning.sounds` and makes the letters (load time). */
export function create(): PhonicsChallenge {
  const all: string[] = []
  for (const list of Tuning.sounds) for (const s of list) if (!all.includes(s)) all.push(s)
  const sounds = all.map(makeSound)
  const letters: OrbLetter.OrbLetter[] = []
  for (let k = 0; k < Tuning.slots * Tuning.maxLetters; k++) letters.push(OrbLetter.create())
  const soundIndex = new Map<string, number>()
  sounds.forEach((s, k) => soundIndex.set(s.text, k))
  const mix = Tuning.sounds.map((list) => {
    const out: number[] = []
    for (const s of list) {
      const k = soundIndex.get(s) ?? -1
      if (k >= 0) out.push(k)
    }
    return out
  })
  const items: Item[] = []
  for (let i = 0; i < Tuning.slots; i++) items.push(makeItem())
  return {
    phase: 'idle', round: 0, piecesMode: false, horizonY: SkyDepth.Tuning.horizonY, sent: 0, collected: 0, missed: 0,
    events: null, stream: WandStream.create(), particles: ParticlePool.create(1200, 31), picked: -1,
    pickedPoint: { x: 0, y: 0 }, hasPickedPoint: false, streamEnd: { x: 0, y: 0 }, hasStreamEnd: false,
    pending: [], sounds, soundIndex, mix, lastSound: -1, lastLane: -1, items,
    pushWant: new Float64Array(Tuning.slots), letters, clock: 0, nextIn: 0, lastPress: -Infinity, okSince: 0,
    rng: Rng.create(Tuning.seed), t: 0,
  }
}

/** True while sounds are flying or still to come. */
export function running(ch: PhonicsChallenge): boolean {
  return ch.phase === 'running'
}

/** A new challenge: round `n` (0, 1, 2… the sound lists). Swift `start(round:now:)`. */
export function startRound(ch: PhonicsChallenge, n: number, now: number): void {
  ch.round = n
  ch.piecesMode = false
  ch.pending.length = 0
  begin(ch, now)
}

/** A sentence's missing pieces fly, each until she catches it (a missed one comes round again).
 *  Swift `start(pieces:now:)`. Event time (a new piece's sound is laid out). */
export function startPieces(ch: PhonicsChallenge, pieces: readonly string[], now: number): void {
  ch.piecesMode = true
  ch.pending.length = 0
  for (const p of pieces) ch.pending.push(soundFor(ch, p))
  begin(ch, now)
}

/** How many pieces are still to come (not counting those in the air). */
export function piecesLeft(ch: PhonicsChallenge): number {
  return ch.pending.length
}

/** The index in `sounds` of the sound spelt `text`, laid out now if it's new. */
function soundFor(ch: PhonicsChallenge, text: string): number {
  const k = ch.soundIndex.get(text) ?? -1
  if (k >= 0) return k
  ch.sounds.push(makeSound(text))
  ch.soundIndex.set(text, ch.sounds.length - 1)
  return ch.sounds.length - 1
}

function begin(ch: PhonicsChallenge, now: number): void {
  ch.phase = 'running'
  ch.sent = 0
  ch.collected = 0
  ch.missed = 0
  ch.clock = 0
  ch.nextIn = 0.4
  ch.picked = -1
  ch.hasPickedPoint = false
  ch.okSince = now
  for (const it of ch.items) resetItem(it)
  ch.lastSound = -1
}

/** Removes `list[k]` and returns it (Swift `remove(at:)`, without the array `splice` makes). */
function removeAt(list: number[], k: number): number {
  const v = list[k]
  for (let i = k; i < list.length - 1; i++) list[i] = list[i + 1]
  list.length -= 1
  return v
}

/** The next sound from the game's mix for this round; never the same one twice running if there's
 *  any other. */
function pickSound(ch: PhonicsChallenge): number {
  const list = ch.mix[Math.min(ch.round, ch.mix.length - 1)]
  let k = list[Rng.int(ch.rng, list.length)]
  if (k === ch.lastSound && list.length > 1) {
    k = list[(list.indexOf(k) + 1 + Rng.int(ch.rng, list.length - 1)) % list.length]
  }
  return k
}

// MARK: Step

/** One step: new sounds launch, all of them rush closer, taps pick, the grown-up's typed "ok"
 *  confirms. (tipX, tipY) is her wand tip on the screen (the stream starts there). */
export function update(
  ch: PhonicsChallenge, dt: number, now: number, aim: Readonly<Pointer.PointerAim> | null,
  input: InputState.InputState | null, tipX: number, tipY: number,
): void {
  ch.t += dt
  if (ch.phase === 'running') stepRunning(ch, dt, now, aim, input)
  for (let i = 0; i < ch.items.length; i++) if (ch.items[i].used) step(ch, i, dt)
  keepApart(ch, dt)
  ch.hasPickedPoint = ch.picked >= 0 && !ch.items[ch.picked].passed
  if (ch.hasPickedPoint) centre(ch, ch.picked, 1, ch.pickedPoint)
  ch.hasStreamEnd = ch.hasPickedPoint
  if (ch.hasStreamEnd) streamStop(ch, ch.picked, tipX, tipY, ch.streamEnd)
  WandStream.update(ch.stream, dt, tipX, tipY, ch.hasStreamEnd ? ch.streamEnd : null)
  ParticlePool.update(ch.particles, dt)
  if (ch.phase === 'running' && allSent(ch) && !anyUsed(ch)) ch.phase = 'finished'
}

/** The running part of a step: the clock, launches, taps and the typed "ok". */
function stepRunning(
  ch: PhonicsChallenge, dt: number, now: number, aim: Readonly<Pointer.PointerAim> | null,
  input: InputState.InputState | null,
): void {
  ch.clock += dt
  ch.nextIn -= dt
  // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
  // the first sound leaves on step 48 here, 49 on iOS; then one every 289 steps here, 288 on iOS.
  if (ch.nextIn <= 0 && (ch.piecesMode ? ch.pending.length > 0 : ch.sent < Tuning.perRound)) launch(ch)
  if (aim !== null && aim.pressed && aim.pressedAt !== ch.lastPress) {
    ch.lastPress = aim.pressedAt
    tap(ch, aim.pressX, aim.pressY)
  }
  if (input !== null && InputState.typed(input, 'ok', ch.okSince)) {
    InputState.forgetTyped(input)
    ch.okSince = now
    grownUpOk(ch)
  }
}

/** Nothing more to send: the pieces are all out, or the round's sounds are. */
function allSent(ch: PhonicsChallenge): boolean {
  return ch.piecesMode ? ch.pending.length === 0 : ch.sent >= Tuning.perRound
}

function anyUsed(ch: PhonicsChallenge): boolean {
  for (const it of ch.items) if (it.used) return true
  return false
}

/** A sound that overlaps a nearer one (or would, back in its lane) slides sideways, away from it,
 *  until they're clear; once clear of it, it eases back. */
function keepApart(ch: PhonicsChallenge, dt: number): void {
  const items = ch.items
  for (let i = 0; i < items.length; i++) ch.pushWant[i] = 0
  // A sound rushing past (fading out) is leaving: the others needn't clear it.
  for (let i = 0; i < items.length; i++) {
    const a = items[i]
    if (!a.used || a.collected || !(a.delta >= Tuning.fadeOut.upperBound)) continue
    centre(ch, i, 1, ci)
    halfSize(ch, i, hi)
    for (let j = 0; j < items.length; j++) clearNearer(ch, i, j)
  }
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (it.used) it.push = approach(it.push, ch.pushWant[i], Tuning.slide * dt)
  }
}

/** Item `j`, farther than item `i` (whose centre and half size are in `ci`, `hi`), wants to slide
 *  aside to clear it. */
function clearNearer(ch: PhonicsChallenge, i: number, j: number): void {
  const b = ch.items[j]
  if (j === i || !b.used || b.collected || !(b.delta > ch.items[i].delta)) return
  centre(ch, j, 1, cj)
  cj.x -= b.push
  halfSize(ch, j, hj)
  if (!(Math.abs(ci.y - cj.y) < hi.y + hj.y)) return
  const need = hi.x + hj.x + Tuning.clearance * hj.y - Math.abs(cj.x - ci.x)
  if (!(need > 0)) return
  const away = cj.x !== ci.x ? (cj.x > ci.x ? 1 : -1) : (Tuning.lanes[b.lane].x < 0 ? -1 : 1)
  if (Math.abs(away * need) > Math.abs(ch.pushWant[j])) ch.pushWant[j] = away * need
}

/** Half the size of item `i`'s letters on the screen (with a little room), screen units, into
 *  `out`. */
function halfSize(ch: PhonicsChallenge, i: number, out: Vec2): Vec2 {
  const it = ch.items[i]
  const h = Tuning.letterHeight * SkyDepth.scale(it.delta)
  out.x = (0.5 * ch.sounds[it.sound].width + 0.25) * h
  out.y = 0.6 * h
  return out
}

/** The edge of item `i`'s dusky cloud facing the tip: where the wand's stream stops, so it never
 *  crosses the letters. Into `out`. */
function streamStop(ch: PhonicsChallenge, i: number, tipX: number, tipY: number, out: Vec2): Vec2 {
  const it = ch.items[i]
  centre(ch, i, 1, c0)
  const h = Tuning.letterHeight * SkyDepth.scale(it.delta)
  const a = (0.5 * ch.sounds[it.sound].width + Tuning.streamStopWide) * h
  const b = Tuning.streamStopTall * h
  const dx = tipX - c0.x
  const dy = tipY - c0.y
  const k = Math.sqrt((dx / a) * (dx / a) + (dy / b) * (dy / b))
  if (k > 1) {
    out.x = c0.x + dx / k
    out.y = c0.y + dy / k
    return out
  }
  out.x = tipX
  out.y = tipY
  return out
}

function launch(ch: PhonicsChallenge): void {
  let slot = -1
  for (let i = 0; i < ch.items.length && slot < 0; i++) if (!ch.items[i].used) slot = i
  if (slot < 0) return
  const it = ch.items[slot]
  resetItem(it)
  it.used = true
  if (ch.piecesMode) {
    // The next piece: any but the one just sent, if there's another.
    let k = Rng.int(ch.rng, ch.pending.length)
    if (ch.pending[k] === ch.lastSound) {
      const other = otherThanLast(ch)
      if (other >= 0) k = other
    }
    it.sound = removeAt(ch.pending, k)
  } else {
    it.sound = pickSound(ch)
  }
  ch.lastSound = it.sound
  // A different lane from the last one.
  const lanes = Tuning.lanes.length
  it.lane = ch.lastLane < 0 ? Rng.int(ch.rng, lanes) : (ch.lastLane + 1 + Rng.int(ch.rng, lanes - 1)) % lanes
  ch.lastLane = it.lane
  it.delta = Tuning.fromDelta
  it.prevDelta = it.delta
  it.wobble = Rng.range(ch.rng, 0, TAU)
  formLetters(ch, slot, ch.sounds[it.sound], it.lane)
  ch.sent += 1
  ch.nextIn = Tuning.every
}

/** The first pending piece that isn't the one just sent, or −1. */
function otherThanLast(ch: PhonicsChallenge): number {
  for (let k = 0; k < ch.pending.length; k++) if (ch.pending[k] !== ch.lastSound) return k
  return -1
}

/** Slot `slot`'s letters take up sound `s`, scattered at its lane's start on the horizon. */
function formLetters(ch: PhonicsChallenge, slot: number, s: Sound, lane: number): void {
  for (let k = 0; k < Tuning.maxLetters; k++) {
    const L = ch.letters[slot * Tuning.maxLetters + k]
    if (k >= s.letters.length) {
      OrbLetter.clear(L)
      continue
    }
    OrbLetter.set(L, s.letters[k], ch.rng)
    L.swarm.stiffness = Tuning.stiffness
    L.swarm.damping = Tuning.damping
    L.swarm.form = 1
    L.swarm.jitter = 1.5
    Swarm.scatter(L.swarm, Tuning.laneStarts[lane], ch.horizonY, 4, 0, ch.rng)
  }
}

function step(ch: PhonicsChallenge, i: number, dt: number): void {
  const it = ch.items[i]
  it.prevDelta = it.delta
  if (it.collected) {
    it.after += dt
    // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
    // a burst ends on step 85 either way.
    if (it.after > 0.7) it.used = false
  } else {
    stepFlight(ch, i, it, dt)
  }
  // The letters follow.
  const s = ch.sounds[it.sound]
  const scale = SkyDepth.scale(it.delta)
  const h = Tuning.letterHeight * scale
  centre(ch, i, 1, c0)
  const fade = it.collected ? 0 : sat((Tuning.fadeIn.upperBound - it.delta) / (Tuning.fadeIn.upperBound - Tuning.fadeIn.lowerBound))
    * smoothstep(Tuning.fadeOut.lowerBound, Tuning.fadeOut.upperBound, it.delta)
  const n = Math.min(s.letters.length, Tuning.maxLetters)
  for (let k = 0; k < n; k++) {
    const L = ch.letters[i * Tuning.maxLetters + k]
    OrbLetter.beginStep(L)
    L.swarm.anchor.x = c0.x + s.xs[k] * h
    L.swarm.anchor.y = c0.y - s.mid * h
    L.swarm.scale = h
    if (it.collected) {
      Swarm.dissolve(L.swarm, dt, h)
      L.opacity = Math.max(0, L.opacity - 2.5 * dt)
    } else {
      L.opacity = fade
    }
    L.highlight = approach(L.highlight, it.picked ? Tuning.pickedGold : 0, 5 * dt)
    OrbLetter.update(L, dt, ch.t)
  }
}

/** An uncollected sound rushes closer; once past, it's missed, and after the grace it's gone (a
 *  sentence's piece comes round again). */
function stepFlight(ch: PhonicsChallenge, i: number, it: Item, dt: number): void {
  const slow = it.picked ? Tuning.pickedSlow : 1
  it.delta = Math.max(Tuning.goneDelta, it.delta - Tuning.speed * slow * dt * (0.6 + 0.4 * sat(it.delta / 3)))
  if (it.delta > Tuning.goneDelta) return
  if (!it.passed) {
    it.passed = true
    ch.missed += 1
    ch.events?.phonicsMissed()
  }
  it.after += dt
  // NOTE: clocks add up in doubles here, Float on iOS (a project-wide rule is pending): 
  // the grace ends on step 109 either way.
  if (!(it.after > Tuning.grace)) return
  it.used = false
  if (ch.picked === i) ch.picked = -1
  // A missed piece comes round again.
  if (ch.piecesMode) ch.pending.push(it.sound)
}

/** The middle of item `i` on the screen, into `out`. */
function centre(ch: PhonicsChallenge, i: number, alpha: number, out: Vec2): Vec2 {
  const it = ch.items[i]
  const d = lerp(it.prevDelta, it.delta, alpha)
  const s = SkyDepth.scale(d)
  const lane = Tuning.lanes[it.lane]
  const hx = Tuning.laneStarts[it.lane]
  const hy = ch.horizonY
  const k = Math.min(s, 1)
  const wobX = 18 * Math.sin(1.3 * ch.t + it.wobble) * k
  const wobY = 10 * Math.sin(1.9 * ch.t + it.wobble) * k
  out.x = hx + (lane.x - hx) * s + wobX + it.push
  out.y = hy + (lane.y - hy) * s + wobY
  return out
}

/** A tap picks the sound nearest it (if one is close enough). */
function tap(ch: PhonicsChallenge, px: number, py: number): void {
  let best = -1
  let bestD = Number.MAX_VALUE
  for (let i = 0; i < ch.items.length; i++) {
    const it = ch.items[i]
    if (!it.used || it.collected || it.passed) continue
    const s = SkyDepth.scale(it.delta)
    centre(ch, i, 1, c0)
    const reach = Math.max(Tuning.tapReach, (0.5 * ch.sounds[it.sound].width + 0.6) * Tuning.letterHeight * s)
    const d = Math.sqrt((px - c0.x) * (px - c0.x) + (py - c0.y) * (py - c0.y))
    if (d < reach && d < bestD) {
      best = i
      bestD = d
    }
  }
  if (best < 0) return
  if (ch.picked >= 0) ch.items[ch.picked].picked = false
  ch.picked = best
  ch.items[best].picked = true
  centre(ch, best, 1, c0)
  const x = c0.x
  const y = c0.y
  ParticlePool.spray(ch.particles, x, y, SentenceSign.ReadingFX.wandSplash, 1.6)
  ch.events?.phonicsPicked(x, y)
}

/** For the autopilot: the middle of a sound worth tapping now (well on its way, not picked or
 *  collected yet), screen units, into `out`; false if there is none. */
export function tapCandidate(ch: PhonicsChallenge, out: Vec2): boolean {
  let found = false
  let bestDelta = 0
  for (let i = 0; i < ch.items.length; i++) {
    const it = ch.items[i]
    if (!it.used || it.picked || it.collected || it.passed) continue
    const d = it.delta
    if (d > 0.8 && d < 1.8 && d > bestDelta) {
      centre(ch, i, 1, out)
      found = true
      bestDelta = d
    }
  }
  return found
}

/** The last sound sent (its letters), if any yet. */
export function lastLaunched(ch: PhonicsChallenge): string | null {
  return ch.lastSound >= 0 ? ch.sounds[ch.lastSound].text : null
}

/** Item `i` counts for `worstOverlap`: on show, not rushing past. */
function shownForOverlap(ch: PhonicsChallenge, i: number): boolean {
  const it = ch.items[i]
  return it.used && !it.collected && it.delta >= Tuning.fadeOut.upperBound
    && ch.letters[i * Tuning.maxLetters].opacity > 0.3
}

/** For tests: the most any two sounds on show overlap now (their letters' boxes, as a fraction of
 *  the smaller box; not counting one rushing past). */
export function worstOverlap(ch: PhonicsChallenge): number {
  let worst = 0
  for (let i = 0; i < ch.items.length; i++) {
    if (!shownForOverlap(ch, i)) continue
    for (let j = i + 1; j < ch.items.length; j++) {
      if (shownForOverlap(ch, j)) worst = Math.max(worst, overlap(ch, i, j))
    }
  }
  return worst
}

/** How much items `i` and `j`'s letter boxes overlap, as a fraction of the smaller box. */
function overlap(ch: PhonicsChallenge, i: number, j: number): number {
  centre(ch, i, 1, ci)
  centre(ch, j, 1, cj)
  const a = ch.items[i]
  const b = ch.items[j]
  const hI = Tuning.letterHeight * SkyDepth.scale(a.delta)
  const hJ = Tuning.letterHeight * SkyDepth.scale(b.delta)
  const aix = 0.5 * ch.sounds[a.sound].width * hI
  const aiy = 0.5 * hI
  const ajx = 0.5 * ch.sounds[b.sound].width * hJ
  const ajy = 0.5 * hJ
  const ox = Math.max(0, Math.min(ci.x + aix, cj.x + ajx) - Math.max(ci.x - aix, cj.x - ajx))
  const oy = Math.max(0, Math.min(ci.y + aiy, cj.y + ajy) - Math.max(ci.y - aiy, cj.y - ajy))
  return ox * oy / Math.max(1, 4 * Math.min(aix * aiy, ajx * ajy))
}

/** For tests: the most the letters of any sound in the air sit apart up or down (their baselines,
 *  screen units; 0 when every sound's letters are lined up). */
export function worstBaselineSpread(ch: PhonicsChallenge): number {
  let worst = 0
  for (let i = 0; i < ch.items.length; i++) {
    const it = ch.items[i]
    if (!it.used) continue
    const n = Math.min(ch.sounds[it.sound].letters.length, Tuning.maxLetters)
    if (n === 0) continue
    let lo = Infinity
    let top = -Infinity
    for (let k = 0; k < n; k++) {
      const y = ch.letters[i * Tuning.maxLetters + k].swarm.anchor.y
      lo = Math.min(lo, y)
      top = Math.max(top, y)
    }
    worst = Math.max(worst, top - lo)
  }
  return worst
}

/** A sound is picked and waiting for the grown-up. */
export function hasPicked(ch: PhonicsChallenge): boolean {
  return ch.picked >= 0
}

/** The grown-up's ✓: the picked sound (if any, even just rushed past) is collected. A round's bursts
 *  into light; a sentence's piece is handed over whole (the story keeps its letters). */
export function grownUpOk(ch: PhonicsChallenge): void {
  if (ch.phase !== 'running' || ch.picked < 0) return
  const it = ch.items[ch.picked]
  if (!it.used || it.collected) return
  centre(ch, ch.picked, 1, c0)
  const x = c0.x
  const y = c0.y
  const h = Tuning.letterHeight * SkyDepth.scale(it.delta)
  it.collected = true
  it.picked = false
  it.after = 0
  if (it.passed) ch.missed -= 1
  ch.picked = -1
  ch.collected += 1
  if (ch.piecesMode) {
    it.used = false
    ParticlePool.spray(ch.particles, x, y, SentenceSign.ReadingFX.wandSplash, 1.4)
  } else {
    ParticlePool.spray(ch.particles, x, y, SentenceSign.ReadingFX.burst, 1.1)
  }
  ch.events?.phonicsCollected(ch.sounds[it.sound].text, x, y, h)
}

/** The letters of the sound she has picked, or null. */
export function pickedText(ch: PhonicsChallenge): string | null {
  if (ch.picked < 0) return null
  const it = ch.items[ch.picked]
  return it.used ? ch.sounds[it.sound].text : null
}

/** The grown-up confirmed from afar the letter she's on (the companion app): the one she picked,
 *  else the nearest one in the air, else (a sentence's pieces) the next still to come, caught at
 *  the horizon. Returns false when there's nothing to catch. */
export function confirmNearest(ch: PhonicsChallenge): boolean {
  if (ch.phase !== 'running') return false
  if (pickedInAir(ch)) {
    grownUpOk(ch)
    return true
  }
  const best = nearestInAir(ch)
  if (best < 0) return collectNextPending(ch)
  pick(ch, best)
  grownUpOk(ch)
  return true
}

/** The picked sound is still in the air and not collected. */
function pickedInAir(ch: PhonicsChallenge): boolean {
  if (ch.picked < 0) return false
  const it = ch.items[ch.picked]
  return it.used && !it.collected
}

/** A sentence's next piece still to come is caught at the horizon; false when there is none. */
function collectNextPending(ch: PhonicsChallenge): boolean {
  if (!ch.piecesMode || ch.pending.length === 0) return false
  collectPending(ch, 0)
  return true
}

/** The nearest sound in the air not collected or rushed past, or −1. */
function nearestInAir(ch: PhonicsChallenge): number {
  let best = -1
  for (let i = 0; i < ch.items.length; i++) {
    const it = ch.items[i]
    if (!it.used || it.collected || it.passed) continue
    if (best < 0 || it.delta < ch.items[best].delta) best = i
  }
  return best
}

/** A sentence's piece spelt `text` is caught, as if she had tapped it and the grown-up said ok (the
 *  companion app's word): the one in the air if it's there (the one she picked first), else one
 *  still to come, caught at the horizon. Returns false if no such piece is left. */
export function catchPiece(ch: PhonicsChallenge, text: string): boolean {
  const k = ch.soundIndex.get(text) ?? -1
  if (ch.phase !== 'running' || !ch.piecesMode || k < 0) return false
  if (ch.picked >= 0) {
    const p = ch.items[ch.picked]
    if (p.used && !p.collected && p.sound === k) {
      grownUpOk(ch)
      return true
    }
  }
  for (let i = 0; i < ch.items.length; i++) {
    const it = ch.items[i]
    if (!it.used || it.collected || it.sound !== k) continue
    pick(ch, i)
    grownUpOk(ch)
    return true
  }
  const n = ch.pending.indexOf(k)
  if (n < 0) return false
  collectPending(ch, n)
  return true
}

/** Item `i` is the picked one (no tap, no sound: the grown-up's ✓ follows at once). */
function pick(ch: PhonicsChallenge, i: number): void {
  if (ch.picked >= 0) ch.items[ch.picked].picked = false
  ch.picked = i
  ch.items[i].picked = true
}

/** Piece `pending[n]` is caught before it has flown: it's handed over from the horizon. */
function collectPending(ch: PhonicsChallenge, n: number): void {
  const k = removeAt(ch.pending, n)
  ch.collected += 1
  const x = Tuning.laneStarts[0]
  const y = ch.horizonY
  ParticlePool.spray(ch.particles, x, y, SentenceSign.ReadingFX.wandSplash, 1.4)
  ch.events?.phonicsCollected(ch.sounds[k].text, x, y, Tuning.letterHeight * SkyDepth.scale(Tuning.fromDelta))
}

/** Ends the challenge now (the grown-ups panel's skip): every sound still to come (and, for a
 *  sentence's pieces, every one in the air) counts as collected, in a shower. */
export function skip(ch: PhonicsChallenge): void {
  if (ch.phase !== 'running') return
  if (ch.piecesMode) {
    for (const it of ch.items) if (it.used && !it.collected) ch.pending.push(it.sound)
    for (const k of ch.pending) {
      ch.collected += 1
      showerCollect(ch, ch.sounds[k].text)
    }
    ch.pending.length = 0
  }
  while (!ch.piecesMode && ch.sent < Tuning.perRound) {
    ch.sent += 1
    ch.collected += 1
    showerCollect(ch, ch.sounds[ch.lastSound >= 0 ? ch.lastSound : 0].text)
  }
  for (const it of ch.items) it.used = false
  ch.picked = -1
  ch.phase = 'finished'
}

/** A skipped sound is handed over from somewhere up in the sky. */
function showerCollect(ch: PhonicsChallenge, text: string): void {
  const x = Rng.spread(ch.rng, 400)
  const y = -300 + Rng.spread(ch.rng, 100)
  ch.events?.phonicsCollected(text, x, y, Tuning.letterHeight * 0.6)
}

/** Done with it (the story has collected the result). */
export function reset(ch: PhonicsChallenge): void {
  ch.phase = 'idle'
}

/** Stops at once (the grown-up switched to the whole sentence): whatever is in the air fades out in
 *  a puff of sparkles, nothing more comes and nothing counts. */
export function stop(ch: PhonicsChallenge): void {
  for (let i = 0; i < ch.items.length; i++) {
    const it = ch.items[i]
    if (!it.used) continue
    if (!it.collected) {
      centre(ch, i, 1, c0)
      ParticlePool.spray(ch.particles, c0.x, c0.y, SentenceSign.ReadingFX.wandSplash, 1.2)
    }
    it.used = false
  }
  for (const L of ch.letters) OrbLetter.clear(L)
  ch.pending.length = 0
  ch.picked = -1
  ch.hasPickedPoint = false
  ch.hasStreamEnd = false
  ch.phase = 'idle'
}

// MARK: Drawing

/** The wand stream and the sparkles, then the flying sounds over them, far ones first (screen view;
 *  the story shades the top half of the screen behind them): nothing is ever drawn over the
 *  letters. */
export function draw(ch: PhonicsChallenge, r: Quads.Quads, alpha: number): void {
  if (ch.phase === 'idle' && !(ch.particles.count > 0)) return
  WandStream.draw(ch.stream, r, alpha)
  // NOTE: as the Swift: `WandStream.draw` already draws its particles, so they are drawn twice.
  ParticlePool.draw(ch.stream.particles, r)
  ParticlePool.draw(ch.particles, r)
  // Far first.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < ch.items.length; i++) {
      const it = ch.items[i]
      if (!it.used) continue
      const far = it.delta > 2.5
      if ((pass === 0) !== far) continue
      drawItem(ch, r, i, alpha)
    }
  }
}

/** One flying sound: the soft white line along its strokes, the gold ring when picked, its orbs. */
function drawItem(ch: PhonicsChallenge, r: Quads.Quads, i: number, alpha: number): void {
  const it = ch.items[i]
  centre(ch, i, alpha, c0)
  const s = SkyDepth.scale(lerp(it.prevDelta, it.delta, alpha))
  const s0 = ch.sounds[it.sound]
  const shown = ch.letters[i * Tuning.maxLetters].opacity
  const h = Tuning.letterHeight * s
  // The letters' strokes, soft white (pale gold when picked), so their shapes read at once.
  if (shown > 0.01) {
    Color.lerpInto(lineColor, Color.WHITE, PALE_GOLD, it.picked ? 0.35 : 0)
    const lineAlpha = Tuning.strokeAlpha * shown
    const d = Tuning.strokeWidth * h
    for (const p of s0.strokes) {
      Quads.shape(r, Shape.disc, c0.x + p.x * h, c0.y + p.y * h, d, d, lineColor, lineAlpha, Blend.alpha, 0.55)
    }
  }
  if (it.picked) {
    const g = (0.6 + 0.4 * Math.sin(6 * ch.t)) * shown
    const size = (s0.width + 1.5) * h
    Quads.shape(r, Shape.ring, c0.x, c0.y + 0.08 * h, size, 1.75 * h, PICKED_RING, g, Blend.alpha, 0.07)
  }
  const n = Math.min(s0.letters.length, Tuning.maxLetters)
  for (let k = 0; k < n; k++) OrbLetter.draw(ch.letters[i * Tuning.maxLetters + k], r, alpha, ch.t)
}
