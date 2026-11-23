// Port of FairyWings/Game/FX/WandStream.swift
// SKELETON: signatures only

// The magic flowing from her wand tip to the lit letter (spec 10.6), in **screen space**: a soft
// violet ribbon of puffs along a curve that bows upward, three strands of little lights winding
// along it, glints shed as it flows, a splash when it lands and a shower of sparkles when it lets
// go.
//
// Each step: `update(ws, dt, tipX, tipY, target)` with the wand tip (world tip minus the camera
// centre) and the read-along's target (null when nothing is lit). Draw it between the sign's
// backdrop and its letters.

import type { Vec2 } from '../../engine/core/math'
import * as ParticlePool from '../../engine/fx/particlePool'
import * as Color from '../../engine/render/color'
import type * as Quads from '../../engine/render/quads'
import { notPorted } from '../notPorted'

/** Tunables (spec 10.6). */
export const Tuning = {
  /** Seconds the stream takes to reach the letter. */
  reachTime: 0.3,
  /** Lights flowing along it, and their speed in line lengths per second. */
  lights: 48,
  flow: 1.1,
  /** Strands, turns along the line, how far out they wind (units) and how fast (rad/s). */
  strands: 3,
  turns: 2,
  windOut: 26,
  windSpeed: 4.5,
  /** The line bows upward by this fraction of its length. */
  bow: 0.14,
  /** Soft puffs along it. */
  puffs: 22,
  /** Glints shed per second. */
  shed: 22,
  /** The stream's particle pool. */
  particles: 900,
  /** The lights' colours (seed 77). */
  colors: [Color.rgb(255, 110, 210), Color.rgb(176, 110, 255), Color.rgb(255, 206, 70),
    Color.rgb(110, 200, 255), Color.rgb(255, 150, 230), Color.rgb(255, 244, 255)] as readonly Color.Color[],
} as const

export type WandStream = {
  /** Its own particles (screen space; capacity 900, seed 77). */
  readonly particles: ParticlePool.ParticlePool
  /** 0…1: how far along the line the stream has reached (0 when there is no target). Read only. */
  reach: number
  // + private state (per-light u, speed, size, colour from rng seed 77; time, tip, previousTip,
  //   end, previousEnd, hasTarget, splashed)
}

export function create(): WandStream {
  return notPorted('WandStream.create')
}

/** True while it points at a letter. */
export function active(_ws: WandStream): boolean {
  return notPorted('WandStream.active')
}

/** One step: the wand tip and the lit letter's body middle on screen (null = nothing lit). The
 *  target is read at once and never kept, so a caller's scratch record may be passed. */
export function update(_ws: WandStream, _dt: number, _tipX: number, _tipY: number, _target: Readonly<Vec2> | null): void {
  return notPorted('WandStream.update')
}

/** Draws the stream and its particles into the current (screen) view. */
export function draw(_ws: WandStream, _r: Quads.Quads, _alpha: number): void {
  return notPorted('WandStream.draw')
}
