// Port of FairyWings/Game/Reading/PhonicsChallenge.swift
// SKELETON: signatures only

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
import type { Vec2 } from '../../engine/core/math'
import type * as ParticlePool from '../../engine/fx/particlePool'
import type * as InputState from '../../engine/input/inputState'
import type * as Pointer from '../../engine/input/pointer'
import type * as Quads from '../../engine/render/quads'
import type * as WandStream from '../fx/wandStream'
import { notPorted } from '../notPorted'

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
  // + private state (pending, the sounds laid out, soundIndex, mix, lastSound, lastLane, the items,
  //   pushWant, the letters, clock, nextIn, lastPress, okSince, rng, t)
}

/** Lays out every sound of `Tuning.sounds` and makes the letters (load time). */
export function create(): PhonicsChallenge {
  return notPorted('PhonicsChallenge.create')
}

/** True while sounds are flying or still to come. */
export function running(_ch: PhonicsChallenge): boolean {
  return notPorted('PhonicsChallenge.running')
}

/** A new challenge: round `n` (0, 1, 2… the sound lists). Swift `start(round:now:)`. */
export function startRound(_ch: PhonicsChallenge, _n: number, _now: number): void {
  return notPorted('PhonicsChallenge.start(round:now:)')
}

/** A sentence's missing pieces fly, each until she catches it (a missed one comes round again).
 *  Swift `start(pieces:now:)`. Event time (a new piece's sound is laid out). */
export function startPieces(_ch: PhonicsChallenge, _pieces: readonly string[], _now: number): void {
  return notPorted('PhonicsChallenge.start(pieces:now:)')
}

/** How many pieces are still to come (not counting those in the air). */
export function piecesLeft(_ch: PhonicsChallenge): number {
  return notPorted('PhonicsChallenge.piecesLeft')
}

/** One step: new sounds launch, all of them rush closer, taps pick, the grown-up's typed "ok"
 *  confirms. (tipX, tipY) is her wand tip on the screen (the stream starts there). */
export function update(
  _ch: PhonicsChallenge, _dt: number, _now: number, _aim: Readonly<Pointer.PointerAim> | null,
  _input: InputState.InputState | null, _tipX: number, _tipY: number,
): void {
  return notPorted('PhonicsChallenge.update')
}

/** For the autopilot: the middle of a sound worth tapping now (well on its way, not picked or
 *  collected yet), screen units, into `out`; false if there is none. */
export function tapCandidate(_ch: PhonicsChallenge, _out: Vec2): boolean {
  return notPorted('PhonicsChallenge.tapCandidate')
}

/** The last sound sent (its letters), if any yet. */
export function lastLaunched(_ch: PhonicsChallenge): string | null {
  return notPorted('PhonicsChallenge.lastLaunched')
}

/** For tests: the most any two sounds on show overlap now (their letters' boxes, as a fraction of
 *  the smaller box; not counting one rushing past). */
export function worstOverlap(_ch: PhonicsChallenge): number {
  return notPorted('PhonicsChallenge.worstOverlap')
}

/** For tests: the most the letters of any sound in the air sit apart up or down (their baselines,
 *  screen units; 0 when every sound's letters are lined up). */
export function worstBaselineSpread(_ch: PhonicsChallenge): number {
  return notPorted('PhonicsChallenge.worstBaselineSpread')
}

/** A sound is picked and waiting for the grown-up. */
export function hasPicked(_ch: PhonicsChallenge): boolean {
  return notPorted('PhonicsChallenge.hasPicked')
}

/** The grown-up's ✓: the picked sound (if any, even just rushed past) is collected. A round's bursts
 *  into light; a sentence's piece is handed over whole (the story keeps its letters). */
export function grownUpOk(_ch: PhonicsChallenge): void {
  return notPorted('PhonicsChallenge.grownUpOk')
}

/** The letters of the sound she has picked, or null. */
export function pickedText(_ch: PhonicsChallenge): string | null {
  return notPorted('PhonicsChallenge.pickedText')
}

/** The grown-up confirmed from afar the letter she's on (the companion app): the one she picked,
 *  else the nearest one in the air, else (a sentence's pieces) the next still to come, caught at
 *  the horizon. Returns false when there's nothing to catch. */
export function confirmNearest(_ch: PhonicsChallenge): boolean {
  return notPorted('PhonicsChallenge.confirmNearest')
}

/** A sentence's piece spelt `text` is caught, as if she had tapped it and the grown-up said ok (the
 *  companion app's word): the one in the air if it's there (the one she picked first), else one
 *  still to come, caught at the horizon. Returns false if no such piece is left. */
export function catchPiece(_ch: PhonicsChallenge, _text: string): boolean {
  return notPorted('PhonicsChallenge.catchPiece')
}

/** Ends the challenge now (the grown-ups panel's skip): every sound still to come (and, for a
 *  sentence's pieces, every one in the air) counts as collected, in a shower. */
export function skip(_ch: PhonicsChallenge): void {
  return notPorted('PhonicsChallenge.skip')
}

/** Done with it (the story has collected the result). */
export function reset(_ch: PhonicsChallenge): void {
  return notPorted('PhonicsChallenge.reset')
}

/** Stops at once (the grown-up switched to the whole sentence): whatever is in the air fades out in
 *  a puff of sparkles, nothing more comes and nothing counts. */
export function stop(_ch: PhonicsChallenge): void {
  return notPorted('PhonicsChallenge.stop')
}

/** The wand stream and the sparkles, then the flying sounds over them, far ones first (screen view;
 *  the story shades the top half of the screen behind them): nothing is ever drawn over the
 *  letters. */
export function draw(_ch: PhonicsChallenge, _r: Quads.Quads, _alpha: number): void {
  return notPorted('PhonicsChallenge.draw')
}
