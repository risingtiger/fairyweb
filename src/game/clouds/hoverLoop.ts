// Port of FairyWings/Game/Clouds/TwinkleFairy.swift (HoverLoop)
// SKELETON: signatures only
import type * as SpriteSheet from '../../engine/anim/spriteSheet'
import { closed } from '../../engine/core/closedRange'
import type * as ClosedRange from '../../engine/core/closedRange'
import { notPorted } from '../notPorted'

/** Frames per second. */
export const fps = 8
/** The blink comes round every this many seconds. */
export const blinkEvery: ClosedRange.ClosedRange = closed(2.5, 5.5)

/**
 * A looping hover animation (docs/level3/prompt-hover.md): its frames in order, played at `fps`,
 * with the blink (a copy of the first frame with the eyes shut) shown in place of the first frame
 * every few seconds. The castle's Pip and Twinkle hovering.
 */
export type HoverLoop = {
  readonly frames: readonly number[]
  readonly blink: number
  // + private state (t, blinkAt, blinking, rng)
}

/** The loop `hover-1` … `hover-8` and `hover-blink` of `sheet`, or null when it lacks any of them. Load time. */
export function create(_sheet: SpriteSheet.SpriteSheet | null, _seed: number): HoverLoop | null {
  return notPorted('HoverLoop.create')
}

/** The frame shown now. */
export function frame(_h: HoverLoop): number {
  return notPorted('HoverLoop.frame')
}

export function step(_h: HoverLoop, _dt: number): void {
  return notPorted('HoverLoop.step')
}
