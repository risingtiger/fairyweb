// Port of FairyWings/Game/FX/StarOrbs.swift
// SKELETON: signatures only

// The earned stars (spec 10.8): one little light per word read, each its own colour, popping out
// under the word, waiting there ("come get me"), then swooping off to join a swirl of orbs round
// Twinkle — looping in front of and behind her with comet tails. During the wing ceremony the
// swirl can follow an escort point instead, with its own radius and spin.
//
// Positions are in whatever space the caller uses (the quest: world units). Each step:
// `update(orbs, dt, centerX, centerY)` with Twinkle's position; draw `'back'` before Twinkle and
// the fairy and `'front'` after them.

import type { Vec2 } from '../../engine/core/math'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

/** Which half of the swirl to draw. */
export type Layer = 'back' | 'front'

/** Tunables (spec 10.8). */
export const Tuning = {
  /** Typical swirl radius, units. */
  radius: 120,
  /** Spring speed (rad/s, × each orb's speed factor) and damping ratio: they overshoot and swoop. */
  stiffness: 6.5,
  damping: 0.42,
  /** Wander push, units/s². */
  wander: 140,
  /** Halo, body and core diameters, units. */
  halo: 130,
  body: 34,
  core: 30,
  /** Tail samples and how often one is taken, s. */
  tail: 10,
  tailEvery: 1 / 40,
  /** A waiting orb's spring (rad/s, ratio) and bob, units. */
  waitStiffness: 7,
  waitDamping: 0.9,
  waitBob: 10,
  /** Popping: launch speed up, and the pop spring. */
  popSpeed: 300,
  /** The most orbs kept (one per word: the tall tree's five stops can read up to about 42 words
   *  with the reading pool's longer phrases). */
  capacity: 48,
} as const

export type StarOrbs = {
  /** Orbs alive (swirling and waiting). Read only. */
  count: number
  // + private state (the orbs and their tails, made once at capacity; rng seed 4242; time,
  //   tailClock, swirl, scale, spin, the escort, popped)
}

export function create(): StarOrbs {
  return notPorted('StarOrbs.create')
}

/** True while an orb waits under its word to be rounded up. */
export function waiting(_orbs: StarOrbs): boolean {
  return notPorted('StarOrbs.waiting')
}

/** Orbs in the swirl (not waiting). */
export function swirling(_orbs: StarOrbs): number {
  return notPorted('StarOrbs.swirling')
}

/** Position of orb `i` between the last two steps (tests, effects that follow an orb), into `out`.
 *  (Swift's `alpha` default 1 sits before `out`, so it is spelt out.) Frame path. */
export function position(_orbs: StarOrbs, _i: number, _alpha: number, _out: Vec2): Vec2 {
  return notPorted('StarOrbs.position')
}

/** A new orb pops out at (x, y) and floats to wait at (homeX, homeY). Any orb still waiting is
 *  rounded up first. */
export function pop(_orbs: StarOrbs, _x: number, _y: number, _homeX: number, _homeY: number): void {
  return notPorted('StarOrbs.pop')
}

/** The waiting orb takes its place in the swirl. */
export function roundUp(_orbs: StarOrbs): void {
  return notPorted('StarOrbs.roundUp')
}

/** Throws every orb outward from (x, y) at 0.6–1 × `speed` (± 0.5 rad). */
export function fling(_orbs: StarOrbs, _x: number, _y: number, _speed: number): void {
  return notPorted('StarOrbs.fling')
}

/** The swirl follows (centerX, centerY) instead of Twinkle, easing to `radius` and `spin` (the
 *  ceremony). Swift's `escort(center: Vec2, …)`, the Vec2 spelt out. Called every step. */
export function escort(_orbs: StarOrbs, _centerX: number, _centerY: number, _radius: number, _spin: number): void {
  return notPorted('StarOrbs.escort')
}

/** Back to swirling round Twinkle. */
export function clearEscort(_orbs: StarOrbs): void {
  return notPorted('StarOrbs.clearEscort')
}

/** Forgets every orb. */
export function clear(_orbs: StarOrbs): void {
  return notPorted('StarOrbs.clear')
}

/** One step; (centerX, centerY) is Twinkle. */
export function update(_orbs: StarOrbs, _dt: number, _centerX: number, _centerY: number): void {
  return notPorted('StarOrbs.update')
}

/** Draws one half of the swirl: `'back'` = the far half of the loop, `'front'` = the near half and
 *  any waiting orb. */
export function draw(_orbs: StarOrbs, _r: Quads.Quads, _alpha: number, _layer: Layer): void {
  return notPorted('StarOrbs.draw')
}
