// Port of FairyWings/Game/FX/Party.swift
// SKELETON: signatures only

// The party when every word is read (spec 10.7): 1.85 s (a third of the spec's 5.5 s, so she's
// moving again quickly) of fireworks, confetti from the top and twinkles everywhere, over a violet
// dim with five sweeping disco spotlights, and a disco pulse over everything (two beats a second).
//
// The dim, the spotlights and the pulse are big soft quads, so they go through the renderer's
// half-resolution glow layer (one layer behind, one in front). Fireworks, confetti and twinkles are
// ordinary particles in the world effects pool.
//
// Per step: `update(p, dt, view)`. Draw `drawBehind` after the islands (before the wing charms and
// clue things) and `drawFront` last in the world view (after the ceremony's front layer).

import { closed } from '../../engine/core/closedRange'
import type * as Camera from '../../engine/render/camera'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'
import type * as Effects from './effects'

/** Tunables (spec 10.7). */
export const Tuning = {
  /** How long it runs, seconds (a third of the spec's 5.5 s). */
  duration: 1.85,
  /** Strength eases toward 1 at this rate while running, toward 0 at the other after (1/s). */
  riseRate: 4,
  fallRate: 1.5,
  /** When fireworks go off, seconds from the start. (The spec's thirteen, a third as far apart.) */
  fireworkTimes: [0.03, 0.15, 0.27, 0.37, 0.47, 0.58, 0.7, 0.8, 0.93, 1.03, 1.17, 1.3, 1.43] as readonly number[],
  /** Firework size range. */
  fireworkSize: closed(0.8, 1.15),
  /** Confetti per second from the top (spec 70; 56 keeps the look, ~150 alive at once). */
  confettiPerSecond: 56,
  /** Twinkles per second anywhere in the view. */
  twinklesPerSecond: 26,
  /** Spotlights: how many, beam width (units), length (× view height). */
  spotlights: 5,
  beamWidth: 420,
  beamLength: 1.6,
  /** Below this strength nothing is drawn. */
  visibleFrom: 0.004,
} as const

export type Party = {
  readonly effects: Effects.Effects
  /** Seconds since `start` (keeps counting while it fades out). Read only. */
  time: number
  /** Spawning fireworks, confetti and twinkles (the first `Tuning.duration` seconds). Read only. */
  running: boolean
  /** 0...1: how strongly the dim, spotlights and pulse show. Read only. */
  strength: number
  /** Fireworks fired so far this party. Read only. */
  fireworksFired: number
  // + private state (lastDt, rng seed 1077)
}

export function create(_effects: Effects.Effects): Party {
  return notPorted('Party.create')
}

/** Starts the party (the beginning of the quest's party phase). */
export function start(_p: Party): void {
  return notPorted('Party.start')
}

/** True while anything shows (running, or still fading out). */
export function isVisible(_p: Party): boolean {
  return notPorted('Party.isVisible')
}

/** One step: strength, the firework schedule, confetti and twinkles round the camera view. */
export function update(_p: Party, _dt: number, _view: Camera.CameraView): void {
  return notPorted('Party.update')
}

/** Behind the characters, in the world camera view: the violet dim and the five spotlights,
 *  through a glow layer. */
export function drawBehind(_p: Party, _r: Quads.Quads, _view: Camera.CameraView, _alpha = 1): void {
  return notPorted('Party.drawBehind')
}

/** Over everything in the world view: the disco pulse, through a glow layer. */
export function drawFront(_p: Party, _r: Quads.Quads, _view: Camera.CameraView, _alpha = 1): void {
  return notPorted('Party.drawFront')
}
