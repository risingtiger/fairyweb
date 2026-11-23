// Port of FairyWings/Game/FX/BetweenWorlds.swift
// SKELETON: signatures only

// The space between worlds she floats into through the door at the end of every level: dark, with
// giant glowing orbs of colour drifting out past her as if she were flying between them, streaks
// of light rushing out from the middle, slow turning beams, rings pulsing out round her and
// twinkling stars.
//
// Everything is laid out round the camera view's middle (it covers the whole view; the game draws
// nothing of the level under it). The giant orbs' halos, the nebula and the beams are big soft
// quads, so they go through one glow layer; the streaks, orb cores, rings and stars are small and
// crisp, drawn inline.
//
// Per step: `update(bw, dt)`. Draw `draw` in the world view, then her on top.

import { closed } from '../../engine/core/closedRange'
import type * as Camera from '../../engine/render/camera'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

/** Tunables. */
export const Tuning = {
  /** The colour of the space itself. */
  space: Color.rgb(7, 3, 20),
  /** Giant orbs: how many, their size from far to near (× view height), and how many seconds one
   *  takes to drift from the middle out past her (the range across orbs). */
  orbs: 11,
  orbSize: closed(0.08, 1.05),
  orbTrip: closed(9, 15),
  /** Rushing streaks: how many and how many seconds one takes from the middle to the edge. */
  streaks: 72,
  streakTrip: closed(1.4, 2.6),
  /** Turning beams from the middle. */
  beams: 6,
  /** A ring pulses out round her this often, seconds, and lives this long. */
  ringEvery: 1.7,
  ringLife: 3.4,
  /** Twinkling stars dotted about. */
  stars: 44,
  /** The orbs' colours (hues, turns): magenta, cyan, gold, violet, teal, pink, blue. */
  hues: [0.86, 0.52, 0.12, 0.76, 0.46, 0.94, 0.62] as readonly number[],
  /** Everything fades in over this long, seconds. */
  fadeIn: 1.2,
} as const

export type BetweenWorlds = {
  /** Seconds since she arrived (0 before). Read only. */
  time: number
  // + private state (the orbs, streaks and stars laid out once from rng seed 0xbe7e; lastDt)
}

export function create(): BetweenWorlds {
  return notPorted('BetweenWorlds.create')
}

/** Starts over (she has just arrived). */
export function reset(_bw: BetweenWorlds): void {
  return notPorted('BetweenWorlds.reset')
}

export function update(_bw: BetweenWorlds, _dt: number): void {
  return notPorted('BetweenWorlds.update')
}

/** The space, filling the view. Draw it after clearing to `Tuning.space`, before her. */
export function draw(_bw: BetweenWorlds, _r: Quads.Quads, _view: Camera.CameraView, _alpha = 1): void {
  return notPorted('BetweenWorlds.draw')
}
